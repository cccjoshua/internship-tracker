// Regression tests for the review findings (scoring, eligibility, keyword coverage, fact checks, merge).
// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');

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
  // skills 1.0 + role 1.0 known; education/experience/location/auth unknown -> excluded, coverage 50% -> no total
  assert.equal(r.total, null);
  const r2 = C.fit(PROFILE, Object.assign({ audience: { degreeLevels: ['Master'] }, location: { workMode: 'onsite', places: ['Austin, TX'] } }, a), { settings: SET, role: 'Software Engineer Intern' });
  // Python is only listed (0.7 credit), SQL is shown at work: skills (2·0.7 + 2·1 + 0.5·2) / (4 + 2) = 0.733 (two skills is thin
  // evidence), everything else full: (35·0.733 + 15 + 15 + 10) / 75 = 0.88
  assert.equal(r2.total, 88);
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
