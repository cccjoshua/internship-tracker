// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core.js');

const L = (o) => Object.assign({ company: 'Acme', role: 'Data Analyst Intern', posted: '2026-10-28', h1b: 999, skillsFound: ['Python', 'SQL'], locations: ['Austin, TX'], degrees: ["Master's"], source: 'simplify', textRead: true }, o);

test('settings change the match immediately', () => {
  const MINE = { places: ['TX', 'Remote'], mySkills: ['Python', 'SQL'] }; // a new user starts with none: they pick their own
  const base = C.score(L(), MINE).total;
  assert.ok(base >= 75, String(base));
  assert.ok(C.score(L(), { ...MINE, targets: ['SWE'] }).total < base);
  assert.ok(C.score(L(), { ...MINE, places: ['Seattle'] }).total <= base);
  assert.ok(C.score(L(), { ...MINE, mySkills: ['Python'] }).total < base);
  assert.deepEqual(C.score(L(), { ...MINE, mySkills: ['Python'] }).missing, ['SQL']);
});

const PRO = { preferences: { degreePursuing: 'Master', needsSponsorship: true, needsCptOpt: true, regions: ['United States'] }, skills: [{ value: 'Python, SQL, C++' }] };
/* The same posting, once as the free reader sees it and once as an analysis: same facts, same number. */
test('#one-standard an estimate and an analysis of the same facts give the same match, part by part', () => {
  const st = { places: ['TX'] };
  for (const [x, spo] of [[{}, { status: 'not_stated' }], [{ noSponsor: true }, { status: 'no_sponsorship', evidence: 'We will not sponsor visas in the future.' }], [{ friendly: true }, { status: 'cpt_opt_ok' }], [{ skillsFound: ['Python', 'Spark', 'Kafka', 'AWS'] }, { status: 'not_stated' }]]) {
    const l = L(x), est = C.score(l, st, PRO);
    const an = C.fit(PRO, { requiredSkills: l.skillsFound, preferredSkills: [], audience: { degreeLevels: ['Master'] }, location: { places: l.locations }, sponsorship: spo, redFlags: [] }, { settings: st, role: l.role });
    assert.equal(est.total, an.total, JSON.stringify(x));
    assert.deepEqual(est.parts.map((p) => [p.k, Math.round(p.pts), Math.round(p.max)]), an.parts.map((p) => [p.k, Math.round(p.pts), Math.round(p.max)]));
  }
});
test('#one-standard one table of weights moves both numbers', () => {
  const l = L({ skillsFound: ['Python', 'SQL', 'Kafka', 'Spark'] }), a = { requiredSkills: l.skillsFound, audience: { degreeLevels: ['Master'] }, location: { places: l.locations }, sponsorship: {} };
  const w = { places: ['TX'], fitWeights: { skills: 10 } }, w0 = { places: ['TX'] };
  assert.ok(C.score(l, w, PRO).total > C.score(l, w0, PRO).total);
  assert.equal(C.score(l, w, PRO).total, C.fit(PRO, a, { settings: w, role: l.role }).total);
  assert.equal(C.DEFAULTS.weights, undefined); // no second table
});
test('#one-standard how new a posting is does not change how well it fits', () => {
  assert.equal(C.score(L({ posted: '2026-10-28' }), {}, PRO).total, C.score(L({ posted: '2026-08-01' }), {}, PRO).total);
});
test('#one-standard a posting that could not be read uses your usual skills value and says so', () => {
  const lo = C.score(L({ skillsFound: [], textRead: false }), {}, PRO, 0.3), hi = C.score(L({ skillsFound: [], textRead: false }), {}, PRO, 0.7);
  assert.ok(hi.total > lo.total && lo.total > 0);
  assert.deepEqual([lo.matched, lo.missing, lo.skillsRead], [[], [], false]);
  assert.match(lo.parts.find((p) => p.k === 'skills').note, /could not be read/);
});
test('#one-standard "C/C++" and "HTML/CSS" are met by either skill, and a PhD title is not for a Master\'s student', () => {
  assert.deepEqual(C.score(L({ skillsFound: ['C/C++', 'HTML/CSS'] }), {}, PRO).matched, ['C++']);
  assert.ok(C.score(L({ degrees: [], role: 'PhD Data Science Intern' }), {}, PRO).total <= C.BLOCKED_CAP);
  assert.ok(C.score(L({ degrees: [], role: 'Data Science Intern, MS/PhD' }), {}, PRO).total > C.BLOCKED_CAP);
});

test('a new user starts with no skills and no places assumed', () => {
  assert.deepEqual(C.DEFAULTS.mySkills, []);
  assert.deepEqual(C.DEFAULTS.places, []);
});

test('manual listings use the sponsorship field and free-text degree', () => {
  const s = C.score({ company: 'B', role: 'Data Engineer Intern', sponsor: 'no', location: 'Dallas, TX', degree: 'BS/MS', posted: '2026-10-28' }, {});
  assert.equal(s.sponsor, 'no');
  assert.ok(s.total <= C.RISK_CAP && !s.hardBlock); // an internship that will not sponsor later is still workable on CPT
  assert.equal(s.track, 'DE');
  assert.deepEqual(s.flags, ['No future sponsorship']);
  const ft = C.score({ company: 'B', role: 'Data Engineer', sponsor: 'no', location: 'Dallas, TX', degree: 'BS/MS', posted: '2026-10-28' }, {});
  assert.ok(ft.hardBlock && ft.total <= C.BLOCKED_CAP);
  assert.equal(C.score({ company: 'B', role: 'Data Engineer', sponsor: 'no', location: 'Dallas, TX' }, {}, { preferences: { needsSponsorship: false } }).hardBlock, false); // you need no sponsorship
});

test('action labels', () => {
  const st = { topScore: 75, minScore: 55 };
  assert.equal(C.action({ total: 80, missing: [], sponsor: 'unknown' }, st)[0], 'now');
  assert.equal(C.action({ total: 80, missing: ['A', 'B'], sponsor: 'unknown' }, st)[0], 'tailor');
  assert.equal(C.action({ total: 60, missing: [], sponsor: 'yes' }, st)[0], 'tailor');
  assert.equal(C.action({ total: 90, missing: [], sponsor: 'no' }, st)[0], 'low');
  assert.equal(C.action({ total: 40, missing: [], sponsor: 'yes' }, st)[0], 'low');
});

test('merge3 keeps both sides of non-overlapping edits', () => {
  const base = { apps: [{ id: 'a', s: 1 }, { id: 'b', s: 1 }, { id: 'c', s: 1 }], dismissed: ['x'], settings: { dailyGoal: 3, weeklyGoal: 10 }, rev: 4 };
  const mine = { apps: [{ id: 'a', s: 2 }, { id: 'b', s: 1 }, { id: 'd', s: 1 }], dismissed: ['x', 'y'], settings: { dailyGoal: 5, weeklyGoal: 10 } };
  const theirs = { apps: [{ id: 'a', s: 1 }, { id: 'b', s: 9 }, { id: 'c', s: 1 }, { id: 'e', s: 1 }], dismissed: ['x', 'z'], settings: { dailyGoal: 3, weeklyGoal: 12 }, rev: 5 };
  const { merged, conflicts } = C.merge3(base, mine, theirs);
  const byId = Object.fromEntries(merged.apps.map((a) => [a.id, a.s]));
  assert.deepEqual(byId, { a: 2, b: 9, d: 1, e: 1 }); // c deleted by me, e added by them, d added by me
  assert.deepEqual(merged.dismissed.sort(), ['x', 'y', 'z']);
  assert.deepEqual(merged.settings, { dailyGoal: 5, weeklyGoal: 12 });
  assert.equal(merged.rev, 5);
  assert.equal(conflicts, 0);
});

test('merge3 resolves a double edit in my favour and counts it', () => {
  const base = { apps: [{ id: 'a', notes: '' }] };
  const { merged, conflicts } = C.merge3(base, { apps: [{ id: 'a', notes: 'mine' }] }, { apps: [{ id: 'a', notes: 'theirs' }] });
  assert.equal(merged.apps[0].notes, 'mine');
  assert.equal(conflicts, 1);
});

test('merge3 with no base treats everything as new', () => {
  const { merged } = C.merge3(null, { apps: [{ id: 'a' }] }, { apps: [{ id: 'b' }] });
  assert.deepEqual(merged.apps.map((a) => a.id).sort(), ['a', 'b']);
});

test('daysBetween handles DST and bad input', () => {
  assert.equal(C.daysBetween('2026-11-01', '2026-11-02'), 1);
  assert.equal(C.daysBetween('2026-03-07', '2026-03-09'), 2);
  assert.equal(C.daysBetween('', '2026-03-09'), null);
});

/* ---------- fit and keyword score ---------- */
const PROFILE = {
  preferences: { degreePursuing: 'Master', degreesHeld: ['Bachelor'], graduation: '2028-05', yearsExperience: 0.25, needsSponsorship: true, regions: ['United States'] },
  skills: [{ label: 'Languages', value: 'Python, SQL (T-SQL), C/C++, C#' }, { label: 'Data', value: 'pandas, Tableau' }],
  experience: [{ id: 'dw', tech: 'JavaScript, .NET, Microsoft SQL Server' }],
  notYet: ['Power BI', 'A/B testing'],
};
const SETTINGS = { targets: ['DA', 'DS'], places: ['TX', 'Remote'], mySkills: [] };

test('fit: skills match through aliases and implications, never through "do not claim"', () => {
  const a = { requiredSkills: ['SQL', 'Python', 'Power BI'], preferredSkills: ['JS', 'PostgreSQL'], audience: { degreeLevels: ['Bachelor', 'Master'] }, sponsorship: { status: 'cpt_opt_ok' }, location: { workMode: 'onsite', places: ['Austin, TX'] } };
  const r = C.fit(PROFILE, a, { settings: SETTINGS, role: 'Data Analyst Intern' });
  assert.deepEqual(r.skills.reqHit, ['SQL', 'Python']);
  assert.deepEqual(r.skills.reqMiss, ['Power BI']);
  assert.deepEqual(r.skills.optHit, ['JS']);
  assert.deepEqual(r.flagged, ['Power BI']);
  assert.equal(r.track, 'DA');
  assert.equal(r.parts.find((p) => p.k === 'location').v, 1);
  assert.ok(r.total > 70 && r.total <= 100, r.total);
});

test('fit: a posting that names its tools outside a requirements list is still measured, on tools and catalog skills only', () => {
  const kw = [{ term: 'SQL', kind: 'skill', importance: 3 }, { term: 'Python', kind: 'tool', importance: 2 }, { term: 'Terraform', kind: 'tool', importance: 2 }, { term: 'Data security', kind: 'skill', importance: 3 }, { term: 'Big data', kind: 'domain', importance: 3 }];
  const base = { requiredSkills: [], preferredSkills: [], audience: {}, sponsorship: { status: 'not_stated' }, location: { workMode: 'onsite', places: ['Austin, TX'] } };
  const r = C.fit(PROFILE, { ...base, keywords: kw }, { settings: SETTINGS, role: 'Data Analyst Intern' });
  assert.deepEqual([r.skills.reqHit, r.skills.reqMiss, typeof r.total], [['SQL', 'Python'], ['Terraform'], 'number']);
  assert.equal(C.fit(PROFILE, base, { settings: SETTINGS, role: 'Data Analyst Intern' }).total, null, 'nothing named: no measured match');
});
test('fit: citizenship and PhD-only postings are capped and explained', () => {
  const r = C.fit(PROFILE, { audience: { degreeLevels: ['PhD'] }, sponsorship: { status: 'citizens_only' } }, { settings: SETTINGS, role: 'Data Scientist Intern' });
  assert.ok(r.total <= 35);
  assert.ok(r.blockers.some((b) => /citizenship/.test(b)) && r.blockers.some((b) => /PhD/.test(b)));
});

test('fit: graduation window outside your date is a blocker', () => {
  const r = C.fit(PROFILE, { audience: { degreeLevels: ['Master'], gradFrom: '2026-12', gradTo: '2027-06' } }, { settings: SETTINGS, role: 'Data Analyst Intern' });
  assert.ok(r.blockers.some((b) => /Graduation date/.test(b)));
  assert.ok(r.parts.find((p) => p.k === 'education').v < 0.5);
});

test('keywordScore: weighted coverage with word boundaries', () => {
  const kws = [{ term: 'SQL', importance: 3 }, { term: 'Java', importance: 1 }, { term: 'Machine Learning', importance: 2 }, { term: 'C++', importance: 1 }];
  const r = C.keywordScore('Wrote T-SQL queries in JavaScript; trained ML models in C/C++.', kws);
  assert.deepEqual(r.hit.map((k) => k.term), ['SQL', 'Machine Learning', 'C++']); // "C/C++" counts as C++; "JavaScript" is not Java
  assert.deepEqual(r.miss.map((k) => k.term), ['Java']);
  assert.equal(r.score, Math.round(6 / 7 * 100));
});

test('factCheck flags numbers, unclaimable tools and inflated verbs that the cited facts do not support', () => {
  const S = C.skillSet({ skills: [{ value: 'Python, SQL (T-SQL)' }], notYet: ['Power BI'] }, {});
  assert.deepEqual(C.factCheck('Built SQL reports for 1,200 users across 3 teams', 'Built SQL reports used by 1200 users in 3 teams', S), []);
  assert.deepEqual(C.factCheck('Cut load time 40% with Python', 'Sped up loads with Python scripts', S), ['Number 40 not in the cited facts']);
  const r = C.factCheck('Led Power BI and Kafka dashboard work in 2025', 'Contributed to dashboard work', S);
  assert.ok(r.includes('Power BI is on your Do-not-claim list'));
  assert.ok(r.includes('Kafka is not in your Profile'));
  assert.ok(r.some((x) => x.includes('“Led”')));
  assert.deepEqual(C.factCheck('Led a 4-person team', 'Led a team of 4 students', S), []); // years and supported verbs are fine
  assert.deepEqual(C.factCheck('Used R&D data in Go', 'R&D data', S), []);                 // one- and two-letter names are skipped
});

test('save failures: what is retried and what needs you', () => {
  assert.equal(C.saveFailure(0), 'offline');
  assert.equal(C.saveFailure(undefined), 'offline');
  assert.equal(C.saveFailure(409), 'conflict');
  assert.equal(C.saveFailure(400), 'rejected');
  assert.equal(C.saveFailure(413), 'rejected');
  assert.equal(C.saveFailure(503), 'corrupt');
  assert.equal(C.saveFailure(500), 'server');
  assert.deepEqual([0, 1, 2, 3, 9].map(C.retryDelay), [5, 15, 60, 60, 60]);
});

test('budget: scoring 3,000 listings stays under 150 ms', () => {
  const roles = ['Data Analyst Intern', 'Software Engineer Intern', 'Data Engineer Intern', 'Data Science Intern', 'BI Engineer Intern'];
  const many = Array.from({ length: 3000 }, (_, i) => L({ company: 'Co ' + i, role: roles[i % 5], h1b: i % 7 ? i : null, skillsFound: ['Python', 'SQL', 'Tableau', 'Spark'].slice(0, 1 + (i % 4)), posted: '2026-10-' + String(10 + (i % 18)).padStart(2, '0') }));
  /* A full Profile, its skills worked out once, as the page does; reading it again for every job took ten times longer. */
  const P = { preferences: { degreePursuing: 'Master' }, skills: [{ value: 'Python, SQL, Java, C++, C#, pandas, NumPy, PyTorch, Tableau, Git, Docker' }], projects: Array.from({ length: 8 }, (_, k) => ({ tech: 'Python, pandas', points: Array.from({ length: 10 }, (_, i) => ({ text: `Trained a model in PyTorch on data prepared with pandas ${k}.${i}` })) })) };
  const S = C.skillSet(P, {}); C.score(many[0], {}, P, 0.5, S); // warm up
  let best = Infinity;
  for (let k = 0; k < 3; k++) { const t = process.hrtime.bigint(); for (const l of many) C.score(l, {}, P, 0.5, S); best = Math.min(best, Number(process.hrtime.bigint() - t) / 1e6); }
  assert.ok(best < 150, `scoring 3,000 listings took ${best.toFixed(0)} ms`);
  for (const l of many.slice(0, 40)) assert.equal(C.score(l, {}, P, 0.5, S).total, C.score(l, {}, P, 0.5).total); // faster, not different
});

test('a one-of requirement counts once and is met by any option', () => {
  const P = { skills: [{ value: 'Python, Java, SQL' }], experience: [{ id: 'w', tech: 'Python, Java, SQL', points: [] }] }, ctx = { settings: {}, role: 'Software Engineer Intern' };
  const r = C.fit(P, { requiredSkills: ['Java | Python | C++ | Go', 'Rust'], preferredSkills: ['Ruby | Perl'] }, ctx);
  const sk = r.parts.find((p) => p.k === 'skills');
  assert.equal(sk.note, '1 of 2 required, 0 of 1 preferred');
  assert.deepEqual(r.skills.reqHit, ['Java / Python']);
  assert.deepEqual(r.skills.optMiss, ['Ruby or Perl']);
  // A full-credit group is worth one required skill, not four (and one skill is thin evidence: (2 + 0.5·2) / (2 + 2))
  const one = C.fit(P, { requiredSkills: ['Java | Python | C++'] }, ctx).parts.find((p) => p.k === 'skills').v;
  assert.equal(one, 0.75);
  assert.equal(one, C.fit(P, { requiredSkills: ['Python'] }, ctx).parts.find((p) => p.k === 'skills').v);
});

test('without concrete skills, work habits are not scored as missing skills', () => {
  const P = { skills: [{ value: 'Python' }] };
  const a = { requiredSkills: [], preferredSkills: [], keywords: [{ term: 'Code review', importance: 3, kind: 'skill' }, { term: 'Agile', importance: 2, kind: 'skill' }] };
  const sk = C.fit(P, a, { settings: {} }).parts.find((p) => p.k === 'skills');
  assert.equal(sk.known, false);
  assert.equal(sk.note, 'The posting lists no concrete skills');
  const b = Object.assign({}, a, { keywords: [...a.keywords, { term: 'Python', importance: 2, kind: 'tool' }] });
  assert.equal(C.fit(P, b, { settings: {} }).parts.find((p) => p.k === 'skills').note, '1 of 1 required · 1 without an example · the posting names few skills, so this counts for less');
});

test('one-of options inside a label, and Git suggests version control', () => {
  const P = { skills: [{ value: 'Python, Git' }] };
  const r = C.fit(P, { requiredSkills: ['Scripting (Bash | Python | Perl)'], preferredSkills: ['Version control systems'] }, { settings: {} });
  assert.deepEqual(r.skills.reqHit, ['Python']);
  assert.deepEqual(r.skills.inferred.map((x) => x.term), ['Version control systems']);
});

test('"Database systems" in a posting matches "Databases" in the Profile', () => {
  const S = C.skillSet({ skills: [{ value: 'Databases' }] }, {});
  assert.equal(C.hasSkill('Database systems', S), 'direct');
});

/* ---------- evidence-weighted match, no-sponsorship cap, resume score ---------- */
test('skills shown at work count more than skills only listed', () => {
  const a = { requiredSkills: ['Python', 'SQL'], preferredSkills: [] };
  const listed = { skills: [{ value: 'Python, SQL' }] };
  const shown = Object.assign({}, listed, { experience: [{ id: 'w', tech: 'SQL', points: [{ id: 'w.1', text: 'Wrote Python scripts', confirm: false }] }] });
  const proj = Object.assign({}, listed, { projects: [{ id: 'p', tech: 'Python, SQL', points: [] }] });
  const v = (P) => C.fit(P, a, { settings: {} }).parts.find((p) => p.k === 'skills').v;
  // credit per required skill: work 1, project 0.9, listed 0.7; two required skills (weight 4) plus the prior (0.5 at weight 2)
  const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} vs ${y}`);
  close(v(shown), (4 + 1) / 6);
  close(v(proj), (3.6 + 1) / 6);
  close(v(listed), (2.8 + 1) / 6);
  assert.ok(v(shown) > v(proj) && v(proj) > v(listed));
  const S = C.skillSet(shown, {});
  assert.equal(C.skillDepth('python', S), 'work');
  assert.equal(C.fit(listed, a, { settings: {} }).skills.evidence[0].depth, 'listed');
  // an unconfirmed point is not evidence
  const unconf = Object.assign({}, listed, { experience: [{ id: 'w', points: [{ id: 'w.1', text: 'Wrote Python scripts', confirm: true }] }] });
  assert.equal(C.skillDepth('Python', C.skillSet(unconf, {})), 'listed');
});

test('an internship that will not sponsor later stays below Apply now; CPT/OPT turned away is low priority', () => {
  const s = C.score(L({ noSponsor: true, h1b: 99999 }), {}, '2026-10-28');
  assert.ok(s.total <= C.RISK_CAP);
  assert.notEqual(C.action(s, {})[0], 'now');
  const x = C.score(L({ noSponsor: true, optExcluded: true, h1b: 99999 }), {}, '2026-10-28');
  assert.ok(x.total <= C.BLOCKED_CAP);
  assert.equal(C.action(x, {})[0], 'low');
});

const RES = (bullets, extra) => Object.assign({ header: { name: 'A', contact: 'Houston, TX | a@b.c | linkedin.com/in/a' }, sections: [
  { id: 's1', kind: 'skills', title: 'Technical Skills', lines: [{ label: 'Languages', value: 'Python' }] },
  { id: 's2', kind: 'entries', key: 'experience', title: 'Professional Experience', entries: [{ id: 'e1', title: 'Acme', bullets }] }] }, extra || {});
test('resume score: match counts only skills you have, and every lost point has a fix', () => {
  const P = { skills: [{ value: 'Python, SQL' }], experience: [{ id: 'w', tech: 'Python, SQL', points: [] }] };
  const a = { requiredSkills: ['Python', 'SQL', 'Kafka'], preferredSkills: [], keywords: [] };
  const good = [{ id: 'b1', text: 'Built a Python ETL job that loads 2,000 records nightly into SQL Server for 3 teams' }, { id: 'b2', text: 'Reduced report runtime 40% by rewriting SQL queries with window functions and indexes' }];
  const r = C.resumeScore(RES(good), { analysis: a, skills: C.skillSet(P, {}), layout: { pages: 1, size: 10.5, tight: 1, fill: 0.9 } });
  assert.equal(r.parts.find((p) => p.k === 'match').v, 1);          // Kafka is not yours, so it is not counted against you
  assert.equal(r.total, 100);
  assert.deepEqual(r.fixes, []);
  const weak = [{ id: 'b1', text: 'Responsible for various reports.' }, { id: 'b2', text: 'Helped the team' }];
  const w = C.resumeScore(RES(weak), { analysis: a, skills: C.skillSet(P, {}), layout: { pages: 1, size: 10, tight: 0.8, fill: 0.99 }, flagged: ['b1'] });
  assert.ok(w.total < 50, String(w.total));
  assert.ok(w.fixes.some((f) => f.k === 'match' && /SQL/.test(f.text)));
  assert.ok(w.fixes.some((f) => f.k === 'truth' && f.ref.bullet === 'b1'));
  assert.ok(w.fixes.some((f) => f.k === 'format' && /dense/.test(f.text)));
  assert.ok(w.fixes.some((f) => f.k === 'clarity' && /vague/.test(f.text)));
  // without an analysis or a layout those parts are left out, not scored as zero
  const n = C.resumeScore(RES(good), {});
  assert.equal(n.parts.find((p) => p.k === 'match').v, null);
  assert.ok(n.total >= 90);
});

test('requirement map: each deciding requirement shows the bullet that proves it, or what to do', () => {
  const P = { skills: [{ value: 'Python, SQL, Tableau' }], experience: [{ id: 'w', tech: 'Python, SQL, Tableau', points: [] }] };
  const a = { requiredSkills: ['Python', 'SQL', 'Tableau', 'Kafka'], preferredSkills: ['Java | Python'], keywords: [] };
  const bullets = [{ id: 'b1', text: 'Built a Python ETL job that loads 2,000 records nightly' }, { id: 'b2', text: 'Rewrote SQL queries with window functions, cutting runtime 40%' }];
  const r = C.requirementMap(RES(bullets), { analysis: a, skills: C.skillSet(P, {}) });
  const by = Object.fromEntries(r.rows.map((x) => [x.term, x]));
  assert.equal(by.Python.status, 'proven'); assert.equal(by.Python.bullet, 'b1');
  assert.equal(by.SQL.bullet, 'b2');
  assert.equal(by.Tableau.status, 'add');      // in the Profile, not on the page
  assert.equal(by.Kafka.status, 'gap');        // not in the Profile: never suggested as a claim
  assert.equal(r.required, 4); assert.equal(r.provenRequired, 2);
  assert.equal(C.requirementMap(RES(bullets), {}), null);
});

test('enrollment requirements are answered from the Profile', () => {
  const P = { preferences: { degreePursuing: 'Master', graduation: '2028-05' }, skills: [{ value: 'Python' }] };
  const e = (enrollment, term) => C.fit(P, { requiredSkills: ['Python'], audience: { degreeLevels: ['Master'], enrollment }, timing: { term: term || 'Summer 2027' } }, { settings: {} }).eligibility.find((x) => x.key === 'enrollment');
  assert.equal(e("Currently pursuing a Master's degree").status, 'meets');
  assert.equal(e('Must be currently enrolled in a degree program').status, 'meets');
  assert.equal(e("Currently pursuing a Bachelor's degree").status, 'unknown');
  assert.equal(e('Must return to school after the internship').status, 'meets');      // graduates May 2028, after Summer 2027
  assert.equal(e('Must return to school after the internship', 'Summer 2028').status, 'fails');
});

test('listing skills can come from the Profile: direct and implied, never the Do not claim list', () => {
  const P = { skills: [{ value: 'Python, PyTorch, Tableau, Microsoft SQL Server' }], notYet: ['Spark'], experience: [{ id: 'w', tech: 'C#' }] };
  const ps = C.profileCatalogSkills(P, { mySkills: ['Spark', 'Rust'] });
  for (const k of ['Python', 'PyTorch', 'Deep learning', 'Tableau', 'Data visualization', 'SQL', 'Databases', 'C#']) assert.ok(ps.includes(k), k);
  assert.ok(!ps.includes('Spark') && !ps.includes('Rust')); // the ticked list in settings is not read
  assert.equal(C.profileCatalogSkills({}, {}), null);
});

test('open applications per company ignore closed ones and legal suffixes', () => {
  const load = C.companyLoad([{ company: 'Acme, Inc.', status: 'applied' }, { company: 'ACME', status: 'saved' }, { company: 'Acme', status: 'rejected' }, { company: 'Beta', status: 'interview' }]);
  assert.equal(load('Acme Corporation'), 2);
  assert.equal(load('beta'), 1);
  assert.equal(load('Gamma'), 0);
});

test('scoring v2: listing labels are relative to today (top / bottom share), Fit bands stay absolute', () => {
  const totals = Array.from({ length: 20 }, (_, i) => 50 + i); // 50..69
  const cut = C.cutoffs(totals, { topShare: 15, lowShare: 25 });
  assert.deepEqual(cut, { top: 67, low: 55 });
  assert.equal(C.action({ total: 68, matched: ['Python', 'SQL'], missing: [] }, {}, cut)[0], 'now');
  assert.equal(C.action({ total: 68, matched: ['Python'], missing: [] }, {}, cut)[0], 'tailor'); // one skill is not enough evidence
  assert.equal(C.action({ total: 68, matched: [], missing: [] }, {}, cut)[0], 'tailor'); // skills unknown: never "Apply now" on freshness alone
  assert.equal(C.action({ total: 60, missing: [] }, {}, cut)[0], 'tailor');
  assert.equal(C.action({ total: 54, missing: [] }, {}, cut)[0], 'low');
  assert.equal(C.action({ total: 68, missing: [], hardBlock: true }, {}, cut)[0], 'low');
  assert.equal(C.cutoffs([60, 61, 62], {}), null); // too few listings: absolute bands
});

test('automatic analysis is off by default (it spends API money)', () => {
  assert.equal(C.DEFAULTS.autoAnalyze, false);
  assert.equal(C.DEFAULTS.autoAnalyzePerDay, 5);
});


/* ---------- Dec 2026 audit fixes ---------- */
test('coursework and class-based languages count as evidence for CS fundamentals', () => {
  const P = { skills: [{ value: 'Java, Python' }], education: [{ id: 'u', degree: 'MS Computer Science', coursework: 'Probabilistic Algorithms and Data Structures; Machine Learning', points: [] }] };
  const S = C.skillSet(P, {});
  assert.equal(C.hasSkill('Data structures', S), 'direct');
  assert.equal(C.hasSkill('Algorithms', S), 'direct');
  assert.equal(C.skillDepth('Machine learning', S), 'course');
  assert.equal(C.hasSkill('Object-oriented programming', S), 'implied');      // Java
  assert.equal(C.hasSkill('Operating systems', S), null);                     // never invented
  const f = C.fit(P, { requiredSkills: ['Data structures', 'Algorithms', 'Object-oriented programming'] }, { settings: {}, role: 'Software Engineer Intern' });
  assert.deepEqual(f.skills.reqMiss, []);
});

test('few listed skills pull the skills value toward the middle; many barely move it', () => {
  const P = { skills: [{ value: 'Python' }], experience: [{ id: 'w', tech: 'Python', points: [] }] };
  const one = C.fit(P, { requiredSkills: ['Python'] }, { settings: {} }).parts.find((p) => p.k === 'skills').v;
  const many = C.fit({ skills: [{ value: 'A1, A2, A3, A4, A5, A6, A7, A8, A9, A10' }], experience: [{ id: 'w', tech: 'A1, A2, A3, A4, A5, A6, A7, A8, A9, A10', points: [] }] },
    { requiredSkills: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10'] }, { settings: {} }).parts.find((p) => p.k === 'skills').v;
  assert.equal(one, 0.75);
  assert.ok(many > 0.95, String(many));
});

test('jobs outside the U.S.: CPT/OPT do not apply; a right to work there comes only from Profile', () => {
  assert.equal(C.countryOf('London, UK'), 'United Kingdom');
  assert.equal(C.countryOf('Markham, ON'), 'Canada');
  assert.equal(C.countryOf('Paris, TX'), 'United States');
  assert.equal(C.countryOf('Dublin, OH'), 'United States');
  assert.equal(C.countryOf('Remote in USA'), 'United States');
  assert.deepEqual(C.foreignOnly(['London, UK', 'Austin, TX']), null);       // a U.S. option exists
  const P = { skills: [{ value: 'Python, SQL' }], preferences: { degreePursuing: 'Master', cptOpt: true, needsSponsorship: true } };
  const a = { requiredSkills: ['Python', 'SQL'], audience: { degreeLevels: ['Master'] }, location: { workMode: 'onsite', places: ['Darlington, UK'] } };
  const uk = C.fit(P, a, { settings: {}, role: 'Data Analyst Intern' });
  assert.equal(uk.verdict, 'check');
  assert.ok(uk.total <= 70);
  const e = uk.eligibility.find((x) => x.key === 'workpermit');
  assert.equal(e.status, 'risk'); assert.match(e.detail, /CPT\/OPT cover U\.S\. jobs only/);
  assert.ok(!uk.eligibility.some((x) => x.key === 'cptopt'));                // the U.S. questions are not asked
  const tw = C.fit(Object.assign({}, P, { preferences: Object.assign({}, P.preferences, { workCountries: 'Taiwan' }) }),
    Object.assign({}, a, { location: { workMode: 'onsite', places: ['Hsinchu, Taiwan'] } }), { settings: {}, role: 'Data Analyst Intern' });
  assert.equal(tw.eligibility.find((x) => x.key === 'workpermit').status, 'meets');
});

test('Technical Skills items must be backed by something in Profile', () => {
  const P = { skills: [{ value: 'Python, PyTorch, SQL Server' }], projects: [{ id: 'p', tech: 'TextCNN', points: [{ id: 'p.1', text: 'Took part in code reviews and evaluated models' }] }] };
  assert.deepEqual(C.unsupportedSkills('Python, SQL (joins, window functions), code review, model evaluation, deep learning, CNNs', P, {}), ['joins', 'window functions']);
  assert.deepEqual(C.unsupportedSkills('Kubernetes, debugging', P, {}), ['Kubernetes', 'debugging']);
  assert.deepEqual(C.unsupportedSkills('Object-oriented programming', { skills: [{ value: 'Java' }] }, {}), []);
});

test('a category word is backed when the cited facts name a tool of that kind', () => {
  const S = C.skillSet({ skills: [{ value: 'PyTorch, TextCNN, Python' }] }, {});
  assert.deepEqual(C.factCheck('Trained a deep learning text classifier', 'Trained a PyTorch TextCNN on Doc2Vec embeddings', S), []);
  assert.match(C.factCheck('Built Kubernetes services', 'Trained a PyTorch TextCNN', S).join(' '), /Kubernetes/);
});

test('a resume that states something Profile does not back is never scored Strong', () => {
  const m = { sections: [{ kind: 'entries', key: 'experience', entries: [{ id: 'e', title: 'Acme', bullets: [
    { id: 'b1', text: 'Built 12 ETL pipelines in Python that cut report time by 40 percent' }, { id: 'b2', text: 'Designed a SQL data model for 3 teams across 2 offices' }] }] }] };
  const ok = C.resumeScore(m, {}), bad = C.resumeScore(m, { flagged: ['b1'] }), sk = C.resumeScore(m, { unbackedSkills: 1 });
  assert.ok(bad.total <= 84 && sk.total <= 84, `${bad.total} ${sk.total}`);
  assert.equal(bad.unbacked, 1);
  assert.equal(ok.unbacked, 0);
});

test('listing priority: a job abroad needs a work permit unless Profile lists that country', () => {
  const l = { company: 'Acme', role: 'Data Analyst Intern', source: 'simplify', locations: ['London, UK'], posted: '2026-12-09', skillsFound: ['Python', 'SQL'], friendly: true };
  const us = C.score(Object.assign({}, l, { locations: ['Austin, TX'] }), {}, '2026-12-10');
  const uk = C.score(l, {}, '2026-12-10');
  assert.ok(uk.permit && uk.flags.includes('Needs a United Kingdom work permit'), JSON.stringify(uk.flags));
  assert.ok(!uk.flags.includes('CPT/OPT friendly'));                 // U.S. work-authorization wording does not apply abroad
  assert.ok(uk.total <= 70 && uk.total < us.total, `${uk.total} vs ${us.total}`);
  const ok = C.score(l, { workCountries: 'Taiwan, United Kingdom' }, '2026-12-10');
  assert.equal(ok.permit, false); assert.ok(!ok.flags.some((f) => /permit/.test(f)));
  assert.equal(C.score(Object.assign({}, l, { locations: ['London, UK', 'New York, NY'] }), {}, '2026-12-10').permit, false); // a U.S. option
});

test('a letter may repeat a number the posting states with the same word; other numbers still need the Profile', () => {
  const S = C.skillSet({ skills: [{ value: 'Python' }] }, {}), posting = 'This 12-week internship starts in June.';
  assert.deepEqual(C.factCheck('I would contribute to your 12-week research plan', 'Rice MCS student', S, posting), []);
  assert.match(C.factCheck('I built 12 dashboards', 'Rice MCS student', S, posting).join(' '), /12/);
  assert.match(C.factCheck('I would contribute to your 12-week research plan', 'Rice MCS student', S).join(' '), /12/); // resumes: no posting
});

test('employer checks: one key per employer, a cap-exempt hint from school names, and your answer wins', () => {
  assert.equal(C.employerKey('Amazon.com Inc'), C.employerKey('Amazon'));
  assert.equal(C.employerKey('The Boeing Company'), 'boeing');
  for (const n of ['Rice University', 'Georgia Institute of Technology', 'Baylor College of Medicine', 'Technische Universität München']) assert.equal(C.capExemptGuess(n), 'school', n);
  for (const n of ['Google', 'College Board', 'University of Phoenix', '']) assert.equal(C.capExemptGuess(n), '', n);
  const s = { employers: { amazon: { everify: 'yes', everifyAt: '2026-12-11' }, riceuniversity: { cap: 'subject' } } };
  assert.deepEqual(C.employerFacts(s, 'Amazon.com Inc'), { key: 'amazon', everify: 'yes', everifyAt: '2026-12-11', cap: '', capSource: '', legal: '', sp: null });
  assert.equal(C.employerFacts({}, 'Rice University').cap, 'likely');
  assert.equal(C.employerFacts({}, 'Rice University').capSource, 'name');
  assert.equal(C.employerFacts(s, 'Rice University').cap, 'subject');
  assert.equal(C.employerFacts(s, 'Rice University').capSource, 'you');
  assert.equal(C.employerFacts(undefined, 'Acme').everify, '');
});

test('employer checks merge per field: an E-Verify answer on one side and a cap answer on the other both survive', () => {
  const base = { settings: { employers: {} } };
  const mine = { settings: { employers: { acme: { everify: 'yes', everifyAt: '2026-12-11' } } } };
  const latest = { settings: { employers: { rice: { cap: 'exempt' } } } };
  const r = C.merge3(base, mine, latest);
  assert.equal(r.merged.settings.employers.acme.everify, 'yes');
  assert.equal(r.merged.settings.employers.rice.cap, 'exempt');
  assert.equal(r.conflicts, 0);
});

test('wage level summary names the usual level and its lottery weight', () => {
  assert.equal(C.wageLevelSummary(null), null);
  assert.equal(C.wageLevelSummary([0, 0, 0, 0]), null);
  const w = C.wageLevelSummary([5, 30, 10, 2]);
  assert.equal(w.top, 2); assert.equal(w.n, 47); assert.equal(w.share, 64);
  assert.match(w.text, /Level II/); assert.match(w.text, /2 lottery entries/);
  assert.match(C.wageLevelSummary([3, 0, 0, 0]).text, /1 lottery entry\)/);
});

test('a legal name and its records come back with the employer facts', () => {
  const s = { employers: { lucidmotors: { legal: 'Lucid USA, Inc.', sp: { h1b: 126 } } } };
  const f = C.employerFacts(s, 'Lucid Motors');
  assert.equal(f.legal, 'Lucid USA, Inc.'); assert.equal(f.sp.h1b, 126);
});

test('path after the internship: posting wording, E-Verify, records and the cap decide it', () => {
  const lv = (l, f) => C.pathOf(l, f).level;
  assert.equal(lv({ sponsor: 'no', hardBlock: true }), 'blocked');
  assert.equal(lv({ sponsor: 'no' }), 'unlikely');
  assert.equal(lv({ h1b: 126 }, { everify: 'no' }), 'unlikely');
  assert.equal(lv({ h1b: 126 }, { everify: 'yes' }), 'strong');
  assert.equal(lv({ lca: 12, sponsor: 'yes' }), 'strong');
  assert.equal(lv({}, { cap: 'likely' }), 'strong');
  assert.equal(lv({ h1b: 126 }), 'possible');
  assert.match(C.pathOf({ h1b: 126 }).reasons.join(' '), /Check E-Verify/);
  assert.equal(lv({ h1b: 3 }), 'possible');
  assert.equal(lv({}), 'unknown');
  assert.equal(C.pathOf(null), null);
});

test('work authorization plan: CPT limit, OPT and STEM OPT windows, H-1B seasons, reminders', () => {
  const p = C.workAuthPlan({ status: 'F-1', programEnd: '2028-05-15', stem: true, cpt: [{ start: '2027-05-20', end: '2027-08-15', full: true }] }, '2026-12-11');
  const by = (k) => p.items.find((i) => i.key === k);
  assert.deepEqual([by('opt-window').from, by('opt-window').to], ['2028-02-15', '2028-07-14']);
  assert.equal(by('opt').est, true);
  assert.equal(by('stem').to, '2031-05-15');
  assert.deepEqual(p.chances, [2028, 2029, 2030, 2031]);
  assert.equal(p.alerts.length, 0);
  assert.equal(p.cptFullMonths, 2.8); // 88 days, rounded down: never overstate time left
  // a full year of full-time CPT ends OPT eligibility; nine months warns
  assert.equal(C.workAuthPlan({ cpt: [{ start: '2026-01-01', end: '2026-12-31', full: true }] }, '2026-12-11').alerts[0][0], 'bad');
  assert.equal(C.workAuthPlan({ cpt: [{ start: '2026-01-01', end: '2026-10-15', full: true }] }, '2026-12-11').alerts[0][0], 'warn');
  assert.equal(C.workAuthPlan({ cpt: [{ start: '2026-01-01', end: '2026-12-31', full: false }] }, '2026-12-11').alerts.length, 0);
  // inside the OPT window and in March: both are reminders
  const m = C.workAuthPlan({ programEnd: '2028-05-15' }, '2028-03-10');
  assert.ok(m.alerts.some((a) => /Apply for OPT: open now/.test(a[1])));
  assert.equal(m.items.find((i) => i.key === 'h1b').state, 'now');
  // an entered OPT start replaces the estimate; without STEM there is no extension
  const o = C.workAuthPlan({ programEnd: '2028-05-15', optStart: '2028-06-01' }, '2026-12-11');
  assert.equal(o.items.find((i) => i.key === 'opt').to, '2029-05-31');
  assert.ok(!o.items.some((i) => i.key === 'stem'));
  assert.deepEqual(C.workAuthPlan({ status: 'Other', programEnd: '2028-05-15' }, '2026-12-11').items, []);
});

test('a job that needs a foreign work permit is never Apply now, even in relative mode', () => {
  const l = { total: 70, permit: true, matched: ['Python', 'SQL', 'Java'], missing: [], sponsor: 'unknown' };
  assert.deepEqual(C.action(l, {}, { top: 60, low: 40 }), ['low', 'Needs a work permit']);
  assert.equal(C.action(Object.assign({}, l, { permit: false }), {}, { top: 60, low: 40 })[0], 'now');
});

test('skill share is pulled toward the middle when a listing names few skills', () => {
  const base = { company: 'X', role: 'Data Science Intern', posted: '2026-12-01', location: 'Remote' };
  const st = { mySkills: ['Python', 'SQL', 'Java', 'Spark', 'AWS', 'Docker', 'Tableau', 'Git', 'R'] };
  const sk = (skillsFound) => C.score(Object.assign({ skillsFound }, base), st).parts.find((p) => p.k === 'skills').v;
  const one = sk(['Python']), many = sk(['Python', 'SQL', 'Java', 'Spark', 'AWS', 'Docker', 'Tableau', 'Git', 'Go']);
  assert.ok(one < 0.65);
  assert.ok(many > one, '8 of 9 outranks 1 of 1');
});

test('calibration: median gap from 8+ unblocked pairs, capped at 15, with an error measured on jobs left out', () => {
  assert.equal(C.calibration([{ est: 70, fit: 60 }]), null);
  const P = [58, 59, 60, 59, 60, 61, 57, 40].map((fit) => ({ est: 70, fit }));
  const c = C.calibration(P);
  assert.deepEqual([c.n, c.off], [8, -11]); // the median gap; one odd job does not move it
  assert.ok(c.err >= 1 && c.err <= 3, `8 of 10 stay within ${c.err}, the odd one does not set it`);
  assert.equal(C.calibration(P.concat([{ est: 70, fit: 0, blocked: true }])).n, 8);
  assert.equal(C.calibration(P.map((p) => ({ est: 95, fit: p.fit }))).off, -15);
});

test('follow-up message: one proof from a confirmed bullet, job ID, short LinkedIn note', () => {
  const profile = { experience: [{ org: 'Data Systems Co., Ltd. (Digiwin)', points: [{ text: 'Claimed X in Spark.', confirm: true }, { text: 'Wrote SQL Server queries for three client forms.' }] }], projects: [] };
  const proof = C.proofPoint(profile, ['Spark', 'SQL']);
  assert.equal(proof, 'At Digiwin, I wrote SQL Server queries for three client forms.'); // the unconfirmed Spark point is never used
  assert.equal(C.proofOf(profile, ['Spark', 'SQL']).sentence, 'The posting asks for SQL. I have experience with it from my time at Digiwin, where I wrote SQL Server queries for three client forms.', 'names only what the example shows');
  const m = C.followUpMessage([{ company: 'GEICO', role: 'Data Intern', appliedOn: '2026-11-02', url: 'https://x.myworkdayjobs.com/job/a_R0067024' }, { company: 'GEICO', role: 'AI Intern', appliedOn: '2026-11-05' }], { name: 'Joshua Chang', email: 'j@rice.edu' }, { name: 'Priya Shah' }, proof);
  assert.match(m.subject, /R0067024/);
  assert.match(m.body, /^Dear Priya Shah,/);
  assert.match(m.body, /Data Intern and AI Intern roles at GEICO on November 2, and I remain very interested\.\n\nAt Digiwin/); assert.match(m.body, /whether the team is still reviewing applications for these roles\?/);
  assert.ok(m.words < 90);
  assert.ok(m.note.length <= C.NOTE_MAX && /Joshua$/.test(m.note), 'fits a free LinkedIn note and ends with a whole sentence');
  assert.equal(C.followUpMessage([{ company: 'A', role: 'R' }], null, null, '').body.split('\n')[0], 'Dear Hiring Team,');
});

test('parsePay reads the pay formats postings use, per hour', () => {
  const p = (t) => { const r = C.parsePay(t); return r && [r.hourlyLo, r.hourlyHi, r.unit, r.currency]; };
  assert.deepEqual(p('$32 - $55 Hourly (San Jose, California)'), [32, 55, 'hour', 'USD']);
  assert.deepEqual(p('$45/hour - $49/hour'), [45, 49, 'hour', 'USD']);
  assert.deepEqual(p('Intern wages range from $27/hour to $50/hour'), [27, 50, 'hour', 'USD']);
  assert.deepEqual(p('$6,500 to $9,500 per month'), [37.5, 54.81, 'month', 'USD']);
  assert.deepEqual(p('$54,600.00 - $104,600.00 (broad pay range for the job code), plus competitive hourly pay'), [26.25, 50.29, 'year', 'USD']);
  assert.deepEqual(p('East Palo Alto, CA: 115,685.00 USD annually; Seattle, WA: 100,640.00 USD annually'), [48.38, 55.62, 'year', 'USD']);
  assert.deepEqual(p('29 CAD – 69 CAD per hour'), [29, 69, 'hour', 'CAD']);
  assert.equal(C.parsePay('Competitive compensation'), null);
  assert.equal(C.parsePay('Summer 2027, 401(k) match and a 20% bonus'), null);
  assert.deepEqual(C.parsePay("$29 to $49 per hour for master's and Ph.D positions").groups[0].tier, ['Master', 'PhD']);
});

test('pay periods: bi-weekly, semi-monthly and daily convert at their own rate, never as weekly or monthly', () => {
  const h = (t) => { const r = C.parsePay(t); return [r.hourlyLo, r.hourlyHi, r.unit]; };
  assert.deepEqual(h('$4153.85-$4615.38 biweekly; pay zone varies by work location'), [51.92, 57.69, 'biweek']);
  assert.deepEqual(h('$3,200 every two weeks'), [40, 40, 'biweek']);
  assert.deepEqual(h('$2,500 semi-monthly'), [28.85, 28.85, 'semimonth']);
  assert.deepEqual(h('$300 per day'), [37.5, 37.5, 'day']);
  assert.deepEqual(h('$62.00/hour, paid biweekly'), [62, 62, 'hour']);
});

test('payLabel: one hourly figure for any period, currency kept, job-code ranges flagged', () => {
  assert.equal(C.payLabel('$6,500 to $9,500 per month').short, '$37.50–$54.81/hr');
  assert.equal(C.payLabel('$45/hour - $49/hour').short, '$45–$49/hr');
  assert.equal(C.payLabel('29 CAD – 69 CAD per hour').short, 'CA$29–CA$69/hr');
  assert.ok(C.payLabel('The range for this role is $266,000.00 - $442,000.00.').jobCode);
  assert.ok(!C.payLabel('$90,000 to $120,000 annual base pay').jobCode);
  assert.equal(C.payLabel('Competitive compensation'), null);
});

test('payRangeOf: when the posting names a period the analysis got wrong, the posting wins', () => {
  const r = C.payRangeOf({ pay: '$4153.85-$4615.38 biweekly', payRange: { min: 4153.85, max: 4615.38, unit: 'month', currency: 'USD', tier: '' } });
  assert.deepEqual([r.hourlyLo, r.hourlyHi, r.from], [51.92, 57.69, 'text']);
});

test('payAdvice answers per hour whatever the posting\'s period', () => {
  const a = C.payAdvice({ posting: C.parsePay('$6,500 to $9,500 per month'), background: {} });
  assert.equal(a.askText, '$37.50–$54.81/hr');
  assert.equal(a.unit, 'hour'); assert.equal(a.postedUnit, 'month');
  assert.match(a.answers[1].v, /per hour/);
});

test('payRangeOf prefers the analysis numbers and falls back to the text', () => {
  assert.deepEqual([C.payRangeOf({ pay: 'x', payRange: { min: 6500, max: 9500, unit: 'month', currency: 'USD', tier: '' } }).hourlyHi], [54.81]);
  assert.equal(C.payRangeOf({ pay: '$40 per hour', payRange: { min: null, max: null, unit: '', currency: '', tier: '' } }).hourlyLo, 40);
  assert.equal(C.payRangeOf({ pay: '' }), null);
});

test('payAdvice: only the posting\'s own pay; no estimate when the posting states none', () => {
  const a = C.payAdvice({ posting: C.parsePay('$40–$50 per hour'), background: { degree: 'Master' } });
  assert.equal(a.basis, 'posting');
  assert.equal(a.askText, '$40–$50/hr');
  assert.match(a.answers[a.answers.length - 1].v, /within the posted range of \$40–\$50/i);
  const tier = C.payAdvice({ posting: C.parsePay("$29 to $49 per hour for master's and Ph.D positions"), background: { degree: 'Master' } });
  assert.equal(tier.tier, 'Master');
  const one = C.payAdvice({ posting: C.parsePay('$40 per hour'), background: {} });
  assert.ok(one.single); assert.equal(one.askText, '$40/hr');
  const none = C.payAdvice({ posting: null, background: { degree: 'Master' } });
  assert.equal(none.basis, 'none'); assert.equal(none.askText, '');
  assert.match(none.answers[0].v, /Flexible/);
  assert.equal(C.minHourlyOf('Flexible, no minimum'), 0);
});

test('one skill list: the Profile decides, an older ticked list counts only while the Profile has none', () => {
  const S = C.skillSet({ skills: [{ value: 'Python, SQL' }] }, { mySkills: ['Python', 'MATLAB'] });
  assert.ok(C.hasSkill('Python', S)); assert.ok(!C.hasSkill('MATLAB', S), 'ticked long ago, not on the Profile');
  assert.ok(C.hasSkill('MATLAB', C.skillSet({ skills: [] }, { mySkills: ['MATLAB'] })), 'before the Profile has skills');
});

test('the first message to a contact is short, asks for a talk and never for a job', () => {
  const me = { name: 'Joshua Chang', school: 'Rice University', degree: 'Master’s' };
  const m = C.introMessage({ company: 'Applied Materials', role: 'AI/Machine Learning Engineering Intern' }, me, { name: 'Priya Shah' });
  assert.match(m, /^Hi Priya, I'm Joshua, a (Master's )?student at Rice University\. I'm applying for the AI\/Machine Learning Engineering Intern role at Applied Materials\./);
  assert.ok(!/referr|hire me|refer me/i.test(m)); assert.ok(m.length <= C.NOTE_MAX);
  const long = C.introMessage({ company: 'The Port Authority of New York and New Jersey', role: 'Summer Intern - Data Analytics, Business Intelligence and Applied Machine Learning for Transportation Systems' }, me, null);
  assert.ok(long.length <= C.NOTE_MAX && /Thank you!$/.test(long), 'a long title is left out, never cut in the middle');
  assert.match(C.introMessage({ company: 'Acme', role: 'Data Analyst' }, null, null), /a student\. I'm applying for the Data Analyst internship at Acme/);
  assert.match(C.introMessage({ company: 'Acme', role: '' }, me, null), /applying for an internship at Acme/);
});

/* ---- work-authorization questions on application forms (authq.js) ---- */
const AQ = require('../web/authq.js');
test('the page and the extension share one copy of the form-answer rules', () => {
  const read = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
  assert.equal(read('web/authq.js'), read('extension/authq.js'), 'copy web/authq.js to extension/authq.js');
});
test('form questions: each wording is read as the question it asks, or left alone', () => {
  for (const [q, want] of [['Are you legally authorized to work in the United States?','authorized'],['Will you now or in the future require sponsorship for employment visa status (e.g. H-1B)?','sponsor'],
['Are you a U.S. citizen or lawful permanent resident?','citizen'],['Are you authorized to work in the U.S. without restriction?','unrestricted'],['Are you authorized to work in the U.S. without sponsorship?','unrestricted'],['Are you legally authorized to work in the US without company sponsorship?','unrestricted'],
['Do you currently require visa sponsorship?','sponsorNow'],['If yes, please explain your sponsorship needs','explain'],['What is your current visa status?','status'],
['Are you a U.S. citizen, permanent resident, or otherwise authorized to work in the United States?','unclear'],['I am authorized to work in the U.S. and will not require sponsorship','unclear'],
['I do not require sponsorship now or in the future','unclear'],['Are you authorized to work in the US and will you require sponsorship?','unclear'],['Are you a citizen of Cuba, Iran, North Korea, Syria?',null],
['Are you a citizen or national of an embargoed country?',null],['How did you hear about us?',null],['Are you authorized to work in the country where this job is located?',null],['Will you work on CPT or OPT?','optcpt'],
['Do you have unrestricted work authorization in the United States?','unrestricted'],['Are you at least 18 years old?',null],['Do you require accommodation for the interview?',null],['Are you a U.S. person as defined by ITAR?','citizen'],
['Will you require immigration sponsorship to continue working in the United States after OPT?','sponsor'],['Can you work in the U.S. without the need for employer sponsorship now or in the future?','unrestricted'],['Do you need relocation assistance or sponsorship of professional dues?',null],
['Would you like to opt in to text messages?',null],['Do you opt-out of data sharing?',null],['Do you know any of us personally?',null],['Are you a permanent resident of Texas?',null],['Permanent resident address',null],['Are you able to work on site in Austin?',null],['Are you eligible to work in the United States?','authorized'],
['Have you ever been convicted of a crime?',null],['What is your citizenship status?','status'],['Do you need a visa to visit our office?',null],['Do you now, or will you in the future, require sponsorship to work in the US?','sponsor']]) assert.equal(AQ.classify(q), want, q);
});
test('form answers: an F-1 student, a citizen, and a Profile that says nothing', () => {
  const v = (p, w) => Object.fromEntries(Object.values(AQ.answers(p, w)).filter((a) => a.value).map((a) => [a.kind, a.value]));
  const f1 = v({ usCitizen: false, needsSponsorship: true, cptOpt: true }, { status: 'F-1', programEnd: '2028-05-15', stem: true });
  assert.deepEqual([f1.authorized, f1.sponsor, f1.sponsorNow, f1.unrestricted, f1.citizen, f1.status], ['Yes', 'Yes', 'No', 'No', 'No', 'F-1']);
  assert.match(f1.explain, /CPT .* STEM extension\); I would need H-1B sponsorship after that\.$/);
  assert.equal(v({ cptOpt: true, authStatement: 'My words.' }, {}).explain, 'My words.', 'your own wording wins');
  assert.equal(v({ cptOpt: null, needsSponsorship: null }, { status: 'F-1', programEnd: '2028-05-15' }).authorized, undefined, 'not claimed until the Profile says so');
  assert.deepEqual(v({ usCitizen: true }, {}), { authorized: 'Yes', sponsor: 'No', sponsorNow: 'No', unrestricted: 'Yes', citizen: 'Yes', optcpt: 'No' });
  assert.deepEqual(v({}, {}), {}); assert.deepEqual(v({ usCitizen: null, needsSponsorship: null, cptOpt: null }, { status: 'F-1' }), {});
});
test('form answers: what the form says now is compared only when that is certain', () => {
  const A = AQ.answers({ usCitizen: false, needsSponsorship: true, cptOpt: true }, { status: 'F-1' }), c = (k, now) => AQ.compare(now, A[k]);
  assert.deepEqual([c('sponsor', 'No'), c('sponsor', 'Yes'), c('sponsor', ''), c('authorized', 'Yes, I am a U.S. citizen'), c('authorized', 'No'), c('status', 'H-1B'), c('status', 'F-1 CPT'), c('status', 'Other'), c('sponsorNow', 'Yes'), c('unclear', 'Yes')],
    ['differs', 'same', '', '', 'differs', 'differs', 'same', '', '', '']);
});

test('an engineer title alone earns half the role points', () => {
  const base = { source: 'simplify', category: 'Hardware', skillsFound: ['Python'], locations: ['Austin, TX'] };
  const role = (r, cat) => C.score(Object.assign({}, base, { role: r, category: cat || 'Hardware' }), { targets: ['SWE'] }).parts.find((p) => p.k === 'role').v;
  assert.equal(role('Engineering Intern - Storage Product Analysis'), 0.5);
  assert.equal(role('Software Engineer Intern'), 1);
  assert.equal(role('R&D Engineering Intern', 'Software'), 1);
});

test('messages around an application: short, true, and never with a made-up detail', () => {
  const me = { name: 'Alex Rivera', full: 'Alex (Alejandro) Rivera', email: 'alex@example.edu', linkedin: 'linkedin.com/in/alex', github: 'github.com/alex', phone: '(713) 555-0100', school: 'Gulf Coast University', program: 'Master of Computer Science', degree: 'master’s', until: 'May 2028' }, job = { company: 'Acme, Inc.', role: 'Data Analyst Intern - Summer 2027', appliedOn: '2027-01-01', proof: 'The posting asks for SQL. At Northbeam, I built stored procedures used by 3 departments.' };
  const a = C.outreach('applied', job, me, { name: 'Dana Lee' });
  assert.equal(a.subject, 'Data Analyst Intern application - Alex (Alejandro) Rivera', 'the name on the resume, so a recruiter can find the application');
  assert.match(a.body, /^Dear Dana Lee,\n\nMy name is Alex Rivera, and I am a Master of Computer Science student at Gulf Coast University\. I applied for the Data Analyst Intern role at Acme on January 1\.\n\nThe posting asks for SQL\. At Northbeam, I built/);
  assert.ok(a.body.split(/\s+/).length < 110 && a.note.length <= C.NOTE_MAX); assert.match(a.note, /I'm a master's student at Gulf Coast University[\s\S]*Would you be the right person to contact about it/); assert.match(a.body, /\?\n\nThank you for your time\.\n\nSincerely,\nAlex \(Alejandro\) Rivera\nMaster of Computer Science, Gulf Coast University, expected May 2028\nalex@example\.edu \| \(713\) 555-0100\nlinkedin\.com\/in\/alex \| github\.com\/alex$/); assert.match(C.outreach('applied', job, { ...me, signoff: 'With appreciation,' }, { name: 'Dana' }).body, /\n\nWith appreciation,\nAlex/, 'your own sign-off');
  for (const reader of ['recruiter', 'alum', 'team']) for (const role of [job.role, 'Generative AI & Machine Learning Engineer Intern, Platform and Infrastructure Intelligence']) {
    const m = C.outreach('applied', { ...job, role, reader }, me, { name: 'Dana' }); assert.equal((m.body.match(/\?/g) || []).length, 1, reader + ': one question'); assert.ok(m.note.length <= C.NOTE_MAX && /Thank you, Alex$/.test(m.note), m.note); assert.deepEqual(C.messageCheck('applied', m, { company: job.company }), []); }
  const al = C.outreach('applied', { ...job, reader: 'alum' }, me, { name: 'Dana Lee', linkedin: 'x' }); assert.match(al.body, /student at Gulf Coast University\. I saw on LinkedIn that you studied here too\.[\s\S]*role at Acme on January 1, and I would be grateful to learn about your path there\.[\s\S]*15 to 20 minutes/); assert.doesNotMatch(al.body, /The posting asks|refer/, 'about them, not about you'); assert.equal(al.subject, 'Gulf Coast University student interested in your work at Acme'); assert.match(al.note, /studied there too/); assert.doesNotMatch(a.body, /studied here/);
  assert.deepEqual(['Campus Recruiter', 'Talent Acquisition', 'Data scientist, alumna', 'Engineering Manager', ''].map(C.readerOf), ['recruiter', 'recruiter', 'alum', 'team', 'recruiter']);
  assert.match(C.outreach('applied', { company: 'Acme', role: 'Data Analyst Intern' }, null, null).body, /^Dear Hiring Team,\n\nI applied for the Data Analyst Intern role at Acme\.\n\nWould you/, 'nothing is claimed when the Profile is empty');
  const t = C.outreach('chat', { company: 'Acme', role: '', where: 'the fall career fair', detail: 'testing a new ranking' }, me, { name: 'Dana' });
  assert.match(t.body, /^Dear Dana,\n\nThank you for taking the time to speak with me at the fall career fair\. I especially appreciated what you shared about testing a new ranking\./); assert.doesNotMatch(t.body, /applied/, 'no application is claimed when there is none');
  assert.match(C.outreach('chat', { company: 'Acme' }, me, null).body, /\[one thing they told you\]/, 'a missing detail is asked for');
  assert.ok(C.outreach('chat', { where: 'x'.repeat(90), detail: 'y'.repeat(160) }, me, null).note.length <= C.NOTE_MAX);
  const n = C.outreach('nudge', { ...job, news: 'I finished a statistics course.', prior: { s: a.subject, d: '2027-01-02' } }, me, { name: 'Dana' });
  assert.equal(n.subject, 'Re: ' + a.subject, 'the same subject keeps the thread'); assert.match(n.body, /I am following up on my message of January 2 about the Data Analyst Intern role at Acme\. Since I wrote, I finished a statistics course, and I remain very interested\.\n\nCould you let me know whether the team is still reviewing applications\?/); assert.ok(n.note.length <= C.NOTE_MAX);
  assert.doesNotMatch(C.outreach('nudge', { ...job, prior: { s: 'x' } }, me, null).body, /Since I wrote/, 'nothing new is claimed unless you say so');
});

test('the example in a message shows what the sentence before it says', () => {
  const b = (text, o) => Object.assign({ text, kind: 'bullet' }, o), P = { experience: [{ org: 'Northbeam Data Co.', title: 'Software Engineering Intern', tech: 'C#, SQL Server', bestFor: ['SWE'], points: [b('Built 3 approval forms on SQL Server for 5 clients.'), b('Training covered HTML, CSS and JavaScript.'), b('Part-time alongside school.')] }],
    projects: [{ name: 'Search App', tech: 'Python, Docker', bestFor: ['SWE', 'DS'], points: [b('Built a Python server and a JavaScript page.'), b('Cut three features, including small-sample statistics.')] },
      { name: 'Court Cases', tech: 'Python, PyTorch', bestFor: ['DS'], points: [b('Trained a TextCNN on Doc2Vec embeddings, raising accuracy from 78% to 80%.')] }] };
  const s = (req, t) => C.proofOf(P, req, t).sentence;
  assert.match(s(['Python', 'Natural language processing', 'Deep learning'], 'DS'), /^The posting asks for natural language processing and deep learning\. I have experience with both from my Court Cases project, where I trained/, 'the rarer skill decides, not the first one');
  assert.match(s(['Python', 'SQL'], 'DE'), /^The posting asks for SQL\. I have experience with it from my internship at Northbeam Data, where I built 3 approval forms/, 'only the skill the example shows is named');
  assert.match(s(['Docker'], ''), /^The posting asks for Docker\. I have experience with it from my Search App project, where I built/, 'a skill from the tools line is said as that');
  assert.doesNotMatch(s(['HTML', 'CSS'], 'SWE'), /I training|where I training/, 'a point that does not start with what you did is not a sentence');
  assert.doesNotMatch(s(['Statistics', 'Python'], 'DS'), /I cut three/, 'something you left out is not an example of it');
  assert.doesNotMatch(s(['Kubernetes'], 'SWE'), /The posting asks/, 'no claim without an example'); assert.equal(C.proofOf(null, ['SQL']).sentence, '');
  const long = { projects: [{ name: 'X', points: [b('Built a tool that reads each of the files in a folder one by one and then writes a short report for every one of the teams that asked for it, and later moved it to Kubernetes.')] }] };
  assert.doesNotMatch(C.proofOf(long, ['Kubernetes']).sentence, /asks for/, 'a skill in the part that is cut off is not claimed');
});

test('Gmail opens in the account your Profile names', () => {
  const u = new URL(C.gmailUrl('alex@school.edu', { to: 'dana@acme.example', subject: 'A & B', body: 'Hi\nDana' }));
  assert.deepEqual(['authuser', 'view', 'to', 'su', 'body'].map((k) => u.searchParams.get(k)), ['alex@school.edu', 'cm', 'dana@acme.example', 'A & B', 'Hi\nDana']);
  assert.match(C.gmailUrl('alex@school.edu', { search: 'in:sent subject:"x"' }), /\?authuser=alex%40school\.edu#search\/in%3Asent/);
  for (const e of ['alex@outlook.com', 'alex@yahoo.co.jp', '', null]) assert.equal(new URL(C.gmailUrl(e, { to: 'd@a.example' })).searchParams.get('authuser'), null, String(e));
});

test('a first email opens and closes the way a letter does', () => {
  const g = (name, kind = 'applied') => C.outreach(kind, { company: 'Acme', role: 'Intern', detail: 'x' }, null, { name }).body.split('\n')[0];
  assert.deepEqual(['Dana Lee', 'Dana', 'Dr. Dana Lee', 'prof dana Lee', 'Professor Dana K. Lee', 'Ms. Lee', 'Dana Lee, PhD', ''].map((n) => g(n)), ['Dear Dana Lee,', 'Dear Dana,', 'Dear Dr. Lee,', 'Dear Prof. Lee,', 'Dear Professor Lee,', 'Dear Ms. Lee,', 'Dear Dana Lee,', 'Dear Hiring Team,']);
  assert.deepEqual([g('Dana Lee', 'chat'), g('Dr. Dana Lee', 'chat'), g('', 'chat'), g('Dana Lee', 'nudge')], ['Dear Dana,', 'Dear Dr. Lee,', 'Hello,', 'Dear Dana Lee,'], 'first name only once you have talked');
  for (const k of ['applied', 'nudge', 'chat']) { const m = C.outreach(k, { company: 'Acme', role: 'Intern', detail: 'x' }, { name: 'Alex Rivera' }, { name: 'Dana Lee' }); assert.match(m.body, /\nSincerely,\nAlex Rivera/); assert.match(m.body, /Thank you/); assert.deepEqual(C.messageCheck(k, m, { company: 'Acme' }), [], k); }
  assert.match(C.outreach('applied', { company: 'Acme', role: 'Intern' }, null, { name: 'Dr. Dana Lee' }).note, /^Hi Dr\. Lee,/);
});

test('titles are said the way a person says them', () => {
  for (const [r, c, want] of [['Class of 2028, 28卒対象 / Software Engineer Internship - Acme Group', 'Acme, inc.', 'Software Engineer Internship'], ['Data Science Intern - Summer 2027', 'Acme', 'Data Science Intern'], ['Software Intern (Summer 2027)', 'Acme', 'Software Intern'], ['Summer Intern - Data Analytics', 'Acme', 'Summer Intern - Data Analytics'], ['2027', '', '2027'], ['', '', '']]) assert.equal(C.sayRole(r, c), want);
});

test('the check before sending names what a strict reader would stop at', () => {
  const c = (body, o = {}) => C.messageCheck(o.k || 'applied', { subject: o.s || 'Hello', body }, { company: 'Acme Inc.', ...o }), rude = (x) => C.messageCheck('applied', { subject: 'Hello', body: `Dear Dana,\n\nI applied at Acme. ${x}\n\nThank you,\nAlex` }, { company: 'Acme' }).join();
  for (const [x, re] of [['Please reply by Friday, could you?', /“reply by” can read as an order/], ['You must see my resume, right?', /order/], ['Hey, can we talk?', /too casual/], ['Great! Nice! May I ask?', /More than one/], ['I AM VERY INTERESTED PLEASE READ, may I ask?', /shouting/]]) assert.match(rude(x), re);
  assert.equal(rude('I am writing to ask whether you are the recruiter. Could you tell me?'), ''); assert.match(C.messageCheck('applied', { subject: 'x', body: 'I applied at Acme. Who is it?' }, { company: 'Acme' }).join(), /No greeting.*No closing.*does not thank/);
    assert.deepEqual(c('Hi Dana,\n\nI applied for the Data role at Acme. Who should I ask about it?\n\nThank you,\nAlex'), []);
  const bad = c('Hi there,\n\nI hope this email finds you well! I am a student. Could you refer me? Could we talk?\n\nThank you,\nAlex', { s: 'Question (resume))' }).join('\n');
  for (const re of [/No name yet/, /2 questions/, /does not name Acme/, /“I hope this email finds you well”/, /referral/, /“\)\)”/]) assert.match(bad, re);
  assert.match(c('Hi Dana, I applied at Acme.').join(), /asks nothing/); assert.match(c('Hi Dana, Acme? ' + 'word '.repeat(130)).join(), /133 words/);
  assert.deepEqual(c('Hi Dana,\n\nThank you for talking with me.\n\nBest regards,\nAlex', { k: 'chat' }), [], 'a thank-you needs no question');
});

test('two tabs: a contact added in one is not lost when the other saved first', () => {
  const base = { apps: [], people: [] }, m = C.merge3(base, { apps: [], people: [{ id: 'p1', name: 'Dana' }] }, { apps: [], people: [{ id: 'p2', name: 'Lee' }] });
  assert.deepEqual((m.merged || m.data || m).people.map((x) => x.id).sort(), ['p1', 'p2']);
});
