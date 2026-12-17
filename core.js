/* Internship Tracker core: the single source of the scoring formula, track inference and
   three-way merge. Loaded by the page (window.IATCore) and by Node for tests (module.exports).
   fetcher.py mirrors score()/inferTrack() for the terminal; tests/test_parity.py keeps them identical. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IATCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WEIGHT_KEYS = ['fit', 'skills', 'sponsor', 'recency', 'degree', 'location'];
  const UNKNOWN_SKILLS = 0.35; // listing skills value when the posting names none of the catalog skills (mirrors fetcher)

  /* Every catalog skill the fetcher can detect in posting text (keys of fetcher.SKILLS). */
  const SKILL_NAMES = [
    'Python', 'SQL', 'pandas', 'NumPy', 'scikit-learn', 'PyTorch', 'TensorFlow', 'Machine learning', 'Deep learning',
    'NLP', 'Statistics', 'A/B testing', 'Regression', 'Tableau', 'Power BI', 'Excel', 'Looker', 'Data visualization', 'ETL',
    'Data modeling', 'Spark', 'Airflow', 'dbt', 'Snowflake', 'BigQuery', 'Redshift', 'Kafka', 'Hadoop', 'AWS', 'GCP', 'Azure',
    'Docker', 'Kubernetes', 'Git', 'Linux', 'Java', 'C#', 'C/C++', 'JavaScript', 'TypeScript', 'React', 'Scala', 'Rust', 'R',
    'LLMs', 'Prompt engineering', 'Databases',
    'Computer vision', 'Reinforcement learning', 'CUDA', 'Go', 'Swift', 'Kotlin', 'Android', 'iOS', 'Node.js', 'REST APIs', 'NoSQL', 'MATLAB', 'Bash', 'CI/CD',
    'Data structures', 'Time series', 'Clustering', 'HTML/CSS', '.NET'];

  const DEFAULTS = {
    targets: ['SWE', 'DE', 'DA', 'DS', 'BIE'],
    /* Scoring v2 (Dec 2026): role fit and degree were near-constant after the feed's own filters (every listing is a
       target track at your degree), so they no longer take 35% of the points; skills and freshness decide more. */
    weights: { fit: 20, skills: 35, sponsor: 10, recency: 25, degree: 0, location: 10 },
    places: ['TX', 'Remote'],
    /* Skills you can truthfully claim (from Experience_Details.md). Editable in Settings. */
    mySkills: ['Python', 'SQL', 'pandas', 'NumPy', 'scikit-learn', 'PyTorch', 'Machine learning', 'Deep learning', 'NLP',
      'Regression', 'Tableau', 'Data visualization', 'ETL', 'Data modeling', 'Databases', 'Git', 'Java', 'C#', 'C/C++',
      'JavaScript', 'LLMs', 'Prompt engineering'],
    noSponsorPenalty: 20,
    /* A posting that turns away CPT/OPT candidates (or a full-time role that will not sponsor) never ranks above this. */
    noSponsorCap: 40,
    /* An internship that says "no sponsorship now or in the future" can still be worked on CPT: the risk is the
       screening question and the return offer, so it is held below topScore (never "Apply now") but not buried. */
    internNoSponsorPenalty: 8,
    internNoSponsorCap: 70,
    recencyHalfLife: 7,
    /* Listing labels are relative: "Apply now" for the top share of today's eligible listings, "Low priority" for the
       bottom share. topScore / minScore are the absolute bands for an analyzed job's Fit. */
    topShare: 15,
    lowShare: 25,
    topScore: 75,
    minScore: 55,
    followUpDays: 14,
    staleDays: 45,
    savedStaleDays: 7,
    maxPostAge: 30,           // saved jobs not sent close once their posting is older than this (0 = never)
    autoCloseOld: true,       // ... once a day, with Undo; off: the Dashboard asks first
    savedLimit: 15,
    dailyGoal: 3,
    weeklyGoal: 10,
    hideNoSponsor: false,
    autoAnalyze: false,       // spends API money: only when you turn it on
    autoAnalyzePerDay: 5,
    windowDays: 10,
    fetchHours: 2,
    notify: false,
    onboarded: false,
    resumes: { DS: 'DS / ML', DA: 'DA / BI', BIE: 'DA / BI', DE: 'Data Eng', SWE: 'SWE', Quant: 'DS / ML' }
  };

  /* ---------- track inference (same rules as fetcher.infer_track) ---------- */
  const T = (re) => (s) => re.test(s);
  const isBI = T(/business intelligence|\bBI\b/i);
  const isDE = T(/data engineer|analytics engineer|data platform|\betl\b|data infrastructure/i);
  const isQuant = T(/\bquant(itative)?\b/i);
  const isNonTech = T(/product manag|program manag|project manag|product owner|\bdesign(er)?\b|marketing/i);
  const isHW = T(/hardware|electrical|electronic|mechanical|manufactur|sensor|firmware|asic|fpga|silicon|analog|\bRF\b/i);
  const isSoftData = T(/software|data|machine learning|\bML\b/i);
  const isFin = T(/financ|accounting|audit|\btax\b|investment|equity research|credit/i);
  const isDataWord = T(/data|analytics/i);
  const isDA = T(/analyst|analytics|insights/i);
  const isDS = T(/data scien|machine learning|reinforcement learning|\bML\b|\bAI\b|artificial intelligence|applied scien|research scien|deep learning|\bNLP\b|computer vision|\bLLM/i);
  const isOther = T(/data cent(?:er|re) (?:infrastructure|facilit|operations|technician)|critical facilit|facilities engineer|failure analysis|reliability (?:stress|test|lab)|stress lab|test integration|hardware|electrical|electronic|mechanical|manufactur|civil|chemical|firmware|\bRF\b|asic|fpga|verification|silicon|analog|power systems|sales|trader|trading|\bUX\b|supply chain|human resources|legal|nurs|clinical|biomedical|process engineer|quality engineer|test engineer|optic(?:al|s) engineer|photonic|device engineer|component engineer|\bLV architecture|low[- ]voltage|high[- ]voltage|special projects engineer/i);
  const isSWE = T(/software|developer|\bSWE\b|back-?end|front-?end|full[- ]?stack|platform|cloud|devops|\bSRE\b|site reliability|mobile|\biOS\b|android|\bweb\b|engineer/i);

  function inferTrack(title, category) {
    const t = title || '';
    if (isBI(t)) return 'BIE';
    if (isDE(t)) return 'DE';
    if (isQuant(t) || category === 'Quant') return 'Quant';
    if (isNonTech(t)) return 'Other';
    if (isHW(t) && !isSoftData(t)) return 'Other';
    if (isFin(t) && !isDataWord(t)) return 'Other';
    if (isDA(t)) return 'DA';
    if (isDS(t)) return 'DS';
    if (isOther(t)) return 'Other';
    if (isSWE(t)) return 'SWE';
    return 'Other';
  }

  /* ---------- scoring ---------- */
  const SENIOR = /\bph\.?d\b|doctoral|\bsenior\b|\bstaff\b|\bmba\b/i;

  function daysBetween(fromIso, toIso) {
    const p = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; };
    const a = p(fromIso), b = p(toIso);
    return a === null || b === null ? null : Math.round((b - a) / 864e5);
  }

  /* Degrees as a list ("Bachelor's", "Master's", "PhD", "MBA"), from the feed or a free-text field like "BS/MS". */
  /* Titles that only undergraduates can hold ("Sophomore Intern", a UK "Placement Student" year): treated as Bachelor's
     only when the listing names no degree level, so a Master's student never sees them. Mirrors fetcher.UNDERGRAD_ONLY. */
  const UNDERGRAD_ONLY = /\b(freshm[ae]n|sophomores?|undergrad(?:uate)?s? only|undergraduate (?:students?|interns?|internship)|placement (?:student|year)|industrial placement|year[- ]in[- ]industry|high school)\b/i;
  const KNOWN_LEVEL = ['Associate', "Bachelor's", "Master's", 'PhD', 'MBA'];
  function degreesOf(l) {
    const got = degreesListed(l);
    return !got.some((x) => KNOWN_LEVEL.indexOf(x) >= 0) && UNDERGRAD_ONLY.test(String(l.role || '')) ? ["Bachelor's"] : got;
  }
  function degreesListed(l) {
    if (Array.isArray(l.degrees)) return l.degrees;
    const s = l.degree || '';
    const out = [];
    if (/\b(bs|ba|bachelor)/i.test(s)) out.push("Bachelor's");
    if (/\b(ms|ma|master)/i.test(s)) out.push("Master's");
    if (/\bphd\b|doctor/i.test(s)) out.push('PhD');
    if (/\bmba\b/i.test(s)) out.push('MBA');
    return out;
  }

  /* 0..1 from employer records: the stronger of USCIS approvals (h1b) and recent DOL tech filings (lca);
     0.3 when neither file names the employer (unknown, not a no). Mirrors fetcher.sponsor_evidence. */
  const sponsorEvidence = (l) => {
    const vals = [l.h1b, l.lca].filter((v) => typeof v === 'number' && isFinite(v)).map((v) => Math.min(1.0, Math.log10(1 + v) / 3));
    return vals.length ? Math.max(...vals) : 0.3;
  };
  const sponsorOf = (l) => (l.noSponsor || l.sponsor === 'no') ? 'no' : (l.friendly || l.sponsor === 'yes') ? 'yes' : 'unknown';
  /* Feed listings follow the current rules (a stored track may predate them); a listing you added keeps its track. */
  const trackOf = (l) => (l.source === 'simplify' || !l.track) ? inferTrack(l.role, l.category) : l.track;
  /* A listing that names its degree levels and not yours (e.g. Bachelor's only for a Master's student) is not open to you.
     A listing that names none stays. degree: 'Bachelor' | 'Master' | 'PhD' | 'MBA' from your Profile. */
  const DEG_NAME = { Bachelor: "Bachelor's", Master: "Master's", PhD: 'PhD', MBA: 'MBA' };
  const KNOWN_DEG = ['Associate', "Bachelor's", "Master's", 'PhD', 'MBA']; // "Incomplete" (degree unknown) never hides a listing
  const degreeExcluded = (l, degree) => { const d = DEG_NAME[degree]; if (!d) return false; const ds = degreesOf(l).filter((x) => KNOWN_DEG.indexOf(x) >= 0); return ds.length > 0 && ds.indexOf(d) < 0; };
  /* Simplify's feed lists internships only; a clipped or hand-added listing counts as one when its title says so. */
  const listingIsInternship = (l) => l.source === 'simplify' || /\bintern(ship)?s?\b|\bco-?op\b/i.test(String(l.role || ''));
  const locationsOf = (l) => Array.isArray(l.locations) && l.locations.length ? l.locations : (l.location ? [l.location] : []);
  const num = (x, d) => { const n = Number(x); return Number.isFinite(n) ? n : d; };

  function settingsOf(s) {
    s = s || {};
    const w = Object.assign({}, DEFAULTS.weights, s.weights || {});
    return {
      targets: Array.isArray(s.targets) ? s.targets : DEFAULTS.targets,
      weights: w,
      places: Array.isArray(s.places) ? s.places : DEFAULTS.places,
      mySkills: Array.isArray(s.mySkills) ? s.mySkills : DEFAULTS.mySkills,
      noSponsorPenalty: Math.max(0, num(s.noSponsorPenalty, DEFAULTS.noSponsorPenalty)),
      internNoSponsorPenalty: Math.max(0, num(s.internNoSponsorPenalty, DEFAULTS.internNoSponsorPenalty)),
      recencyHalfLife: Math.max(0.5, num(s.recencyHalfLife, DEFAULTS.recencyHalfLife)),
      workCountries: workCountriesOf({ workCountries: s.workCountries })
    };
  }

  /* Component values in [0, 1] for one listing under the given settings. */
  function components(l, settings, todayIso) {
    const s = settingsOf(settings);
    const track = trackOf(l);
    let fit = track === 'Quant' ? 0.4 : track === 'Other' ? 0.1 : (s.targets.indexOf(track) >= 0 ? 1.0 : 0.4);
    if (SENIOR.test(l.role || '')) fit *= 0.5;

    const found = Array.isArray(l.skillsFound) ? l.skillsFound : [];
    const mine = new Set(s.mySkills);
    const matched = found.filter((k) => mine.has(k));
    const missing = found.filter((k) => !mine.has(k));
    /* One skill of prior each way (Laplace): a listing that names few skills says little, so its share is pulled toward
       the middle: 1 of 1 = 0.67, 3 of 3 = 0.80, 8 of 9 = 0.82, 0 of 2 = 0.25. Without it a listing naming one skill you
       have outscored a 9-skill posting you mostly match. Nothing found = 0.35: weaker evidence than most of a long list. */
    const skills = found.length ? (matched.length + 1) / (found.length + 2) : UNKNOWN_SKILLS;

    const sp = sponsorOf(l);
    let sponsor = sponsorEvidence(l);
    if (sp === 'yes' || l.friendly) sponsor = Math.max(sponsor, 0.9);
    const noSponsor = sp === 'no';
    /* Hard: CPT/OPT turned away, or a non-internship that will not sponsor. Soft: an internship that only says it
       will not sponsor later (still workable on CPT). */
    const intern = listingIsInternship(l);
    const hard = noSponsor && (!!l.optExcluded || !intern);
    if (noSponsor) sponsor = hard ? 0.0 : 0.15;

    const age0 = daysBetween(l.posted, todayIso);
    const age = age0 === null ? 30 : Math.max(0, age0);
    const recency = Math.pow(0.5, age / s.recencyHalfLife);

    const degs = degreesOf(l);
    const degree = (!degs.length || degs.indexOf("Master's") >= 0) ? 1.0 : degs.indexOf("Bachelor's") >= 0 ? 0.7 : 0.0;

    const places = s.places.map((p) => String(p).toLowerCase().trim()).filter(Boolean);
    const locs = locationsOf(l).map((x) => String(x).toLowerCase());
    const hit = locs.some((x) => places.some((p) => x.indexOf(p) >= 0 || (p === 'tx' && x.indexOf('texas') >= 0)));
    const location = hit ? 1.0 : 0.5;

    /* Outside the U.S. (every place names another country): CPT/OPT do not apply, so it needs a local work permit
       unless Profile lists that country. Weighed like an internship that will not sponsor later. */
    const abroad = foreignOnly(locationsOf(l));
    const permit = !!abroad && !abroad.some((c) => s.workCountries.indexOf(c.toLowerCase()) >= 0);
    if (abroad) sponsor = permit ? Math.min(sponsor, 0.15) : 1.0;

    return {
      track, matched, missing, noSponsor, hard, friendly: !noSponsor && !abroad && (sp === 'yes' || !!l.friendly), abroad, permit,
      penalty: hard ? s.noSponsorPenalty : noSponsor || permit ? s.internNoSponsorPenalty : 0,
      v: { fit, skills, sponsor, recency, degree, location }
    };
  }

  function score(l, settings, todayIso) {
    const s = settingsOf(settings);
    const c = components(l, s, todayIso);
    let tot = 0;
    for (const k of WEIGHT_KEYS) tot += Math.max(0, num(s.weights[k], 0));
    const parts = WEIGHT_KEYS.map((k) => {
      const wk = Math.max(0, num(s.weights[k], 0));
      return { k, v: c.v[k], pts: tot ? wk * c.v[k] / tot * 100 : 0, max: tot ? wk / tot * 100 : 0 };
    });
    let sum = 0;
    for (const p of parts) sum += p.pts;
    const flags = [];
    if (c.friendly) flags.push('CPT/OPT friendly');
    if (c.noSponsor) flags.push(c.hard ? (l.optExcluded ? 'CPT/OPT not accepted' : 'No sponsorship') : 'No future sponsorship');
    if (c.permit) flags.push(`Needs a ${c.abroad.join(' / ')} work permit`);
    if (l.source === 'simplify' && !l.textRead) flags.push('Text not read');
    return {
      total: Math.max(0, Math.min(c.hard ? DEFAULTS.noSponsorCap : c.noSponsor || c.permit ? DEFAULTS.internNoSponsorCap : 100, Math.round(sum - c.penalty))), parts, pen: c.penalty, track: c.track, abroad: c.abroad, permit: c.permit,
      matched: c.matched, missing: c.missing, sponsor: c.noSponsor ? 'no' : c.friendly ? 'yes' : 'unknown', hardBlock: c.hard, flags
    };
  }

  /* Cut-offs from today's listings: "Apply now" for the top topShare %, "Low priority" for the bottom lowShare %.
     Relative, because the inputs are coarse and absolute scores bunch together. Fewer than 10 listings: none. */
  function cutoffs(totals, settings) {
    const t = (totals || []).filter((x) => typeof x === 'number').sort((a, b) => a - b);
    if (t.length < 10) return null;
    const q = (f) => t[Math.min(t.length - 1, Math.max(0, Math.floor(f * t.length)))];
    const top = q(1 - Math.max(1, Math.min(50, num((settings || {}).topShare, DEFAULTS.topShare))) / 100);
    const low = q(Math.max(0, Math.min(50, num((settings || {}).lowShare, DEFAULTS.lowShare))) / 100);
    return { top: Math.max(top, low + 1), low };
  }
  /* Recommended next step: Apply now / Tailor first / Low priority. With cut-offs, relative to today's listings;
     without (terminal, tests, under 10 listings), the absolute topScore / minScore. */
  function action(scored, settings, cut) {
    const top = cut ? cut.top : num((settings || {}).topScore, DEFAULTS.topScore), min = cut ? cut.low : num((settings || {}).minScore, DEFAULTS.minScore);
    if (scored.hardBlock || (scored.sponsor === 'no' && scored.hardBlock === undefined) || scored.total < min) return ['low', 'Low priority'];
    /* A job abroad that needs a work permit you do not have is never "Apply now", even when relative mode's top-15% cut
       sits below its capped score. */
    if (scored.permit) return ['low', 'Needs a work permit'];
    /* Missing skills hold a listing back only when they are a real share of what it asks: 2 of 7 missing is still a
       strong match, 2 of 3 is not. */
    const miss = (scored.missing || []).length, asked = miss + (scored.matched || []).length;
    if ((miss >= 2 && miss / asked > 1 / 3) || scored.total < top) return ['tailor', 'Tailor first'];
    /* Relative mode: "Apply now" needs real skill evidence (two or more skills found in the posting), never
       freshness alone or a single matched word. */
    if (cut && (scored.matched || []).length + (scored.missing || []).length < 2) return ['tailor', 'Tailor first'];
    return ['now', 'Apply now'];
  }

  /* ---------- three-way merge of the user's data (apps, dismissed, settings, ...) ---------- */
  function stable(x) {
    if (Array.isArray(x)) return '[' + x.map(stable).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stable(x[k])).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  const same = (a, b) => stable(a) === stable(b);
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const idList = (xs) => Array.isArray(xs) && xs.length > 0 && xs.every((x) => isObj(x) && x.id !== undefined && x.id !== null && x.id !== '');

  /* Field-level three-way merge of one value. Changes on different fields of the same record are both kept.
     A field changed on both sides to different values is a conflict: mine wins and the path is reported.
     An edit beats a delete (nothing is lost silently); the path is reported. */
  function mergeValue(b, m, l, path, out) {
    if (same(m, b)) return l;
    if (same(l, b)) return m;
    if (same(m, l)) return m;
    if (m === undefined) { out.push(path + ' (deleted here, edited elsewhere: kept)'); return l; }
    if (l === undefined) { out.push(path + ' (deleted elsewhere, edited here: kept)'); return m; }
    if (isObj(m) && isObj(l) && (isObj(b) || b === undefined)) {
      const r = {}, bb = b || {};
      for (const k of new Set([...Object.keys(bb), ...Object.keys(m), ...Object.keys(l)])) {
        const v = mergeValue(bb[k], m[k], l[k], path ? path + '.' + k : k, out);
        if (v !== undefined) r[k] = v;
      }
      return r;
    }
    if (Array.isArray(m) && Array.isArray(l) && (b === undefined || Array.isArray(b)) && (idList(m) || idList(l))
      && (idList(m) || !m.length) && (idList(l) || !l.length)) return mergeList(b || [], m, l, 'id', path, out);
    out.push(path);
    return m;
  }
  function mergeList(base, mine, latest, key, path, out) {
    const B = new Map((base || []).map((x) => [x[key], x])), M = new Map((mine || []).map((x) => [x[key], x])), L = new Map((latest || []).map((x) => [x[key], x]));
    const res = [], seen = new Set();
    for (const id of [...M.keys(), ...L.keys(), ...B.keys()]) {
      if (seen.has(id)) continue;
      seen.add(id);
      const v = mergeValue(B.get(id), M.get(id), L.get(id), (path ? path + '.' : '') + id, out);
      if (v !== undefined) res.push(v);
    }
    return res;
  }
  function mergeById(base, mine, latest, key) {
    const paths = [];
    const list = mergeList(base || [], mine || [], latest || [], key || 'id', '', paths);
    return { list, conflicts: paths.length, paths };
  }
  function mergeSet(base, mine, latest) {
    const b = new Set(base || []), m = new Set(mine || []);
    const out = new Set(latest || []);
    for (const x of m) if (!b.has(x)) out.add(x);
    for (const x of b) if (!m.has(x)) out.delete(x);
    return [...out];
  }
  function mergeObject(base, mine, latest) { return mergeValue(base || {}, mine || {}, latest || {}, '', []) || {}; }
  /* Whole-document merge (the Profile): { merged, conflicts, paths }. */
  function mergeDeep(base, mine, latest) {
    const paths = [];
    const merged = mergeValue(base || {}, mine || {}, latest || {}, '', paths) || {};
    return { merged, conflicts: paths.length, paths };
  }
  function merge3(base, mine, latest) {
    base = base || {}; mine = mine || {}; latest = latest || {};
    const apps = mergeById(base.apps, mine.apps, latest.apps, 'id');
    const manual = mergeById(base.manualListings, mine.manualListings, latest.manualListings, 'id');
    const log = mergeById(base.dismissLog, mine.dismissLog, latest.dismissLog, 'id');
    const setPaths = [];
    const merged = Object.assign({}, latest, {
      apps: apps.list, manualListings: manual.list, dismissLog: log.list,
      dismissed: mergeSet(base.dismissed, mine.dismissed, latest.dismissed),
      settings: mergeValue(base.settings || {}, mine.settings || {}, latest.settings || {}, 'settings', setPaths) || {},
      ui: mine.ui || latest.ui
    });
    const paths = [...apps.paths, ...manual.paths, ...log.paths, ...setPaths];
    return { merged, conflicts: paths.length, paths };
  }

  /* ---------- profile-vs-job fit and resume keyword coverage (no AI calls; inputs come from a job analysis) ----------
     Simplify does not publish its match formula, and neither does any employer's ATS. This is a transparent, explainable
     equivalent built from the same kinds of ingredients. Three rules keep it honest:
       1. Unknown is not a score. A component the posting or your Profile does not state is left out of the total
          (no free points, not counted as a gap); `coverage` is the share of weight that could be assessed. Below
          MIN_COVERAGE, or with skills unassessable, total is null ("not enough data").
       2. Eligibility is separate: each requirement is meets / fails / unknown / na. Any "fails" makes the verdict
          "blocked" and caps the total, so no other strength can hide it.
       3. A synonym is a match; a related skill is partial credit, labelled "inferred", never chained. */
  const FIT_KEYS = ['skills', 'education', 'experience', 'role', 'location', 'auth'];
  const FIT_LABEL = { skills: 'Skills', education: 'Education', experience: 'Experience level', role: 'Role fit', location: 'Location', auth: 'Work authorization' };
  /* Skills decide most of the Fit. Education and role are near-constant for listings that already passed the feed's
     degree and track filters (almost always 100%), so at 15 + 15 they handed a 1-of-4 skills match a passing score. */
  const FIT_WEIGHTS = { skills: 45, education: 10, experience: 10, role: 10, location: 10, auth: 15 };
  const MIN_COVERAGE = 0.6, BLOCKED_CAP = 35, IMPLIED_CREDIT = 0.5, SKILL_PRIOR = 0.5, SKILL_PRIOR_W = 2;
  /* An eligible job with a sponsorship risk (an internship that will not sponsor later) stays below the 75 "strong fit" band. */
  const RISK_CAP = 70;
  const ALIAS = {
    'database systems': 'databases', 'relational databases': 'databases', 'database': 'databases', 'dbms': 'databases',
    js: 'javascript', 'node': 'node.js', nodejs: 'node.js', ts: 'typescript', py: 'python', postgres: 'postgresql', ml: 'machine learning',
    dl: 'deep learning', sklearn: 'scikit-learn', 'scikit learn': 'scikit-learn', tf: 'tensorflow', k8s: 'kubernetes', 'google cloud platform': 'gcp',
    'google cloud': 'gcp', 'amazon web services': 'aws', 'microsoft azure': 'azure', 'ms sql server': 'sql server', 'microsoft sql server': 'sql server',
    mssql: 'sql server', 'ab testing': 'a/b testing', 'a/b tests': 'a/b testing', 'data viz': 'data visualization', 'visualization': 'data visualization',
    'natural language processing': 'nlp', 'large language models': 'llms', llm: 'llms', 'prompting': 'prompt engineering', 'cplusplus': 'c++',
    'version control': 'git', 'object oriented programming': 'oop', 'object-oriented': 'oop', 'object oriented': 'oop', 'convolutional neural network': 'cnn', 'convolutional neural networks': 'cnn', cnns: 'cnn', 'object-oriented programming': 'oop', 'object-oriented design': 'oop',
    'rest': 'rest apis', 'restful apis': 'rest apis', 'rest api': 'rest apis', 'etl/elt': 'etl', 'elt': 'etl', 'ms excel': 'excel', 'microsoft excel': 'excel',
    'golang': 'go', 'html5': 'html', 'css3': 'css', 'reactjs': 'react', 'react.js': 'react', 'powerbi': 'power bi', 'statistical analysis': 'statistics',
  };
  /* A combined claim is a direct claim of each part. */
  const EXPANDS = { 'c/c++': ['c', 'c++'], 'html/css': ['html', 'css'] };
  /* Having the left one suggests the right one: one level only, partial credit, shown as inferred. */
  const IMPLIES = { git: ['version control', 'version control systems'], tfs: ['version control', 'version control systems'], 't-sql': ['sql'], 'sql server': ['sql', 'databases'], postgresql: ['sql'], mysql: ['sql'], sqlite: ['sql'],
    pandas: ['python', 'data analysis'], numpy: ['python'],
    /* A class-based language used for real work shows object-oriented programming; a test framework shows unit testing. */
    java: ['oop'], 'c++': ['oop'], 'c#': ['oop'], swift: ['oop'], pytest: ['unit testing', 'software testing', 'test automation'], 'integration testing': ['software testing'], 'scikit-learn': ['machine learning'], pytorch: ['deep learning'],
    tensorflow: ['deep learning'], 'deep learning': ['machine learning'], textcnn: ['deep learning'], 'doc2vec': ['nlp'],
    tableau: ['data visualization'], plotly: ['data visualization'], matplotlib: ['data visualization'], 'claude api': ['llms'], 'openai api': ['llms'], 'llm agent evaluation and benchmarking': ['llms'] };
  function nk(s) {
    let k = String(s || '').toLowerCase().replace(/[“”"']/g, '').replace(/\s*&\s*/g, ' and ').replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '');
    return ALIAS[k] || k;
  }
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordRe = (k, flags) => new RegExp('(^|[^a-z0-9+#])' + escRe(k) + '($|[^a-z0-9+#])', flags);
  function splitTerms(s) {
    const out = [];
    for (const part of String(s || '').split(/[,;|]|\band\b/)) {
      const m = /^([^()]*)\(([^)]*)\)\s*$/.exec(part.trim());
      if (m) { out.push(m[1].trim()); out.push(...m[2].split(/[,/]/).map((x) => x.trim())); } else out.push(part.trim());
    }
    return out.filter((x) => x && x.length < 40);
  }
  /* 'Java | Python | C++' (one requirement, any option) -> ['Java', 'Python', 'C++']; a plain term -> [term]. */
  const anyOf = (t) => {
    let x = String(t || '');
    const m = /^[^(|]*\(([^()]*\|[^()]*)\)\s*$/.exec(x); if (m) x = m[1]; // "Scripting (Bash | Python)" -> the options inside
    return x.split('|').map((y) => y.trim()).filter(Boolean);
  };
  /* set: direct claims; implied: skill -> the direct claim that suggests it; no: do-not-claim. */
  function skillSet(profile, settings) {
    profile = profile || {};
    const raw = [...((settings || {}).mySkills || [])];
    for (const s of profile.skills || []) raw.push(...splitTerms(s.value));
    for (const sec of ['experience', 'projects', 'leadership', 'education']) for (const e of profile[sec] || []) if (!e.hidden) raw.push(...splitTerms(e.tech));
    /* Courses you took ("Probabilistic Algorithms and Data Structures", "Machine Learning") are knowledge you can claim,
       shown as "from coursework": weaker evidence than a job or project, stronger than a bare skills line. */
    const course = new Set();
    for (const e of profile.education || []) if (!e.hidden) for (const c of splitTerms(e.coursework)) { const k = nk(c.replace(/^(intro(duction)? to|fundamentals of|advanced|applied|graduate)\s+/i, '')); if (k) { raw.push(k); course.add(k); } }
    const no = new Set((profile.notYet || []).flatMap(splitTerms).map(nk));
    const set = new Set(), implied = new Map();
    const add = (k) => { if (!k || no.has(k) || set.has(k)) return; set.add(k); for (const x of EXPANDS[k] || []) add(x); };
    for (const r of raw) add(nk(r));
    for (const k of set) for (const x of IMPLIES[k] || []) if (!set.has(x) && !no.has(x) && !implied.has(x)) implied.set(x, k);
    /* Evidence: where the Profile shows the skill used. 'work' (a job's tech or confirmed points) beats 'project'
       (a project or course project) beats 'listed' (only a skills line or coursework). Recruiters weigh shown use more
       than a listed skill, so the match score does too. */
    const blob = (secs) => secs.flatMap((sec) => (profile[sec] || []).filter((e) => !e.hidden).flatMap((e) => [e.tech, e.title, e.name, e.context,
      ...(e.points || []).filter((p) => !p.confirm).map((p) => p.text)])).filter(Boolean).join(' \n ').toLowerCase();
    const work = ' ' + blob(['experience']) + ' ', proj = ' ' + blob(['projects', 'leadership']) + ' ';
    const formsOf = (k) => [k, ...Object.keys(ALIAS).filter((x) => ALIAS[x] === k)];
    const depth = new Map();
    for (const k of set) {
      const f = formsOf(k), inW = f.some((x) => wordRe(x).test(work)), inP = !inW && f.some((x) => wordRe(x).test(proj));
      depth.set(k, inW ? 'work' : inP ? 'project' : course.has(k) ? 'course' : 'listed');
    }
    for (const [k, v] of Object.entries(EXPANDS)) if (set.has(k)) for (const x of v) if (depth.get(x) === 'listed') depth.set(x, depth.get(k));
    return { set, implied, no, depth };
  }
  const DEPTH_CREDIT = { work: 1, project: 0.9, course: 0.8, listed: 0.7 };
  const DEPTH_LABEL = { work: 'used at work', project: 'used in a project', course: 'from coursework', listed: 'listed only' };
  /* Evidence level of a skill you have: 'work' | 'project' | 'listed' | 'implied' | null. */
  function skillDepth(term, S) {
    const h = credited(term, S);
    if (h !== 'direct') return h;
    if (!S.depth) return 'work';
    const k = nk(term);
    if (S.depth.has(k)) return S.depth.get(k);
    let best = null;
    if (k.length >= 4) { const re = wordRe(k); for (const x of S.set) if (x.length >= 4 && (re.test(x) || wordRe(x).test(k))) { const d = S.depth.get(x); if (!best || DEPTH_CREDIT[d] > DEPTH_CREDIT[best]) best = d; } }
    return best || 'listed';
  }
  /* Words that make a requirement longer without asking for anything more ("Python programming", "SQL skills"). */
  const FILLER = new Set(['and', 'or', 'of', 'in', 'for', 'with', 'the', 'a', 'an', 'to', 'skills', 'skill', 'experience', 'knowledge', 'proficiency',
    'familiarity', 'understanding', 'fundamentals', 'basics', 'concepts', 'principles', 'programming', 'development', 'developing', 'language', 'languages',
    'tools', 'tooling', 'techniques', 'methods', 'framework', 'frameworks', 'libraries', 'library', 'model', 'models', 'modeling', 'strong', 'solid', 'good',
    'working', 'hands-on', 'practical', 'applied', 'basic', 'advanced', 'etc', 'related', 'similar', 'such', 'as', 'using', 'use', 'general']);
  /* 'direct' | 'implied' | 'partial' | null. 'partial': the requirement names one of your skills plus something more
     specific ("React Native" for React, "Azure Data Factory" for Azure): weighed like an inferred skill, never as having it. */
  function hasSkill(term, S) {
    const k = nk(term);
    if (!k || !S) return null;
    if (S.no && S.no.has(k)) return null;
    if (S.set.has(k)) return 'direct';
    let part = null;
    if (k.length >= 4) {
      const re = wordRe(k);
      for (const x of S.set) {
        if (x.length < 4) continue;
        if (re.test(x)) return 'direct'; // your skill is the more specific one ("SQL Server" covers "SQL")
        if (wordRe(x).test(k)) {
          const rest = k.replace(wordRe(x, 'g'), ' ').split(/[^a-z0-9+#.-]+/).filter((w) => w && !FILLER.has(w));
          if (!rest.length) return 'direct';
          if (!part) part = x;
        }
      }
    }
    if (S.implied && S.implied.has(k)) return 'implied';
    if (part) { if (!S.via) S.via = new Map(); S.via.set(k, part); return 'partial'; }
    return null;
  }
  /* What you have that suggests an inferred or partial skill (for "inferred from …"). */
  const inferredFrom = (term, S) => { const k = nk(term); return (S.implied && S.implied.get(k)) || (S.via && S.via.get(k)) || ''; };
  /* hasSkill, with a partial match counted as inferred: for the Fit's credit, never for claiming it on a page. */
  const credited = (term, S) => { const h = hasSkill(term, S); return h === 'partial' ? 'implied' : h; };
  /* Something you can truthfully put on a page: a direct or implied skill, not a partial one. */
  const claimable = (term, S) => { const h = hasSkill(term, S); return h === 'direct' || h === 'implied'; };
  const ym = (s) => { const m = /^(\d{4})-(\d{2})/.exec(s || ''); return m ? +m[1] * 12 + (+m[2] - 1) : null; };
  const ymText = (s) => { const v = ym(s); return v === null ? '' : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][v % 12] + ' ' + Math.floor(v / 12); };
  const NOW_FUTURE = /authorized\s+to\s+work\s+in\s+the\s+(united\s+states|u\.?s\.?a?\.?)[^.]{0,40}\bnow\s+and\s+in\s+the\s+future|(not|never)\s+(now\s+or\s+in\s+the\s+future\s+)?require\s+(employer\s+|visa\s+|immigration\s+)?sponsorship|without\s+(the\s+)?(need\s+for\s+)?(current\s+or\s+future\s+)?(employer\s+|visa\s+)?sponsorship/i;
  /* "Candidates on CPT or OPT are not eligible", "This role does not accept OPT candidates". Mirrors fetcher.OPT_EXCLUDED. */
  const OPT_EXCLUDED = /\b(CPT|OPT|F-?1)\b[^.]{0,60}\b(not|ineligible|unable)\b[^.]{0,30}\b(eligible|accept\w*|consider\w*|sponsor\w*|support\w*)|\b(not|cannot|can't|unable to|do(es)? not|will not|won't)\s+(be\s+able\s+to\s+)?(accept|consider|support|hire|employ)\w*[^.]{0,40}\b(CPT|OPT|F-?1)\b|\bineligible\b[^.]{0,40}\b(CPT|OPT|F-?1)\b|\b(CPT|OPT|F-?1)\b[^.]{0,60}\bineligible\b/i;
  /* "CPT and OPT students are welcome", "F-1 students on CPT are eligible": checked sentence by sentence, never a negated one. */
  const OPT_WELCOME = /\b(CPT|OPT|F-?1)\b[^.]{0,60}\b(welcome|eligible|encouraged|accept(ed)?|consider(ed)?)\b/i;
  const optWelcome = (t) => String(t || '').split(/(?<=[.!?;])\s+/).some((x) => OPT_WELCOME.test(x) && !OPT_EXCLUDED.test(x) && !/\b(not|no|never|ineligible|unable|cannot)\b/i.test(x));
  /* Wording that really is about sponsorship ("will not sponsor", "now and in the future", H-1B), as opposed to the
     plain "open to candidates legally authorized to work in the United States", which an F-1 student on CPT/OPT meets. */
  const SPONSOR_WORDS = /sponsor|visa|h-?1b|immigration|green card|permanent resid|now\s+and\s+in\s+the\s+future|now\s+or\s+in\s+the\s+future|\bfuture\b/i;
  const AUTH_ONLY = /(legally\s+)?(authori[sz]ed|eligible|permitted)\s+to\s+work\s+(in|for)\s+(the\s+)?(united\s+states|u\.?s\.?a?\b)|(u\.?s\.?|united\s+states)\s+work\s+authori[sz]ation/i;
  /* The sponsorship status the fit uses. A model that read the plain authorization sentence as "no sponsorship" is
     corrected here, so older saved analyses are judged right without re-running Claude. */
  function authStatus(spo) {
    spo = spo || {};
    const raw = spo.status || 'not_stated', evd = String(spo.evidence || '');
    if (['not_stated', 'cpt_opt_ok', ''].includes(raw) && NOW_FUTURE.test(evd + ' ' + (spo.note || ''))) return 'no_sponsorship';
    if (raw === 'no_sponsorship' && evd && !SPONSOR_WORDS.test(evd) && AUTH_ONLY.test(evd)) return 'auth_required';
    if (raw === 'not_stated' && AUTH_ONLY.test(evd) && !SPONSOR_WORDS.test(evd)) return 'auth_required';
    return raw;
  }
  /* Red flags the model wrote from the same misreading ("likely excludes F-1 students") are dropped with it. */
  const AUTH_FLAG = /authori[sz]|sponsor|visa|f-?1|international|cpt|opt\b|citizen/i;
  function redFlagsFor(a) {
    a = a || {};
    const flags = Array.isArray(a.redFlags) ? a.redFlags : [];
    return authStatus(a.sponsorship) === 'auth_required' ? flags.filter((x) => !AUTH_FLAG.test(String(x)) || OPT_EXCLUDED.test(String(x))) : flags;
  }
  const isInternship = (role, a) => /\bintern(ship)?s?\b|\bco-?op\b|\bsummer\s+(analyst|associate)\b/i.test(String(role || '')) || /\bintern/i.test(String(((a || {}).timing || {}).term || '')) || /intern/i.test(String(((a || {}).audience || {}).enrollment || '')) || (!role && /intern/i.test(String((a || {}).summary || '')));
  /* Country of a job location, from its text: "London, UK" -> United Kingdom, "Markham, ON" -> Canada,
     "Austin, TX" / "Remote in USA" -> United States. null when the text does not say. */
  const COUNTRIES = [['United Kingdom', /\b(united kingdom|u\.?k\.?|england|scotland|wales|london|manchester|cambridge, uk|darlington)\b/i], ['Canada', /\bcanada\b|toronto|vancouver|montr[eé]al|waterloo|markham|ottawa|calgary|winnipeg/i],
    ['Ireland', /\bireland\b/i], ['Germany', /\bgermany\b|berlin|munich|m[üu]nchen|frankfurt|hamburg/i], ['France', /\bfrance\b|\bparis\b/i], ['Netherlands', /netherlands|amsterdam|eindhoven|veldhoven/i],
    ['Switzerland', /switzerland|z[üu]rich|geneva|lausanne/i], ['Spain', /\bspain\b|madrid|barcelona/i], ['Poland', /\bpoland\b|warsaw|krak[oó]w/i], ['Sweden', /\bsweden\b|stockholm/i], ['Denmark', /denmark|copenhagen/i],
    ['Italy', /\bitaly\b|\bmilan\b|\brome\b/i], ['Japan', /\bjapan\b|tokyo|osaka|kyoto|yokohama/i], ['Taiwan', /taiwan|taipei|hsinchu|taichung|kaohsiung|tainan/i], ['China', /\bchina\b|shanghai|beijing|shenzhen|hangzhou/i],
    ['Hong Kong', /hong kong/i], ['India', /\bindia\b|bangalore|bengaluru|hyderabad|pune|chennai|mumbai/i], ['Singapore', /singapore/i], ['South Korea', /\bkorea\b|seoul/i], ['Israel', /israel|tel aviv|haifa/i],
    ['Mexico', /\bmexico\b|guadalajara|monterrey/i], ['Brazil', /brazil|s[aã]o paulo/i], ['Australia', /australia|sydney|melbourne/i]];
  const US_STATE = /,\s*(A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY])\b/; // case-sensitive: "Paris, TX"
  const US_WORDS = /united states|\bu\.?s\.?a?\b|new mexico|remote\b(?!.*\b(uk|canada|india|europe|emea|apac)\b)/i;
  function countryOf(place) {
    const x = String(place || '');
    if (/,\s*(ON|BC|QC|AB|MB|NS|SK|NB|NL|PE)\b/.test(x)) return 'Canada';
    if (US_STATE.test(x) || /new mexico/i.test(x)) return 'United States';
    for (const [c, re] of COUNTRIES) if (re.test(x)) return c;
    return US_WORDS.test(x) ? 'United States' : null;
  }
  /* All of a job's places are outside the U.S. (and each names its country): the countries, else null. */
  function foreignOnly(places) {
    const ps = (places || []).filter(Boolean); if (!ps.length) return null;
    const cs = ps.map(countryOf); if (cs.some((c) => !c || c === 'United States')) return null;
    return [...new Set(cs)];
  }
  const workCountriesOf = (pref) => (Array.isArray(pref.workCountries) ? pref.workCountries : String(pref.workCountries || '').split(/[,;]/)).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const elig = (key, label, status, detail, evidence) => ({ key, label, status, detail: detail || '', evidence: evidence || '' });
  const known = (x) => x !== null && x !== undefined;

  /* profile: Profile page data; a: job analysis; ctx: { settings, role, track, h1b, h1bYear, locations } */
  function fit(profile, a, ctx) {
    profile = profile || {}; a = a || {}; ctx = ctx || {};
    const s = settingsOf(ctx.settings), pref = profile.preferences || {}, notes = {}, eligibility = [], v = {};
    const w = Object.assign({}, FIT_WEIGHTS, (ctx.settings || {}).fitWeights || {});
    const S = skillSet(profile, ctx.settings);
    // skills
    let req = a.requiredSkills || [], opt = a.preferredSkills || [];
    if (!req.length && !opt.length) {
      /* Older analyses may list no skills: fall back to the concrete tools among the keywords only.
         Work habits (code review, Agile, documentation) are not something a skills list can show. */
      const kw = (a.keywords || []).filter((k) => k.kind === 'tool');
      req = kw.filter((k) => k.importance >= 2).map((k) => k.term); opt = kw.filter((k) => k.importance < 2).map((k) => k.term);
    }
    const uniq = (xs) => { const seen = new Set(); return xs.filter((x) => { const k = nk(x); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
    req = uniq(req); opt = uniq(opt).filter((x) => !req.some((r) => nk(r) === nk(x)));
    /* "Java | Python | C++" is one requirement met by any one option. */
    const label = new Map();
    const depthOf = new Map();
    const kind = new Map([...req, ...opt].map((x) => {
      const ops = anyOf(x);
      if (ops.length < 2) { const d = skillDepth(x, S); if (d && d !== 'implied') depthOf.set(x, d); return [x, credited(x, S)]; }
      const got = ops.map((o) => [o, credited(o, S)]), d = got.filter((g) => g[1] === 'direct'), im = got.filter((g) => g[1] === 'implied');
      label.set(x, d.length ? d.map((g) => g[0]).join(' / ') : im.length ? im[0][0] : ops.join(' or '));
      if (d.length) depthOf.set(x, d.map((g) => skillDepth(g[0], S)).sort((a2, b2) => DEPTH_CREDIT[b2] - DEPTH_CREDIT[a2])[0]);
      return [x, d.length ? 'direct' : im.length ? 'implied' : null];
    }));
    const show = (x) => label.get(x) || x;
    const credit = (x) => kind.get(x) === 'direct' ? DEPTH_CREDIT[depthOf.get(x) || 'work'] : kind.get(x) === 'implied' ? IMPLIED_CREDIT : 0;
    const reqHit = req.filter((x) => kind.get(x)), optHit = opt.filter((x) => kind.get(x));
    const inferred = [...reqHit, ...optHit].filter((x) => kind.get(x) === 'implied').map((x) => ({ term: show(x), from: inferredFrom(show(x), S) }));
    const denom = 2 * req.length + opt.length, haveSkills = S.set.size > 0;
    /* Few listed skills are weak evidence: one matched requirement is not a 100% skills match. The value is pulled
       toward the middle as if one more required skill were half met (weight 2 at 0.5), which matters for postings
       that list one or two skills and fades as the list grows. */
    const rawSkills = denom && haveSkills ? (2 * req.reduce((t, x) => t + credit(x), 0) + opt.reduce((t, x) => t + credit(x), 0)) : null;
    v.skills = rawSkills === null ? null : (rawSkills + SKILL_PRIOR * SKILL_PRIOR_W) / (denom + SKILL_PRIOR_W);
    const thin = denom > 0 && denom <= 3;
    const flagged = [...req, ...opt].filter((x) => S.no.has(nk(x)));
    notes.skills = !denom ? 'The posting lists no concrete skills' : !haveSkills ? 'Your Profile lists no skills yet'
      : `${[req.length ? `${reqHit.length}/${req.length} required` : '', opt.length ? `${optHit.length}/${opt.length} preferred` : ''].filter(Boolean).join(' · ')}${inferred.length ? ` · ${inferred.length} inferred` : ''}${(() => { const l = [...reqHit, ...optHit].filter((x) => depthOf.get(x) === 'listed').length; return l ? ` · ${l} listed only (not shown in a job or project)` : ''; })()}${thin ? ' · few skills listed, so this counts for less' : ''}`;
    // education and graduation window
    const au = a.audience || {}, levels = au.degreeLevels || [];
    const pursuing = pref.degreePursuing || '', held = Array.isArray(pref.degreesHeld) ? pref.degreesHeld : [];
    if (!levels.length) { v.education = null; notes.education = 'Degree not stated'; eligibility.push(elig('degree', 'Degree level', 'na', 'The posting does not state a degree level')); }
    else if (!pursuing) { v.education = null; notes.education = `${levels.join(' / ')} · add your degree in Profile`; eligibility.push(elig('degree', 'Degree level', 'unknown', `Asks for ${levels.join(' / ')}; your Profile does not say which degree you are pursuing`, au.evidence)); }
    else if (levels.indexOf(pursuing) >= 0) { v.education = 1; notes.education = `${levels.join(' / ')} accepted`; eligibility.push(elig('degree', 'Degree level', 'meets', `${pursuing}'s is accepted`, au.evidence)); }
    else if (levels.some((l) => held.indexOf(l) >= 0)) { v.education = 0; notes.education = `Only ${levels.join(' / ')} students; you are in a ${pursuing}'s`; eligibility.push(elig('degree', 'Degree level', 'fails', `Only for ${levels.join(' / ')} students; you are pursuing a ${pursuing}'s`, au.evidence)); }
    else { v.education = 0; notes.education = `Only ${levels.join(' / ')}`; eligibility.push(elig('degree', 'Degree level', 'fails', `Only ${levels.join(' / ')} students`, au.evidence)); }
    const g = ym(pref.graduation), lo = ym(au.gradFrom), hi = ym(au.gradTo);
    const win = au.gradText || [ymText(au.gradFrom), ymText(au.gradTo)].filter(Boolean).join(' – ');
    if (lo === null && hi === null) eligibility.push(elig('graduation', 'Graduation window', 'na', 'No graduation window stated'));
    else if (g === null) eligibility.push(elig('graduation', 'Graduation window', 'unknown', `Window ${win}; add your graduation date in Profile`, au.evidence));
    else {
      const inside = (lo === null || g >= lo) && (hi === null || g <= hi);
      eligibility.push(elig('graduation', 'Graduation window', inside ? 'meets' : 'fails', `Window ${win}; you graduate ${ymText(pref.graduation)}`, au.evidence));
      if (!inside && known(v.education)) v.education = Math.min(v.education, 0.2);
      notes.education += inside ? ' · graduation date fits' : ' · graduation date outside the window';
    }
    if (au.enrollment) {
      /* "Currently pursuing a Master's degree", "must return to school after the internship": answered from your
         degree in progress and graduation date; anything else stays a question for you. */
      const en = String(au.enrollment).toLowerCase(), LV = { Bachelor: /bachelor|undergrad|\bb\.?[sa]\.?\b/, Master: /master|\bm\.?s\.?\b|\bmba\b|graduate (student|program|degree|school)/, PhD: /ph\.?\s?d|doctor/ };
      const named = Object.keys(LV).filter((k) => LV[k].test(en)), mine = pursuing === 'MBA' ? 'Master' : pursuing;
      const returning = /return(ing)? to (school|university|campus|your studies)|continu(e|ing) (your )?(education|studies|degree)|at least one (more |additional )?(semester|quarter|term)|after the internship/.test(en);
      const termY = +((/\b(20\d\d)\b/.exec(((a.timing || {}).term || '') + ' ' + ((a.timing || {}).end || '')) || [])[1] || 0);
      let est = 'unknown', det = au.enrollment;
      if (mine && (named.length ? named.indexOf(mine) >= 0 : /pursu|enrolled|current(ly)?\s+(a\s+)?student|currently attending/.test(en))) { est = 'meets'; det += ` · you are pursuing a ${pursuing}'s`; }
      if (returning) {
        if (g !== null && termY) { const back = g >= termY * 12 + 8; est = back ? (mine && (!named.length || named.indexOf(mine) >= 0) ? 'meets' : est) : 'fails'; det += back ? ` · you graduate ${ymText(pref.graduation)}, after the internship` : ` · you graduate ${ymText(pref.graduation)}, before returning`; }
        else est = 'unknown';
      }
      eligibility.push(elig('enrollment', 'Enrollment', est, det, au.evidence));
    }
    // experience level
    const needY = typeof au.yearsExperience === 'number' ? au.yearsExperience : null;
    const haveY = ['', null, undefined].includes(pref.yearsExperience) ? null : num(pref.yearsExperience, null);
    if (needY === null || needY <= 0) { v.experience = null; notes.experience = 'No minimum experience stated'; }
    else if (haveY === null) { v.experience = null; notes.experience = `Asks for ${needY}+ years; add yours in Profile`; }
    else { v.experience = Math.max(0, Math.min(1, haveY / needY)); notes.experience = `Asks for ${needY}+ years; you have about ${haveY}`; }
    // role: is this one of your target tracks
    const track = ctx.track || inferTrack(ctx.role || '');
    v.role = track === 'Other' ? 0.3 : track === 'Quant' ? 0.5 : s.targets.indexOf(track) >= 0 ? 1 : 0.5;
    notes.role = `${track}${s.targets.indexOf(track) >= 0 ? ' is a target track' : ' is not one of your target tracks'}`;
    // location
    const L = a.location || {}, mode = L.workMode || 'unknown';
    const places = s.places.map((p) => String(p).toLowerCase()), locs = (L.places && L.places.length ? L.places : (ctx.locations || [])).filter(Boolean).map((x) => String(x).toLowerCase());
    const regions = (Array.isArray(pref.regions) ? pref.regions : []).map((r) => String(r).toLowerCase());
    if (!locs.length && mode === 'unknown') { v.location = null; notes.location = 'Location not stated'; }
    else {
      const preferred = (mode === 'remote' && places.some((p) => p.indexOf('remote') >= 0)) || locs.some((x) => places.some((p) => x.indexOf(p) >= 0 || (p === 'tx' && x.indexOf('texas') >= 0)));
      const usLike = locs.some((x) => /,\s*[a-z]{2}\b|united states|\busa?\b/.test(x)) || (mode === 'remote' && !locs.length);
      const inRegion = regions.some((r) => (/united states|^us\b|^usa\b/.test(r) && usLike) || locs.some((x) => x.indexOf(r) >= 0));
      v.location = preferred ? 1 : inRegion ? 0.7 : regions.length ? 0.3 : null;
      notes.location = (mode !== 'unknown' ? mode[0].toUpperCase() + mode.slice(1) + ' · ' : '') + (preferred ? 'a preferred place' : inRegion ? 'inside your regions' : regions.length ? 'outside your regions' : 'add your regions in Profile');
    }
    // work authorization: separate questions, answered only from your Profile (never from name, school or nationality)
    const needs = pref.needsSponsorship === true ? true : pref.needsSponsorship === false ? false : null;
    const usCitizen = pref.usCitizen === true ? true : (pref.usCitizen === false || needs === true) ? false : null;
    const optAns = pref.needsCptOpt !== undefined ? pref.needsCptOpt : pref.cptOpt; // Profile field: "Will you work this internship on CPT or OPT?"
    const usesOpt = optAns === true ? true : optAns === false ? false : null;
    const stem = pref.stemOpt === true;
    const intern = isInternship(ctx.role, a);
    const spo = a.sponsorship || {}, said = (spo.evidence || '') + ' ' + (spo.note || '');
    const st = authStatus(spo);
    const optOut = OPT_EXCLUDED.test(said) || (a.redFlags || []).some((x) => OPT_EXCLUDED.test(String(x)));
    const ev = spo.evidence || '';
    const later = stem ? 'OPT plus the STEM extension (up to 3 years)' : 'OPT (12 months, up to 3 years for a STEM degree)';
    const ref = ctx.h1b || ctx.lca ? ` · reference only: ${[ctx.lca ? `${Number(ctx.lca).toLocaleString('en-US')} tech H-1B filings${ctx.lcaPeriod ? ' in ' + ctx.lcaPeriod : ' in the last 12 months'}` : '', ctx.h1b ? `${Number(ctx.h1b).toLocaleString('en-US')} H-1B approvals${ctx.h1bYear ? ' in ' + ctx.h1bYear : ''}` : ''].filter(Boolean).join(', ')} (employer-wide, not a commitment for this role)` : '';
    if (st === 'citizens_only' || st === 'clearance_required') {
      const what = st === 'citizens_only' ? 'U.S. citizenship required' : 'Security clearance required';
      const stc = usCitizen === false ? 'fails' : (usCitizen === true && st === 'citizens_only') ? 'meets' : 'unknown';
      eligibility.push(elig('citizenship', st === 'citizens_only' ? 'Citizenship' : 'Security clearance', stc, usCitizen === null ? `${what}; your Profile does not say` : what, ev));
    } else eligibility.push(elig('citizenship', 'Citizenship / clearance', 'na', 'Not required by the posting'));
    /* Working this role. An F-1 student on CPT (internship) or OPT is legally authorized to work in the U.S. and needs no
       employer sponsorship for it, so "must be authorized to work in the U.S." is met; only wording that turns away
       CPT/OPT candidates, or citizenship/clearance, blocks the role itself. */
    const wl = intern ? 'Work authorization for this internship' : 'Work authorization for this role';
    const cpt = intern ? 'CPT' : 'OPT';
    if (optOut) eligibility.push(elig('cptopt', wl, usesOpt === true ? 'fails' : usesOpt === false ? 'meets' : 'unknown', 'The posting does not accept CPT/OPT candidates', ev));
    else if (usesOpt === false) eligibility.push(elig('cptopt', wl, 'na', 'You do not need CPT/OPT'));
    else if (st === 'cpt_opt_ok' || optWelcome(said)) eligibility.push(elig('cptopt', wl, 'meets', 'CPT / OPT welcome', ev));
    else if (st === 'citizens_only' || st === 'clearance_required') eligibility.push(elig('cptopt', wl, usesOpt === true ? 'fails' : 'unknown', 'CPT/OPT does not meet a citizenship or clearance requirement', ev));
    else if (usesOpt !== true) eligibility.push(elig('cptopt', wl, 'unknown', 'Not stated in the posting'));
    else if (st === 'auth_required') eligibility.push(elig('cptopt', wl, 'meets', `Asks for U.S. work authorization: an F-1 student on ${cpt} is authorized, with no employer sponsorship needed`, ev));
    else if (st === 'no_sponsorship') eligibility.push(elig('cptopt', wl, 'risk', `You can work it on ${cpt} without sponsorship, but recruiters often screen out anyone who answers “Yes” to the future-sponsorship question. Ask the recruiter or apply with a referral`, ev));
    else if (st === 'sponsors') eligibility.push(elig('cptopt', wl, 'meets', `Says it sponsors visas; ${cpt} covers the ${intern ? 'internship' : 'start'}`, ev));
    else eligibility.push(elig('cptopt', wl, 'meets', `No restriction stated; ${cpt} covers ${intern ? 'an internship' : 'the start of a job'} unless the posting says otherwise`));
    /* After graduation. For an internship this is about a return offer, not about doing the internship, so it is a risk,
       never a blocker. For a full-time role that needs sponsorship it still blocks. */
    const sl = intern ? 'Sponsorship after graduation (return offer)' : 'Future sponsorship (H-1B)';
    if (needs === false) eligibility.push(elig('sponsorship', sl, st === 'no_sponsorship' ? 'meets' : 'na', st === 'no_sponsorship' ? 'Says no sponsorship; you do not need it' : 'You do not need sponsorship'));
    else if (st === 'sponsors') eligibility.push(elig('sponsorship', sl, 'meets', 'Says it sponsors visas', ev));
    else if (st === 'no_sponsorship') eligibility.push(intern
      ? elig('sponsorship', sl, needs === true ? 'risk' : 'unknown', `Says it will not sponsor now or in the future. A return offer would rely on ${later}, with no H-1B from this employer`, ev)
      : elig('sponsorship', sl, needs === true ? 'fails' : 'unknown', 'Requires work authorization without sponsorship, now and in the future', ev));
    else eligibility.push(elig('sponsorship', sl, intern ? 'na' : 'unknown', (intern ? 'Not stated · matters only for a return offer' : 'Not stated') + ref));
    const authFails = eligibility.some((e) => ['citizenship', 'cptopt', 'sponsorship'].includes(e.key) && e.status === 'fails');
    const authRisk = eligibility.some((e) => ['cptopt', 'sponsorship'].includes(e.key) && e.status === 'risk');
    /* Silence ("not stated") stays unscored: no gap and no bonus. Only what the posting says moves the score. */
    v.auth = authFails ? 0 : needs === false && !optOut ? 1 : st === 'sponsors' ? 1 : st === 'cpt_opt_ok' ? 0.95
      : authRisk ? (intern ? 0.35 : 0.2) : st === 'auth_required' && usesOpt === true ? 0.85 : null;
    notes.auth = ({ sponsors: 'Sponsors visas', cpt_opt_ok: 'CPT / OPT welcome', no_sponsorship: 'No future sponsorship', citizens_only: 'Citizens only', clearance_required: 'Clearance required', auth_required: 'U.S. work authorization (CPT/OPT counts)' })[st] || 'Not stated';
    if (optOut) notes.auth += ' · CPT/OPT not accepted';
    else if (st === 'no_sponsorship' && intern && usesOpt === true) notes.auth += ' · internship OK on CPT, return-offer risk';
    if ((st === 'not_stated' || st === 'auth_required') && ctx.h1b) notes.auth += ` · ${Number(ctx.h1b).toLocaleString('en-US')} H-1B approvals on record (reference)`;
    /* Outside the U.S.: CPT and OPT authorize U.S. work only, so the U.S. questions above do not apply. What matters is a
       right to work in that country, answered from Profile (countries where you can already work), never guessed. */
    const abroad = foreignOnly(L.places && L.places.length ? L.places : (ctx.locations || []));
    if (abroad) {
      const mine = workCountriesOf(pref), ok = abroad.some((c) => mine.indexOf(c.toLowerCase()) >= 0), where = abroad.join(' / ');
      for (let i = eligibility.length - 1; i >= 0; i--) if (['cptopt', 'sponsorship'].includes(eligibility[i].key)) eligibility.splice(i, 1);
      eligibility.push(elig('workpermit', 'Right to work in ' + where, ok ? 'meets' : 'risk', ok ? `You can already work in ${where} (Profile)` : `Based in ${where}: CPT/OPT cover U.S. jobs only, so this needs a ${where} work permit or visa${mine.length ? '' : '. If you can already work there, add it in Profile › Work authorization'}`));
      v.auth = authFails ? 0 : ok ? 1 : 0.35;
      notes.auth = ok ? `Outside the U.S. · you can work in ${where}` : `Outside the U.S. · needs a ${where} work permit`;
    }
    // total over the components that could be assessed
    const wt = (k) => Math.max(0, num(w[k], 0));
    let all = 0, kn = 0, got = 0;
    for (const k of FIT_KEYS) { all += wt(k); if (known(v[k])) { kn += wt(k); got += wt(k) * v[k]; } }
    const coverage = all ? kn / all : 0;
    const parts = FIT_KEYS.map((k) => {
      const ok = known(v[k]);
      return { k, label: FIT_LABEL[k], v: ok ? v[k] : null, known: ok, pts: ok && kn ? wt(k) * v[k] / kn * 100 : 0, max: ok && kn ? wt(k) / kn * 100 : 0, weight: all ? wt(k) / all * 100 : 0, note: notes[k] };
    });
    const blockers = eligibility.filter((e) => e.status === 'fails').map((e) => `${e.label}: ${e.detail}`);
    const open = eligibility.filter((e) => e.status === 'unknown'), risks = eligibility.filter((e) => e.status === 'risk');
    let total = kn && coverage >= MIN_COVERAGE && known(v.skills) ? Math.round(got / kn * 100) : null;
    const verdict = blockers.length ? 'blocked' : total === null ? 'insufficient' : open.length || risks.length ? 'check' : 'ok';
    const rawTotal = total;
    if (blockers.length && total !== null) total = Math.min(total, BLOCKED_CAP);
    else if (risks.length && total !== null) total = Math.min(total, RISK_CAP);
    return { total, rawTotal, coverage: Math.round(coverage * 100) / 100, verdict, parts, track, blockers, open: open.map((e) => e.label), risks: risks.map((e) => e.label), authStatus: st, internship: intern, eligibility, flagged,
      skills: { evidence: [...reqHit, ...optHit].map((x) => ({ term: show(x), depth: kind.get(x) === 'implied' ? 'implied' : depthOf.get(x) || 'work', required: req.indexOf(x) >= 0 })), reqHit: reqHit.map(show), reqMiss: req.filter((x) => reqHit.indexOf(x) < 0).map(show), optHit: optHit.map(show), optMiss: opt.filter((x) => optHit.indexOf(x) < 0).map(show), inferred } };
  }

  /* Literal keyword coverage of the resume text: share of the posting's keywords (weighted by importance) that appear
     in a phrase that does not negate them ("no Python experience" does not count). It measures wording, not ability:
     rephrasing can raise it without changing the candidate fit above, and it is not any employer's ATS score. */
  const NEG_BEFORE = /\b(no|not|without|never|lack(?:s|ing)?|zero|non|nor|unfamiliar with)\b[^.;:!?\n]{0,30}$/i;
  function affirmed(form, t) {
    const re = wordRe(form, 'g');
    let m, any = false;
    while ((m = re.exec(t)) !== null) {
      any = true;
      const start = m.index + m[1].length;
      if (!NEG_BEFORE.test(t.slice(Math.max(0, start - 40), start))) return 'yes';
      re.lastIndex = start + 1;
    }
    return any ? 'negated' : 'no';
  }
  function keywordScore(text, keywords) {
    const t = ' ' + String(text || '').toLowerCase().replace(/[ \t]+/g, ' ') + ' ';
    const seen = new Set(), hit = [], miss = [], negated = [];
    let got = 0, all = 0;
    for (const k of keywords || []) {
      const key = nk(k.term);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const wgt = Math.max(0, num(k.importance, 1));
      const forms = [...new Set([key, String(k.term || '').toLowerCase().trim(), ...Object.keys(ALIAS).filter((x) => ALIAS[x] === key)])].filter(Boolean);
      const res = forms.map((f) => affirmed(f, t));
      all += wgt;
      if (res.indexOf('yes') >= 0) { got += wgt; hit.push(k); } else { miss.push(k); if (res.indexOf('negated') >= 0) negated.push(k); }
    }
    return { score: all ? Math.round(got / all * 100) : 0, hit, miss, negated };
  }

  /* Token-free check of a resume bullet or letter sentence against the Profile facts it cites: numbers and years that
     are not in the facts, tools the facts do not mention (even ones from another experience), "Led"/"Managed" verbs or
     an "independently" claim the facts do not support. It cannot prove a sentence true: [] means nothing detected. */
  const NUM_RE = /\d[\d,]*(?:\.\d+)?/g;
  /* "three BPM forms" in a Profile fact backs "3 BPM forms" in a bullet (resumes write counts as digits). Mirrors ai.NUM_WORDS. */
  const NUM_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const numsOf = (t) => new Set([...(String(t || '').match(NUM_RE) || []).map((n) => n.replace(/,/g, '').replace(/\.0+$/, '')),
    ...(String(t || '').match(new RegExp('\\b(' + NUM_WORDS.join('|') + ')\\b', 'gi')) || []).map((w) => String(NUM_WORDS.indexOf(w.toLowerCase()) + 2))]);
  /* (number, first 4 letters of the next word): "a 12-week internship" -> "12|week". Mirrors num_pairs in ai.py. */
  const numPairs = (t) => new Set([...String(t || '').matchAll(/(\d[\d,]*(?:\.\d+)?)(?:\s*|-)([A-Za-z]+)/g)].map((m) => [...numsOf(m[1])][0] + '|' + m[2].slice(0, 4).toLowerCase()));
  const LEAD_VERB = /^\s*(led|lead|managed|spearheaded|owned|directed|headed|architected|supervised|oversaw)\b/i;
  const LEAD_FACT = /\b(lead|led|leader|leading|manag|own(ed|er)?|direct|head|architect|supervis|oversaw|mentor|coordinat)/i;
  const SOLO = /\b(independently|single-?handedly|solely|on my own|by myself|sole (developer|engineer|author|owner))\b/i;
  const TEAM = /\b(team|we|our|together|collaborat\w*|co-?(built|developed|wrote|authored)|teammates?|classmates?|colleagues|partner)\b/i;
  /* Category words a bullet may use when its cited facts name a tool of that kind ("deep learning" for a PyTorch
     TextCNN). Mirrors CATEGORY_BACKING in ai.py. */
  const CATEGORY_BACKING = {
    'deep learning': /pytorch|tensorflow|keras|textcnn|\bcnn\b|lstm|neural|transformer/i,
    'machine learning': /scikit-learn|sklearn|pytorch|tensorflow|\bsvm\b|regression|classif|clustering|textcnn|deep learning|random forest/i,
    nlp: /jieba|doc2vec|nltk|tokeniz|text classif|language model|\bllm|word2vec|bert/i,
    llms: /claude|\bgpt|\bllm|openai|language model|codex/i,
    cnn: /textcnn|\bcnn\b|convolutional/i,
    python: /pandas|numpy|scipy|matplotlib|plotly|pytorch|scikit-learn|tkinter|pytest|jupyter|nltk|networkx/i, // Python libraries
  };
  /* Items on a resume's Technical Skills line that nothing in your Profile backs: not a skill you list or imply, not
     named in any entry, point or course, and not a category one of your tools belongs to. */
  function unsupportedSkills(value, profile, settings) {
    profile = profile || {};
    const S = skillSet(profile, settings);
    const blob = ' ' + JSON.stringify([profile.skills, profile.experience, profile.projects, profile.leadership, profile.education, profile.certifications]).toLowerCase() + ' ';
    /* "SQL (joins, window functions)": the parts inside brackets are items too. Each word of an item must appear in the
       Profile in some form ("code review" ~ "code reviews", "evaluation" ~ "evaluated"). */
    const stem = (w) => w.replace(/(ations?|ings?|ions?|ed|es|s)$/, '');
    const seen = (w) => wordRe(w).test(blob) || (stem(w).length >= 4 && blob.indexOf(stem(w)) >= 0);
    const flat = String(value || '').replace(/\(([^()]*)\)/g, ', $1').replace(/[()]/g, ' ');
    return splitTerms(flat).filter((item) => {
      const k = nk(item), raw = String(item).toLowerCase().trim();
      const h = hasSkill(item, S);
      if (!k || k.length < 2 || (h && h !== 'partial')) return false;
      if (wordRe(k).test(blob) || wordRe(raw).test(blob)) return false;
      if (CATEGORY_BACKING[k] && CATEGORY_BACKING[k].test(blob)) return false;
      const words = raw.split(/[^a-z0-9+#]+/).filter((w) => w.length >= 3 && !/^(and|the|for|with|of)$/.test(w));
      return !(words.length && words.every(seen));
    });
  }
  /* postingText (letters only): a number the posting itself states with the same word ("12-week") is about the job. */
  function factCheck(text, sourceText, S, postingText) {
    const out = [], t = String(text || ''), src = String(sourceText || '');
    if (!src.trim()) return t.trim() ? ['No Profile fact is cited'] : [];
    const have = numsOf(src);
    if (postingText) { const pp = numPairs(postingText); for (const k of numPairs(t)) if (pp.has(k)) have.add(k.split('|')[0]); }
    const extra = [...numsOf(t)].filter((n) => !have.has(n));
    const years = extra.filter((n) => /^(19|20)\d\d$/.test(n)), nums = extra.filter((n) => !/^(19|20)\d\d$/.test(n));
    if (nums.length) out.push(`${nums.length > 1 ? 'Numbers' : 'Number'} ${nums.slice(0, 3).join(', ')} not in the cited facts`);
    if (years.length) out.push(`${years.length > 1 ? 'Years' : 'Year'} ${years.slice(0, 3).join(', ')} not in the cited facts`);
    const tl = ' ' + t.toLowerCase() + ' ', sl = ' ' + src.toLowerCase() + ' ';
    for (const name of SKILL_NAMES) {
      const k = nk(name);
      if (k.length < 3 && !/[+#]/.test(k)) continue; // "R", "Go", "C": too ambiguous in prose
      const forms = [k, name.toLowerCase(), ...Object.keys(ALIAS).filter((x) => ALIAS[x] === k)];
      if (!forms.some((f) => wordRe(f).test(tl)) || forms.some((f) => wordRe(f).test(sl)) || (CATEGORY_BACKING[k] && CATEGORY_BACKING[k].test(src))) continue;
      if (S && S.no && S.no.has(k)) out.push(`${name} is on your Do-not-claim list`);
      else if (S && !claimable(name, S)) out.push(`${name} is not in your Profile`);
      else out.push(`${name} is not in the cited facts (it may belong to another experience)`);
    }
    if (LEAD_VERB.test(t) && !LEAD_FACT.test(src)) out.push(`“${t.trim().split(/\s+/)[0]}” claims more than the cited facts`);
    if (SOLO.test(t) && TEAM.test(src)) out.push('Says the work was done alone; the cited facts describe team work');
    return out;
  }

  /* ---------- resume score: how ready this resume is for this posting (0-100) ----------
     Five parts, each 0-1, weighted: Match 35 (the posting's required and preferred skills that you truly have and that
     the resume shows), Impact 25 (bullets with a number; bullets that open with an action verb), Clarity 15 (length,
     vague phrases, repeated openers), Format 15 (one page at a readable size, density, 2-5 bullets per entry, LinkedIn,
     section order) and Truth 10 (bullets whose cited Profile facts do not back them). A part that cannot be assessed
     (no analysis, no layout yet) is left out and the rest is rescaled. Every lost point comes with a fix. */
  const RS_WEIGHTS = { match: 35, impact: 25, clarity: 15, format: 15, truth: 10 };
  const UNBACKED_CAP = 84; // just under "Strong" (85)
  const RS_LABEL = { match: 'Match', impact: 'Impact', clarity: 'Clarity', format: 'Format', truth: 'Truth' };
  const WEAK_START = /^(responsible|duties|tasks?|was|were|is|are|i|my|the|a|an|worked on|helped|assisted|in charge|participated)\b/i;
  /* A bullet that says what changed (a percentage, "from 78% to 80%", "cut … by 3", accuracy, latency), not only how big
     the work was (team size, record counts). Recruiters read outcomes as impact; scale alone is context. */
  const OUTCOME = /\d+(?:\.\d+)?\s?%|\b\d+(?:\.\d+)?\s?[x×]\b|\bfrom\b[^,;]{0,40}\bto\b\s*[~≈]?\d|\b(?:reduc|increas|improv|rais|cut|sav|boost|accelerat|shorten|lower|grew|grow|decreas|eliminat|doubl|halv|sped|speed)\w*\b[^.;]{0,60}\d|\b(?:accuracy|latency|throughput|error rate|recall|precision|f1|runtime|speed-?up|uptime|conversion)\b/i;
  const GERUND = /^[A-Za-z]+ing\b/;
  const PRESENT_OPENER = /^(build|develop|design|create|write|lead|manage|implement|analy[sz]e|train|test|maintain|improve|optimi[sz]e|collaborate|use|work|support|conduct|perform|deploy|automate|integrate|research|evaluate|engineer|architect|coordinate|present)s?\b/i;
  const VAGUE = /\b(responsible for|helped( to)?|assisted (with|in)|worked on|various|a variety of|etc\.?|successfully|effectively|utilized|participated in|duties included)\b/i;
  /* The posting's deciding requirements, each with the first bullet on the page that proves it (DESIGN.md §31).
     Required skills first, then preferred, then the posting's most important tools; at most 10. Status:
     proven (a bullet says it), listed (only in Technical Skills), add (yours in the Profile, not on the page),
     gap (not in the Profile). A proving bullet in the lower half of the page is marked, since recruiters skim the top. */
  function requirementMap(m, ctx) {
    ctx = ctx || {};
    const a = ctx.analysis, S = ctx.skills; if (!a) return null;
    const secs = ((m && m.sections) || []).filter((x) => !x.hidden);
    const bullets = [];
    for (const x of secs) if (x.kind === 'entries' && x.key !== 'education') for (const e of x.entries || []) if (!e.hidden) for (const b of e.bullets || []) if (!b.hidden && String(b.text || '').trim()) bullets.push({ b, e, t: ' ' + String(b.text).toLowerCase().replace(/[ \t]+/g, ' ') + ' ' });
    const skillT = ' ' + secs.filter((x) => x.kind === 'skills').flatMap((x) => (x.lines || []).filter((l) => !l.hidden).map((l) => `${l.label}: ${l.value}`)).join('\n').toLowerCase() + ' ';
    const forms = (term) => { const k = nk(term); return [...new Set([k, String(term || '').toLowerCase().trim(), ...Object.keys(ALIAS).filter((x) => ALIAS[x] === k)])].filter(Boolean); };
    const says = (ops, t) => ops.some((o) => forms(o).some((f) => affirmed(f, t) === 'yes'));
    const items = [], seen = new Set();
    const add = (term, req) => { const ops = anyOf(term); const key = ops.map(nk).join('|'); if (!key || seen.has(key) || items.length >= 10) return; seen.add(key); items.push({ term, ops, req }); };
    (a.requiredSkills || []).forEach((x) => add(x, true));
    (a.preferredSkills || []).forEach((x) => add(x, false));
    (a.keywords || []).filter((k) => (k.kind === 'tool' || k.kind === 'skill') && num(k.importance, 1) >= 3).forEach((k) => add(k.term, false));
    const half = Math.ceil(bullets.length / 2);
    const rows = items.map((it) => {
      const i = bullets.findIndex((x) => says(it.ops, x.t));
      const mine = S ? it.ops.filter((o) => { const h = hasSkill(o, S); return h && h !== 'partial'; }) : [];
      const label = it.ops.length > 1 ? it.ops.join(' or ') : it.term;
      if (i >= 0) return { term: label, req: it.req, status: 'proven', bullet: bullets[i].b.id, text: bullets[i].b.text, entry: String(bullets[i].e.title || '').split(',')[0], low: i >= half && bullets.length > 3 };
      if (says(it.ops, skillT)) return { term: label, req: it.req, status: 'listed' };
      return { term: label, req: it.req, status: mine.length ? 'add' : 'gap', have: mine[0] || '' };
    });
    const req = rows.filter((r) => r.req);
    return { rows, required: req.length, provenRequired: req.filter((r) => r.status === 'proven').length };
  }
  function resumeScore(m, ctx) {
    ctx = ctx || {};
    const a = ctx.analysis || null, S = ctx.skills || null, L = ctx.layout || null, flagged = new Set(ctx.flagged || []);
    const secs = ((m && m.sections) || []).filter((x) => !x.hidden);
    const lines = [];
    for (const x of secs) {
      lines.push(x.text || '', ...(x.lines || []).filter((l) => !l.hidden).map((l) => `${l.label}: ${l.value}`), ...(x.items || []));
      for (const e of x.entries || []) if (!e.hidden) lines.push(e.title, e.subtitle, ...(e.lines || []), ...(e.bullets || []).filter((b) => !b.hidden).map((b) => b.text));
    }
    const t = ' ' + lines.filter(Boolean).join('\n').toLowerCase().replace(/[ \t]+/g, ' ') + ' ';
    const bullets = [];
    for (const x of secs) if (x.kind === 'entries' && x.key !== 'education') for (const e of x.entries || []) if (!e.hidden) for (const b of e.bullets || []) if (!b.hidden && String(b.text || '').trim()) bullets.push({ b, e, sec: x });
    const v = {}, notes = {}, fixes = [];
    const fix = (k, text, ref, gain) => fixes.push({ k, text, ref: ref || null, gain: gain || 1 });
    const shown = (term) => { const k = nk(term); return [...new Set([k, String(term || '').toLowerCase().trim(), ...Object.keys(ALIAS).filter((x) => ALIAS[x] === k)])].filter(Boolean).some((f) => affirmed(f, t) === 'yes'); };
    // match
    if (a && S) {
      const items = [], seen = new Set();
      const add = (term, w, req) => { const ops = anyOf(term); const key = ops.map(nk).join('|'); if (!key || seen.has(key)) return; seen.add(key); items.push({ term, ops, w, req }); };
      (a.requiredSkills || []).forEach((x) => add(x, 2, true));
      (a.preferredSkills || []).forEach((x) => add(x, 1, false));
      (a.keywords || []).filter((k) => (k.kind === 'tool' || k.kind === 'skill') && num(k.importance, 1) >= 2).forEach((k) => add(k.term, 1, false));
      let have = 0, got = 0; const miss = [];
      for (const it of items) {
        const mine = it.ops.filter((o) => { const h = hasSkill(o, S); return h && h !== 'partial'; });
        if (!mine.length) continue;
        have += it.w;
        if (it.ops.some(shown)) got += it.w; else miss.push({ term: mine[0], req: it.req, w: it.w });
      }
      v.match = have ? got / have : null;
      notes.match = have ? `${Math.round(got / have * 100)}% of the posting's skills you have are on the page` : 'None of the posting\'s listed skills are in your Profile';
      miss.sort((x, y) => y.w - x.w).forEach((x) => fix('match', `Show “${x.term}”${x.req ? ' (required)' : ''}: you have it, but this resume never says so. Add it to Technical Skills, or to the bullet where you used it`, { goto: 'skills', term: x.term }, x.w * 2));
    } else notes.match = 'Analyze the posting to score the match';
    // impact
    if (bullets.length) {
      const withNum = bullets.filter((x) => /\d/.test(x.b.text)), weak = bullets.filter((x) => WEAK_START.test(x.b.text.trim()));
      const outs = bullets.filter((x) => OUTCOME.test(x.b.text));
      const numShare = withNum.length / bullets.length, outShare = outs.length / bullets.length;
      v.impact = 0.45 * Math.min(1, numShare / 0.5) + 0.3 * Math.min(1, outShare * 3) + 0.25 * (1 - weak.length / bullets.length);
      notes.impact = `${withNum.length} of ${bullets.length} bullets have a number · ${outs.length} show a result · ${bullets.length - weak.length} open with an action verb`;
      if (outShare < 1 / 3) {
        /* Entries with no result yet first: one fix per entry, so the list stays short. */
        const seenE = new Set();
        for (const x of bullets.filter((y) => /\d/.test(y.b.text) && !OUTCOME.test(y.b.text))) {
          if (seenE.has(x.e) || seenE.size >= Math.ceil(bullets.length / 3) - outs.length) continue; seenE.add(x.e);
          fix('impact', 'This number shows scale, not a result. If your Profile has one, say what changed: faster, fewer errors, higher accuracy, time saved', { bullet: x.b.id, text: x.b.text }, 0.8);
        }
      }
      if (numShare < 0.5) {
        const cand = bullets.filter((x) => !/\d/.test(x.b.text)).slice(0, Math.max(1, Math.ceil(bullets.length * 0.5) - withNum.length));
        cand.forEach((x) => fix('impact', 'Add a number your Profile has (users, records, time saved, team size, accuracy) or swap in a quantified point', { bullet: x.b.id, text: x.b.text }, 1));
      }
      weak.forEach((x) => fix('impact', 'Open with an action verb (Built, Designed, Reduced…), not a duty or helper word', { bullet: x.b.id, text: x.b.text }, 1));
    } else notes.impact = 'No bullets yet';
    // clarity
    if (bullets.length) {
      let bad = 0;
      for (const x of bullets) {
        const tx = x.b.text.trim(), why = [];
        if (tx.length > 200) why.push('runs past two lines');
        if (tx.length < 45) why.push('too short to show what you did and why it mattered');
        if (VAGUE.test(tx)) why.push(`vague wording (“${(VAGUE.exec(tx) || [''])[0]}”)`);
        if (/\.$/.test(tx)) why.push('ends with a period');
        { const w = /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?=[\s-][a-z])/i.exec(tx); if (w) why.push(`write “${w[1]}” as a digit (${['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'].indexOf(w[1].toLowerCase()) + 2}) so it stands out`); }
        if (GERUND.test(tx) && !/^(?:engineering|during|bring)\b/i.test(tx)) why.push('opens with an -ing word: use a past-tense verb (Built, Led)');
        else if (!/present|current|now/i.test(String(x.e.date || '')) && PRESENT_OPENER.test(tx)) why.push('present tense for finished work: use the past tense');
        if (why.length) { bad++; fix('clarity', why.join('; '), { bullet: x.b.id, text: tx }, 0.6); }
      }
      const rep = [];
      for (const x of secs) if (x.kind === 'entries') {
        const first = {};
        for (const y of bullets.filter((z) => z.sec === x)) { const w = (y.b.text.trim().split(/\s+/)[0] || '').toLowerCase().replace(/[^a-z-]/g, ''); if (w) (first[w] = first[w] || []).push(y); }
        for (const [w, ys] of Object.entries(first)) if (ys.length > 1) { rep.push(w); ys.slice(1).forEach((y) => fix('clarity', `“${w[0].toUpperCase() + w.slice(1)}” already opens another bullet in ${x.title}: vary the verb`, { bullet: y.b.id, text: y.b.text }, 0.5)); }
      }
      v.clarity = Math.max(0, 1 - (bad + rep.length * 0.5) / bullets.length);
      notes.clarity = bad || rep.length ? `${bad} bullet${bad === 1 ? '' : 's'} to tighten${rep.length ? ` · repeated opener: ${rep.join(', ')}` : ''}` : 'Concise, specific bullets';
    }
    // format
    const checks = [];
    if (L) {
      checks.push([3, L.pages === 1, L.pages === 1 ? 'One page' : `${L.pages} pages`, 'Fit it to one page: hide the least relevant bullets', { action: 'fit1' }]);
      const roomy = L.pages === 1 && L.size >= 10.5 && (L.tight === undefined || L.tight >= 1);
      checks.push([2, roomy, roomy ? `Readable at ${L.size} pt` : `Crowded (${L.size} pt${L.tight < 1 ? ', tight spacing' : ''})`, 'Too dense to skim: hide one or two weaker bullets so it fits at 10.5 pt with normal spacing', { action: 'fit1' }]);
      if (L.pages === 1) checks.push([1, L.fill >= 0.8, `${Math.round(L.fill * 100)}% of the page used`, 'The page has room: turn a hidden bullet back on or add a stronger point', null]);
    }
    const ents = secs.filter((x) => x.kind === 'entries' && x.key !== 'education').flatMap((x) => (x.entries || []).filter((e) => !e.hidden));
    const off = ents.filter((e) => { const n = (e.bullets || []).filter((b) => !b.hidden && String(b.text || '').trim()).length; return n && (n < 2 || n > 5); });
    checks.push([2, !off.length, off.length ? `${off.length} entr${off.length > 1 ? 'ies' : 'y'} outside 2–5 bullets` : '2–5 bullets per entry', 'Give each job or project 2–5 bullets', off.length ? { entry: off[0].id } : null]);
    /* Technical Skills: tools and technologies, each once. A phrase ("LLM agent evaluation and benchmarking") reads as a
       sentence, a repeated item wastes the line, and more than ~30 items reads as a keyword dump. */
    const skSec = secs.find((x) => x.key === 'skills' || x.kind === 'skills');
    if (skSec) {
      const items = [];
      for (const l of (skSec.lines || []).filter((y) => !y.hidden)) for (const it of splitTerms(String(l.value || '').replace(/\(([^()]*)\)/g, ', $1'))) items.push(it);
      const cnt = new Map(); for (const it of items) { const k = nk(it); cnt.set(k, (cnt.get(k) || 0) + 1); }
      const dups = [...cnt].filter(([, n]) => n > 1).map(([k]) => k), long = items.filter((it) => it.split(/\s+/).length > 4);
      checks.push([1, !dups.length, dups.length ? `Repeated in Skills: ${dups.slice(0, 3).join(', ')}` : 'Each skill listed once', `List ${dups.slice(0, 2).join(', ') || 'each skill'} on one line only`, { goto: 'skills' }]);
      checks.push([1, !long.length, long.length ? `${long.length} skill${long.length > 1 ? 's are phrases' : ' is a phrase'}: “${long[0].slice(0, 40)}”` : 'Skills are tools, not phrases', 'Name the tool or method in a few words; let a bullet describe what you did with it', { goto: 'skills' }]);
      checks.push([1, items.length <= 30, `${items.length} skills listed`, 'Over 30 skills reads as a keyword dump: keep the ones this posting asks for and you can discuss', { goto: 'skills' }]);
    }
    /* Course codes ("COMP 580") mean nothing to a recruiter outside the school: name the course instead. */
    { const code = /\b(?:COMP|CS|CSE|CSIE|ELEC|ECE|EE|STAT|MATH|DSCI|DATA|INFO)\s?\d{3}[A-Z]?\b/.exec(lines.filter(Boolean).join(' ')); // the page text in its own case
      checks.push([1, !code, code ? `Course code “${code[0]}” on the page` : 'Courses named, not coded', 'Write the course name (e.g., “Data Visualization”) instead of its code', null]); }
    /* The header lists each contact item once (a GitHub link also entered as Website used to appear twice). */
    { const parts = String((m && m.header && m.header.contact) || '').split('|').map((x) => x.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '')).filter(Boolean);
      const dup = parts.find((x, i) => parts.indexOf(x) !== i);
      checks.push([1, !dup, dup ? `Header repeats “${dup}”` : 'Header lists each link once', 'Remove the repeated item from the header (Profile › Basics: GitHub and Website hold the same link)', { goto: 'basics' }]); }
    const contact = String((m && m.header && m.header.contact) || '');
    checks.push([1, /linkedin/i.test(contact), 'LinkedIn in the header', 'Add your LinkedIn URL in Profile › Basics', { goto: 'basics' }]);
    const ix = (k) => secs.findIndex((x) => x.key === k || x.kind === k), ex = ix('experience'), sk = ix('skills');
    checks.push([1, ex < 0 || sk < 0 || ex === sk + 1, 'Experience right under Skills', 'Move Professional Experience directly under Technical Skills', null]);
    { let all = 0, ok = 0; for (const [w, pass, , tip, ref] of checks) { all += w; if (pass) ok += w; else fix('format', tip, ref, w * 0.8); } v.format = all ? ok / all : null; notes.format = checks.filter((c) => !c[1]).map((c) => c[2]).join(' · ') || checks.map((c) => c[2]).slice(0, 2).join(' · '); }
    // truth
    if (bullets.length) {
      const f = bullets.filter((x) => flagged.has(x.b.id));
      v.truth = Math.max(0, 1 - f.length / Math.max(3, bullets.length / 3));
      notes.truth = f.length ? `${f.length} bullet${f.length > 1 ? 's' : ''} not backed by the cited Profile facts` : 'Every bullet is backed by its Profile facts';
      f.forEach((x) => fix('truth', 'Not backed by its Profile facts: fix the bullet or add the true fact to your Profile', { bullet: x.b.id, text: x.b.text }, 3));
    }
    let all = 0, got = 0;
    const parts = Object.keys(RS_WEIGHTS).map((k) => { const ok = v[k] !== undefined && v[k] !== null; if (ok) { all += RS_WEIGHTS[k]; got += RS_WEIGHTS[k] * v[k]; } return { k, label: RS_LABEL[k], v: ok ? Math.round(v[k] * 100) / 100 : null, weight: RS_WEIGHTS[k], note: notes[k] || '' }; });
    fixes.sort((x, y) => y.gain - x.gain);
    /* A page that states something your Profile does not back is never "Strong", however well it is written. */
    const unbacked = bullets.filter((x) => flagged.has(x.b.id)).length + (ctx.unbackedSkills || 0);
    let total = all ? Math.round(got / all * 100) : null;
    if (total !== null && unbacked) total = Math.min(total, UNBACKED_CAP);
    return { total, parts, fixes, bullets: bullets.length, unbacked };
  }

  /* The key number of a bullet, bolded like a strong one-page resume does ("10+ Python-based ETL pipelines", "from 78% to
     80%"). Mirrors resume_export.metric_span: [start, end] or null. */
  const METRIC_STOP = new Set(['and', 'or', 'with', 'for', 'to', 'in', 'of', 'on', 'at', 'by', 'from', 'using', 'across', 'into', 'that', 'which', 'the', 'a',
    'an', 'per', 'each', 'than', 'while', 'within', 'over', 'under', 'via', 'as', 'is', 'are', 'was', 'were', 'out', 'including', 'such', 'every', 'all', 'about', 'around', 'between', 'through', 'after', 'before', 'when', 'so', 'because', 'since', 'until']);
  const inParens = (t, i) => (t.slice(0, i).match(/\(/g) || []).length > (t.slice(0, i).match(/\)/g) || []).length;
  function metricSpan(text) {
    const t = String(text || ''); if (!t) return null;
    const ft = /\bfrom\s+[~≈]?\$?\d[\d,]*(?:\.\d+)?[%+]?\s+to\s+[~≈]?\$?\d[\d,]*(?:\.\d+)?[%+]?/gi;
    let m;
    while ((m = ft.exec(t)) !== null) if (!inParens(t, m.index)) return [m.index, m.index + m[0].length];
    const re = /(?<![A-Za-z0-9.,])(\$?\d[\d,]*(?:\.\d+)?(?:[–-]\d[\d,]*(?:\.\d+)?)?)([+%])?((?:-[A-Za-z]+)?)((?:\s+[A-Za-z][A-Za-z-]*){0,4})/g;
    let best = null;
    while ((m = re.exec(t)) !== null) {
      if (inParens(t, m.index)) continue;
      const num = m[1], suf = m[2] || '', hy = m[3] || '', rest = m[4] || '';
      if (/^(19|20)\d\d(?:[–-](19|20)\d\d)?$/.test(num) && !suf) continue;
      const words = [];
      for (const w of rest.trim().split(/\s+/).filter(Boolean)) { if (METRIC_STOP.has(w.toLowerCase())) break; words.push(w); }
      if (!suf && !hy && !words.length && num[0] !== '$') continue;
      let end = m.index + num.length + suf.length + hy.length;
      for (const w of words) end = t.indexOf(w, end) + w.length;
      const team = /^-(person|people|member)s?$/i.test(hy) || (words.length && /^(person|people|members?)$/i.test(words[0]));
      const val = parseFloat(num.replace(/[$,]/g, '')) || 0, rank = [team ? 0 : suf === '%' ? 3 : suf === '+' || num[0] === '$' ? 2 : 1, val]; // a team size is context, not output
      if (!best || rank[0] > best.rank[0] || (rank[0] === best.rank[0] && rank[1] > best.rank[1])) best = { rank, s: m.index, e: end };
    }
    return best ? [best.s, best.e] : null;
  }

  /* What a failed save means for the page. status 0 = the request never reached the server.
     'offline' and 'server' are retried with backoff; 'rejected' and 'corrupt' are not (retrying cannot fix them). */
  function saveFailure(status) {
    if (!status) return 'offline';
    if (status === 409) return 'conflict';
    if (status === 503) return 'corrupt';
    if (status >= 400 && status < 500) return 'rejected';
    return 'server';
  }
  const RETRY_SECONDS = [5, 15, 60];
  const retryDelay = (n) => RETRY_SECONDS[Math.min(Math.max(0, n), RETRY_SECONDS.length - 1)];

  /* ---------- listing skills from the Profile ----------
     The catalog skills (the ones the fetcher can find in posting text) that your Profile shows, so the listing
     priority and the per-job fit read the same skills. Shown in a job or project, or listed under Skills. */
  function profileCatalogSkills(profile, settings) {
    const S = skillSet(profile || {}, Object.assign({}, settings, { mySkills: [] }));
    if (!S.set.size) return null;
    return SKILL_NAMES.filter((k) => { const h = hasSkill(k, S); return h === 'direct' || h === 'implied'; }); // direct or implied (PyTorch implies Deep learning)
  }

  /* ---------- open applications per company ----------
     Many employers cap how many roles one candidate can be considered for at a time (often 2-3), and a recruiter sees
     every application. Counted from saved and active applications; a closed one does not count. */
  const OPEN_STAGES = ['saved', 'applied', 'oa', 'interview', 'offer'];
  const coKey = (c) => String(c || '').toLowerCase().replace(/\b(inc|llc|ltd|corp(oration)?|co|company|the|group|holdings|technologies|technology)\b\.?/g, '').replace(/[^a-z0-9]+/g, '');
  /* ---------- employer checks: E-Verify (you confirm it on USCIS's search) and the H-1B cap ----------
     Stored per company in settings.employers, keyed like coKey ("Amazon.com Inc" and "Amazon" are one employer). */
  const employerKey = (c) => coKey(String(c || '').replace(/\.com\b/gi, ''));
  /* Institutions of higher education file H-1B petitions outside the lottery. A name is only a hint (a for-profit
     school is not exempt, and the College Board is not a school), so the guess reads "likely" and you can override it. */
  function capExemptGuess(name) {
    const s = String(name || '');
    if (/\b(college board|university of phoenix)\b/i.test(s)) return ''; // not a school; a for-profit school
    return /\b(university|universit[äy]t|college|polytechnic institute|institute of technology|school of medicine|medical school)\b/i.test(s) ? 'school' : '';
  }
  function employerFacts(settings, company) {
    const k = employerKey(company), m = (settings && settings.employers) || {}, f = (k && m[k]) || {};
    const guess = f.cap ? '' : capExemptGuess(company);
    return { key: k, everify: f.everify || '', everifyAt: f.everifyAt || '', cap: f.cap || (guess ? 'likely' : ''), capSource: f.cap ? 'you' : guess ? 'name' : '', legal: f.legal || '', sp: f.legal && f.sp ? f.sp : null };
  }
  /* H-1B filings by prevailing-wage level [I, II, III, IV]. Since FY2027 the cap selection gives Level I one entry and
     Level IV four, so the usual level for an employer's tech roles says something about the odds for a new graduate. */
  function wageLevelSummary(levels) {
    if (!Array.isArray(levels)) return null;
    const n = levels.reduce((t, v) => t + (+v || 0), 0); if (!n) return null;
    let top = 0; for (let i = 1; i < 4; i++) if ((+levels[i] || 0) > (+levels[top] || 0)) top = i;
    const roman = ['I', 'II', 'III', 'IV'][top], share = Math.round((+levels[top] || 0) / n * 100);
    return { n, top: top + 1, share, text: `mostly wage Level ${roman} (${share}% of ${n.toLocaleString('en-US')} tech filings; Level ${roman} = ${top + 1} lottery ${top ? 'entries' : 'entry'})` };
  }
  /* ---------- after the internship: can you stay? ----------
     The internship itself is usually workable on CPT; what differs is the path after it (OPT -> STEM OPT, which needs an
     E-Verify employer -> H-1B, where cap-exempt employers skip the lottery). Levels: blocked (the posting turns away
     CPT/OPT), unlikely, possible, strong, unknown. Inputs are facts already on the listing plus what you checked. */
  function pathOf(l, f) {
    if (!l) return null;
    f = f || {};
    const num = (v) => (typeof v === 'number' ? v : null), lca = num(l.lca), h1b = num(l.h1b);
    if (l.sponsor === 'no' && l.hardBlock) return { level: 'blocked', label: 'Not open to you', reasons: ['The posting does not sponsor and turns away CPT/OPT'] };
    const neg = [];
    if (l.sponsor === 'no') neg.push('The posting says it will not sponsor later');
    if (f.everify === 'no') neg.push('Not found in E-Verify, so no STEM OPT extension');
    if (neg.length) return { level: 'unlikely', label: 'Unlikely to stay', reasons: neg };
    const pos = [], capEx = f.cap === 'exempt' || f.cap === 'likely', many = (lca !== null && lca >= 10) || (h1b !== null && h1b >= 10);
    if (capEx) pos.push(f.cap === 'exempt' ? 'Cap-exempt: no H-1B lottery' : 'Likely cap-exempt (a school): no H-1B lottery');
    if (lca !== null && lca > 0) pos.push(`${lca.toLocaleString('en-US')} tech H-1B filings in 12 months`);
    else if (h1b !== null && h1b > 0) pos.push(`${h1b.toLocaleString('en-US')} H-1B approvals`);
    if (f.everify === 'yes') pos.push('Enrolled in E-Verify: STEM OPT possible');
    if (l.sponsor === 'yes') pos.push('The posting welcomes CPT/OPT or offers sponsorship');
    if (capEx || (many && (f.everify === 'yes' || l.sponsor === 'yes'))) return { level: 'strong', label: 'Path to stay', reasons: pos };
    if (pos.length) return { level: 'possible', label: 'Possible path', reasons: many && f.everify !== 'yes' ? [...pos, 'Check E-Verify to be sure'] : pos };
    return { level: 'unknown', label: 'Path unknown', reasons: ['No sponsorship record found and E-Verify not checked'] };
  }
  /* ---------- F-1 work authorization timeline (CPT, OPT, STEM OPT, H-1B seasons) ----------
     Rules from 8 CFR 214.2(f): 12+ months of full-time CPT ends OPT eligibility; OPT is filed from 90 days before to 60
     days after the program end date; STEM OPT is filed up to 90 days before OPT ends, needs an E-Verify employer, and
     adds 24 months; allowed unemployment is 90 days on OPT and 150 with STEM OPT. Dates you have not entered (OPT start)
     are estimated and marked so. Your DSO has the final word. */
  const isoOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
  const isoAdd = (v, days, months) => { const d = new Date(v + 'T00:00:00Z'); if (months) d.setUTCMonth(d.getUTCMonth() + months); if (days) d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  function workAuthPlan(wa, today) {
    wa = wa || {};
    const out = { items: [], alerts: [], cptFullMonths: 0, cptPartMonths: 0, chances: [], authEnd: '' };
    if (wa.status && wa.status !== 'F-1') return out;
    let full = 0, part = 0;
    for (const c of wa.cpt || []) {
      if (!c || !isoOk(c.start) || !isoOk(c.end) || c.end < c.start) continue;
      const d = daysBetween(c.start, c.end) + 1;
      if (c.full) full += d; else part += d;
    }
    out.cptFullMonths = Math.floor(full / 30.44 * 10) / 10; out.cptPartMonths = Math.floor(part / 30.44 * 10) / 10; out.cptFullDays = full;
    if (full >= 365) out.alerts.push(['bad', `${out.cptFullMonths} months of full-time CPT: 12 months or more ends OPT eligibility. Talk to your DSO.`]);
    else if (full >= 274) out.alerts.push(['warn', `${out.cptFullMonths} months of full-time CPT used. At 12 months you lose OPT eligibility.`]);
    const end = wa.programEnd;
    if (!isoOk(end)) return out;
    const optStart = isoOk(wa.optStart) ? wa.optStart : '';
    const optEnd = optStart ? (isoOk(wa.optEnd) ? wa.optEnd : isoAdd(optStart, -1, 12)) : isoAdd(end, 0, 12);
    out.items.push({ key: 'opt-window', title: 'Apply for OPT', from: isoAdd(end, -90), to: isoAdd(end, 60), detail: 'Ask your DSO to recommend OPT in SEVIS, then file Form I-765: from 90 days before your program end date to 60 days after it.' });
    out.items.push({ key: 'opt', title: 'Post-completion OPT', from: optStart || isoAdd(end, 1), to: optEnd, est: !optStart, detail: '12 months of work authorization; up to 90 days of unemployment in total.' });
    let authEnd = optEnd;
    if (wa.stem) {
      authEnd = isoAdd(optEnd, 0, 24);
      out.items.push({ key: 'stem-apply', title: 'Apply for the STEM OPT extension', from: isoAdd(optEnd, -90), to: optEnd, est: !optStart, detail: 'Up to 90 days before OPT ends. The employer must be enrolled in E-Verify and sign Form I-983.' });
      out.items.push({ key: 'stem', title: 'STEM OPT extension', from: isoAdd(optEnd, 1), to: authEnd, est: !optStart, detail: '24 more months; 150 days of unemployment in total across OPT and STEM OPT.' });
    }
    out.authEnd = authEnd;
    /* Each March an employer can register you for the H-1B lottery while you still have time to start by October 1
       (cap-gap bridges OPT to October 1 once a petition is filed). */
    const earliest = isoAdd(end, 0, -6), latest = isoAdd(authEnd, 0, -1);
    for (let y = +end.slice(0, 4) - 1; y <= +authEnd.slice(0, 4); y++) { const m = `${y}-03-01`; if (m >= earliest && m <= latest) out.chances.push(y); }
    if (out.chances.length) out.items.push({ key: 'h1b', title: `H-1B lottery: ${out.chances.length} March season${out.chances.length > 1 ? 's' : ''} (${out.chances.join(', ')})`, from: `${out.chances[0]}-03-01`, to: `${out.chances[out.chances.length - 1]}-03-31`, est: !optStart, detail: 'Your employer registers you in March; USCIS announces the dates. Since FY2027 the odds rise with the offered wage level. Cap-exempt employers (universities, affiliated nonprofits) skip the lottery.' });
    const t = today || '';
    for (const it of out.items) {
      if (it.key === 'h1b') { const next = out.chances.find((y) => `${y}-03-31` >= t); it.state = next === undefined ? 'past' : t >= `${next}-03-01` ? 'now' : daysBetween(t, `${next}-03-01`) <= 45 ? 'soon' : 'later'; if (next !== undefined) it.next = `${next}-03-01`; continue; }
      it.state = it.to < t ? 'past' : it.from <= t ? 'now' : daysBetween(t, it.from) <= 45 ? 'soon' : 'later';
    }
    for (const it of out.items) if ((it.state === 'now' || it.state === 'soon') && ['opt-window', 'stem-apply', 'h1b'].includes(it.key)) out.alerts.push(['warn', `${it.title}: ${it.state === 'now' ? 'open now, until ' + it.to : 'opens ' + (it.next || it.from)}`]);
    return out;
  }
  function companyLoad(apps) {
    const m = new Map();
    for (const a of apps || []) if (OPEN_STAGES.indexOf(a.status) >= 0) { const k = coKey(a.company); if (k) m.set(k, (m.get(k) || 0) + 1); }
    return (company) => m.get(coKey(company)) || 0;
  }

  /* ---------- what is working: reply and progress rates by lever ----------
     Descriptive, from your own applications. A group needs MIN_GROUP applications before a rate is shown, and two
     groups are compared only when both have that many: small samples swing by many points on one reply. */
  const REPLY_STAGES = ['oa', 'interview', 'offer', 'rejected'];
  const MIN_GROUP = 5;
  /* ---------- small-sample statistics ----------
     Wilson 95% interval for a rate (honest at n = 5..50, unlike ±1.96·√(p(1−p)/n)); Fisher's exact test for two rates
     (no large-sample assumption); Spearman rank correlation (ties averaged). */
  function wilson(k, n, z) {
    if (!n) return null; z = z || 1.96;
    const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    return [Math.max(0, c - h), Math.min(1, c + h)];
  }
  function fisherP(a, b, c, d) { // 2x2 [[a, b], [c, d]]: two-sided p-value
    const lf = (n) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; };
    const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
    const pr = (x) => Math.exp(lf(r1) + lf(r2) + lf(c1) + lf(n - c1) - lf(n) - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(r2 - c1 + x));
    const p0 = pr(a); let p = 0;
    for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) { const q = pr(x); if (q <= p0 * (1 + 1e-7)) p += q; }
    return Math.min(1, p);
  }
  function spearman(x, y) {
    const n = Math.min(x.length, y.length); if (n < 3) return null;
    const rank = (a) => { const s = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = Array(a.length); let i = 0; while (i < s.length) { let j = i; while (j + 1 < s.length && s[j + 1][0] === s[i][0]) j++; for (let k = i; k <= j; k++) r[s[k][1]] = (i + j) / 2; i = j + 1; } return r; };
    const rx = rank(x.slice(0, n)), ry = rank(y.slice(0, n)), m = (n - 1) / 2;
    let sxy = 0, sx = 0, sy = 0; for (let i = 0; i < n; i++) { sxy += (rx[i] - m) * (ry[i] - m); sx += (rx[i] - m) ** 2; sy += (ry[i] - m) ** 2; }
    return sx && sy ? sxy / Math.sqrt(sx * sy) : null;
  }

  /* The part of a priority that is about you (role, skills, sponsorship, place), on 0–100, without how new the posting
     is. Fit has no notion of time, so this is the fair half to compare it with. */
  /* Calibration of listing estimates to your own Fit: the median gap (Fit − estimate) over jobs that have both, once
     there are 8 or more, capped at ±15. A median, not a regression: with a few dozen pairs it is robust to one odd job.
     Blocked jobs are left out (their Fit reflects eligibility, not fit). Returns null when there is too little evidence. */
  function calibration(pairs, minN) {
    const d = (pairs || []).filter((p) => p && !p.blocked && typeof p.priority === 'number' && typeof p.fit === 'number').map((p) => p.fit - p.priority).sort((a, b) => a - b);
    if (d.length < (minN || 8)) return null;
    const m = d.length % 2 ? d[(d.length - 1) / 2] : (d[d.length / 2 - 1] + d[d.length / 2]) / 2;
    return { n: d.length, off: Math.max(-15, Math.min(15, Math.round(m))) };
  }
  /* Follow-up messages (Dashboard › Needs attention). Pure: the page passes who you are, the application(s), the contact
     and one proof point picked from your Profile. Short on purpose: a recruiter reads it in ten seconds. */
  const jobId = (url) => { const m = String(url || '').match(/[_/-](JR?\d{4,}|R-?\d{5,}|REQ-?\d{4,})\b/i); return m ? m[1].toUpperCase() : ''; };
  function followUpMessage(apps, me, contact, proof, todayIso) {
    const A = (apps || []).filter(Boolean), a = A[0] || {}, first = contact && contact.name ? contact.name.trim().split(/\s+/)[0] : '';
    const roles = A.map((x) => x.role).filter(Boolean), rl = roles.length > 1 ? roles.slice(0, -1).join(', ') + ' and ' + roles[roles.length - 1] : roles[0] || 'internship';
    const d = A.map((x) => x.appliedOn).filter(Boolean).sort()[0] || '';
    const when = d ? ` on ${new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}` : '';
    const id = A.map((x) => jobId(x.url)).filter(Boolean)[0] || '', nm = (me && me.name) || '[your name]';
    const subject = `${roles.length > 1 ? 'Internship applications' : rl + ' application'}${id ? ` (${id})` : ''} · ${nm}`;
    const ask = 'Is there anything else I can send to help with your review?';
    const body = [`Hi ${first || 'there'},`, '', `I applied for the ${rl} role${roles.length > 1 ? 's' : ''} at ${a.company}${when}.${proof ? ' ' + proof : ''}`, '', ask, '', 'Thank you,', nm,
      [me && me.email, me && me.linkedin].filter(Boolean).join(' | ')].join('\n').replace(/\n+$/, '');
    const short = proof.length <= 120 ? proof : proof.slice(0, proof.slice(0, 117).lastIndexOf(' ')).replace(/[,;:]$/, '') + '…';
    let note = `Hi ${first || 'there'}, I applied for the ${roles.length > 1 ? 'internship roles' : rl + ' role'} at ${a.company}${when}. ${short} Could you point me to the right recruiter, or tell me where my application stands? Thank you, ${nm.split(/\s+/)[0]}`;
    if (note.length > 300) note = note.replace(' ' + short, '');
    return { subject, body, note: note.slice(0, 300), words: body.split(/\s+/).filter(Boolean).length, jobId: id };
  }
  /* One proof sentence from your Profile for a follow-up: the first required skill of the posting that a confirmed
     bullet of yours shows, written as "At <org>, I <bullet>". Unconfirmed points are never used. */
  function proofPoint(profile, required, track) {
    if (!profile) return '';
    /* Entries marked best for this job's track come first (so with no required skills known, an ML role gets an ML
       project rather than whatever is listed first). */
    const E = [...(profile.experience || []).map((e) => ['At ' + shortOrg(e.org || ''), e]), ...(profile.projects || []).filter((e) => !e.hidden).map((e) => ['In my ' + (e.name || 'project') + (/\bprojects?$/i.test(e.name || '') ? '' : ' project'), e])]
      .map((x, i) => [x, i]).sort((a, b) => ((track && (b[0][1].bestFor || []).includes(track)) - (track && (a[0][1].bestFor || []).includes(track))) || a[1] - b[1]).map((x) => x[0]);
    const pts = E.flatMap(([lead, e]) => (e.points || []).filter((p) => p && p.text && p.confirm !== true && (p.kind || 'bullet') === 'bullet').map((p) => [lead, p.text]));
    const has = (t, k) => new RegExp('(^|[^A-Za-z0-9+#])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z0-9+#]|$)', 'i').test(t);
    for (const k of (required || []).filter(Boolean)) {
      const hit = pts.find(([, t]) => has(t, k));
      if (hit) return trimProof(hit[0], hit[1]);
      /* The skill is in an entry's tools line but no bullet names it: that entry's first bullet still shows the work. */
      const e = E.find(([, x]) => has(x.tech || '', k) && (x.points || []).some((p) => p && p.text && p.confirm !== true));
      if (e) return trimProof(e[0], e[1].points.find((p) => p && p.text && p.confirm !== true).text);
    }
    return pts.length ? trimProof(pts[0][0], pts[0][1]) : '';
  }
  const shortOrg = (o) => { const m = String(o).match(/\(([^)]{2,24})\)/); return (m ? m[1] : String(o).replace(/,?\s+(Co\.|Ltd\.?|Inc\.?|LLC|Corp\.?)+/gi, '')).trim(); };
  function trimProof(lead, t) {
    let x = String(t).trim().replace(/\.$/, ''); x = x[0].toLowerCase() + x.slice(1);
    const w = x.split(/\s+/);
    if (w.length > 26) {
      /* Cut long bullets at a clause break (", " outside parentheses), never inside "8,192" or "(e.g., …)". */
      const head = w.slice(0, 26).join(' ');
      let c = -1; for (let i = 0, d = 0; i < head.length; i++) { const ch = head[i]; if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1); else if (ch === ',' && head[i + 1] === ' ' && !d) c = i; }
      x = c > 40 ? head.slice(0, c) : head;
      const o = x.lastIndexOf('('); if (o > x.lastIndexOf(')')) x = x.slice(0, o);
      x = x.replace(/[\s,;:–-]+$/, '');
    }
    return `${lead}, I ${x}.`;
  }
  function priorityNoTime(sc) {
    if (!sc || !sc.parts) return null;
    const rest = sc.parts.filter((p) => p.k !== 'recency'), max = rest.reduce((t, p) => t + p.max, 0);
    if (!max) return null;
    return Math.max(0, Math.min(100, Math.round((rest.reduce((t, p) => t + p.pts, 0) - (sc.pen || 0)) / max * 100)));
  }

  /* How far the listing priority (cheap, from the feed) agrees with the Fit (from the full posting and your Profile)
     on the jobs that have both. rho: Spearman; ci: 95% range by Fisher z with the Fieller (1957) variance 1.06/(n−3);
     top: of the top quarter by priority, how many are also in the top quarter by Fit (chance would give about a quarter). */
  function agreement(pairs) {
    const P = (pairs || []).filter((p) => typeof p.priority === 'number' && typeof p.fit === 'number');
    const n = P.length, rho = spearman(P.map((p) => p.priority), P.map((p) => p.fit));
    if (n < 10 || rho === null) return { n, rho, ci: null, strength: null, top: null };
    const r = Math.max(-0.9999, Math.min(0.9999, rho)), z = 0.5 * Math.log((1 + r) / (1 - r)), se = Math.sqrt(1.06 / (n - 3));
    const ci = [Math.tanh(z - 1.96 * se), Math.tanh(z + 1.96 * se)];
    const q = Math.max(1, Math.round(n / 4));
    const order = (k) => P.map((p, i) => [p[k], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, q).map((x) => x[1]);
    const byFit = new Set(order('fit')), hit = order('priority').filter((i) => byFit.has(i)).length;
    const a = Math.abs(rho), strength = ci[0] <= 0 && ci[1] >= 0 ? 'unclear' : a < 0.3 ? 'weak' : a < 0.5 ? 'moderate' : 'strong';
    return { n, rho, ci, strength, top: { q, hit } };
  }

  function outcomeInsights(apps, opt) {
    opt = opt || {};
    const tailoredOf = opt.tailoredOf || (() => null);
    const hasS = (a, st) => (a.history || []).some((h) => h.s === st) || a.status === st;
    const dateOf = (a, st) => { const h = (a.history || []).find((x) => x.s === st); return h ? h.d : st === 'applied' ? (a.applied || '') : ''; };
    const A = (apps || []).filter((a) => hasS(a, 'applied'));
    const stat = (xs) => {
      const n = xs.length, rep = xs.filter((a) => REPLY_STAGES.some((st) => hasS(a, st))).length;
      const adv = xs.filter((a) => ['oa', 'interview', 'offer'].some((st) => hasS(a, st))).length, iv = xs.filter((a) => hasS(a, 'interview') || hasS(a, 'offer')).length;
      return { n, rep, adv, iv, repRate: n >= MIN_GROUP ? rep / n : null, advRate: n >= MIN_GROUP ? adv / n : null, repCI: n >= MIN_GROUP ? wilson(rep, n) : null, advCI: n >= MIN_GROUP ? wilson(adv, n) : null };
    };
    const levers = [];
    const split = (key, label, fn, names) => {
      const g = {};
      for (const a of A) { const k = fn(a); if (k === null || k === undefined) continue; (g[k] = g[k] || []).push(a); }
      const groups = names.filter(([k]) => g[k]).map(([k, l]) => Object.assign({ k, label: l }, stat(g[k])));
      const ok = groups.filter((x) => x.n >= MIN_GROUP);
      let lead = null, replyTest = null;
      if (ok.length >= 2) {
        /* Compared on progress (assessment or further), not on replies: a rejection is a reply but not a result.
           A lead is named only when Fisher's exact test says the gap is unlikely to be chance (p < 0.05). */
        const by = ok.slice().sort((x, y) => y.advRate - x.advRate), hi = by[0], lo = by[by.length - 1];
        const p = fisherP(hi.adv, hi.n - hi.adv, lo.adv, lo.n - lo.adv);
        if (hi.advRate - lo.advRate >= 0.1 && p < 0.05) lead = { k: hi.k, label: hi.label, gap: Math.round((hi.advRate - lo.advRate) * 100), p };
        const br = ok.slice().sort((x, y) => y.repRate - x.repRate), rh = br[0], rl = br[br.length - 1];
        replyTest = { hi: rh.k, lo: rl.k, p: fisherP(rh.rep, rh.n - rh.rep, rl.rep, rl.n - rl.rep) };
      }
      levers.push({ key, label, groups, lead, replyTest, unknown: A.length - groups.reduce((t, x) => t + x.n, 0) });
    };
    split('resume', 'Resume', (a) => { const t = tailoredOf(a); return t === true ? 'tailored' : t === false ? 'master' : null; },
      [['tailored', 'Tailored to the posting'], ['master', 'Not tailored']]);
    split('speed', 'When you applied', (a) => { const d = daysBetween(a.posted, dateOf(a, 'applied')); return d === null || d < 0 ? null : d <= 7 ? 'early' : 'late'; },
      [['early', 'Within 7 days of posting'], ['late', '8 or more days after posting']]);
    split('referral', 'Referral', (a) => (a.contacts || []).some((c) => c && c.referred) || a.referral ? 'ref' : (a.contacts || []).length ? 'contact' : 'cold', [['ref', 'With a referral'], ['contact', 'With a contact, no referral'], ['cold', 'Cold application']]);
    /* Follow-up: only applications at least 14 days old, so a fresh application is not counted as "not followed up". */
    split('followup', 'Follow-up', (a) => { const d = daysBetween(dateOf(a, 'applied'), opt.today || ''); return (a.followLog || []).length ? 'yes' : d !== null && d >= 14 ? 'no' : null; },
      [['yes', 'Followed up'], ['no', 'No follow-up after 14+ days']]);
    split('track', 'Track', (a) => a.track || null, [['SWE', 'Software Eng.'], ['DE', 'Data Eng.'], ['DA', 'Data Analyst'], ['DS', 'Data Science'], ['BIE', 'BI Engineer']]);
    /* Fit of the analyzed posting when you applied, cut at your own Top and Minimum scores (Settings › Scoring). */
    const fitOf = opt.fitOf || (() => null), cut = opt.fitCut || { top: 75, low: 55 };
    split('fit', 'Fit when you applied', (a) => { const f = fitOf(a); return typeof f !== 'number' ? null : f >= cut.top ? 'strong' : f >= cut.low ? 'fair' : 'weak'; },
      [['strong', `Strong fit (${cut.top}+)`], ['fair', `Fair fit (${cut.low}–${cut.top - 1})`], ['weak', `Weak fit (under ${cut.low})`]]);
    /* Where the job came from: the in-app feed (or typed in), a careers site through the extension, or the Notion import. */
    split('source', 'Where you found it', (a) => a.source === 'notion' ? 'import' : a.source && !['simplify', 'example'].includes(a.source) ? 'site' : 'app',
      [['app', 'New listings or added by hand'], ['site', 'Clipped from a careers site'], ['import', 'Imported from Notion']]);
    /* Reply timing: imported records (Notion) often carry the import day as every date, so a same-day reply there
       is a placeholder, not a fact. Those are left out and counted. */
    let placeholders = 0;
    const waits = A.map((a) => { const first = (a.history || []).filter((h) => REPLY_STAGES.indexOf(h.s) >= 0).map((h) => h.d).sort()[0]; if (!first) return null; const w = daysBetween(dateOf(a, 'applied'), first); if ((w === 0 && a.source === 'notion') || (a.history || []).some((h) => h.d === first && h.est && REPLY_STAGES.indexOf(h.s) >= 0)) { placeholders++; return null; } return w; })
      .filter((x) => x !== null && x >= 0).sort((x, y) => x - y);
    const median = waits.length ? (waits.length % 2 ? waits[(waits.length - 1) / 2] : Math.round((waits[waits.length / 2 - 1] + waits[waits.length / 2]) / 2)) : null;
    const waiting = A.filter((a) => a.status === 'applied' && !REPLY_STAGES.some((st) => hasS(a, st)));
    const today = opt.today || '';
    return { total: stat(A), levers, medianReplyDays: median, replies: waits.length, replyDatePlaceholders: placeholders, waiting: waiting.length,
      waitingOld: today ? waiting.filter((a) => (daysBetween(dateOf(a, 'applied'), today) || 0) > 30).length : 0, minGroup: MIN_GROUP };
  }

  /* ---------- Pay: read a posting's pay, and suggest what to write in "Expected salary" ----------
     Like LinkedIn's and Glassdoor's salary insights, a range the employer posted and an estimate are never mixed:
     every result says its basis. Amounts are compared per hour (U.S. internships are paid hourly; 2,080 hours a year). */
  const HOURS_YEAR = 2080;
  const PER_HOUR = { hour: 1, week: 1 / 40, month: 12 / HOURS_YEAR, year: 1 / HOURS_YEAR };
  const CUR = { '$': 'USD', 'US$': 'USD', USD: 'USD', US: 'USD', 'C$': 'CAD', 'CA$': 'CAD', CAD: 'CAD', '€': 'EUR', EUR: 'EUR', '£': 'GBP', GBP: 'GBP' };
  const MONEY = /((?:USD|CAD|EUR|GBP|US)\s?)?((?:US|CA|C)?\$|€|£)?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(\s?[kK]\b)?(\s?(?:USD|CAD|EUR|GBP)\b)?/g;
  const unitWord = (s) => { const m = /\b(hour(?:ly)?|hr|h)\b|\/\s?(?:hr|h|hour)\b|\b(week(?:ly)?|wk)\b|\b(month(?:ly)?|mo)\b|\/\s?mo\b|\b(year(?:ly)?|yr|annual(?:ly)?|annum|salary)\b/i.exec(s || ''); if (!m) return ''; const w = m[0].toLowerCase(); return /h/.test(w[0] === '/' ? w.slice(1).trim()[0] : w[0]) ? 'hour' : /^w/.test(w) ? 'week' : /^(m|\/\s?mo)/.test(w) ? 'month' : 'year'; };
  const byMagnitude = (v) => v < 300 ? 'hour' : v < 1500 ? 'week' : v < 25000 ? 'month' : 'year';
  const fits = (u, v) => u === 'hour' ? v < 400 : u === 'week' ? v >= 200 && v < 8000 : u === 'month' ? v >= 800 && v < 60000 : v >= 12000;
  const tierOf = (s) => [/\b(bachelor|undergrad|b\.?s\.?\b)/i.test(s) && 'Bachelor', /\b(master|m\.?s\.?\b|graduate|grad student)/i.test(s) && 'Master', /\b(ph\.?\s?d|doctoral)/i.test(s) && 'PhD'].filter(Boolean);
  /* "$32 – $55 Hourly", "$6,500 to $9,500 per month", "115,685.00 USD annually; Seattle: 100,640.00 USD annually" ->
     { lo, hi, unit, currency, hourlyLo, hourlyHi, groups: [{ lo, hi, unit, label, tier }] }, or null when no amount is stated. */
  function parsePay(text) {
    const s = String(text || '');
    if (!s.trim()) return null;
    const toks = [];
    MONEY.lastIndex = 0;
    for (let m; (m = MONEY.exec(s));) {
      if (!m[3] || m[0].trim() === '') { MONEY.lastIndex++; continue; }
      const cur = CUR[(m[2] || '').trim()] || CUR[(m[5] || '').trim()] || CUR[(m[1] || '').trim()] || '';
      let v = parseFloat(m[3].replace(/,/g, '')); if (m[4]) v *= 1000;
      const after = s.slice(m.index + m[0].length, m.index + m[0].length + 2);
      if (/^\s?%/.test(after)) continue;
      toks.push({ v, cur, marked: !!(cur || m[4]), start: m.index + (m[0].length - m[0].trimStart().length), end: m.index + m[0].length });
    }
    // A bare number joined to a marked one by "-", "–" or "to" is part of the same range ("54,600.00 - 104,600.00 USD").
    const CONN = /^\s*(\/\s*(hour|hr|h)\b)?\s*(-|–|—|to)\s*$/i;
    for (let i = 0; i < toks.length; i++) {
      const n = toks[i + 1], p = toks[i - 1];
      if (!toks[i].marked && ((n && n.marked && CONN.test(s.slice(toks[i].end, n.start))) || (p && p.marked && CONN.test(s.slice(p.end, toks[i].start))))) { toks[i].marked = true; toks[i].cur = (n && n.cur) || (p && p.cur) || ''; }
    }
    const T = toks.filter((t) => t.marked && t.v > 0 && !(t.v >= 1900 && t.v <= 2100 && !t.cur));
    if (!T.length) return null;
    const groups = [];
    for (let i = 0; i < T.length; i++) {
      const a = T[i], b = T[i + 1] && CONN.test(s.slice(a.end, T[i + 1].start)) ? T[++i] : null, last = b || a;
      const next = T[i + 1] ? T[i + 1].start : s.length;
      const tail = s.slice(last.end, Math.min(next, last.end + 40)), prevEnd = groups.length ? groups[groups.length - 1].end : 0;
      const head = s.slice(prevEnd, a.start);
      const lo = Math.min(a.v, b ? b.v : a.v), hi = Math.max(a.v, b ? b.v : a.v);
      let unit = unitWord(tail) || unitWord(s.slice(Math.max(prevEnd, a.start - 25), a.start)) || unitWord(s);
      if (!unit || !fits(unit, hi)) unit = byMagnitude(hi);
      const label = head.replace(/^[\s;,.)(]+|[\s:;,(-]+$/g, '').split(/[.;]\s/).pop().slice(-40).trim();
      groups.push({ lo, hi, unit, cur: a.cur || last.cur || 'USD', label, tier: tierOf(head + ' ' + tail), end: last.end });
    }
    const cur = groups[0].cur, same = groups.filter((g) => g.cur === cur);
    const units = [...new Set(same.map((g) => g.unit))];
    const hourly = same.map((g) => [g.lo * PER_HOUR[g.unit], g.hi * PER_HOUR[g.unit]]);
    const r2 = (x) => Math.round(x * 100) / 100;
    return { lo: Math.min(...same.map((g) => g.lo)), hi: Math.max(...same.map((g) => g.hi)), unit: units.length === 1 ? units[0] : 'hour', currency: cur,
      hourlyLo: r2(Math.min(...hourly.map((h) => h[0]))), hourlyHi: r2(Math.max(...hourly.map((h) => h[1]))),
      groups: same.map((g) => ({ lo: g.lo, hi: g.hi, unit: g.unit, label: g.label, tier: g.tier, hourlyLo: r2(g.lo * PER_HOUR[g.unit]), hourlyHi: r2(g.hi * PER_HOUR[g.unit]) })) };
  }
  /* The analysis's structured range (Claude reads it from the posting) when it is usable, else the text parsed here. */
  function payRangeOf(analysis) {
    const a = analysis || {}, r = a.payRange;
    const parsed = parsePay(a.pay);
    if (r && typeof r === 'object' && r.min > 0 && PER_HOUR[r.unit]) {
      const hi = r.max > 0 ? Math.max(r.min, r.max) : r.min, k = PER_HOUR[r.unit], r2 = (x) => Math.round(x * 100) / 100;
      return { lo: r.min, hi, unit: r.unit, currency: (r.currency || 'USD').toUpperCase(), hourlyLo: r2(r.min * k), hourlyHi: r2(hi * k),
        groups: parsed && parsed.groups.length > 1 ? parsed.groups : r.tier ? [{ lo: r.min, hi, unit: r.unit, label: '', tier: [r.tier], hourlyLo: r2(r.min * k), hourlyHi: r2(hi * k) }] : parsed ? parsed.groups : [], from: 'analysis' };
    }
    return parsed ? Object.assign(parsed, { from: 'text' }) : null;
  }
  function quantile(xs, q) { const v = xs.slice().sort((a, b) => a - b); if (!v.length) return null; const i = (v.length - 1) * q, lo = Math.floor(i); return v[lo] + (v[Math.ceil(i)] - v[lo]) * (i - lo); }
  const MIN_PEERS = 5; // same minimum-sample rule as Insights (DESIGN.md §32): no estimate from a handful
  const money = (v, unit) => { const n = unit === 'hour' ? (v >= 100 ? Math.round(v) : Math.round(v * 2) / 2) : Math.round(v / (unit === 'year' ? 500 : 50)) * (unit === 'year' ? 500 : 50); return '$' + n.toLocaleString('en-US', { maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 }); };
  const UNIT_WORD = { hour: 'hour', week: 'week', month: 'month', year: 'year' };
  /* What to write in an "Expected salary" box, from the best evidence available, in this order:
       1. the posting's own range (employer-provided);
       2. other postings from the same company that you have analyzed;
       3. postings for the same track (then all tracks) you have analyzed, once there are 5 or more.
     Where in a range to aim depends on your background: the middle, higher for a Master's or PhD student when the
     posting does not already set a rate by degree, a little higher with a past internship; never above the top or
     below your own stated minimum. Glassdoor found most hires are paid below the middle of a posted range, so the
     answer always leaves room ("flexible"). Returns { basis, label, lo, hi, n, ask, unit, answers[], why[], notes[] }. */
  function payAdvice(o) {
    o = o || {};
    const me = o.background || {}, peers = (o.peers || []).filter((p) => p && p.range && p.range.currency === 'USD' && p.key !== o.key);
    const plausible = peers.filter((p) => { const m = (p.range.hourlyLo + p.range.hourlyHi) / 2; return m >= 10 && m <= 150; });
    const ck = coKey(o.company);
    const sameCo = plausible.filter((p) => ck && coKey(p.company) === ck);
    const sameTrack = plausible.filter((p) => o.track && p.track === o.track);
    let basis = 'none', lo = null, hi = null, mid = null, n = 0, label = '', tierUsed = '';
    const posted = o.posting && o.posting.hourlyLo > 0 ? o.posting : null;
    const deg = me.degree || '';
    if (posted) {
      basis = 'posting'; label = 'From the posting';
      const g = deg && (posted.groups || []).find((x) => (x.tier || []).includes(deg) && (x.tier || []).length < 3);
      if (g) { lo = g.hourlyLo; hi = g.hourlyHi; tierUsed = deg; } else { lo = posted.hourlyLo; hi = posted.hourlyHi; }
    } else if (sameCo.length) {
      basis = 'company'; n = sameCo.length; label = `${n === 1 ? 'Another posting' : n + ' other postings'} at ${o.company}`;
      lo = Math.min(...sameCo.map((p) => p.range.hourlyLo)); hi = Math.max(...sameCo.map((p) => p.range.hourlyHi));
    } else {
      const pool = sameTrack.length >= MIN_PEERS ? sameTrack : plausible.length >= MIN_PEERS ? plausible : null;
      if (pool) {
        basis = pool === sameTrack ? 'track' : 'all'; n = pool.length;
        const mids = pool.map((p) => (p.range.hourlyLo + p.range.hourlyHi) / 2);
        lo = quantile(mids, 0.25); hi = quantile(mids, 0.75); mid = quantile(mids, 0.5);
        label = `Estimate from ${n} ${basis === 'track' ? (o.trackName || o.track) + ' ' : ''}postings you analyzed`;
      }
    }
    const why = [], notes = [];
    if (basis === 'none') return { basis, label: 'No pay information yet', lo, hi, n: plausible.length, ask: null, unit: 'hour', answers: [{ k: 'Expected salary (text box)', v: 'Flexible; I am open to the standard rate for this internship.' }], why: [`The posting states no amount, and ${plausible.length ? `only ${plausible.length} analyzed posting${plausible.length === 1 ? ' has' : 's have'} pay (5 needed for an estimate)` : 'no analyzed posting has pay yet'}.`], notes };
    if (mid === null) mid = (lo + hi) / 2;
    const single = hi - lo < 0.5;
    let pos = 0.5;
    const steps = []; // how the aim was set, step by step, so the number can be checked (DESIGN.md §36)
    if (single) { /* one rate: nothing to aim within */ }
    else {
      steps.push({ k: 'Middle of the range', v: 0.5 });
      if (basis === 'posting' && tierUsed) why.push(`The posting sets a separate range for ${tierUsed}'s students; this uses yours.`);
      else if (/^(Master|PhD|MBA)$/.test(deg)) { pos += 0.15; steps.push({ k: `${deg}'s student in a range shared with undergraduates`, v: 0.15, src: 'NACE: intern pay rises with degree level' }); why.push(`A ${deg}'s student usually sits above the middle of a range shared with undergraduates (NACE: intern pay rises with degree level).`); }
      if ((me.internships || 0) > 0) { pos += 0.05; steps.push({ k: me.internships === 1 ? 'One past internship' : me.internships + ' past internships', v: 0.05 }); why.push(`You have ${me.internships === 1 ? 'a past internship' : me.internships + ' past internships'}.`); }
      if (pos > 0.75) steps.push({ k: 'Capped at 75%, below the top', v: 0.75 - pos });
    }
    pos = Math.min(pos, 0.75);
    let ask = hi - lo < 0.5 ? hi : lo + (hi - lo) * pos;
    if (me.minHourly > 0 && ask < me.minHourly) { ask = me.minHourly; why.push('Raised to the minimum in your Profile.'); }
    ask = ask >= 100 ? Math.round(ask) : Math.round(ask * 2) / 2;
    if (basis === 'posting') {
      if (hi - lo < 0.5) why.unshift('The posting gives one rate; ask for it.');
      else why.unshift(`Aim at about ${Math.round(pos * 100)}% of the way up the posted range: inside it, so the answer never screens you out.`);
      if (posted.unit === 'year') notes.push('The posting states a yearly salary; amounts per hour assume 2,080 hours a year. It may describe the job code rather than the internship.');
      if (posted.hourlyHi > 100) notes.push('Over $100 an hour is usual only at trading firms; check that this range is for the internship.');
    } else if (basis === 'company') why.unshift('This posting states no pay; the company’s other postings are the closest evidence.');
    else why.unshift(`This posting states no pay. The range is the middle half of ${n} postings (median ${money(mid, 'hour')}/hour); it is an estimate, not this employer’s offer.`);
    notes.push('Most new hires are paid below the middle of a posted range (Glassdoor), so expect an offer near the middle and keep “flexible” in the answer.');
    const unit = basis === 'posting' && posted.unit !== 'hour' && posted.unit !== 'week' ? posted.unit : 'hour';
    const conv = (h) => h / PER_HOUR[unit];
    const exact = single && basis === 'posting' ? '$' + (+posted.hi.toFixed(2)).toLocaleString('en-US') : '';
    const askU = exact || money(conv(ask), unit), rangeU = `${money(conv(lo), unit)}–${money(conv(hi), unit)}`;
    const answers = [{ k: `Expected pay (number, per ${UNIT_WORD[unit]})`, v: askU.replace(/[$,]/g, '') }];
    if (unit !== 'hour') answers.push({ k: 'Expected pay (number, per hour)', v: String(ask) });
    answers.push({ k: 'Expected salary (text box)', v: basis === 'posting' && hi - lo >= 0.5
      ? `${askU} per ${UNIT_WORD[unit]}, within the posted range of ${rangeU}. I am flexible and open to discussing the full offer.`
      : basis === 'posting' ? `${askU} per ${UNIT_WORD[unit]}, the posted rate. I am flexible and open to discussing the full offer.`
      : `Around ${askU} per ${UNIT_WORD[unit]}. I am flexible and open to discussing the full offer.` });
    /* What an offer is likely to be: between a quarter of the way up and the middle (Glassdoor: most hires are paid below
       the middle of the posted range, and about 1 in 5 below it). For an estimate, its lower quarter to its median. */
    const likely = single ? { lo: hi, hi } : basis === 'posting' || basis === 'company' ? { lo: lo + (hi - lo) * 0.25, hi: mid } : { lo, hi: mid };
    return { basis, label, lo, hi, mid, n, ask, pos, steps, likely, unit, single, askText: `${askU}/${unit === 'hour' ? 'hr' : unit === 'month' ? 'mo' : 'yr'}`, tier: tierUsed, answers, why, notes };
  }
  /* Market reference for U.S. internships, per hour, from salary sites (checked Dec 17, 2026). Each site measures
     something different: Levels.fyi is self-reported and tech-heavy, Indeed and ZipRecruiter come from job postings,
     Payscale and Salary.com from surveys, NACE from employers. Shown side by side and labelled, never blended into
     one "true" number. Update the numbers here (or in Settings › pay later) when a new season's figures appear. */
  const PAY_MARKET = { checked: '2026-12-17', tracks: {
    SWE: [{ src: 'Levels.fyi', stat: 'median', h: 45, n: 1016, kind: 'self-reported, mostly tech companies', url: 'https://www.levels.fyi/internships/' },
      { src: 'Indeed', stat: 'average', h: 35, lo: 21.86, hi: 56.03, n: 1900, kind: 'job postings', url: 'https://www.indeed.com/salaries/software-engineer-intern-Salaries' },
      { src: 'Payscale', stat: 'median', h: 26.79, lo: 16.98, hi: 44.46, kind: 'survey', url: 'https://www.payscale.com/research/US/Job=Software_Engineering_Intern/Hourly_Rate' }],
    DS: [{ src: 'Salary.com', stat: 'average', h: 35, lo: 33, hi: 39, kind: 'employer survey, 25th–75th', url: 'https://www.salary.com/research/salary/listing/data-scientist-intern-salary' },
      { src: 'Payscale', stat: 'median', h: 24.57, lo: 12, hi: 39.31, kind: 'survey', url: 'https://www.payscale.com/research/US/Job=Data_Science_Intern/Hourly_Rate' }],
    DA: [{ src: 'Salary.com', stat: 'average', h: 34, kind: 'employer survey', url: 'https://www.salary.com/research/salary/listing/data-analyst-intern-salary' },
      { src: 'Payscale', stat: 'median', h: 27.93, lo: 17.01, hi: 42.14, kind: 'survey', url: 'https://www.payscale.com/research/US/Job=Data_Analysis_Intern/Hourly_Rate' },
      { src: 'ZipRecruiter', stat: 'average', h: 22.5, kind: 'job postings', url: 'https://www.ziprecruiter.com/Salaries/Data-Analyst-Intern-Salary' }],
    DE: [{ src: 'ZipRecruiter', stat: 'average', h: 25.4, kind: 'job postings', url: 'https://www.ziprecruiter.com/Salaries/Data-Engineer-Intern-Salary' }],
    BIE: [{ src: 'Indeed', stat: 'average', h: 22.45, lo: 14.48, hi: 34.8, n: 115, kind: 'job postings', url: 'https://www.indeed.com/salaries/business-intelligence-analyst-intern-Salaries' }],
    all: [{ src: 'NACE', stat: 'average', h: 23.35, kind: "employers, bachelor's-level interns", url: 'https://naceweb.org/talent-acquisition/internships/hourly-wage-for-interns-climbs-but-is-down-over-last-10-years-in-real-terms' }],
  } };
  /* A monthly check replaces a track's built-in figures only where it found some; NACE (all interns) stays built in. */
  function mergeMarket(m) {
    if (!m || !m.tracks) return PAY_MARKET;
    const tracks = Object.assign({}, PAY_MARKET.tracks);
    for (const [k, v] of Object.entries(m.tracks)) if (Array.isArray(v) && v.length) tracks[k] = v;
    return { checked: m.checked || PAY_MARKET.checked, tracks, live: true };
  }
  /* { lo, hi, mid, sources } across the sites' central figures for a track (all interns when the track has none). */
  function marketFor(track, market) {
    const M = mergeMarket(market || PAY_MARKET_LIVE.m), src = (M.tracks[track] && M.tracks[track].length ? M.tracks[track] : M.tracks.all) || [];
    if (!src.length) return null;
    const hs = src.map((s) => s.h);
    return { lo: Math.min(...hs), hi: Math.max(...hs), mid: quantile(hs, 0.5), sources: src, track: M.tracks[track] && M.tracks[track].length ? track : 'all', checked: String(M.checked || '').slice(0, 10), live: !!M.live };
  }
  /* Insights › Pay: per track, what your applications' postings pay, what the sites say, what this guide suggests for
     you, what you asked and what offers came. rows: [{ track, range (parsePay shape), asked (hourly), offer (hourly), meta }].
     Every posting is kept as an item with the reason it was or was not counted, so each number can be traced. */
  function payStats(rows, background) {
    const me = background || {}, out = {};
    const posOf = (r) => { if (r.hourlyHi - r.hourlyLo < 0.5) return null; const t = (r.groups || []).find((g) => (g.tier || []).includes(me.degree) && (g.tier || []).length < 3); let p = 0.5; if (!t && /^(Master|PhD|MBA)$/.test(me.degree || '')) p += 0.15; if ((me.internships || 0) > 0) p += 0.05; return Math.min(p, 0.75); };
    const blank = (k) => ({ track: k, n: 0, withPay: 0, mids: [], los: [], his: [], targets: [], likelyLo: [], likelyHi: [], asked: [], offers: [], items: [], excluded: {} });
    for (const x of rows) {
      const k = x.track || 'Other', o = out[k] || (out[k] = blank(k));
      o.n++;
      const it = Object.assign({ track: k, asked: x.asked || 0, offer: x.offer || 0 }, x.meta || {});
      const r = x.range;
      if (!r) it.why = 'No pay stated';
      else if (r.currency !== 'USD') it.why = `Pay in ${r.currency}`;
      else {
        const m = (r.hourlyLo + r.hourlyHi) / 2;
        if (m < 10 || m > 150) it.why = m > 150 ? 'Over $150 an hour (likely a full-time job-code range)' : 'Under $10 an hour (likely not hourly pay)';
        else {
          o.withPay++; o.mids.push(m); o.los.push(r.hourlyLo); o.his.push(r.hourlyHi);
          const p = posOf(r), w = r.hourlyHi - r.hourlyLo;
          const tg = p === null ? r.hourlyHi : r.hourlyLo + w * p; o.targets.push(tg);
          o.likelyLo.push(p === null ? r.hourlyHi : r.hourlyLo + w * 0.25); o.likelyHi.push(p === null ? r.hourlyHi : m);
          Object.assign(it, { counted: true, lo: r.hourlyLo, hi: r.hourlyHi, mid: m, target: tg });
        }
      }
      if (it.why) o.excluded[it.why] = (o.excluded[it.why] || 0) + 1;
      if (x.asked > 0) o.asked.push(x.asked);
      if (x.offer > 0) o.offers.push(x.offer);
      o.items.push(it);
    }
    const sum = (o) => Object.assign(o, { enough: o.withPay >= MIN_PEERS, p25: quantile(o.mids, 0.25), med: quantile(o.mids, 0.5), p75: quantile(o.mids, 0.75),
      min: o.mids.length ? Math.min(...o.mids) : null, max: o.mids.length ? Math.max(...o.mids) : null,
      target: quantile(o.targets, 0.5), likely: o.likelyLo.length ? { lo: quantile(o.likelyLo, 0.5), hi: quantile(o.likelyHi, 0.5) } : null,
      askedMed: o.asked.length >= MIN_PEERS ? quantile(o.asked, 0.5) : null, offerMed: o.offers.length ? quantile(o.offers, 0.5) : null, market: marketFor(o.track) });
    const all = blank('All');
    for (const o of Object.values(out)) { all.n += o.n; all.withPay += o.withPay; for (const f of ['mids', 'los', 'his', 'targets', 'likelyLo', 'likelyHi', 'asked', 'offers', 'items']) all[f].push(...o[f]); for (const [k, v] of Object.entries(o.excluded)) all.excluded[k] = (all.excluded[k] || 0) + v; sum(o); }
    sum(all); all.market = marketFor('all');
    /* The market for your mix of tracks: each track's middle figure, weighted by how many applications you sent there. */
    const wt = Object.values(out).filter((o) => o.market && o.market.track !== 'all');
    const W = wt.reduce((t, o) => t + o.n, 0);
    all.marketMix = W ? { mid: wt.reduce((t, o) => t + o.market.mid * o.n, 0) / W, tracks: wt.length } : null;
    return { tracks: Object.values(out).sort((a, b) => (a.track === 'Other') - (b.track === 'Other') || b.withPay - a.withPay || b.n - a.n), all, minN: MIN_PEERS };
  }
  /* The figures in use: the page sets the last monthly check here (setPayMarket); the built-in table otherwise. */
  const PAY_MARKET_LIVE = { m: null };
  function setPayMarket(m) { PAY_MARKET_LIVE.m = m || null; }
  /* The live market from postings: every posting the tracker has analyzed in a track (not only the ones you sent),
     middle half of their mid-points. Updates whenever more postings are analyzed. */
  function postingMarket(peers, track) {
    const ms = (peers || []).filter((p) => p.range && p.range.currency === 'USD' && (!track || p.track === track)).map((p) => (p.range.hourlyLo + p.range.hourlyHi) / 2).filter((m) => m >= 10 && m <= 150);
    return ms.length >= MIN_PEERS ? { n: ms.length, p25: quantile(ms, 0.25), med: quantile(ms, 0.5), p75: quantile(ms, 0.75) } : { n: ms.length };
  }
  /* A pay text you typed in Profile ("at least $35/hr", "Flexible, no minimum") as a minimum per hour, or 0. */
  function minHourlyOf(text) { if (/no minimum|flexible|open|negotiable/i.test(text || '') && !/\d/.test(text || '')) return 0; const p = parsePay(text); return p ? p.hourlyLo : 0; }

  return { WEIGHT_KEYS, SKILL_NAMES, DEFAULTS, calibration, followUpMessage, proofPoint, jobId, countryOf, foreignOnly, unsupportedSkills, wilson, fisherP, spearman, agreement, priorityNoTime, degreeExcluded, profileCatalogSkills, companyLoad, coKey, workAuthPlan, pathOf, wageLevelSummary, employerKey, capExemptGuess, employerFacts, outcomeInsights, authStatus, redFlagsFor, isInternship, listingIsInternship, inferTrack, degreesOf, sponsorOf, sponsorEvidence, trackOf, daysBetween, components, score, action, cutoffs, merge3, mergeById, mergeSet, mergeObject, mergeDeep, stable,
    FIT_KEYS, FIT_LABEL, FIT_WEIGHTS, MIN_COVERAGE, fit, keywordScore, skillSet, hasSkill, claimable, skillDepth, DEPTH_LABEL, nk, ALIAS,
    resumeScore, requirementMap, RS_WEIGHTS, WEAK_START, VAGUE, OUTCOME, metricSpan, splitTerms, factCheck, OPT_EXCLUDED, saveFailure, retryDelay,
    parsePay, payRangeOf, payAdvice, minHourlyOf, HOURS_YEAR, PAY_MARKET, marketFor, payStats, setPayMarket, mergeMarket, postingMarket };
});
