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
