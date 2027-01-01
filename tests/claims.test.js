/* Does the source check catch a resume bullet that says more than its Profile fact? Labelled pairs in
   tests/fixtures/claims.json. `node tests/claims.test.js --report` prints what is caught, missed and wrongly flagged. */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core.js');
const F = require('./fixtures/claims.json');

function measure(rows) {
  const r = { caught: 0, bad: 0, alarms: 0, good: 0, missed: [], wrong: [] };
  for (const x of rows) {
    const flagged = C.factCheck(x.bullet, x.fact, null).length > 0;
    if (x.ok) { r.good++; if (flagged) { r.alarms++; r.wrong.push(x); } } else { r.bad++; if (flagged) r.caught++; else r.missed.push(x); }
  }
  return r;
}
if (process.argv.includes('--report')) for (const set of ['development', 'second']) {
  const r = measure(F[set]);
  console.log(`${set}: caught ${r.caught} of ${r.bad} overstated bullets, ${r.alarms} false alarms on ${r.good} faithful ones`);
  for (const x of r.missed) console.log(`  missed (${x.kind}): ${x.bullet}`);
}

test('overstated bullets are caught, faithful ones are left alone', () => {
  const d = measure(F.development), s = measure(F.second);
  assert.equal(d.caught, d.bad); assert.equal(d.alarms, 0);
  assert.ok(s.caught >= 17, `caught ${s.caught} of ${s.bad}`); assert.equal(s.alarms, 0);
});

test('a count the fact spells out backs the digit, "one" included; "one of" in a bullet is not a count', () => {
  const fact = 'Replaced two match formulas with one after checking estimates against 83 postings; the average error fell from about 12 to 9 points';
  assert.deepEqual(C.factCheck('Reduced the average error from about 12 to 9 points after checking 83 postings and merging 2 match formulas into 1', fact, null), []);
  assert.match(C.factCheck('Merged 3 match formulas into 1', fact, null).join(' '), /3/);
  assert.match(C.factCheck('Merged 2 match formulas into 1', 'Replaced two match formulas', null).join(' '), /Number 1 /);
  assert.deepEqual(C.factCheck('Built one of the match formulas', 'Built a match formula', null), []);
});

test('a letter may name the company; a resume bullet may not name a tool its fact lacks', () => {
  assert.deepEqual(C.factCheck('I want to work on Contoso Atlas because I built a parser', 'Built a parser', null, 'Contoso Atlas is our map product'), []);
  assert.match(C.factCheck('Built a parser with Terraform', 'Built a parser', null).join(' '), /Terraform/);
});

test('extras are not wages: bonus, housing and relocation amounts never move the hourly figure', () => {
  const short = (t) => { const r = C.parsePay(t); return r && C.payLabel(t).short; };
  assert.equal(short('$45/hr; housing stipend $3,000'), '$45/hr');
  assert.equal(short('$8,000 per month; $5,000 sign-on bonus'), '$46.15/hr');
  assert.equal(short('$40-$50/hr plus relocation up to $2,500'), '$40–$50/hr');
  assert.equal(short('$4500 - $10000 per month (Fellowship Stipend)'), '$25.96–$57.69/hr'); // the stipend is the pay
  assert.equal(short('$3,000 housing stipend'), null);
});

test('each degree reads its own rate from the same posting', () => {
  const posting = C.parsePay("$40 per hour (Bachelor's); $50 per hour (Master's); $60 per hour (PhD)");
  for (const [degree, rate] of [['Bachelor', '$40/hr'], ['Master', '$50/hr'], ['PhD', '$60/hr']]) assert.equal(C.payAdvice({ posting, background: { degree } }).askText, rate);
});

test('missing most required skills caps the fit, whatever else matches', () => {
  const p = { preferences: { degreePursuing: 'Master', graduation: '2028-05', needsSponsorship: true, cptOpt: true, regions: ['United States'] } };
  const a = { requiredSkills: ['Python', 'SQL', 'Kubernetes', 'Spark', 'Java'], preferredSkills: [], keywords: [], audience: { degreeLevels: ['Master'] }, sponsorship: { status: 'cpt_opt_ok' }, location: { places: ['Austin, TX'], workMode: 'onsite' } };
  const f = (v) => C.fit({ ...p, skills: [{ label: 'x', value: v }] }, a, { role: 'Software Engineer Intern', settings: { places: ['Austin'] } });
  assert.ok(f('Photoshop').total <= 50 && f('Photoshop').skillGap);
  assert.ok(f('Python').total <= 50);
  assert.ok(f('Python, SQL, Java').total > 50 && !f('Python, SQL, Java').skillGap);
});

test('silence about sponsorship reads "Not stated", never "Not required"', () => {
  const f = C.fit({ preferences: { needsSponsorship: true, cptOpt: true } }, { requiredSkills: ['SQL'], sponsorship: { status: 'not_stated' } }, { role: 'Data Intern' });
  assert.equal(f.eligibility.find((e) => e.key === 'sponsorship').word, 'Not stated');
});

test('every status the analysis can return has its own words on the listing preview', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'ai.py'), 'utf8');
  const all = /"status": \{"type": "string", "enum": \[([^\]]+)\]/.exec(src)[1].match(/[a-z_]+/g);
  for (const x of all) assert.ok(C.AUTH_TEXT[x], x);
  assert.equal(C.AUTH_TEXT[C.authStatus({ status: 'citizens_only' })], 'U.S. citizens only');
});

test('a lump sum for the whole internship is never turned into an hourly rate', () => {
  for (const x of ['$45,000 for the summer', '$3,000 per semester', '$5,000 stipend']) assert.equal(C.parsePay(x), null, x);
  assert.equal(C.parsePay('$45/hr for the summer').hourlyLo, 45);
  assert.equal(C.parsePay('$8,500 stipend per month').unit, 'month');
  assert.equal(C.inferTrack('Decision Science Intern'), 'DS');
});

test('a rate per degree goes to that degree, whichever side of the amount names it', () => {
  const rate = (t, d) => C.payAdvice({ posting: C.parsePay(t), background: { degree: d } }).askText;
  for (const t of ["Undergraduate $40 USD/hour; Master's $50 USD/hour; PhD $60 USD/hour (non-negotiable, by education level in progress)", "$40/hr (undergrad), $50/hr (masters), $60/hr (PhD)", "$40 hourly (Bachelor's) / $50 hourly (Master's) / $60 hourly (PhD)", "Bachelor's: $40 per hour | Master's: $50 per hour | PhD: $60 per hour"]) {
    assert.equal(rate(t, 'Bachelor'), '$40/hr', t); assert.equal(rate(t, 'Master'), '$50/hr', t); assert.equal(rate(t, 'PhD'), '$60/hr', t);
  }
});

const F1 = { preferences: { degreePursuing: 'Master', needsSponsorship: true, cptOpt: true, usCitizen: false, regions: ['United States', 'Europe'] }, skills: [{ label: 'x', value: 'Python, SQL' }] };
const job = (x) => Object.assign({ requiredSkills: ['Python', 'SQL'], sponsorship: { status: 'not_stated' }, location: { places: ['Austin, TX'], workMode: 'onsite' } }, x);
const statusOf = (a, p) => C.fit(p || F1, a, { role: 'Data Intern' }).eligibility.find((e) => e.key === 'cptopt').status;

test('export-controlled work is a risk to ask about; a notice about some countries is not', () => {
  for (const x of ['EAR/ITAR: the role requires access to export-controlled information without export licensing, which may exclude some international candidates', 'Must be legally authorized to access export-controlled technology before beginning work']) assert.equal(statusOf(job({ redFlags: [x] })), 'risk', x);
  for (const x of ['Export license may be required for candidates with citizenship in listed countries, which could delay the start date', 'Export control review may apply for nationals of embargoed countries']) assert.equal(statusOf(job({ redFlags: [x] })), 'meets', x);
  const citizen = { preferences: { usCitizen: true, needsSponsorship: false }, skills: F1.skills };
  assert.notEqual(statusOf(job({ redFlags: ['ITAR: requires access to export-controlled data'] }), citizen), 'risk');
});

test('a U.S. city without its state is inside the United States; an unknown place is not called outside', () => {
  const loc = (place) => C.fit(F1, job({ location: { places: [place], workMode: 'hybrid' } }), { role: 'Data Intern' }).parts.find((p) => p.k === 'location').v;
  for (const x of ['San Francisco', 'New York City', 'Pittsburgh', 'California', 'London, UK']) assert.equal(loc(x), 0.7, x);
  assert.equal(loc('Singapore'), 0.3); assert.equal(loc('Springfield Campus'), null);
  assert.equal(C.countryOf('Vancouver, WA'), 'United States'); assert.equal(C.countryOf('Paris, TX'), 'United States');
});
