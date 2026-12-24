// Regression tests for the review findings (scoring, eligibility, keyword coverage, fact checks, merge).
// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core.js');

const PROFILE = {
  preferences: { degreePursuing: 'Master', degreesHeld: ['Bachelor'], graduation: '2028-05', needsSponsorship: true, needsCptOpt: true, regions: ['United States'] },
  skills: [{ label: 'Languages', value: 'Python, SQL, C++' }],
  experience: [{ id: 'dw', tech: '.NET, Microsoft SQL Server' }],
};
const SET = { targets: ['SWE', 'DA'], places: ['TX'], mySkills: [] };

test('#1 empty Profile + empty analysis: no score, not 74', () => {
  const r = C.fit({}, {}, { settings: SET, role: 'Software Engineer Intern' });
  assert.equal(r.total, null);
  assert.equal(r.verdict, 'insufficient');
  assert.ok(r.coverage < C.MIN_COVERAGE, String(r.coverage));
  assert.ok(r.parts.filter((p) => !p.known).length >= 4);
});

test('#1 unknown components get no free points and are not counted as gaps', () => {
  const a = { requiredSkills: ['Python', 'SQL'] };
  const r = C.fit(PROFILE, a, { settings: SET, role: 'Software Engineer Intern' });
  // skills 1.0 + role 1.0 known; education/experience/location/auth unknown -> excluded, coverage 55% -> no total
  assert.equal(r.total, null);
  const r2 = C.fit(PROFILE, Object.assign({ audience: { degreeLevels: ['Master'] }, location: { workMode: 'onsite', places: ['Austin, TX'] } }, a), { settings: SET, role: 'Software Engineer Intern' });
  // Python is only listed (0.7 credit), SQL is shown at work: skills (2·0.7 + 2·1 + 0.5·2) / (4 + 2) = 0.733 (two skills is thin
  // evidence), everything else full: (45·0.733 + 10 + 10 + 10) / 75 = 0.84
  assert.equal(r2.total, 84);
  assert.equal(r2.verdict, 'ok'); // an F-1 intern on CPT: silence on sponsorship is neither a question nor a score bonus
  assert.equal(r2.parts.find((p) => p.k === 'auth').known, false);
});

test('#2 graduation outside the window blocks and caps, whatever else scores', () => {
  const a = { requiredSkills: ['Python', 'SQL'], audience: { degreeLevels: ['Master'], gradFrom: '2026-12', gradTo: '2027-06' }, location: { workMode: 'onsite', places: ['Austin, TX'] }, sponsorship: { status: 'sponsors' } };
  const r = C.fit(PROFILE, a, { settings: SET, role: 'Software Engineer Intern' });
  assert.equal(r.verdict, 'blocked');
  assert.ok(r.total <= 35, String(r.total));
  assert.equal(r.eligibility.find((e) => e.key === 'graduation').status, 'fails');
});

test('#2 missing graduation date is unknown, not a pass or a fail', () => {
  const p = JSON.parse(JSON.stringify(PROFILE)); delete p.preferences.graduation;
  const r = C.fit(p, { audience: { degreeLevels: ['Master'], gradFrom: '2026-12', gradTo: '2027-06' } }, { settings: SET, role: 'SWE Intern' });
  assert.equal(r.eligibility.find((e) => e.key === 'graduation').status, 'unknown');
  assert.equal(r.blockers.length, 0);
});

test('#3 inference is one level, partial and labelled; .NET does not imply C#, C++ does not imply C', () => {
  const S = C.skillSet(PROFILE, {});
  assert.equal(C.hasSkill('C#', S), null);
  assert.equal(C.hasSkill('C', S), null);
  assert.equal(C.hasSkill('C/C++', S), null);
  assert.equal(C.hasSkill('C++', S), 'direct');
  assert.equal(C.hasSkill('SQL Server', S), 'direct');      // "Microsoft SQL Server" is a spelling of it
  const S2 = C.skillSet({ skills: [{ value: 'PyTorch' }] }, {});
  assert.equal(C.hasSkill('Deep learning', S2), 'implied');
  assert.equal(C.hasSkill('Machine learning', S2), null);    // not chained PyTorch -> DL -> ML
  const S3 = C.skillSet({ skills: [{ value: 'C/C++' }] }, {});
  assert.equal(C.hasSkill('C', S3), 'direct');              // an explicit combined claim
  const r = C.fit({ preferences: {}, skills: [{ value: 'PyTorch' }] }, { requiredSkills: ['Deep learning'] }, { settings: SET, role: 'ML Intern' });
  assert.equal(r.skills.inferred[0].term, 'Deep learning');
  assert.equal(r.parts.find((p) => p.k === 'skills').v, 0.5);
});

test('#4 keywordScore ignores negated mentions', () => {
  const kws = [{ term: 'Python', importance: 3 }, { term: 'SQL', importance: 1 }];
  const r = C.keywordScore('No Python experience yet. Wrote SQL queries.', kws);
  assert.deepEqual(r.hit.map((k) => k.term), ['SQL']);
  assert.deepEqual(r.negated.map((k) => k.term), ['Python']);
  assert.equal(C.keywordScore('Without Python; later automated reports in Python.', kws).hit.length, 1); // one affirmed mention counts
  assert.equal(C.keywordScore('Not limited to dashboards: built SQL models', kws).hit[0].term, 'SQL');    // negation far from the term
});

test('#5 factCheck: invented years, transplanted tools and solo claims are flagged; no source is flagged', () => {
  const S = C.skillSet({ skills: [{ value: 'Python, SQL, Tableau' }] }, {});
  assert.ok(C.factCheck('Shipped the dashboard in 2024', 'Shipped the internal dashboard', S).some((x) => /Year 2024/.test(x)));
  assert.deepEqual(C.factCheck('Shipped it in 2024', 'Shipped it (2024)', S), []);
  assert.ok(C.factCheck('Built Tableau dashboards', 'Built dashboards with Python', S).some((x) => /Tableau is not in the cited facts/.test(x)));
  assert.ok(C.factCheck('Independently built the scheduler', 'Our team of three built the scheduler', S).some((x) => /alone/.test(x)));
  assert.deepEqual(C.factCheck('Built a scheduler', '', S), ['No Profile fact is cited']);
});

test('#6 merge3 keeps both sides when the same application changes on different fields', () => {
  const base = { apps: [{ id: 'a', status: 'saved', notes: '', rounds: [{ id: 'r1', d: '2026-11-01' }] }] };
  const mine = { apps: [{ id: 'a', status: 'applied', notes: '', rounds: [{ id: 'r1', d: '2026-11-01' }] }] };
  const theirs = { apps: [{ id: 'a', status: 'saved', notes: 'call Tue', rounds: [{ id: 'r1', d: '2026-11-01' }, { id: 'r2', d: '2026-11-05' }] }] };
  const { merged, conflicts } = C.merge3(base, mine, theirs);
  assert.equal(merged.apps[0].status, 'applied');
  assert.equal(merged.apps[0].notes, 'call Tue');
  assert.deepEqual(merged.apps[0].rounds.map((r) => r.id), ['r1', 'r2']);
  assert.equal(conflicts, 0);
});

test('#6 a delete never silently drops the other side\'s edit', () => {
  const base = { apps: [{ id: 'a', notes: '' }] };
  const r = C.merge3(base, { apps: [] }, { apps: [{ id: 'a', notes: 'new info' }] });
  assert.equal(r.merged.apps[0].notes, 'new info');
  assert.equal(r.conflicts, 1);
});

test('#13 mergeDeep merges Profile edits from two tabs', () => {
  const base = { basics: { name: 'A', email: 'a@x' }, skills: [{ id: 's1', value: 'Python' }] };
  const mine = { basics: { name: 'A', email: 'new@x' }, skills: [{ id: 's1', value: 'Python' }] };
  const theirs = { basics: { name: 'A', email: 'a@x' }, skills: [{ id: 's1', value: 'Python' }, { id: 's2', value: 'SQL' }] };
  const r = C.mergeDeep(base, mine, theirs);
  assert.equal(r.merged.basics.email, 'new@x');
  assert.equal(r.merged.skills.length, 2);
  assert.equal(r.conflicts, 0);
});

test('CPT/OPT exclusion is a fail for a student who needs CPT/OPT, never "friendly"', () => {
  for (const ev of ['Candidates on CPT or OPT are not eligible.', 'This role does not accept OPT candidates.']) {
    assert.ok(C.OPT_EXCLUDED.test(ev), ev);
    const r = C.fit(PROFILE, { sponsorship: { status: 'cpt_opt_ok', evidence: ev } }, { settings: SET, role: 'SWE Intern' });
    assert.equal(r.eligibility.find((e) => e.key === 'cptopt').status, 'fails', ev);
    assert.equal(r.verdict, 'blocked');
  }
  assert.ok(!C.OPT_EXCLUDED.test('CPT and OPT students are welcome to apply.'));
});

test('F-1 on CPT: "legally authorized to work in the United States" is met, even when the model called it no sponsorship', () => {
  const ev = 'This position is open to candidates who are legally authorized to work in the United States.';
  const a = { requiredSkills: ['Python', 'SQL'], audience: { degreeLevels: ['Master'] }, location: { workMode: 'onsite', places: ['Austin, TX'] },
    sponsorship: { status: 'no_sponsorship', evidence: ev }, redFlags: ['Open only to candidates legally authorized to work in the US, which likely excludes F-1 students'] };
  const r = C.fit(PROFILE, a, { settings: SET, role: 'ML Research Intern' });
  assert.equal(r.verdict, 'ok');
  assert.equal(r.authStatus, 'auth_required');
  assert.equal(r.eligibility.find((e) => e.key === 'cptopt').status, 'meets');
  assert.deepEqual(C.redFlagsFor(a), []);
  assert.equal(C.authStatus({ status: 'not_stated', evidence: ev }), 'auth_required');
});

test('F-1 intern: "no sponsorship now or in the future" is a risk below the strong band, never a blocker; full-time still blocks', () => {
  const a = { requiredSkills: ['Python', 'SQL'], audience: { degreeLevels: ['Master'] }, location: { workMode: 'onsite', places: ['Austin, TX'] },
    sponsorship: { status: 'no_sponsorship', evidence: 'Must be authorized to work in the U.S. now and in the future without sponsorship.' } };
  const r = C.fit(PROFILE, a, { settings: SET, role: 'Data Analyst Intern' });
  assert.equal(r.verdict, 'check');
  assert.ok(r.total <= 70, String(r.total));
  assert.deepEqual(r.blockers, []);
  assert.equal(r.eligibility.find((e) => e.key === 'sponsorship').status, 'risk');
  assert.equal(C.fit(PROFILE, a, { settings: SET, role: 'Data Analyst' }).verdict, 'blocked');
});

test('F-1 intern: CPT/OPT not accepted, or citizenship required, still blocks', () => {
  const base = { requiredSkills: ['Python'], audience: { degreeLevels: ['Master'] } };
  const opt = C.fit(PROFILE, Object.assign({ sponsorship: { status: 'not_stated', evidence: 'We are unable to accept candidates on CPT or OPT.' } }, base), { settings: SET, role: 'SWE Intern' });
  assert.equal(opt.verdict, 'blocked');
  const cit = C.fit(PROFILE, Object.assign({ sponsorship: { status: 'citizens_only', evidence: 'Must be a U.S. citizen.' } }, base), { settings: SET, role: 'SWE Intern' });
  assert.equal(cit.verdict, 'blocked');
});

test('a listing only for other degree levels is excluded; one that names none, or yours, stays', () => {
  assert.equal(C.degreeExcluded({ degrees: ["Bachelor's"] }, 'Master'), true);
  assert.equal(C.degreeExcluded({ degrees: ['PhD'] }, 'Master'), true);
  assert.equal(C.degreeExcluded({ degrees: ["Bachelor's", "Master's"] }, 'Master'), false);
  assert.equal(C.degreeExcluded({ degrees: [] }, 'Master'), false);
  assert.equal(C.degreeExcluded({ degree: 'BS' }, 'Master'), true);
  assert.equal(C.degreeExcluded({ degrees: ["Bachelor's"] }, ''), false); // degree not set in Profile: nothing hidden
  assert.equal(C.degreeExcluded({ degrees: ['Incomplete'] }, 'Master'), false); // unknown tag: shown
});

test('analyzed posting for Bachelor students only is not eligible for a Master student who holds a Bachelor', () => {
  const r = C.fit(PROFILE, { requiredSkills: ['Python'], audience: { degreeLevels: ['Bachelor'] } }, { settings: SET, role: 'SWE Intern' });
  assert.equal(r.verdict, 'blocked');
  assert.equal(r.eligibility.find((e) => e.key === 'degree').status, 'fails');
});

test('#scoring-v3 a requirement more specific than your skill is partial, never claimed', () => {
  const P = { skills: [{ value: 'React, Azure, Python' }] };
  const S = C.skillSet(P, { mySkills: [] });
  assert.equal(C.hasSkill('React Native', S), 'partial');
  assert.equal(C.hasSkill('Azure Data Factory', S), 'partial');
  assert.equal(C.hasSkill('Python programming', S), 'direct'); // filler words ask for nothing more
  assert.equal(C.claimable('React Native', S), false);
  const r = C.fit(P, { requiredSkills: ['React Native'] }, { settings: { mySkills: [] }, role: 'Software Engineer Intern' });
  assert.equal(r.skills.inferred[0].from, 'react');
  assert.deepEqual(C.unsupportedSkills('React Native', P, { mySkills: [] }), ['React Native']);
});

test('#scoring-v3 hardware disciplines are not SWE; undergraduate-only titles are Bachelor\'s only', () => {
  assert.equal(C.inferTrack('Optical Engineer Intern'), 'Other');
  assert.equal(C.inferTrack('Device Engineering Intern'), 'Other');
  assert.equal(C.inferTrack('Component Engineering Co-op'), 'Other');
  assert.equal(C.inferTrack('Systems Architecture Engineer Intern - LV Architecture'), 'Other');
  assert.equal(C.inferTrack('Software Engineer Intern'), 'SWE');
  assert.equal(C.inferTrack('Optical ML Engineer Intern'), 'DS');
  assert.ok(C.degreeExcluded({ role: 'CUNY Sophomore Intern - Technology', degrees: [] }, 'Master'));
  assert.ok(C.degreeExcluded({ role: 'Software Engineering Placement Student Intern', degrees: [] }, 'Master'));
  assert.ok(!C.degreeExcluded({ role: 'Placement Student Intern', degrees: ["Master's"] }, 'Master'));
  assert.ok(!C.degreeExcluded({ role: 'Junior Data Analyst Intern', degrees: [] }, 'Master'));
});

test('#scoring-v3 Apply now weighs the share of skills missing; unread postings rank below matched ones', () => {
  const st = { topScore: 60, minScore: 40 };
  assert.equal(C.action({ total: 80, matched: ['a', 'b', 'c', 'd', 'e'], missing: ['f', 'g'] }, st, { top: 70, low: 50 })[0], 'now');
  assert.equal(C.action({ total: 80, matched: ['a'], missing: ['f', 'g'] }, st, { top: 70, low: 50 })[0], 'tailor');
  const base = { source: 'simplify', role: 'Software Engineer Intern', posted: '2026-12-09', locations: ['Palo Alto, CA'] };
  const S = { mySkills: ['Python', 'SQL', 'Java', 'Git', 'pandas', 'NumPy'] };
  const unread = C.score(Object.assign({ skillsFound: [] }, base), S, '2026-12-10').total;
  const matched = C.score(Object.assign({ skillsFound: ['Python', 'SQL', 'Java', 'Git', 'pandas', 'NumPy', 'Spark', 'Scala'] }, base), S, '2026-12-10').total;
  assert.ok(matched > unread, `${matched} > ${unread}`);
});

test('#scoring-v3 resume score: skills hygiene, results vs scale, tense', () => {
  const page = (skills, bullets, date) => ({ header: { contact: 'linkedin.com/in/x' }, sections: [
    { kind: 'skills', title: 'Technical Skills', lines: skills.map((v, i) => ({ label: 'L' + i, value: v })) },
    { kind: 'entries', key: 'experience', title: 'Professional Experience', entries: [{ id: 'e', title: 'Co', date: date || 'Feb 2025 – Apr 2025', bullets: bullets.map((t, i) => ({ id: 'b' + i, text: t })) }] }] });
  const L = { pages: 1, size: 10.5, tight: 1, fill: 0.9 };
  const good = C.resumeScore(page(['Python, SQL, Java', 'PyTorch, pandas'], ['Raised model accuracy from 78% to 80% by tuning a PyTorch TextCNN on 2,000 documents', 'Built three workflow forms for 12 business clients with C# and SQL Server queries']), { layout: L });
  const bad = C.resumeScore(page(['Python, SQL', 'Python, large language model agent evaluation and benchmarking'], ['Building three workflow forms for 12 business clients with C# and SQL Server queries', 'Develop reporting queries for 7 internal teams using Microsoft SQL Server and C#']), { layout: L });
  assert.ok(good.total > bad.total, `${good.total} > ${bad.total}`);
  const txt = bad.fixes.map((f) => f.text).join(' | ');
  assert.match(txt, /python on one line only/i);
  assert.match(txt, /Name the tool/);
  assert.match(txt, /-ing word/);
  assert.match(txt, /present tense for finished work/);
  assert.match(txt, /scale, not a result/);
});

test('#sample-style counts as digits: "three" in a fact backs "3", a wrong number is still caught, and the checker asks for digits', () => {
  assert.deepEqual(C.factCheck('Developed 3 BPM workflow forms in a 7-person team', 'Developed three BPM workflow forms in a 7-person team', null), []);
  assert.match(C.factCheck('Developed 4 forms', 'Developed three forms', null).join(' '), /Number 4/);
  const m = { header: { contact: 'linkedin' }, sections: [{ kind: 'entries', key: 'experience', title: 'X', entries: [{ id: 'e', title: 'Co', date: 'Feb 2025 – Apr 2025', bullets: [{ id: 'b', text: 'Developed three BPM workflow forms for external B2B clients using C# and .NET' }] }] }] };
  assert.match(C.resumeScore(m, {}).fixes.map((f) => f.text).join(' | '), /“three” as a digit \(3\)/);
});

test('#course-names and header: course codes and a repeated header link are flagged; Python and core.js bold the same key numbers', () => {
  const page = (sub, contact) => ({ header: { contact }, sections: [{ kind: 'entries', key: 'projects', title: 'Projects', entries: [{ id: 'e', title: 'Bloom', subtitle: sub, date: 'Sep 2026 – Dec 2026', bullets: [{ id: 'b', text: 'Built an MCP tool that skips repeated shell commands on an unchanged workspace' }, { id: 'c', text: 'Reported a negative result: added 10.6% input tokens per case at equal accuracy' }] }] }] });
  const bad = C.resumeScore(page('Rice COMP 580 | 2-Person Team', 'a@b.edu | github.com/x | https://github.com/x/'), {}).fixes.map((f) => f.text).join(' | ');
  assert.match(bad, /course name/);
  assert.match(bad, /Remove the repeated item from the header/);
  const good = C.resumeScore(page('Probabilistic Algorithms and Data Structures, Rice University', 'a@b.edu | github.com/x'), {}).fixes.map((f) => f.text).join(' | ');
  assert.doesNotMatch(good, /course name|repeated item/);
  const t = 'Developed 3 BPM workflow forms for external B2B clients in a 7-person team using C#';
  const s = C.metricSpan(t); assert.equal(t.slice(s[0], s[1]), '3 BPM workflow forms');
});

test('#writing-standard: signs of work with other people, and finished work in the present tense', () => {
  for (const t of ['Built 3 forms in a 7-person team', 'Joined code reviews', 'Presented at the university AI exhibition', 'Wrote API documentation for handoff']) assert.match(t, C.WITH_PEOPLE);
  for (const t of ['Built a dashboard in Python', 'Merged county data in pandas']) assert.doesNotMatch(t, C.WITH_PEOPLE);
  assert.match('Build a dashboard', C.PRESENT_OPENER); assert.doesNotMatch('Built a dashboard', C.PRESENT_OPENER);
});

test('a ceiling on experience is not read as a minimum', () => {
  assert.equal(C.yearsMin({ yearsExperience: 2, evidence: 'Less than two years of full-time, relevant work experience' }), null);
  assert.equal(C.yearsMin({ yearsExperience: 1, evidence: 'no more than 1 year of experience' }), null);
  assert.equal(C.yearsMin({ yearsExperience: 8, evidence: '8+ years of professional experience' }), 8);
  assert.equal(C.yearsMin({ yearsExperience: 2, evidence: 'At least 2 years; travel up to 10%' }), 2);
  assert.equal(C.yearsMin({ yearsExperience: 0, evidence: '' }), null);
});
test('a deadline after the job starts is shown but never scheduled', () => {
  const D = (timing) => C.deadlineOf({ timing });
  assert.deepEqual(D({ deadline: '2027-12-02', start: '2027-05-24' }), { date: '', stated: '2027-12-02', doubt: true });
  assert.equal(D({ deadline: '2027-12-02', term: 'Summer 2027' }).doubt, false, 'the year alone does not prove it');
  assert.equal(D({ deadline: '2028-01-10', term: 'Summer 2027' }).doubt, true);
  assert.equal(D({ deadline: '2026-09-25', start: '2027-06' }).date, '2026-09-25');
  assert.equal(D({ deadline: '2027-02-19', start: 'Spring/Summer 2027' }).date, '2027-02-19');
  assert.equal(D({}).date, '');
});
test('the Claude API suggests LLM APIs, and AWS suggests cloud platforms, both as inferred', () => {
  const S = C.skillSet({ skills: [{ id: 'a', label: 'AI', value: 'Claude API, AWS (EMR)' }] }, C.DEFAULTS);
  for (const k of ['LLM APIs', 'APIs', 'Cloud platforms']) assert.equal(C.hasSkill(k, S), 'implied', k);
  assert.ok(!C.hasSkill('Agent frameworks', S), 'a framework is not suggested by an API');
});

test('"2 large language models (LLMs)" is the same count as "2 LLMs"', () => {
  const src = 'Ran a 2,080-run evaluation of 5 agent harnesses on 2 LLMs with a teammate for $10.17. memory notes 0 on the default model';
  assert.deepEqual(C.numberMeaning('Ran a 2,080-run evaluation of 5 agent harnesses on 2 large language models (LLMs) for $10.17', src), []);
  assert.ok(C.numberMeaning('Compared 3 large language models (LLMs)', src).length, 'a different count is still flagged');
});
test('key requirements: a course on the page is on the page', () => {
  const m = { sections: [{ kind: 'entries', key: 'education', entries: [{ title: 'Tamkang University', lines: ['Relevant Coursework: Data Structures; Algorithms'], bullets: [] }] },
    { kind: 'skills', lines: [{ label: 'AI', value: 'Claude API' }] }] };
  const R = C.requirementMap(m, { analysis: { requiredSkills: ['Data structures', 'APIs', 'Rust'], preferredSkills: [], keywords: [] }, skills: null });
  assert.deepEqual(R.rows.map((r) => r.status), ['course', 'listed', 'gap']);
});

test('outcome colors: each at least 3:1 on its surface, and closed outcomes told apart, light and dark', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../web/styles.css'), 'utf8');
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const all = (v) => [...css.matchAll(new RegExp(`${v}:(#[0-9A-Fa-f]{6})`, 'g'))].map((m) => m[1]), rej = all('--ch-rej'), none = all('--ch-none');
  assert.ok(rej.length >= 2 && rej.length === none.length);
  rej.forEach((r, i) => { const surface = lum(r) < 0.2 ? '#FFFFFF' : '#1C2D3B';
    for (const c of [r, none[i]]) assert.ok(ratio(c, surface) >= 3, `${c} on ${surface}: ${ratio(c, surface).toFixed(2)}`);
    assert.ok(ratio(r, none[i]) >= 3, `${r} and ${none[i]}: ${ratio(r, none[i]).toFixed(2)}`); });
});
