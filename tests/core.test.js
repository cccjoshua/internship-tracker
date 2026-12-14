// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');

const L = (o) => Object.assign({ company: 'Acme', role: 'Data Analyst Intern', posted: '2026-10-28', h1b: 999, skillsFound: ['Python', 'SQL'], locations: ['Austin, TX'], degrees: ["Master's"], source: 'simplify', textRead: true }, o);

test('settings change the score immediately', () => {
  const base = C.score(L(), {}, '2026-10-28').total;
  assert.ok(base >= 90);
  assert.ok(C.score(L(), { targets: ['SWE'] }, '2026-10-28').total < base);
  assert.ok(C.score(L(), { places: ['Seattle'] }, '2026-10-28').total < base);
  assert.ok(C.score(L(), { mySkills: ['Python'] }, '2026-10-28').total < base);
  assert.deepEqual(C.score(L(), { mySkills: ['Python'] }, '2026-10-28').missing, ['SQL']);
});

test('manual listings use the sponsorship field and free-text degree', () => {
  const s = C.score({ company: 'B', role: 'Data Engineer Intern', sponsor: 'no', location: 'Dallas, TX', degree: 'BS/MS', posted: '2026-10-28' }, {}, '2026-10-28');
  assert.equal(s.sponsor, 'no');
  assert.equal(s.pen, 8); // an internship that will not sponsor later is still workable on CPT
  assert.equal(s.track, 'DE');
  assert.deepEqual(s.flags, ['No future sponsorship']);
  const ft = C.score({ company: 'B', role: 'Data Engineer', sponsor: 'no', location: 'Dallas, TX', degree: 'BS/MS', posted: '2026-10-28' }, {}, '2026-10-28');
  assert.equal(ft.pen, 20);
  assert.deepEqual(ft.flags, ['No sponsorship']);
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

test('fit: citizenship and PhD-only postings are capped and explained', () => {
  const r = C.fit(PROFILE, { audience: { degreeLevels: ['PhD'] }, sponsorship: { status: 'citizens_only' } }, { settings: SETTINGS, role: 'Data Scientist Intern' });
  assert.ok(r.total <= 35);
  assert.ok(r.blockers.some((b) => /citizenship/.test(b)) && r.blockers.some((b) => /PhD/.test(b)));
});

test('fit: graduation window outside your date is a blocker', () => {
  const r = C.fit(PROFILE, { audience: { degreeLevels: ['Master'], gradFrom: '2026-12', gradTo: '2027-06' } }, { settings: SETTINGS, role: 'Data Analyst Intern' });
  assert.ok(r.blockers.some((b) => /Graduation window/.test(b)));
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
  C.score(many[0], {}, '2026-10-28'); // warm up
  let best = Infinity;
  for (let k = 0; k < 3; k++) { const t = process.hrtime.bigint(); for (const l of many) C.score(l, {}, '2026-10-28'); best = Math.min(best, Number(process.hrtime.bigint() - t) / 1e6); }
  assert.ok(best < 150, `scoring 3,000 listings took ${best.toFixed(0)} ms`);
});

test('a one-of requirement counts once and is met by any option', () => {
  const P = { skills: [{ value: 'Python, Java, SQL' }], experience: [{ id: 'w', tech: 'Python, Java, SQL', points: [] }] }, ctx = { settings: {}, role: 'Software Engineer Intern' };
  const r = C.fit(P, { requiredSkills: ['Java | Python | C++ | Go', 'Rust'], preferredSkills: ['Ruby | Perl'] }, ctx);
  const sk = r.parts.find((p) => p.k === 'skills');
  assert.equal(sk.note, '1/2 required · 0/1 preferred');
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
  assert.equal(C.fit(P, b, { settings: {} }).parts.find((p) => p.k === 'skills').note, '1/1 required · 1 listed only (not shown in a job or project) · few skills listed, so this counts for less');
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
  assert.ok(s.total <= C.DEFAULTS.internNoSponsorCap);
  assert.notEqual(C.action(s, {})[0], 'now');
  const x = C.score(L({ noSponsor: true, optExcluded: true, h1b: 99999 }), {}, '2026-10-28');
  assert.ok(x.total <= C.DEFAULTS.noSponsorCap);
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

test('outcome insights: rates only from 5 per group, compared on progress not on rejections', () => {
  const app = (o) => Object.assign({ status: 'applied', history: [{ s: 'applied', d: '2026-10-10' }], posted: '2026-10-08', contacts: [] }, o);
  const rej = (o) => app(Object.assign({ status: 'rejected', history: [{ s: 'applied', d: '2026-10-10' }, { s: 'rejected', d: '2026-10-20' }] }, o));
  const oa = (o) => app(Object.assign({ status: 'oa', history: [{ s: 'applied', d: '2026-10-10' }, { s: 'oa', d: '2026-10-14' }] }, o));
  const apps = [...Array(5)].map(() => oa({ track: 'DA' })).concat([...Array(5)].map(() => rej({ track: 'SWE' })), [app({ track: 'DE' })]);
  const r = C.outcomeInsights(apps, { today: '2026-12-10' });
  assert.equal(r.total.n, 11);
  assert.equal(r.total.adv, 5);
  const tr = r.levers.find((x) => x.key === 'track');
  assert.equal(tr.lead.k, 'DA');                      // DA reaches assessments; SWE's replies are rejections
  assert.equal(tr.groups.find((g) => g.k === 'DE').repRate, null); // 1 application: no rate
  assert.equal(r.levers.find((x) => x.key === 'resume').groups.length, 0); // unknown without the document index
  assert.equal(r.medianReplyDays, 7); // 5 replies after 4 days, 5 after 10
  assert.equal(r.waitingOld, 1);
  const rj = C.outcomeInsights([...Array(6)].map(() => rej({ track: 'SWE' })).concat([...Array(6)].map(() => app({ track: 'DS' }))), {});
  assert.equal(rj.levers.find((x) => x.key === 'track').lead, null); // more rejections is not "working better"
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
  assert.equal(C.DEFAULTS.weights.degree, 0);
  assert.equal(C.DEFAULTS.recencyHalfLife, 7);
});

test('statistics match SciPy / statsmodels reference values', () => {
  const close = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
  const w = C.wilson(3, 10); close(w[0], 0.107791); close(w[1], 0.603222);   // statsmodels proportion_confint(method='wilson')
  close(C.fisherP(3, 1, 1, 3), 0.485714);                                    // scipy.stats.fisher_exact
  close(C.fisherP(9, 21, 3, 12), 0.722210);
  close(C.fisherP(10, 0, 0, 10), 1.0825e-5, 1e-8);
  close(C.spearman([1, 2, 3, 4, 5], [5, 6, 7, 8, 7]), 0.820783);             // scipy.stats.spearmanr (ties averaged)
  assert.equal(C.wilson(0, 0), null);
});

test('reply timing leaves out imported same-day placeholder dates', () => {
  const app = (o) => Object.assign({ status: 'rejected', history: [{ s: 'applied', d: '2026-10-01' }, { s: 'rejected', d: '2026-10-01' }] }, o);
  const r = C.outcomeInsights([app({ source: 'notion' }), app({ source: 'notion' }), app({ history: [{ s: 'applied', d: '2026-10-01' }, { s: 'rejected', d: '2026-10-11' }] })], {});
  assert.equal(r.replies, 1); assert.equal(r.medianReplyDays, 10); assert.equal(r.replyDatePlaceholders, 2);
});

test('outcome comparisons include Fit band and where the job was found', () => {
  const mk = (o, adv) => Object.assign({ status: adv ? 'oa' : 'rejected', history: [{ s: 'applied', d: '2026-10-01' }, { s: adv ? 'oa' : 'rejected', d: '2026-10-10' }] }, o);
  const apps = [...Array(6)].map((_, i) => mk({ fit: 80, source: 'greenhouse.io' }, i < 3)).concat([...Array(6)].map(() => mk({ fit: 40, source: '' }, false)), [mk({ fit: null, source: 'notion' }, false)]);
  const r = C.outcomeInsights(apps, { fitOf: (a) => a.fit, fitCut: { top: 75, low: 55 } });
  const fit = r.levers.find((L) => L.key === 'fit'), src = r.levers.find((L) => L.key === 'source');
  assert.deepEqual(fit.groups.map((g) => [g.k, g.n, g.adv]), [['strong', 6, 3], ['weak', 6, 0]]);
  assert.equal(fit.groups[0].label, 'Strong fit (75+)'); assert.equal(fit.unknown, 1, 'no Fit: left out and counted');
  assert.deepEqual(src.groups.map((g) => [g.k, g.n]), [['app', 6], ['site', 6], ['import', 1]]);
});

test('reply timing also leaves out reply dates marked as estimated', () => {
  const r = C.outcomeInsights([
    { status: 'rejected', history: [{ s: 'applied', d: '2026-10-01' }, { s: 'rejected', d: '2026-10-20', est: true }] },
    { status: 'rejected', history: [{ s: 'applied', d: '2026-10-01' }, { s: 'rejected', d: '2026-10-05' }] }], {});
  assert.equal(r.replies, 1); assert.equal(r.medianReplyDays, 4); assert.equal(r.replyDatePlaceholders, 1);
});

test('priority–Fit agreement: rank correlation, 95% range and top-quarter overlap', () => {
  assert.equal(C.agreement([{ priority: 1, fit: 2 }]).ci, null);                 // too few to say anything
  const pairs = Array.from({ length: 20 }, (_, i) => ({ priority: i, fit: i + (i % 3) }));
  const g = C.agreement(pairs);
  assert.equal(g.n, 20); assert.ok(g.rho > 0.9); assert.equal(g.strength, 'strong'); assert.equal(g.top.q, 5); assert.ok(g.top.hit >= 4);
  const noise = Array.from({ length: 12 }, (_, i) => ({ priority: i, fit: [5, 1, 9, 3, 7, 2, 8, 0, 6, 4, 11, 10][i] }));
  const u = C.agreement(noise); assert.ok(u.ci[0] < u.rho && u.rho < u.ci[1]);
  // Fisher-z range, checked by hand: rho 0.26, n 40 → about (−0.07, 0.54)
  const z = 0.5 * Math.log(1.26 / 0.74), se = Math.sqrt(1.06 / 37);
  assert.ok(Math.abs(Math.tanh(z - 1.96 * se) - (-0.068)) < 0.01 && Math.abs(Math.tanh(z + 1.96 * se) - 0.543) < 0.01);
});

test('priorityNoTime drops only the freshness part and rescales to 0–100', () => {
  const l = { company: 'Acme', role: 'Data Engineer Intern', skillsFound: ['python', 'sql'], posted: '2026-01-01', location: 'Houston, TX' };
  const old = C.score(l, {}, '2026-12-10'), fresh = C.score(Object.assign({}, l, { posted: '2026-12-09' }), {}, '2026-12-10');
  assert.ok(fresh.total > old.total);                                    // freshness moves the full priority…
  assert.equal(C.priorityNoTime(old), C.priorityNoTime(fresh));          // …but not the part compared with Fit
  assert.ok(C.priorityNoTime(old) >= 0 && C.priorityNoTime(old) <= 100);
  assert.equal(C.priorityNoTime(null), null);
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

test('preferred places match whole words; a state code matches only as a state', () => {
  const loc = (where, places) => C.components(L({ locations: [where] }), { places }, '2026-10-28').v.location;
  assert.equal(loc('Sunnyvale, CA', ['CA']), 1);
  assert.equal(loc('Los Angeles, California', ['CA']), 1);
  assert.equal(loc('Chicago, IL', ['CA']), 0.5);       // was a hit: the "ca" in "Chicago"
  assert.equal(loc('Sunnyvale, CA', ['NY']), 0.5);     // was a hit: the "ny" in "Sunnyvale"
  assert.equal(loc('San Francisco, CA', ['CO']), 0.5); // was a hit: the "co" in "Francisco"
  assert.equal(loc('Houston, Texas', ['TX']), 1);
  assert.equal(loc('Remote in USA', ['Remote']), 1);
  assert.equal(loc('Remote in USA', ['IN']), 0.5);     // Indiana, not the word "in"
  assert.equal(loc('Seattle, WA', ['Seattle']), 1);
});

test('fit location: a non-U.S. place is not inside a "United States" region', () => {
  const P = { preferences: { regions: ['United States'] } };
  const at = (place) => C.fit(P, { location: { workMode: 'onsite', places: [place] } }, { settings: { places: ['Remote'] }, role: 'Data Analyst Intern' }).parts.find((p) => p.k === 'location').v;
  assert.equal(at('Boston, MA'), 0.7);
  assert.equal(at('London, UK'), 0.3); // two letters after a comma used to read as a U.S. state
});

test('degree: a quote that names your level never yields "Not eligible" on the list alone', () => {
  const P = { preferences: { degreePursuing: 'Master', degreesHeld: ['Bachelor'] } };
  const deg = (levels, evidence) => C.fit(P, { audience: { degreeLevels: levels, evidence } }, { role: 'Data Analyst Intern' }).eligibility.find((e) => e.key === 'degree').status;
  assert.equal(deg(['Bachelor'], 'Pursuing a BS or MS in Computer Science'), 'unknown');
  assert.equal(deg(['Bachelor'], "Open to students pursuing a Bachelor's degree"), 'fails');
  assert.equal(deg(['Bachelor'], 'Pursuing a BS; proficiency in MS Excel'), 'fails'); // MS Excel is not a degree
  assert.equal(deg(['Bachelor', 'Master'], 'BS or MS'), 'meets');
});

test('outcome insights: leads are corrected for many comparisons (Holm), so a borderline gap is not named', () => {
  const app = (o) => Object.assign({ status: 'applied', history: [{ s: 'applied', d: '2026-10-10' }], posted: '2026-10-08', contacts: [] }, o);
  const rej = (o) => app(Object.assign({ status: 'rejected', history: [{ s: 'applied', d: '2026-10-10' }, { s: 'rejected', d: '2026-10-20' }] }, o));
  const oa = (o) => app(Object.assign({ status: 'oa', history: [{ s: 'applied', d: '2026-10-10' }, { s: 'oa', d: '2026-10-14' }] }, o));
  // 5 of 7 vs 0 of 6 is p = 0.021 alone, but it is the best and worst of three tracks (three pairs): not named
  const apps = [...Array(5)].map(() => oa({ track: 'DA' })).concat([...Array(2)].map(() => rej({ track: 'DA' })),
    [...Array(6)].map(() => rej({ track: 'SWE' })), [...Array(2)].map(() => oa({ track: 'DE' })), [...Array(3)].map(() => rej({ track: 'DE' })));
  const r = C.outcomeInsights(apps, {});
  const tr = r.levers.find((x) => x.key === 'track');
  assert.ok(C.fisherP(5, 2, 0, 6) < 0.05);
  assert.equal(tr.lead, null);
  // a clear gap still shows: 8 of 8 vs 0 of 8
  const clear = C.outcomeInsights([...Array(8)].map(() => oa({ track: 'DA' })).concat([...Array(8)].map(() => rej({ track: 'SWE' }))), {});
  assert.equal(clear.levers.find((x) => x.key === 'track').lead.k, 'DA');
});

test('OPT unemployment: counted from the EAD start, every day without 20+ hours of work, 90 then 150 with STEM', () => {
  const U = (wa, t) => C.optUnemployment(Object.assign({ status: 'F-1' }, wa), t);
  assert.equal(U({}, '2028-07-01').ready, false);                                  // no OPT start: nothing counts
  const before = U({ optStart: '2028-06-01' }, '2028-05-20');
  assert.equal(before.started, false); assert.equal(before.used, 0); assert.equal(before.startsIn, 12);
  const none = U({ optStart: '2028-06-01' }, '2028-06-10');
  assert.equal(none.used, 10);                                                    // inclusive of the start day and today, weekends too
  assert.equal(none.limitOn, '2028-08-29');                                        // 80 more days
  const job = U({ optStart: '2028-06-01', jobs: [{ start: '2028-06-11', hours: 40 }] }, '2028-07-31');
  assert.equal(job.used, 10); assert.equal(job.now, null);
  // two part-time jobs add up; one alone under 20 hours counts as unemployment
  assert.equal(U({ optStart: '2028-06-01', jobs: [{ start: '2028-06-01', hours: 12 }] }, '2028-06-30').used, 30);
  assert.equal(U({ optStart: '2028-06-01', jobs: [{ start: '2028-06-01', hours: 12 }, { start: '2028-06-01', hours: 8, paid: false }] }, '2028-06-30').used, 0);
  // STEM: unpaid or non-E-Verify work stops counting as employment; the limit becomes 150 including the OPT days
  const wa = { optStart: '2028-06-01', stem: true, jobs: [{ start: '2028-07-01', hours: 40, paid: false }] };
  const s = U(wa, '2029-06-10');
  assert.equal(s.phase, 'stem'); assert.equal(s.allowed, 150);
  assert.equal(s.usedOpt, 30); assert.equal(s.usedStem, 10); assert.equal(s.used, 40);
  assert.equal(s.gaps[s.gaps.length - 1].why, 'stem');
  // on OPT with a STEM extension ahead, the projected limit is still the 90 on OPT
  assert.equal(U({ optStart: '2028-06-01', stem: true }, '2028-06-30').limitOn, '2028-08-29');
  // reaching the limit, and the 10-day reporting reminder
  assert.equal(U({ optStart: '2028-06-01' }, '2028-09-15').alerts[0][0], 'bad');
  const r = U({ optStart: '2028-06-01', jobs: [{ employer: 'Acme', start: '2028-06-05', hours: 40 }] }, '2028-06-08');
  assert.equal(r.report.length, 1); assert.equal(r.report[0].due, '2028-06-15');
  // after the authorization ends: a final count, no "unemployed now"
  const end = U({ optStart: '2028-06-01', jobs: [{ start: '2028-06-01', hours: 40 }] }, '2029-08-01');
  assert.equal(end.phase, 'ended'); assert.equal(end.used, 0); assert.equal(end.now, null);
  assert.equal(U({ status: 'Other', optStart: '2028-06-01' }, '2028-07-01').ready, false);
});

test('work-authorization questions: what a form asks, and the answer international offices advise for F-1', () => {
  const Q = require('../extension/authq.js');
  const k = (q) => Q.classify(q);
  assert.equal(k('Are you legally authorized to work in the United States?'), 'authorized');
  assert.equal(k('Will you now or in the future require sponsorship for employment visa status (e.g., H-1B)?'), 'sponsor');
  assert.equal(k('Will you now, or in the future, require Acme to sponsor an immigration case in order to employ you?'), 'sponsor');
  assert.equal(k('Are you able to work in the United States without the need for current or future sponsorship?'), 'unrestricted');
  assert.equal(k('Are you legally eligible to work in the US for any employer?'), 'unrestricted');
  assert.equal(k('Do you require sponsorship to begin employment with us?'), 'sponsorNow');
  assert.equal(k('Are you a U.S. citizen or permanent resident?'), 'citizen');
  assert.equal(k('What is your current visa status?'), 'status');
  assert.equal(k('If yes, please explain your sponsorship needs'), 'explain');
  assert.equal(k('Are you currently authorized to work in the country where this job is located?'), null); // not sure it is the U.S.
  assert.equal(k('How did you hear about us?'), null);
  const f1 = Q.answers({ cptOpt: true }, { status: 'F-1', programEnd: '2028-05-15' });
  assert.deepEqual(['authorized', 'sponsor', 'unrestricted', 'sponsorNow', 'citizen'].map((x) => f1[x].short), ['Yes', 'Yes', 'No', 'No', 'No']);
  assert.ok(Q.CONFIRM.includes('sponsorNow'));
  assert.equal(Q.answers({ cptOpt: true, needsSponsorship: false }, {}).sponsor.short, 'No');      // your own answer wins
  const us = Q.answers({ usCitizen: true }, {});
  assert.deepEqual(['authorized', 'sponsor', 'unrestricted', 'citizen'].map((x) => us[x].short), ['Yes', 'No', 'Yes', 'Yes']);
  assert.equal(Q.answers({}, { status: 'Other' }).authorized.value, null);                        // never guessed
  assert.equal(Q.pick(['Select…', 'Yes, I am authorized', 'No'], f1.authorized), 1);
  assert.equal(Q.pick(['U.S. Citizen', 'F1 Student Visa', 'H-1B'], f1.status, 'status'), 1);
});
