/* Internship Tracker core: the single source of the scoring formula, track inference and
   three-way merge. Loaded by the page (window.IATCore) and by Node for tests (module.exports).
   fetcher.py mirrors score()/inferTrack() for the terminal; tests/test_parity.py keeps them identical. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IATCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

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
    places: [],              // a new user picks their own in the first-run setup (nothing is assumed)
    /* Skills you can truthfully claim: none until you tick them in the first-run setup or Settings. */
    mySkills: [],
    /* Listing labels are relative: "Apply now" for the top share of today's eligible listings, "Low priority" for the
       bottom share. topScore / minScore are the absolute bands for an analyzed job's Fit. */
    topShare: 15,
    lowShare: 25,
    topScore: 75,
    minScore: 55,
    minHourly: 0,             // lowest pay you'd take, per hour (0 = none): pay below it is flagged, never hidden
    followUpDays: 14,
    staleDays: 45,
    savedStaleDays: 7,
    maxPostAge: 30,           // saved jobs not sent close once their posting is older than this (0 = never)
    autoCloseOld: false,      // on: close them once a day, with Undo; off: the Dashboard asks first
    savedLimit: 15,
    dailyGoal: 3,
    weeklyGoal: 10,
    weeklyMax: 0, // top of a weekly range (25–30); 0 = one number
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
  const isNonTech = T(/product manag|program manag|project manag|product owner|\bdesign(er)?\b|\bUX\b/i);
  const isDataAnalyst = T(/\bdata (?:science )?analy(?:st|tics)/i);
  const isSoftwareJob = T(/software (?:engineer|develop)|application develop/i);
  const isHandsOnHW = T(/hardware|firmware|embedded|fpga|asic|silicon|electronic|high[- ]voltage/i);
  const isMarketing = T(/marketing/i);
  const isPlainData = (s) => /\bdata\b/i.test(s) && !/data cent|data entry/i.test(s);
  const isHW = T(/hardware|electrical|electronic|mechanical|manufactur|sensor|firmware|asic|fpga|silicon|analog|\bRF\b/i);
  const isSoftData = T(/software|data|machine learning|\bML\b/i);
  const isFin = T(/financ|accounting|audit|\btax\b|investment|equity research|credit/i);
  const isDataWord = T(/data|analytics/i);
  const isDA = T(/analyst|analytics|insights/i);
  const isDS = T(/data scien|decision scien|machine learning|reinforcement learning|\bML\b|\bAI\b|artificial intelligence|applied scien|research scien|deep learning|\bNLP\b|computer vision|\bLLM/i);
  const isOther = T(/data cent(?:er|re) (?:infrastructure|facilit|operations|technician)|critical facilit|facilities engineer|failure analysis|reliability (?:stress|test|lab)|stress lab|test integration|hardware|electrical|electronic|mechanical|manufactur|civil|chemical|firmware|\bRF\b|asic|fpga|verification|silicon|analog|power systems|\bsales\b|trader|trading|\bUX\b|supply chain|human resources|legal|nurs|clinical|biomedical|process engineer|quality engineer|test engineer|optic(?:al|s) engineer|photonic|device engineer|component engineer|\bLV architecture|low[- ]voltage|high[- ]voltage|special projects engineer/i);
  const isSWE = T(/software|developer|\bSWE\b|back-?end|front-?end|full[- ]?stack|platform|cloud|devops|\bSRE\b|site reliability|mobile|\biOS\b|android|\bweb\b|engineer/i);

  /* "Engineering Intern - Storage Product Analysis": only the word "engineer" points to software, and the feed does not say
     so either. Half the role points until the posting is read. Mirrors fetcher.vague_role. */
  const isNamedSoftware = T(/software|developer|\bSWE\b|back-?end|front-?end|full[- ]?stack|platform|cloud|devops|\bSRE\b|site reliability|mobile|\biOS\b|android|\bweb\b|\bUI\b|infrastructure|automation|\bdata\b/i);
  const vagueRole = (l) => l.source === 'simplify' && l.category !== 'Software' && !isNamedSoftware(l.role || '') && inferTrack(l.role, l.category || '') === 'SWE';
  function inferTrack(title, category) {
    const t = title || '';
    if (isBI(t)) return 'BIE';
    if (isDE(t)) return 'DE';
    if (isQuant(t) || category === 'Quant') return 'Quant';
    if (isDataAnalyst(t)) return 'DA';
    if (isNonTech(t)) return 'Other';
    if (isMarketing(t) && !/software (?:engineer|develop)/i.test(t)) return 'Other';
    if (isHW(t) && !isSoftData(t)) return 'Other';
    if (isFin(t) && !isDataWord(t)) return 'Other';
    if (isDA(t)) return 'DA';
    if (isDS(t)) return 'DS';
    if (isSoftwareJob(t) && !isHandsOnHW(t)) return 'SWE';
    if (isOther(t)) return 'Other';
    if (isSWE(t)) return 'SWE';
    if (isPlainData(t)) return 'DA';
    return 'Other';
  }

  /* ---------- scoring ---------- */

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
  /* A preferred place fits a location as whole words, never inside another word: "CA" was found in "Chicago" and "NY" in
     "Sunnyvale". A two-letter state code counts after a comma ("Austin, TX"), at either end in capitals ("Austin TX",
     "TX - Dallas"), or as the state's name. Same rule as fetcher.place_hit (tests/test_parity.py). */
  const STATE_NAMES = { al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california', co: 'colorado', ct: 'connecticut', de: 'delaware', dc: 'district of columbia', fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois', in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland', ma: 'massachusetts', mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri', mt: 'montana', ne: 'nebraska', nv: 'nevada', nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico', ny: 'new york', nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon', pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina', sd: 'south dakota', tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia', wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming' };
  const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function placeHit(place, loc) {
    const p = String(place || '').toLowerCase().trim(), raw = String(loc || '').trim(), x = raw.toLowerCase();
    if (!p) return false;
    if (Object.prototype.hasOwnProperty.call(STATE_NAMES, p)) {
      const P = p.toUpperCase();
      return new RegExp(',\\s*' + p + '(?![a-z0-9])').test(x) || new RegExp('^' + P + '(?![A-Za-z0-9])|[\\s/-]' + P + '$').test(raw) || new RegExp('(^|[^a-z])' + STATE_NAMES[p] + '($|[^a-z])').test(x);
    }
    return new RegExp('(^|[^a-z0-9])' + reEsc(p) + '($|[^a-z0-9])').test(x);
  }
  const locationsOf = (l) => Array.isArray(l.locations) && l.locations.length ? l.locations : (l.location ? [l.location] : []);
  const num = (x, d) => { const n = Number(x); return Number.isFinite(n) ? n : d; };

  function settingsOf(s) {
    s = s || {};
    return {
      targets: Array.isArray(s.targets) ? s.targets : DEFAULTS.targets,
      places: Array.isArray(s.places) ? s.places : DEFAULTS.places,
      mySkills: Array.isArray(s.mySkills) ? s.mySkills : DEFAULTS.mySkills,
      workCountries: workCountriesOf({ workCountries: s.workCountries })
    };
  }

  /* What a listing says before anyone has read the posting closely: its field, the catalog skills it names, and what it says
     about sponsorship and place. Facts only, no points. Mirrored by fetcher.signals (tests/test_parity.py). */
  function signals(l, settings) {
    const s = settingsOf(settings), found = Array.isArray(l.skillsFound) ? l.skillsFound : [], mine = new Set(s.mySkills);
    const sp = sponsorOf(l), noSponsor = sp === 'no';
    /* Hard: CPT/OPT turned away, or a non-internship that will not sponsor. An internship that only says it will not
       sponsor later is still workable on CPT. */
    const hard = noSponsor && (!!l.optExcluded || !listingIsInternship(l));
    /* Outside the U.S. (every place names another country): CPT/OPT do not apply, so it needs a local work permit unless
       Profile lists that country. */
    const abroad = foreignOnly(locationsOf(l)), permit = !!abroad && !abroad.some((c) => s.workCountries.indexOf(c.toLowerCase()) >= 0);
    return { track: trackOf(l), matched: found.filter((k) => mine.has(k)), missing: found.filter((k) => !mine.has(k)), noSponsor, hard,
      friendly: !noSponsor && !abroad && (sp === 'yes' || !!l.friendly), abroad, permit };
  }
  /* The same facts in the shape of an analysis, so that one formula, fit(), scores both. */
  const EITHER = { 'C/C++': 'C | C++', 'HTML/CSS': 'HTML | CSS' }; // one catalog name for two skills: having either one meets it
  const LEVEL_OF = { "Bachelor's": 'Bachelor', "Master's": 'Master', PhD: 'PhD', MBA: 'MBA' };
  function factsOf(l, sig) {
    let levels = degreesOf(l).map((d) => LEVEL_OF[d]).filter(Boolean);
    const role = String(l.role || '');
    if (!levels.length && /\bph\.?\s?d\b|\bdoctoral\b/i.test(role) && !/master|\bm\.?s\.?\b|bachelor|undergrad/i.test(role)) levels = ['PhD'];
    return { rough: true, requiredSkills: (Array.isArray(l.skillsFound) ? l.skillsFound : []).map((k) => EITHER[k] || k), preferredSkills: [], audience: { degreeLevels: levels },
      sponsorship: { status: sig.noSponsor ? 'no_sponsorship' : sig.friendly ? 'cpt_opt_ok' : 'not_stated', evidence: l.optExcluded ? 'We do not accept CPT or OPT candidates' : '', note: '' },
      location: { places: [], workMode: 'unknown' }, redFlags: [] };
  }
  /* The estimated match: fit() on what the listing alone says. Same parts, weights and limits as the match after an
     analysis; only the reading is rougher. profile may be missing (first run): the skills ticked at setup stand in.
     prior: your usual skills value (0..1), used when a posting's skills could not be read. skills: skillSet(profile), when many are scored at once. */
  function score(l, settings, profile, prior, skills) {
    const c = signals(l, settings), vague = vagueRole(l);
    const f = fit(profile || {}, factsOf(l, c), { settings, role: l.role, track: c.track, locations: locationsOf(l), h1b: l.h1b, h1bYear: l.h1bYear, lca: l.lca, lcaPeriod: l.lcaPeriod,
      intern: listingIsInternship(l), vague, skills, skillsPrior: typeof prior === 'number' ? prior : SKILL_PRIOR });
    const k = f.skills, read = c.matched.length + c.missing.length > 0;
    const flags = [];
    if (c.friendly) flags.push('CPT/OPT friendly');
    if (c.noSponsor) flags.push(c.hard ? (l.optExcluded ? 'CPT/OPT not accepted' : 'No sponsorship') : 'No future sponsorship');
    if (c.permit) flags.push(`Needs a ${c.abroad.join(' / ')} work permit`);
    if (Array.isArray(l.months) && l.months[0] > 4) flags.push(`${l.months[0] === l.months[1] ? l.months[0] : l.months.join('–')} months long`); // runs into the fall semester
    if (vague) flags.push('Field not clear from the title');
    if (l.source === 'simplify' && !l.textRead) flags.push('Text not read');
    /* What rules most students on a visa out counts even before the Profile says so; "I need no sponsorship" lifts it. */
    const free = ((profile || {}).preferences || {}).needsSponsorship === false;
    const cap = c.hard && !free ? BLOCKED_CAP : (c.noSponsor || c.permit) && !free ? RISK_CAP : 100;
    return { total: Math.min(cap, f.total === null ? 0 : f.total), parts: f.parts, fit: f, track: c.track, abroad: c.abroad, permit: c.permit,
      matched: read ? [...k.reqHit, ...k.optHit] : [], missing: read ? [...k.reqMiss, ...k.optMiss] : [], skillsRead: read,
      sponsor: c.noSponsor ? 'no' : c.friendly ? 'yes' : 'unknown', hardBlock: c.hard && !free, flags };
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
    if (scored.hardBlock || (scored.sponsor === 'no' && scored.hardBlock === undefined) || scored.total < min) return ['low', 'Weaker match'];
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
    const people = mergeById(base.people, mine.people, latest.people, 'id');
    const setPaths = [];
    const merged = Object.assign({}, latest, {
      apps: apps.list, manualListings: manual.list, dismissLog: log.list, people: people.list,
      dismissed: mergeSet(base.dismissed, mine.dismissed, latest.dismissed),
      settings: mergeValue(base.settings || {}, mine.settings || {}, latest.settings || {}, 'settings', setPaths) || {},
      ui: mine.ui || latest.ui
    });
    const paths = [...apps.paths, ...manual.paths, ...log.paths, ...people.paths, ...setPaths];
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
  const ROLE_NAME = { SWE: 'Software Engineering', DE: 'Data Engineering', DA: 'Data Analysis', DS: 'Data Science', BIE: 'Business Intelligence' };
  const FIT_LABEL = { skills: 'Skills', education: 'Education', experience: 'Experience level', role: 'Role', location: 'Location', auth: 'Work authorization' };
  /* Skills decide most of the Fit. Education and role are near-constant for listings that already passed the feed's
     degree and track filters (almost always 100%), so at 15 + 15 they handed a 1-of-4 skills match a passing score. */
  const FIT_WEIGHTS = { skills: 45, education: 10, experience: 10, role: 10, location: 10, auth: 15 };
  /* One table of weights for every score in the app (Settings › Scoring). */
  const fitWeights = (settings) => Object.assign({}, FIT_WEIGHTS, (settings || {}).fitWeights || {});
  const MIN_COVERAGE = 0.6, BLOCKED_CAP = 35, IMPLIED_CREDIT = 0.5, SKILL_PRIOR = 0.5, SKILL_PRIOR_W = 2;
  /* An eligible job with a sponsorship risk (an internship that will not sponsor later) stays below the 75 "strong fit" band. */
  const RISK_CAP = 70;
  /* Missing most of the required skills is a weak fit whatever the degree, place and visa say. */
  const GAP_CAP = 50, GAP_SHARE = 0.4, GAP_MIN_REQ = 3;
  const ALIAS = {
    'database systems': 'databases', 'relational databases': 'databases', 'database': 'databases', 'dbms': 'databases',
    js: 'javascript', 'node': 'node.js', nodejs: 'node.js', ts: 'typescript', py: 'python', postgres: 'postgresql', ml: 'machine learning',
    dl: 'deep learning', sklearn: 'scikit-learn', 'scikit learn': 'scikit-learn', tf: 'tensorflow', k8s: 'kubernetes', 'google cloud platform': 'gcp',
    'google cloud': 'gcp', 'amazon web services': 'aws', 'microsoft azure': 'azure', 'ms sql server': 'sql server', 'microsoft sql server': 'sql server',
    mssql: 'sql server', 'ab testing': 'a/b testing', 'a/b tests': 'a/b testing', 'data viz': 'data visualization', 'visualization': 'data visualization',
    'natural language processing': 'nlp', 'large language models': 'llms', llm: 'llms', 'prompting': 'prompt engineering', 'cplusplus': 'c++',
    'version control': 'git', 'object oriented programming': 'oop', 'object-oriented': 'oop', 'object oriented': 'oop', 'convolutional neural network': 'cnn', 'convolutional neural networks': 'cnn', cnns: 'cnn', 'object-oriented programming': 'oop', 'object-oriented design': 'oop',
    'rest': 'rest apis', 'restful apis': 'rest apis', 'rest api': 'rest apis', 'api': 'apis', 'llm api': 'llm apis', 'etl/elt': 'etl', 'elt': 'etl', 'ms excel': 'excel', 'microsoft excel': 'excel',
    /* The names the reader uses for skills postings word in several ways (fetcher.MORE_SKILLS). */
    'agentic ai': 'ai agents', 'ai agent': 'ai agents', 'llm agents': 'ai agents', 'agentic workflows': 'ai agents', 'agentic systems': 'ai agents', 'retrieval-augmented generation': 'rag', 'retrieval augmented generation': 'rag',
    'generative ai': 'llms', genai: 'llms', 'gen ai': 'llms', 'data analytics': 'data analysis', scrum: 'agile', 'agile methodologies': 'agile', 'agile development': 'agile', 'data warehouse': 'data warehousing', 'data warehouses': 'data warehousing',
    'cloud computing': 'cloud platforms', cloud: 'cloud platforms', 'cloud services': 'cloud platforms', 'cloud technologies': 'cloud platforms', 'cloud infrastructure': 'cloud platforms', 'microservice': 'microservices', 'microservices architecture': 'microservices',
    'time series analysis': 'time series', 'time-series analysis': 'time series', 'time-series': 'time series', 'ms office': 'microsoft office', 'office 365': 'microsoft office', 'ci/cd pipelines': 'ci/cd', 'shell scripting': 'bash', 'unix/linux': 'linux', 'linux/unix': 'linux', unix: 'linux',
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
    tableau: ['data visualization'], plotly: ['data visualization'], matplotlib: ['data visualization'], 'claude api': ['llms', 'llm apis', 'llm api', 'apis', 'api integration'], 'openai api': ['llms', 'llm apis', 'llm api', 'apis', 'api integration'], aws: ['cloud platforms', 'cloud'], azure: ['cloud platforms', 'cloud'], gcp: ['cloud platforms', 'cloud'], 'llm agent evaluation and benchmarking': ['llms'] };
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
    /* One list of skills: your Profile. The skills ticked at setup count only until the Profile has any of its own, so a
       tick you forgot about can never show as "in your Profile" (a MATLAB tick once did). */
    const raw = [];
    for (const s of profile.skills || []) raw.push(...splitTerms(s.value));
    for (const sec of ['experience', 'projects', 'leadership', 'education']) for (const e of profile[sec] || []) if (!e.hidden) raw.push(...splitTerms(e.tech));
    /* Courses you took ("Probabilistic Algorithms and Data Structures", "Machine Learning") are knowledge you can claim,
       shown as "from coursework": weaker evidence than a job or project, stronger than a bare skills line. */
    const course = new Set();
    for (const e of profile.education || []) if (!e.hidden) for (const c of splitTerms(e.coursework)) { const k = nk(c.replace(/^(intro(duction)? to|fundamentals of|advanced|applied|graduate)\s+/i, '')); if (k) { raw.push(k); course.add(k); } }
    if (!raw.length) raw.push(...((settings || {}).mySkills || []));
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
  const DEPTH_LABEL = { work: 'used at work', project: 'used in a project', course: 'from coursework', listed: 'listed, without an example' };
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
  const NOW_FUTURE = /(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(offer|provide|support|sponsor|consider)\w*[^.;]{0,60}\b(visa|immigration)\b|(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(offer|provide|support|consider)\w*[^.;]{0,30}\b(work|employment|h-?1b)\s+(\w+\s+)?sponsorship|(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(sponsor|offer sponsorship|provide sponsorship)\b|(not|never)\s+be\s+sponsored\b|without\s+(\w+\s+){0,6}sponsorship|sponsorship\s+(is|will)\s+not\s+(be\s+)?(available|provided|offered)|not\s+(be\s+)?eligible\s+for\s+(\w+\s+){0,4}sponsorship|\bno\s+(visa\s+|immigration\s+)?sponsorship|(not|never)\s+(now\s+or\s+in\s+the\s+future\s+)?require\b[^.;]{0,40}\b(visa|immigration|employer|employment|future)\b[^.;]{0,20}sponsorship|(not|never)\s+require,?\s+(now\s+or\s+in\s+the\s+future,?\s+)?sponsorship|(requir\w+|need\w*)\s+(\w+\s+){0,3}sponsorship[^.;]{0,50}\b(not|cannot|unable|ineligible)\b|\b(permanent|unrestricted)\s+(u\.?s\.?\s+)?(work\s+)?authori[sz]ation|authori[sz]ed\s+to\s+work\s+in\s+the\s+(united\s+states|u\.?s\.?a?\.?)[^.]{0,40}\bnow\s+and\s+in\s+the\s+future|authori[sz]ed\s+to\s+work\s+in\s+the\s+(united\s+states|u\.?s\.?a?\.?)\s+on\s+a\s+permanent\s+basis|not\s+provide\s+support\s+for\s+or\s+sponsor\s+work\s+authori[sz]ation/i; // the same pattern as fetcher.NO_SPONSOR
  /* "Candidates on CPT or OPT are not eligible", "This role does not accept OPT candidates". Mirrors fetcher.OPT_EXCLUDED. */
  const OPT_EXCLUDED = /\b(CPT|OPT|F-?1)\b[^.]{0,60}\b(not|ineligible|unable)\b[^.]{0,30}\b(eligible|accept\w*|consider\w*|sponsor\w*|support\w*)|\b(not|cannot|can't|unable to|do(es)? not|will not|won't)\s+(be\s+able\s+to\s+)?(accept|consider|support|hire|employ)\w*[^.]{0,40}\b(CPT|OPT|F-?1)\b|\bineligible\b[^.]{0,40}\b(CPT|OPT|F-?1)\b|\b(CPT|OPT|F-?1)\b[^.]{0,60}\bineligible\b|\b(not|cannot|can't|unable to|won't)\s+(\w+\s+){0,2}offer\s+employment\s+to\s+(CPT|OPT|F-?1)\b|\b(not|cannot|can't|unable to|won't)\s+([\w-]+\s+){0,6}sponsor\b[^.]{0,80}\b(including|such\s+as)\b[^.]{0,60}\b(CPT|OPT|F-?1)\b/i;
  /* "CPT and OPT students are welcome", "F-1 students on CPT are eligible": checked sentence by sentence, never a negated one. */
  const OPT_WELCOME = /\b(CPT|OPT|F-?1)\b[^.]{0,60}\b(welcome|eligible|encouraged|accept(ed)?|consider(ed)?)\b/i;
  /* Export control (ITAR / EAR). When the job itself depends on access to controlled information without a license, a student
     visa may not be enough: a risk to ask about, never a verdict. "A license may be needed for some countries" is only a notice. */
  const EXPORT = /\bITAR\b|\bEAR\b|export[- ]?control|export licen[sc]/i;
  const EXPORT_HARD = /contingent|without (?:any |additional |an )?export|(?:requires?|must have|needs?) (?:\w+ ){0,3}access|must be (?:legally )?(?:authorized|able|eligible)|may (?:exclude|block)/i;
  const exportRisk = (a) => ((a || {}).redFlags || []).find((x) => EXPORT.test(String(x)) && EXPORT_HARD.test(String(x))) || '';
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
  const AUTH_TEXT = { sponsors: 'Sponsors visas', cpt_opt_ok: 'CPT / OPT welcome', auth_required: 'U.S. work authorization (CPT/OPT counts)', not_stated: 'Not stated',
    no_sponsorship: 'No future sponsorship', citizens_only: 'U.S. citizens only', clearance_required: 'Security clearance required' };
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
  /* "San Francisco" with no state is still the United States. Only names that are not also a well-known city abroad. */
  const US_CITY = /\b(san francisco|bay area|silicon valley|new york( city)?|nyc|brooklyn|seattle|bellevue|redmond|kirkland|austin|dallas|houston|chicago|boston|los angeles|san jose|santa clara|sunnyvale|mountain view|palo alto|menlo park|cupertino|san diego|irvine|denver|boulder|atlanta|pittsburgh|philadelphia|miami|minneapolis|detroit|phoenix|raleigh|charlotte|nashville|salt lake city|washington,? d\.?c\.?|arlington)\b/i;
  const US_NAME = /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/i;
  const EUROPE = ['United Kingdom', 'Ireland', 'Germany', 'France', 'Netherlands', 'Switzerland', 'Spain', 'Poland', 'Sweden', 'Denmark', 'Italy'];
  const US_WORDS = /united states|\bu\.?s\.?a?\b|new mexico|remote\b(?!.*\b(uk|canada|india|europe|emea|apac)\b)/i;
  function countryOf(place) {
    const x = String(place || '');
    if (/,\s*(ON|BC|QC|AB|MB|NS|SK|NB|NL|PE)\b/.test(x)) return 'Canada';
    if (US_STATE.test(x) || /new mexico/i.test(x)) return 'United States';
    for (const [c, re] of COUNTRIES) if (re.test(x)) return c;
    return US_WORDS.test(x) || US_CITY.test(x) || US_NAME.test(x) ? 'United States' : null;
  }
  /* All of a job's places are outside the U.S. (and each names its country): the countries, else null. */
  function foreignOnly(places) {
    const ps = (places || []).filter(Boolean); if (!ps.length) return null;
    const cs = ps.map(countryOf); if (cs.some((c) => !c || c === 'United States')) return null;
    return [...new Set(cs)];
  }
  const workCountriesOf = (pref) => (Array.isArray(pref.workCountries) ? pref.workCountries : String(pref.workCountries || '').split(/[,;]/)).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const elig = (key, label, status, detail, evidence, word) => ({ key, label, status, detail: detail || '', evidence: evidence || '', word: word || '' }); // word: what the page shows instead of the status's own word
  const known = (x) => x !== null && x !== undefined;

  /* profile: Profile page data; a: job analysis; ctx: { settings, role, track, h1b, h1bYear, locations } */
  const CATALOG = new Set(SKILL_NAMES.flatMap((x) => (x === 'CI/CD' || x === 'A/B testing' ? [x] : [x, ...x.split('/')])).map((x) => nk(x)));
  function fit(profile, a, ctx) {
    profile = profile || {}; a = a || {}; ctx = ctx || {};
    const s = settingsOf(ctx.settings), pref = profile.preferences || {}, notes = {}, eligibility = [], v = {};
    const w = fitWeights(ctx.settings);
    const S = ctx.skills || skillSet(profile, ctx.settings); // ctx.skills: worked out once by a caller that scores many jobs
    // skills
    let req = a.requiredSkills || [], opt = a.preferredSkills || [];
    if (!req.length && !opt.length) {
      /* Some postings name their tools in the description of the work, not in a list of requirements, and then the
         analysis has none. The keywords do: its tools, and the skills in our catalog (SQL, ETL, Machine learning).
         Work habits (code review, Agile, documentation) are not something a skills list can show. */
      const kw = (a.keywords || []).filter((k) => k.kind === 'tool' || (k.kind === 'skill' && CATALOG.has(nk(k.term))));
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
      : `${[req.length ? `${reqHit.length} of ${req.length} ${a.rough ? 'named' : 'required'}` : '', opt.length ? `${optHit.length} of ${opt.length} preferred` : ''].filter(Boolean).join(', ')}${inferred.length ? ` · ${inferred.length} to confirm` : ''}${(() => { const l = [...reqHit, ...optHit].filter((x) => depthOf.get(x) === 'listed').length; return l ? ` · ${l} without an example` : ''; })()}${thin ? ' · the posting names few skills, so this counts for less' : ''}`;
    /* An estimate whose posting could not be read: your usual skills value stands in, and says so. */
    if (v.skills === null && typeof ctx.skillsPrior === 'number') { v.skills = ctx.skillsPrior; notes.skills = haveSkills ? 'The posting’s skills could not be read, so your usual match is used' : 'Your Profile lists no skills yet'; }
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
    if (lo === null && hi === null) eligibility.push(elig('graduation', 'Graduation date', 'na', 'The posting names no graduation date'));
    else if (g === null) eligibility.push(elig('graduation', 'Graduation date', 'unknown', `They want: ${win}. Add your graduation date in Profile`, au.evidence));
    else {
      const inside = (lo === null || g >= lo) && (hi === null || g <= hi);
      eligibility.push(elig('graduation', 'Graduation date', inside ? 'meets' : 'fails', `They want: ${win}. You graduate ${ymText(pref.graduation)}`, au.evidence));
      if (!inside && known(v.education)) v.education = Math.min(v.education, 0.2);
      notes.education += inside ? ' · graduation date fits' : ' · graduation date does not fit';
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
    const needY = yearsMin(au);
    const haveY = ['', null, undefined].includes(pref.yearsExperience) ? null : num(pref.yearsExperience, null);
    if (needY === null || needY <= 0) { v.experience = null; notes.experience = 'No minimum experience stated'; }
    else if (haveY === null) { v.experience = null; notes.experience = `Asks for ${needY}+ years; add yours in Profile`; }
    else { v.experience = Math.max(0, Math.min(1, haveY / needY)); notes.experience = `Asks for ${needY}+ years; you have about ${haveY}`; }
    // role: is this one of your target tracks
    const track = ctx.track || inferTrack(ctx.role || '');
    v.role = track === 'Other' ? 0.3 : track === 'Quant' ? 0.5 : s.targets.indexOf(track) >= 0 && !ctx.vague ? 1 : 0.5;
    notes.role = `${ROLE_NAME[track] || track}${s.targets.indexOf(track) >= 0 ? (ctx.vague ? ', judging by “engineer” alone' : ' is a role you want') : ' is not one of the roles you want'}`;
    // location
    const L = a.location || {}, mode = L.workMode || 'unknown';
    const places = s.places.map((p) => String(p).toLowerCase()), locs = (L.places && L.places.length ? L.places : (ctx.locations || [])).filter(Boolean).map(String);
    const regions = (Array.isArray(pref.regions) ? pref.regions : []).map((r) => String(r).toLowerCase());
    if (!locs.length && mode === 'unknown') { v.location = null; notes.location = 'Location not stated'; }
    else {
      const preferred = (mode === 'remote' && places.some((p) => p.indexOf('remote') >= 0)) || locs.some((x) => places.some((p) => placeHit(p, x)));
      const cs = (L.places && L.places.length ? L.places : (ctx.locations || [])).filter(Boolean).map(countryOf);
      const usLike = cs.indexOf('United States') >= 0 || (mode === 'remote' && !locs.length);
      const inRegion = regions.some((r) => (/united states|^us\b|^usa\b/.test(r) && usLike) || (r === 'europe' && cs.some((c) => EUROPE.indexOf(c) >= 0)) || locs.some((x) => placeHit(r, x)) || cs.some((c) => c && c.toLowerCase() === r));
      const unsure = !preferred && !inRegion && cs.some((c) => !c); // the place names no country we know: unknown, not "outside"
      v.location = preferred ? 1 : inRegion ? 0.7 : unsure || !regions.length ? null : 0.3;
      notes.location = (mode !== 'unknown' ? mode[0].toUpperCase() + mode.slice(1) + ' · ' : '') + (preferred ? 'a preferred place' : inRegion ? 'in a place you want' : unsure ? 'country not stated' : regions.length ? 'outside the places you want' : 'add the places you want in Profile');
    }
    // work authorization: separate questions, answered only from your Profile (never from name, school or nationality)
    const needs = pref.needsSponsorship === true ? true : pref.needsSponsorship === false ? false : null;
    const usCitizen = pref.usCitizen === true ? true : (pref.usCitizen === false || needs === true) ? false : null;
    const optAns = pref.needsCptOpt !== undefined ? pref.needsCptOpt : pref.cptOpt; // Profile field: "Will you work this internship on CPT or OPT?"
    const usesOpt = optAns === true ? true : optAns === false ? false : null;
    const stem = pref.stemOpt === true;
    const intern = typeof ctx.intern === 'boolean' ? ctx.intern : isInternship(ctx.role, a);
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
    } else eligibility.push(elig('citizenship', 'Citizenship / clearance', 'na', 'The posting names no requirement', '', 'Not stated'));
    /* Working this role. An F-1 student on CPT (internship) or OPT is legally authorized to work in the U.S. and needs no
       employer sponsorship for it, so "must be authorized to work in the U.S." is met; only wording that turns away
       CPT/OPT candidates, or citizenship/clearance, blocks the role itself. */
    const wl = intern ? 'Work authorization for this internship' : 'Work authorization for this role';
    const cpt = intern ? 'CPT' : 'OPT';
    if (optOut) eligibility.push(elig('cptopt', wl, usesOpt === true ? 'fails' : usesOpt === false ? 'meets' : 'unknown', 'The posting does not accept CPT/OPT candidates', ev));
    else if (usesOpt === false) eligibility.push(elig('cptopt', wl, 'na', 'You do not need CPT/OPT'));
    else if (usCitizen !== true && needs !== false && exportRisk(a)) eligibility.push(elig('cptopt', wl, 'risk', 'Export-controlled work (ITAR/EAR). Employers often limit it to U.S. citizens and permanent residents. Ask the recruiter before you spend time on it', exportRisk(a)));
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
    if (needs === false) eligibility.push(elig('sponsorship', sl, st === 'no_sponsorship' ? 'meets' : 'na', st === 'no_sponsorship' ? 'Says no sponsorship; you do not need it' : 'You do not need sponsorship', '', st === 'no_sponsorship' ? '' : 'Not needed'));
    else if (st === 'sponsors') eligibility.push(elig('sponsorship', sl, 'meets', 'Says it sponsors visas', ev));
    else if (st === 'no_sponsorship') eligibility.push(intern
      ? elig('sponsorship', sl, needs === true ? 'risk' : 'unknown', `Says it will not sponsor now or in the future. A return offer would rely on ${later}, with no H-1B from this employer`, ev)
      : elig('sponsorship', sl, needs === true ? 'fails' : 'unknown', 'Requires work authorization without sponsorship, now and in the future', ev));
    else eligibility.push(elig('sponsorship', sl, intern ? 'na' : 'unknown', (intern ? 'The posting is silent. Ask before you count on a return offer' : 'The posting is silent') + ref, '', intern ? 'Not stated' : ''));
    const authFails = eligibility.some((e) => ['citizenship', 'cptopt', 'sponsorship'].includes(e.key) && e.status === 'fails');
    const authRisk = eligibility.some((e) => ['cptopt', 'sponsorship'].includes(e.key) && e.status === 'risk');
    /* Silence ("not stated") stays unscored: no gap and no bonus. Only what the posting says moves the score. */
    const exportAsk = usCitizen !== true && needs !== false && !optOut && !!exportRisk(a);
    v.auth = authFails ? 0 : exportAsk ? 0.35 : needs === false && !optOut ? 1 : st === 'sponsors' ? 1 : st === 'cpt_opt_ok' ? 0.95
      : authRisk ? (intern ? 0.35 : 0.2) : st === 'auth_required' && usesOpt === true ? 0.85 : null;
    notes.auth = ({ sponsors: 'Sponsors visas', cpt_opt_ok: 'CPT / OPT welcome', no_sponsorship: 'No future sponsorship', citizens_only: 'Citizens only', clearance_required: 'Clearance required', auth_required: 'U.S. work authorization (CPT/OPT counts)' })[st] || 'Not stated';
    if (optOut) notes.auth += ' · CPT/OPT not accepted';
    else if (exportAsk) notes.auth = 'Export-controlled work: ask first';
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
    const enough = typeof ctx.skillsPrior === 'number' ? 0 : MIN_COVERAGE; // an estimate always gives a number, and says it is one
    let total = kn && coverage >= enough && known(v.skills) ? Math.round(got / kn * 100) : null;
    const verdict = blockers.length ? 'blocked' : total === null ? 'insufficient' : open.length || risks.length ? 'check' : 'ok';
    const rawTotal = total;
    if (blockers.length && total !== null) total = Math.min(total, BLOCKED_CAP);
    else if (risks.length && total !== null) total = Math.min(total, RISK_CAP);
    const skillGap = haveSkills && req.length >= GAP_MIN_REQ && reqHit.length / req.length < GAP_SHARE;
    if (skillGap && total !== null) total = Math.min(total, GAP_CAP);
    return { total, rawTotal, skillGap, coverage: Math.round(coverage * 100) / 100, verdict, parts, track, blockers, open: open.map((e) => e.label), risks: risks.map((e) => e.label), authStatus: st, internship: intern, eligibility, flagged,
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
  /* "merged two formulas into one" backs "2 formulas into 1". Only in the facts: in a bullet "one" is mostly not a count ("one of"). Mirrors ai._backed_nums. */
  const backedNums = (src) => { const s = numsOf(src); if (/\bone\b/i.test(src)) s.add('1'); return s; };
  /* (number, first 4 letters of the next word): "a 12-week internship" -> "12|week". Mirrors num_pairs in ai.py. */
  const numPairs = (t) => new Set([...String(t || '').matchAll(/(\d[\d,]*(?:\.\d+)?)(?:\s*|-)([A-Za-z]+)/g)].map((m) => [...numsOf(m[1])][0] + '|' + m[2].slice(0, 4).toLowerCase()));
  const LEAD_VERB = /^\s*(led|lead|managed|spearheaded|owned|directed|headed|architected|supervised|oversaw|pioneered|championed|orchestrated|drove|founded|launched|invented)\b/i;
  const LEAD_FACT = /\b(lead|led|leader|leading|manag|own(ed|er)?|direct|head|architect|supervis|oversaw|mentor|coordinat|found(ed|er)|launch|invent|drove|start(ed)? the)/i;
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
  /* Words that claim a scale or a result. Each needs the same word (or its family) in the cited facts. */
  const BIG_CLAIMS = [
    [/\b(significant|dramatic|substantial|massive|drastic)(ly)?\b/i, /significant|dramatic|substantial|massive|drastic/i],
    [/\b(company|organi[sz]ation|enterprise|firm|campus|university)-?\s?wide\b/i, /-?wide\b|across the/i],
    [/\b(enterprise|production|industry)-(grade|ready|level|leading)\b/i, /-(grade|ready|level|leading)|production/i],
    [/\b(state-of-the-art|cutting-edge|world-class|best-in-class|award-winning|mission-critical|groundbreaking)\b/i, /state-of-the-art|cutting-edge|world-class|best-in-class|award|mission-critical|groundbreaking/i],
    [/\b(scalable|highly available|large-scale|at scale)\b/i, /scal(e|able|ing)|available/i],
    [/\b(global|worldwide|international) (customers?|clients?|users?|teams?)\b/i, /global|worldwide|international/i],
    [/\b(hundreds|thousands|millions|dozens) of\b/i, /hundred|thousand|million|dozen|\d{2,}/i],
    [/\b(revenue|profits?|sales)\b/i, /revenue|profit|sales/i],
    [/\b(cut|cutting|reduc\w+|sav(ed|es|ing))\b[^.;]{0,30}\b(costs?|hours|time|money|effort)\b/i, /\b(cut|reduc\w*|sav(ed|es|ing)|lower\w*|faster|shorten\w*|sped)\b/i],
    [/\b(adopted|loved|praised|relied on|used) (by|across|company)/i, /adopt|love|praise|rel(y|ied)|\bus(e|ed|ers?|ing)\b/i],
  ];
  /* "from 78% to 80%" -> [['78','80']]. */
  const fromTo = (t) => [...String(t || '').matchAll(/\bfrom\s+[~≈$]?(\d[\d,]*(?:\.\d+)?)\s?%?(?:\s+[A-Za-z]+)?\s+to\s+[~≈$]?(\d[\d,]*(?:\.\d+)?)/gi)].map((m) => [m[1], m[2]].map((x) => x.replace(/,/g, '')));
  /* What each number counts: "team of 10" and "10-person team" -> 10: team; "10 REST pipelines" -> 10: rest, pipel. */
  const COUNT_SKIP = /^(and|or|of|in|to|for|with|on|at|by|from|the|a|an|per|each|new|more|different|other)$/i;
  function numNouns(t) {
    const out = new Map(), put = (n, w) => { const k = [...numsOf(n)][0]; if (!k) return; if (!out.has(k)) out.set(k, new Set()); out.get(k).add(w.toLowerCase().replace(/ies$/, 'y').replace(/(es|s)$/, '').slice(0, 5)); };
    const N = '(\\d[\\d,]*(?:\\.\\d+)?|' + NUM_WORDS.join('|') + ')';
    for (const m of String(t || '').matchAll(new RegExp('\\b' + N + '\\+?(?!\\s?%)(?:\\s|-)((?:[A-Za-z][A-Za-z-]*\\s?){1,3})', 'gi'))) for (const w of m[2].trim().split(/\s+/)) { if (COUNT_SKIP.test(w)) break; put(m[1], w); }
    for (const m of String(t || '').matchAll(new RegExp('\\b([A-Za-z]+) of ' + N + '\\b', 'gi'))) put(m[2], m[1]);
    return out;
  }
  /* Numbers that are in the facts but say something else there: a result turned around, a count moved to another noun,
     a count written as a percentage. */
  const sameLLM = (x) => String(x || '').replace(/\b(?:large )?language models?\b(?:\s*\(LLMs?\))?/gi, 'LLMs'); // "2 large language models (LLMs)" counts the same thing as "2 LLMs"
  function numberMeaning(t, src) {
    t = sameLLM(t); src = sameLLM(src);
    const out = [], have = fromTo(src).map((x) => x.join('>'));
    for (const [a, b] of fromTo(t)) if (have.includes(b + '>' + a) && !have.includes(a + '>' + b)) out.push(`The facts say from ${b} to ${a}, not from ${a} to ${b}`);
    const A = numNouns(t), B = numNouns(src);
    for (const [n, ws] of A) for (const w of ws) {
      if (B.has(n) && [...ws].some((x) => B.get(n).has(x))) break; // the facts count the same thing with this number
      const others = [...B].filter(([k, v]) => k !== n && v.has(w)).map(([k]) => k);
      if (others.length) { out.push(`The facts give ${others[0]}, not ${n}, for this count`); break; }
    }
    const pct = (x) => new Set([...String(x || '').matchAll(/(\d[\d,]*(?:\.\d+)?)\s?(?:%|percent)/gi)].map((m) => m[1].replace(/,/g, '')));
    const P1 = pct(t), P2 = pct(src), S0 = numsOf(src);
    for (const n of P1) if (!P2.has(n) && S0.has(n) && !fromTo(src).flat().includes(n)) out.push(`${n} is a count in the facts, not a percentage`);
    return out;
  }
  /* Product and tool names ("Terraform", "FastAPI", "k6") that the cited facts never mention. Any capitalized word after
     the first counts, so this does not depend on a list of known tools. Resume bullets only: a letter names companies. */
  const PLAIN_CAPS = /^(I|A|US|U\.S|English|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Friday|MB|GB|KB|TB|ms|GUI|UI|APIs?|CLI|PDFs?|CSV|JSON|XML|HTTP|URLs?|IDs?)$/;
  function unknownNames(t, src) {
    const sl = ' ' + String(src || '').toLowerCase() + ' ', out = [];
    const initials = String(src || '').split(/[^A-Za-z]+/).filter(Boolean).map((w) => w[0].toLowerCase()).join('');
    for (const m of String(t || '').matchAll(/[A-Za-z][A-Za-z0-9+#]*(?:\.[A-Za-z]+)*/g)) {
      const w = m[0], before = t.slice(0, m.index).trim();
      if (!before || !/[A-Z]/.test(w) || PLAIN_CAPS.test(w) || w.length < 3) continue;
      const k = nk(w), stem = w.toLowerCase().replace(/s$/, '');
      if (sl.includes(stem) || sl.includes(k) || Object.keys(ALIAS).some((x) => ALIAS[x] === k && sl.includes(x))) continue;
      if (/^[A-Z]{2,5}s?$/.test(w) && initials.includes(stem)) continue; // NLP for "natural language processing"
      if (CATEGORY_BACKING[k] && CATEGORY_BACKING[k].test(src)) continue;
      if (SKILL_NAMES.some((x) => nk(x).split(/[^a-z0-9+#.]+/).includes(k))) continue; // the catalog check below reports these
      if (!out.includes(w)) out.push(w);
    }
    return out;
  }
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
    const have = backedNums(src);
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
    out.push(...numberMeaning(t, src));
    if (postingText === undefined) { const u = unknownNames(t, src); if (u.length) out.push(`${u.slice(0, 3).join(', ')} ${u.length > 1 ? 'are' : 'is'} not in the cited facts`); }
    for (const [claim, back] of BIG_CLAIMS) { const m = claim.exec(t); if (m && !back.test(src)) out.push(`“${m[0]}” is not in the cited facts`); }
    if (LEAD_VERB.test(t) && !LEAD_FACT.test(src)) out.push(`“${t.trim().split(/\s+/)[0]}” claims more than the cited facts`);
    if (SOLO.test(t) && TEAM.test(src)) out.push('Says the work was done alone; the cited facts describe team work');
    return out;
  }

  /* ---------- resume check: wording, evidence and format for this posting (0-100) ----------
     Five parts, each 0-1, weighted: Match 35 (the posting's required and preferred skills that you truly have and that
     the resume shows), Impact 25 (bullets with a number; bullets that open with an action verb), Clarity 15 (length,
     vague phrases, repeated openers), Format 15 (one page at a readable size, density, 2-5 bullets per entry, LinkedIn,
     section order) and Truth 10 (bullets whose cited Profile facts do not back them). A part that cannot be assessed
     (no analysis, no layout yet) is left out and the rest is rescaled. Every lost point comes with a fix.
     It reads patterns, not meaning: nonsense with numbers in it can pass. `required` says what no wording can fix. */
  const RS_WEIGHTS = { match: 35, impact: 25, clarity: 15, format: 15, truth: 10 };
  const UNBACKED_CAP = 84; // just under "Strong" (85)
  const RS_LABEL = { match: 'Keywords', impact: 'Impact', clarity: 'Clarity', format: 'Format', truth: 'Truth' };
  const WEAK_START = /^(responsible|duties|tasks?|was|were|is|are|i|my|the|a|an|worked on|helped|assisted|in charge|participated)\b/i;
  /* A bullet that says what changed (a percentage, "from 78% to 80%", "cut … by 3", accuracy, latency), not only how big
     the work was (team size, record counts). Recruiters read outcomes as impact; scale alone is context. */
  const OUTCOME = /\d+(?:\.\d+)?\s?%|\b\d+(?:\.\d+)?\s?[x×]\b|\bfrom\b[^,;]{0,40}\bto\b\s*[~≈]?\d|\b(?:reduc|increas|improv|rais|cut|sav|boost|accelerat|shorten|lower|grew|grow|decreas|eliminat|doubl|halv|sped|speed)\w*\b[^.;]{0,60}\d|\b(?:accuracy|latency|throughput|error rate|recall|precision|f1|runtime|speed-?up|uptime|conversion)\b/i;
  const GERUND = /^[A-Za-z]+ing\b/;
  const PRESENT_OPENER = /^(build|develop|design|create|write|lead|manage|implement|analy[sz]e|train|test|maintain|improve|optimi[sz]e|collaborate|use|work|support|conduct|perform|deploy|automate|integrate|research|evaluate|engineer|architect|coordinate|present)s?\b/i;
  /* A sign of work with other people: MIT and Microsoft both ask student resumes to show it. */
  const WITH_PEOPLE = /\b\d+-(?:person|people|member)\b|\bteam(?:mates?)?\b|\bcode reviews?\b|\bpresented\b|\bpartner(?:ed)?\b|\bcollaborat|\bmentor|\btaught\b|\bdocument(?:ed|ation)\b/i;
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
    /* The rest of the page: coursework lines, headings and the summary. A course is on the page, it just proves less than a bullet. */
    const restT = ' ' + secs.filter((x) => x.kind !== 'skills').flatMap((x) => [x.text || '', ...(x.entries || []).filter((e) => !e.hidden).flatMap((e) => [e.title, e.subtitle, ...(e.lines || []), ...(x.key === 'education' ? (e.bullets || []).filter((b) => !b.hidden).map((b) => b.text) : [])])]).filter(Boolean).join('\n').toLowerCase().replace(/[ \t]+/g, ' ') + ' ';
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
      if (says(it.ops, restT)) return { term: label, req: it.req, status: 'course' };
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
    const required = a ? (() => { const rq = [...new Set(a.requiredSkills || [])]; return { shown: rq.filter((x) => anyOf(x).some(shown)).length, total: rq.length }; })() : null;
    return { total, parts, fixes, bullets: bullets.length, unbacked, required };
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
    if (capEx) pos.push(f.cap === 'exempt' ? 'No H-1B lottery (cap-exempt)' : 'Likely no H-1B lottery: a school');
    if (lca !== null && lca > 0) pos.push(`${lca.toLocaleString('en-US')} tech H-1B filings in 12 months`);
    else if (h1b !== null && h1b > 0) pos.push(`${h1b.toLocaleString('en-US')} H-1B approvals`);
    if (f.everify === 'yes') pos.push('Enrolled in E-Verify: STEM OPT possible');
    if (l.sponsor === 'yes') pos.push('The posting welcomes CPT/OPT or offers sponsorship');
    if (capEx || (many && (f.everify === 'yes' || l.sponsor === 'yes'))) return { level: 'strong', label: 'Good chance to stay', reasons: pos };
    if (pos.length) return { level: 'possible', label: 'You may be able to stay', reasons: many && f.everify !== 'yes' ? [...pos, 'Check E-Verify to be sure'] : pos };
    return { level: 'unknown', label: 'Not clear yet', reasons: ['No visa record found, and E-Verify is not checked yet'] };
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

  /* Lines estimates up with measured matches: the median gap (match − estimate) over every job that has both, once there
     are 8 or more, capped at ±15. A median, not a regression: tried on 83 real jobs with each company left out in turn, a
     fitted line was no better at naming the band (DESIGN.md "One standard"). Blocked jobs are left out (their match reflects
     eligibility). Null when there is too little evidence. pairs: [{ est, fit, blocked }]. */
  function calibration(pairs, minN) {
    const d = (pairs || []).filter((p) => p && !p.blocked && typeof p.est === 'number' && typeof p.fit === 'number').map((p) => p.fit - p.est).sort((a, b) => a - b), n = d.length;
    if (n < (minN || 8)) return null;
    const mid = (x) => (x.length % 2 ? x[(x.length - 1) / 2] : (x[x.length / 2 - 1] + x[x.length / 2]) / 2), shift = (x) => Math.max(-15, Math.min(15, Math.round(mid(x))));
    /* How far off an estimate is, measured fairly: each job is predicted from the others only (leave one out). err is the
       distance 8 of 10 estimates stay within. */
    const miss = d.map((v, i) => Math.abs(v - shift(d.filter((_, j) => j !== i)))).sort((a, b) => a - b);
    return { n, off: shift(d), err: Math.max(1, Math.round(miss[Math.min(n - 1, Math.ceil(0.8 * n) - 1)])), mean: Math.round(miss.reduce((t, x) => t + x, 0) / n * 10) / 10 };
  }
  /* Follow-up messages (Dashboard › Needs attention). Pure: the page passes who you are, the application(s), the contact
     and one proof point picked from your Profile. Short on purpose: a recruiter reads it in ten seconds. */
  /* LinkedIn's own limits: 200 characters for the note on a connection request from a free account (300 with Premium), and
     about five requests with a note a month. Written for the free account. (LinkedIn Help, read Dec 23, 2026) */
  const NOTE_MAX = 200, MAIL_MAX = 125;
  const jobId = (url) => { const m = String(url || '').match(/[_/-](JR?\d{4,}|R-?\d{5,}|REQ-?\d{4,})\b/i); return m ? m[1].toUpperCase() : ''; };
  /* A posting's title as a person would say it: one language, no season, no employer at the end. */
  function sayRole(role, company) {
    let r = String(role || '').trim(); const cjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
    if (cjk.test(r)) { const L = r.split(/\s*[/|｜／]\s*/).filter((x) => x && !cjk.test(x)); r = L.length ? L.sort((a, b) => /intern/i.test(b) - /intern/i.test(a))[0] : r; }
    const co = coKey(company), cut = (x) => x.replace(/\s*[-–—,|:(]*\s*\(?\b(?:(?:spring|summer|fall|autumn|winter)\s*)?20[2-4]\d\b\)?\s*$/i, '').replace(/[\s,|:–—-]+$/, '').trim();
    const seg = r.match(/^(.*\S)\s+[-–—|]\s+([^-–—|]+)$/); if (seg && co && coKey(seg[2]) === co) r = seg[1];
    const y = cut(r); return y.length > 3 ? y : r;
  }
  const sayCo = (c) => String(c || '').replace(/,?\s+(?:inc|llc|l\.l\.c|ltd|corp|corporation|gmbh|plc)\.?$/i, '').trim();
  const roleWords = (r) => (!r ? 'an internship' : /\b(?:internship|program|co-?op)$/i.test(r) ? `the ${r}` : `the ${r} role`);
  const dayWords = (d) => (d ? ` on ${new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}` : '');
  /* Who you are, in one clause: "a Master of Computer Science student at Rice University (expected May 2028)". */
  function whoAmI(me, short) {
    if (!me || !me.school) return ''; const deg = !short && me.program ? me.program : me.degree || '', s = `${deg ? deg + ' ' : ''}${me.grad ? 'graduate of' : 'student at'} ${me.school}`;
    return `${/^(?:[aeio]|M\.?[SAE]|MBA)/i.test(s) && !/^(?:Ma|Me|one|eu)/i.test(s) ? 'an' : 'a'} ${s}`;
  }
  /* The signature block career centers ask for: full name; program, school and year; school email and phone; links. The
     sign-off and the name are the ones you set for letters in your Profile. */
  const signOff = (me) => String((me && me.signoff) || 'Sincerely').trim().replace(/,?$/, ',');
  const mailSign = (me) => [(me && (me.full || me.name)) || '[your name]', me && me.school ? [me.program, me.school, me.until && !me.grad ? 'expected ' + me.until : ''].filter(Boolean).join(', ') : '',
    [me && me.email, me && me.phone].filter(Boolean).join(' | '), [me && me.linkedin, me && me.github].filter(Boolean).join(' | ')].filter(Boolean).join('\n');
  /* An email opens as a letter does. A first one uses the full name, which is polite without guessing Mr. or Ms.; a title you
     typed ("Dr. Dana Lee") is kept with the last name; after a conversation it is the first name. A LinkedIn note says Hi. */
  const TITLED = /^(dr|prof|professor|mr|ms|mrs|mx)\.?\s+(?=\S)/i;
  function dearOf(contact, met) {
    const n = String((contact && contact.name) || '').trim().replace(/,.*$/, '').replace(/\s+/g, ' '), t = TITLED.exec(n); if (!n) return 'Dear Hiring Team,';
    if (t) return `Dear ${t[1][0].toUpperCase() + t[1].slice(1).toLowerCase()}${/^prof/i.test(t[1]) && t[1].length > 4 ? '' : '.'} ${n.slice(t[0].length).split(' ').pop()},`;
    return `Dear ${met ? n.split(' ')[0] : n},`;
  }
  const hiOf = (contact) => { const n = String((contact && contact.name) || '').trim(); return TITLED.test(n) ? dearOf(contact).replace(/^Dear /, 'Hi ') : `Hi ${n ? n.split(/\s+/)[0] : 'there'},`; };
  const closing = (me) => ['Thank you for your time.', '', signOff(me), mailSign(me)];
  const myNameIs = (me) => { const w = whoAmI(me); return w ? `My name is ${me.name}, and I am ${w}. ` : ''; };
  const fitNote = (L) => { const M = L.map((p) => p.filter(Boolean).join(' ').replace(/’/g, "'")); return M.find((t) => t.length <= NOTE_MAX) || M[M.length - 1].slice(0, NOTE_MAX); };
  /* Gmail's address for a new message, in the account your Profile names. Without it the browser's first account opens, and
     a message meant to come from your school goes out from a private address. A school or company address can be a Gmail
     account; the big providers below never are. '' = leave the choice to Gmail. */
  const gmailAs = (email) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') && !/@(?:outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|aol|proton|protonmail|gmx|qq|163|126)\.[a-z.]+$/i.test(email) ? email : '');
  function gmailUrl(email, m) {
    const u = gmailAs(email), q = (o) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&'), base = 'https://mail.google.com/mail/?';
    return m.search ? `${base}${q({ authuser: u })}#search/${encodeURIComponent(m.search)}` : base + q({ authuser: u, view: 'cm', fs: '1', to: m.to, su: m.subject, body: m.body });
  }
  /* Who reads it decides what is asked: something that person can answer in a line. */
  const readerOf = (title) => (/recruit|talent|campus|people|\bhr\b|human resources|sourc|acquisition/i.test(title || '') ? 'recruiter' : /alum/i.test(title || '') ? 'alum' : (title || '').trim() ? 'team' : 'recruiter');
  const ONE_ASK = {
    recruiter: ['Would you be the right person to contact about this role, or could you please point me to the person who is?', 'Would you be the right person to contact about it?', 'May I ask who the recruiter is?'],
    alum: ['Would you be willing to speak with me for 15 to 20 minutes, by phone or video, in the next two weeks? If email is easier, I would be glad to send my questions instead.', 'Would you be willing to answer two short questions about your work there?', 'May I ask you two short questions?'],
    team: ['If you have a moment, could you share what you would want an intern on your team to know before starting?', 'Could you share what you would want an intern to know before starting?', 'May I ask what an intern should know first?'],
  };
  /* No earlier message: the first one, two weeks or more after applying. One application, or several at the same company. */
  function followUpMessage(apps, me, contact, proof) {
    const A = (apps || []).filter(Boolean), a = A[0] || {}, co = sayCo(a.company), brief = whoAmI(me, true);
    const roles = [...new Set(A.map((x) => sayRole(x.role, a.company)).filter(Boolean))], rl = roles.length > 1 ? `the ${roles.slice(0, -1).join(', ')} and ${roles[roles.length - 1]} roles` : roleWords(roles[0]);
    const when = dayWords(A.map((x) => x.appliedOn).filter(Boolean).sort()[0]), id = A.map((x) => jobId(x.url)).filter(Boolean)[0] || '', nm = (me && me.name) || '[your name]';
    const subject = `${roles.length > 1 ? 'Internship applications' : (roles[0] || 'Internship') + ' application'}${id ? ` (${id})` : ''} - ${(me && me.full) || nm}`;
    const ask = 'Is the team still reviewing applications?';
    const body = [dearOf(contact), '', `${myNameIs(me)}I applied for ${rl} at ${co}${when}, and I remain very interested.`, '', ...(proof ? [proof, ''] : []), `Could you let me know whether the team is still reviewing applications for ${roles.length > 1 ? 'these roles' : 'this role'}? I would appreciate any update.`, '', ...closing(me)].join('\n');
    const by = `Thank you, ${nm.split(/\s+/)[0]}`, i = brief ? `I'm ${brief} and applied for` : 'I applied for';
    return { subject, body, jobId: id, words: body.split(/\s+/).filter(Boolean).length,
      note: fitNote([[hiOf(contact), `${i} ${roles.length > 1 ? 'two or more roles'.replace('two or more', String(roles.length)) : rl} at ${co}${when}.`, ask, by], [hiOf(contact), `${i} ${roles.length > 1 ? 'internships' : rl} at ${co}.`, ask, by], [hiOf(contact), `${i} an internship at ${co}.`, 'Is the team still reviewing applications?', by], [hiOf(contact), `I applied for an internship at ${co}.`, 'Is the team still reviewing applications?', by]]) };
  }
  /* The messages around an application (web/app/messages.js). Each says who you are, one true thing, and asks one question
     its reader can answer in a line.
       applied  who I am and what I applied for; what the posting asks for and where I did it; the question for this reader.
       chat     thank you; the one thing you said that stayed with me. The detail is asked for, never made up.
       nudge    the second and last message, as a reply to the first; anything new comes from you. */
  function outreach(kind, x, me, contact) {
    x = x || {}; const nm = (me && me.name) || '[your name]', hi = hiOf(contact), when = dayWords(x.appliedOn), title = sayRole(x.role, x.company), role = roleWords(title), co = sayCo(x.company);
    const full = (me && me.full) || nm, by = `Thank you, ${nm.split(/\s+/)[0]}`, tidy = (s) => String(s || '').trim().replace(/[.\s]+$/, '');
    if (kind === 'chat') {
      const w = tidy(x.where), at = w ? ` ${/^(at|on|during|over|in|after)\b/i.test(w) ? '' : 'at '}${w}` : '', detail = tidy(x.detail) || '[one thing they told you]', team = tidy(x.team);
      const said = `What you said about ${detail} stayed with me${team ? `, and it made me more interested in ${team}` : ''}.`, app = x.appliedOn && x.role ? `I have applied for ${role}${when}.` : '';
      const learned = `I especially appreciated what you shared about ${detail}${team ? `, and it made me more interested in ${team}` : ''}.`;
      return { subject: `Thank you for your time - ${full}`, body: [dearOf(contact && contact.name ? contact : { name: '' }, true).replace('Dear Hiring Team', 'Hello'), '', `Thank you for taking the time to speak with me${at}. ${learned}`, '', ...(app ? [app, ''] : []), 'I hope we can stay in touch, and please let me know if I can ever be of help to you.', '', signOff(me), mailSign(me)].join('\n'),
        note: fitNote([[hi, `thank you for talking with me${at}.`, said, nm.split(/\s+/)[0]], [hi, 'thank you for your time.', `What you said about ${detail} stayed with me.`, nm.split(/\s+/)[0]], [hi, `thank you for talking with me${at}. I would be glad to stay in touch.`, nm.split(/\s+/)[0]], [hi, 'thank you for talking with me. I would be glad to stay in touch.', nm.split(/\s+/)[0]]]) };
    }
    if (kind === 'nudge') {
      const s = String((x.prior && x.prior.s) || `${title || 'Internship'} application - ${full}`).replace(/^Re:\s*/i, ''), news = tidy(x.news).replace(/^I(?:'ve| have)?\s+/, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
      const since = news ? ` Since then, I ${news}.` : '', ask = 'Is the team still reviewing applications?', wrote = `I wrote${dayWords(x.prior && x.prior.d)} about`;
      return { subject: `Re: ${s}`, body: [dearOf(contact), '', `I am following up on my ${x.prior && x.prior.d ? 'message of' + dayWords(x.prior.d).replace(' on', '') : 'earlier message'} about ${role} at ${co}. ${news ? `Since I wrote, I ${news}, and` : 'I'} ${news ? 'I ' : ''}remain very interested.`, '', 'Could you let me know whether the team is still reviewing applications? I would appreciate any update.', '', ...closing(me)].join('\n'),
        note: fitNote([[hi, `${wrote} ${role} at ${co}, and I am still interested.${since}`, ask, by], [hi, `I am still interested in ${role} at ${co}.`, ask, by], [hi, `I am still interested in the internship at ${co}.`, ask, by]]) };
    }
    const id = jobId(x.url), reader = ONE_ASK[x.reader] ? x.reader : 'recruiter', [ask, ...askN] = ONE_ASK[reader], brief = whoAmI(me, true), alum = reader === 'alum' && me && me.school;
    const i = brief ? `I'm ${brief} and applied for` : 'I applied for';
    const aboutYou = alum && brief ? [[hi, `I'm ${brief}, and I saw that you studied there too.`, `Would you be open to a short call about your path to ${co}?`, by], [hi, 'I saw that we share a school.', `Would you be open to a short call about your path to ${co}?`, by]] : [];
    return { subject: alum ? `${me.school} student interested in your work at ${co}` : `${title || 'Internship'} application${id ? ` (${id})` : ''} - ${full}`,
      /* To an alum the message is about them: what you share, what you would like to learn, a short talk. No example of your
         work, and nothing that asks for help with the application. */
      body: [dearOf(contact).replace('Dear Hiring Team', reader === 'recruiter' ? 'Dear Hiring Team' : 'Hello'), '', ...(alum
        ? [`${myNameIs(me)}I saw${contact && contact.linkedin ? ' on LinkedIn' : ''} that you studied here too.`, '', `I applied for ${role} at ${co}${when}, and I would be grateful to learn about your path there.`, '']
        : [`${myNameIs(me)}I applied for ${role} at ${co}${when}.`, '', ...(x.proof ? [x.proof, ''] : [])]), ask, '', ...closing(me)].join('\n'),
      note: fitNote([...aboutYou, ...askN.map((q) => [hi, `${i} ${role} at ${co}.`, q, by]), ...askN.map((q) => [hi, `${i} an internship at ${co}.`, q, by]), [hi, `I applied for an internship at ${co}.`, askN[askN.length - 1], by]]) };
  }
  /* What a strict reader would stop at, in the message as it stands now. Each line names the thing and what to do.
     Length: replies were as common up to 125 words and fell after that (Boomerang, 40 million emails, 2016). */
  const STOCK = /i hope (?:this|you)(?: \w+)?(?: \w+)? (?:finds?|are|is)[^.!?,\n]*|to whom it may concern|dear sir[^,\n]*|passionate[^.!?,\n]*|perfect fit|dream (?:company|job)|thrilled|excited to apply|leverage my|fast-paced|cutting-edge|proven track record|hit the ground running|i am confident that|great opportunity|pick your brain/i;
  /* Words that read as an order, or as a chat message, to someone you do not know. */
  const SIGNED = /\n[A-Z][A-Za-z ]{2,30},[ \t]*\n/; // a short line that ends in a comma: "Sincerely,"
  const ORDER = /\b(?:asap|as soon as possible|urgent(?:ly)?|i need you to|you (?:must|should|have to)|(?:reply|respond|get back to me) (?:by|soon|quickly|immediately)|at your earliest convenience|why (?:have|did)(?:n['’]t| you not)|still waiting|i expect)\b/i;
  const CHATTY = /\b(?:hey|gonna|wanna|gotta|thx|pls|plz|btw|lol|guys|yeah|kinda|asking for a favor)\b|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/iu;
  function messageCheck(kind, m, x) {
    x = x || {}; const body = String((m && m.body) || ''), subject = String((m && m.subject) || ''), out = [], say = body.split(SIGNED)[0], words = say.split(/\s+/).filter(Boolean).length, q = (say.match(/\?/g) || []).length;
    const first = body.trim().split('\n')[0];
    if (/^(?:hi|hello|dear)\s*(?:,|there|all|team|hiring|recruit|sir)/i.test(first)) out.push('No name yet. A message to one person, by name, reads better.');
    else if (!x.note && !/^(?:dear|hello|hi|good (?:morning|afternoon|evening))\b/i.test(first)) out.push('No greeting. Start with “Dear” and their name.');
    if (!x.note && !SIGNED.test(body)) out.push('No closing. End with “Sincerely,” and your full name.');
    if (!/\b(?:thank|thanks|appreciate)/i.test(body)) out.push('It does not thank them.');
    if (!x.note && words > MAIL_MAX) out.push(`${words} words. Keep it under ${MAIL_MAX}.`);
    if (kind !== 'chat' && !q) out.push('It asks nothing. End with one question they can answer in a line.');
    if (q > 1) out.push(`${q} questions. Keep the one that matters most.`);
    if (kind !== 'chat' && x.company && !body.toLowerCase().includes(sayCo(x.company).toLowerCase())) out.push(`It does not name ${sayCo(x.company)}.`);
    const st = STOCK.exec(say); if (st) out.push(`“${st[0].trim().slice(0, 48)}” could be in any email. Say something about them or the role.`);
    const od = ORDER.exec(say); if (od) out.push(`“${od[0]}” can read as an order. Ask with “could you” or “would you”.`);
    const ch = CHATTY.exec(subject + ' ' + say); if (ch) out.push(`“${ch[0]}” is too casual for a first message.`);
    if ((say.match(/!/g) || []).length > 1) out.push('More than one “!”. One is enough, none is fine.');
    const caps = /\b[A-Z]{4,}(?:[ -]+[A-Z]{4,})+\b/.exec(say); if (caps) out.push(`“${caps[0].slice(0, 40)}” reads as shouting.`);
    if (/\b(?:refer me|referral|hire me)\b/i.test(say) && kind === 'applied') out.push('It asks a stranger for a referral. Ask about the work first.');
    const typo = /([)\]!?,;])\1+|\b(\w{2,})\s+\2\b/i.exec(subject + '\n' + say); if (typo) out.push(`“${typo[0]}” looks like a slip.`);
    return out;
  }
  /* The first message to someone at a company, before you apply: who you are, the role, one question. It asks for a
     conversation, never for a job or a referral, and fits the free LinkedIn note. */
  function introMessage(job, me, contact) {
    const first = contact && contact.name ? contact.name.trim().split(/\s+/)[0] : '', nm = ((me && me.name) || '[your name]').split(/\s+/)[0];
    const long = me && me.school ? `a ${me.degree ? me.degree + ' ' : ''}student at ${me.school}` : 'a student', short = me && me.school ? `a student at ${me.school}` : 'a student';
    const title = sayRole(job.role, job.company), role = title ? `the ${title}${/\bintern/i.test(title) ? '' : ' internship'}${/\b(?:intern|co-?op)$/i.test(title) ? ' role' : ''}` : 'an internship';
    const make = (who, what) => `Hi ${first || 'there'}, I'm ${nm}, ${who}. I'm applying for ${what} at ${sayCo(job.company)}. May I ask you a question about the team? Thank you!`.replace(/’/g, "'");
    const L = [make(long, role), make(short, role), make(long, 'an internship'), make(short, 'an internship')];
    return L.find((x) => x.length <= NOTE_MAX) || L[3].slice(0, NOTE_MAX);
  }
  /* The one thing from your Profile to put in a message: the confirmed bullet that shows the most of what the posting asks
     for, and which of those skills it shows. The sentence names only those, so what the posting asks for and the example
     after it are always about the same thing. Every skill counts less the more of your bullets show it (Python is in
     everything; Tableau is not), and a skill only in an entry's tools line counts for less than one the bullet names.
     The bullet is read as it will be sent, so a skill in a part that is cut off is never claimed. */
  const DID = /^(?:[a-z-]+ed|built|led|wrote|ran|won|cut|taught|made|drew|grew|kept|set|sent|chose|found|gave|held|took|rebuilt|rewrote|oversaw|brought|sped|split|put|began|spoke)\b/i; // starts with what you did, so "I …" reads right
  const NOT_USE = /^(?:cut|removed|dropped|retired|reported a negative|decided against)\b/i; // names a thing you left out
  function proofOf(profile, required, track) {
    const none = { text: '', skills: [], sentence: '' }; if (!profile) return none;
    const E = [...(profile.experience || []).filter((e) => !e.hidden).map((e) => [(/\bintern/i.test(e.title || '') ? 'In my internship at ' : 'At ') + shortOrg(e.org || ''), e, 1]), ...(profile.projects || []).filter((e) => !e.hidden).map((e) => ['In my ' + (e.name || 'project') + (/\bprojects?$/i.test(e.name || '') ? '' : ' project'), e, 0])];
    const pts = E.flatMap(([lead, e, job], i) => (e.points || []).filter((p) => p && p.text && p.confirm !== true && (p.kind || 'bullet') === 'bullet' && DID.test(p.text.trim())).map((p, j) => { const text = trimProof(lead, p.text); return { e, job, text, t: text.toLowerCase(), i, j, weak: NOT_USE.test(p.text) ? 0.3 : 1 }; }));
    if (!pts.length) return none;
    const req = [], seen = new Set(), no = new Set((profile.notYet || []).flatMap(splitTerms).map(nk));
    for (const r of (required || []).flatMap((x) => String(x || '').split('|')).flatMap((x) => { const m = /^([^(]*)\(([^)]*)\)/.exec(x.trim()); return m ? [m[1].trim(), ...m[2].split(/[,/]/).map((y) => y.trim())] : [x.trim()]; })) { const k = nk(r); if (k && !seen.has(k) && !no.has(k) && req.length < 16) { seen.add(k); req.push({ k, name: r.trim() }); } }
    const forms = (k) => [k, ...Object.keys(ALIAS).filter((a) => ALIAS[a] === k), ...Object.keys(IMPLIES).filter((a) => IMPLIES[a].includes(k))].map((f) => wordRe(f));
    for (const r of req) { const re = forms(r.k); r.in = pts.map((p) => (re.some((x) => x.test(p.t)) ? 1 : re.some((x) => x.test(String(p.e.tech || '').toLowerCase())) ? 0.3 : 0)); r.rare = 1 / Math.sqrt(1 + r.in.filter((v) => v === 1).length + 0.3 * r.in.filter((v) => v === 0.3).length); }
    const val = (p, n) => p.weak * req.reduce((t, r, at) => t + r.in[n] * r.rare * (at < 5 ? 1 : 0.6), 0) + (track && (p.e.bestFor || []).includes(track) ? 0.12 : 0) + p.job * 0.1;
    const best = pts.map((p, n) => ({ p, n, v: val(p, n) })).sort((a, b) => b.v - a.v || a.p.i - b.p.i || a.p.j - b.p.j)[0], text = best.p.text;
    const shown = req.filter((r) => r.in[best.n] === 1), used = shown.length ? [] : req.filter((r) => r.in[best.n] > 0).sort((a, b) => b.rare - a.rare).slice(0, 1);
    const L = shown.slice(0, 2).map((r) => saySkill(r.name)), u = used.map((r) => saySkill(r.name))[0];
    return { text, skills: L.length ? L : u ? [u] : [], sentence: L.length || u ? `The posting asks for ${L.join(' and ') || u}. I have experience with ${L.length > 1 ? 'both' : 'it'} from ${text.replace(/^In /, '').replace(/^At /, 'my time at ').replace(/, I /, ', where I ')}` : text };
  }
  const proofPoint = (profile, required, track) => proofOf(profile, required, track).text;
  /* "Machine learning" inside a sentence is "machine learning"; "Python", "SQL" and "Power BI" keep their capitals. */
  const PLAIN = /^(?:databases?|statistics|algorithms|debugging|dashboards?|analytics|visualization|testing|microservices|automation|reporting|networking|forecasting|pandas|dashboarding)$/i;
  const saySkill = (s) => (/^[A-Z][a-z]+(?:[ -][a-z]+)+$/.test(s) || PLAIN.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  const shortOrg = (o) => { const m = String(o).match(/\(([^)]{2,24})\)/); return (m ? m[1] : String(o).replace(/,?\s+(Co\.|Ltd\.?|Inc\.?|LLC|Corp\.?)+/gi, '')).trim(); };
  function trimProof(lead, t) {
    let x = String(t).trim().replace(/\s*\((?:e\.g\.|for example)[^)]*\)/gi, '').replace(/\.$/, ''); x = x[0].toLowerCase() + x.slice(1);
    const w = x.split(/\s+/);
    if (w.length > 26) {
      /* Cut long bullets at a clause break (", " or "; " outside parentheses), never inside "8,192" or a bracket. */
      const head = w.slice(0, 26).join(' ');
      let c = -1; for (let i = 0, d = 0; i < head.length; i++) { const ch = head[i]; if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1); else if ((ch === ',' || ch === ';') && head[i + 1] === ' ' && !d) c = i; }
      x = c > 40 ? head.slice(0, c) : head;
      const o = x.lastIndexOf('('); if (o > x.lastIndexOf(')')) x = x.slice(0, o);
      x = x.replace(/[\s,;:–-]+$/, '').replace(/\s+(?:and|or|with|of|to|in|by|the|a|an|for|on|that|so)$/i, '');
    }
    return `${lead}, I ${x}.`;
  }
  /* ---------- Pay: read a posting's pay as numbers ----------
     Amounts are compared per hour (U.S. internships are paid hourly; 2,080 hours a year). */
  const HOURS_YEAR = 2080;
  const PER_HOUR = { hour: 1, day: 1 / 8, week: 1 / 40, biweek: 1 / 80, semimonth: 24 / HOURS_YEAR, month: 12 / HOURS_YEAR, year: 1 / HOURS_YEAR };
  const CUR = { '$': 'USD', 'US$': 'USD', USD: 'USD', US: 'USD', 'C$': 'CAD', 'CA$': 'CAD', CAD: 'CAD', '€': 'EUR', EUR: 'EUR', '£': 'GBP', GBP: 'GBP' };
  const MONEY = /((?:USD|CAD|EUR|GBP|US)\s?)?((?:US|CA|C)?\$|€|£)?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(\s?[kK]\b)?(\s?(?:USD|CAD|EUR|GBP)\b)?/g;
  /* The pay period a posting names. Bi-weekly and semi-monthly come first so "biweekly" is never read as weekly or monthly. */
  const unitWord = (s) => {
    const m = /\b(bi-?weekly|every (?:two|2) weeks|fortnightly)\b|\b(semi-?monthly|twice (?:a|per) month)\b|\b(daily|per day)\b|\/\s?day\b|\b(hour(?:ly)?|hr|h)\b|\/\s?(?:hr|h|hour)\b|\b(week(?:ly)?|wk)\b|\b(month(?:ly)?|mo)\b|\/\s?mo\b|\b(year(?:ly)?|yr|annual(?:ly)?|annum|salary)\b/i.exec(s || '');
    if (!m) return '';
    if (m[1]) return 'biweek'; if (m[2]) return 'semimonth'; if (m[3] || /\/\s?day/i.test(m[0])) return 'day';
    const w = m[0].toLowerCase();
    return /h/.test(w[0] === '/' ? w.slice(1).trim()[0] : w[0]) ? 'hour' : /^w/.test(w) ? 'week' : /^(m|\/\s?mo)/.test(w) ? 'month' : 'year';
  };
  const EXTRA_PAY = /\b(sign(?:ing|-?\s?on)|bonus(?:es)?|relocation|housing|equity|RSUs?|travel|moving|meals?|commut\w+|wellness|tuition|allowance|one-?time)\b/i;
  /* A lump sum for the whole internship ("$9,000 for the summer", "$3,000 per semester"). The posting does not say how many
     hours it covers, so it is shown as written and never turned into an hourly rate. */
  const LUMP = /\b(?:per|for\s+the|for\s+a|a|each|every|entire|total)\s+(?:entire\s+|full\s+|whole\s+)?(?:summer|semester|quarter|term|season|internship|program|co-?op)\b|\bstipend\b/i;
  const CLAUSE = /;|,\s|\.\s|\bplus\b|\band\b|\+\s|\bwith\b/i;
  const byMagnitude = (v) => v < 300 ? 'hour' : v < 1500 ? 'week' : v < 25000 ? 'month' : 'year';
  const fits = (u, v) => u === 'hour' ? v < 400 : u === 'day' ? v >= 40 && v < 3000 : u === 'week' ? v >= 200 && v < 8000 : u === 'biweek' ? v >= 400 && v < 16000 : u === 'semimonth' ? v >= 400 && v < 30000 : u === 'month' ? v >= 800 && v < 60000 : v >= 12000;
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
    const groups = []; let extras = 0;
    for (let i = 0; i < T.length; i++) {
      const a = T[i], b = T[i + 1] && CONN.test(s.slice(a.end, T[i + 1].start)) ? T[++i] : null, last = b || a;
      const next = T[i + 1] ? T[i + 1].start : s.length;
      const tail = s.slice(last.end, Math.min(next, last.end + 40)), about = s.slice(last.end, Math.min(next, last.end + 110)), prevEnd = groups.length ? groups[groups.length - 1].end : 0;
      const head = s.slice(prevEnd, a.start);
      /* "$45/hr; housing stipend $3,000": an extra is not the wage. Only the amount's own clause is read. */
      const own = head.split(CLAUSE).pop() + ' ' + s.slice(last.end, next).split(CLAUSE)[0];
      if (EXTRA_PAY.test(own)) { extras++; continue; }
      const lo = Math.min(a.v, b ? b.v : a.v), hi = Math.max(a.v, b ? b.v : a.v);
      if (hi >= 500 && LUMP.test(own) && !unitWord(own)) continue;
      let unit = unitWord(tail) || unitWord(s.slice(Math.max(prevEnd, a.start - 25), a.start)) || unitWord(s);
      const named = !!unit && fits(unit, hi); // the posting names the period (else it is guessed from the amount)
      if (!named) unit = byMagnitude(hi);
      const label = head.replace(/^[\s;,.)(]+|[\s:;,(-]+$/g, '').split(/[.;]\s/).pop().slice(-40).trim();
      /* The degree a rate belongs to is in the amount's own clause, before it ("Master's $50") or after it ("$50 (Master's)").
         "Undergraduate $40; Master's $50" must never give the master's student the $40. */
      const before = tierOf(head.split(/[;,|•\n)]|\s\/\s/).pop()), after = tierOf(about.split(/[;,|•\n]/)[0]);
      groups.push({ lo, hi, unit, named, cur: a.cur || last.cur || 'USD', label, tier: before.length ? before : after.length || groups.length ? after : tierOf(head), end: last.end });
    }
    if (!groups.length) return null; // only a bonus or an allowance is stated
    const cur = groups[0].cur, same = groups.filter((g) => g.cur === cur);
    const units = [...new Set(same.map((g) => g.unit))];
    const hourly = same.map((g) => [g.lo * PER_HOUR[g.unit], g.hi * PER_HOUR[g.unit]]);
    const r2 = (x) => Math.round(x * 100) / 100;
    return { lo: Math.min(...same.map((g) => g.lo)), hi: Math.max(...same.map((g) => g.hi)), unit: units.length === 1 ? units[0] : 'hour', currency: cur, named: same.every((g) => g.named),
      hourlyLo: r2(Math.min(...hourly.map((h) => h[0]))), hourlyHi: r2(Math.max(...hourly.map((h) => h[1]))),
      groups: same.map((g) => ({ lo: g.lo, hi: g.hi, unit: g.unit, label: g.label, tier: g.tier, hourlyLo: r2(g.lo * PER_HOUR[g.unit]), hourlyHi: r2(g.hi * PER_HOUR[g.unit]) })) };
  }
  /* The analysis's structured range (Claude reads it from the posting) when it is usable, else the text parsed here. */
  function payRangeOf(analysis) {
    const a = analysis || {}, r = a.payRange;
    const parsed = parsePay(a.pay);
    /* When the posting's own words name a pay period that differs from the analysis ("$4,153 biweekly" read as a month),
       the words win: a wrong period changes the hourly figure by a factor of two or more. */
    if (r && parsed && parsed.named && parsed.unit !== r.unit && r.min > 0) return Object.assign(parsed, { from: 'text' });
    if (r && typeof r === 'object' && r.min > 0 && PER_HOUR[r.unit]) {
      const hi = r.max > 0 ? Math.max(r.min, r.max) : r.min, k = PER_HOUR[r.unit], r2 = (x) => Math.round(x * 100) / 100;
      return { lo: r.min, hi, unit: r.unit, currency: (r.currency || 'USD').toUpperCase(), hourlyLo: r2(r.min * k), hourlyHi: r2(hi * k),
        groups: parsed && parsed.groups.length > 1 ? parsed.groups : r.tier ? [{ lo: r.min, hi, unit: r.unit, label: '', tier: [r.tier], hourlyLo: r2(r.min * k), hourlyHi: r2(hi * k) }] : parsed ? parsed.groups : [], from: 'analysis' };
    }
    return parsed ? Object.assign(parsed, { from: 'text' }) : null;
  }
  const money = (v, unit) => { const n = unit === 'hour' ? (v >= 100 ? Math.round(v) : Math.round(v * 2) / 2) : Math.round(v); return '$' + n.toLocaleString('en-US', { maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 }); };
  const SYM = { USD: '$', CAD: 'CA$', EUR: '€', GBP: '£' };
  /* Dollars and cents as posted after conversion: $40, $37.50, $51.92 (whole dollars from $100 up). */
  const perHourText = (v) => { const c = v >= 100 ? Math.round(v) : Math.round(v * 100) / 100; return Number.isInteger(c) ? c.toLocaleString('en-US') : c.toFixed(2); };
  const UNIT_WORD = { hour: 'per hour', day: 'per day', week: 'per week', biweek: 'every two weeks', semimonth: 'twice a month', month: 'per month', year: 'per year' };
  /* One way to show any pay: per hour, in its own currency ("$52–$58/hr", "CA$29–$69/hr"), with how it was posted for a
     tooltip. A yearly range above $100 an hour is flagged: it is usually the full-time job code's range, not the
     internship's. Null when the text states no amount. */
  function payLabel(textOrRange) {
    const r = typeof textOrRange === 'string' ? parsePay(textOrRange) : textOrRange;
    if (!r || !(r.hourlyLo > 0)) return null;
    const sym = SYM[r.currency] || (r.currency ? r.currency + ' ' : '$'), lo = r.hourlyLo, hi = Math.max(r.hourlyLo, r.hourlyHi);
    const single = hi - lo < 0.5, short = single ? `${sym}${perHourText(hi)}/hr` : `${sym}${perHourText(lo)}–${sym}${perHourText(hi)}/hr`;
    const jobCode = r.unit === 'year' && hi > 100;
    const posted = r.unit === 'hour' ? '' : `posted ${UNIT_WORD[r.unit] || r.unit}`;
    return { short, lo, hi, mid: (lo + hi) / 2, currency: r.currency || 'USD', unit: r.unit, single, jobCode, posted,
      note: [posted, r.named === false && r.unit !== 'hour' ? 'period not stated, read from the amount' : '', jobCode ? 'a yearly range this high is usually the full-time job code, not the internship' : ''].filter(Boolean).join(' · ') };
  }
  /* What to write in an "Expected salary" box. Only the posting's own pay is used: when the posting states none, the
     answer stays "flexible" and no number is suggested. A posting that sets a separate range for your degree level uses
     that one. Returns { basis: 'posting' | 'none', label, lo, hi, unit, single, tier, askText, answers[], notes[] }. */
  function payAdvice(o) {
    o = o || {};
    const posted = o.posting && o.posting.hourlyLo > 0 ? o.posting : null, deg = (o.background || {}).degree || '';
    const flexible = 'Flexible; I am open to the standard rate for this internship.';
    if (!posted) return { basis: 'none', label: 'The posting states no pay', lo: null, hi: null, unit: 'hour', single: false, tier: '', askText: '', answers: [{ k: 'Expected salary (text box)', v: flexible }], notes: [] };
    const g = deg && (posted.groups || []).find((x) => (x.tier || []).includes(deg) && (x.tier || []).length < 3);
    /* Every answer is per hour, whatever period the posting uses, so all jobs compare in one unit; the posting's own
       wording stays visible beside it. */
    const unit = 'hour', loU = g ? g.hourlyLo : posted.hourlyLo, hiU = g ? g.hourlyHi : posted.hourlyHi;
    const sym = SYM[posted.currency] || '$', m = (v) => sym + perHourText(v);
    const single = hiU - loU < 0.5;
    const askText = single ? `${m(hiU)}/hr` : `${m(loU)}–${m(hiU)}/hr`;
    const answers = [{ k: 'Expected pay (number, per hour)', v: String(+(single ? hiU : loU).toFixed(2)) + (single ? '' : `–${+hiU.toFixed(2)}`) },
      { k: 'Expected salary (text box)', v: single ? `${m(hiU)} per hour, the posted rate. I am flexible and open to discussing the full offer.`
        : `Within the posted range of ${m(loU)}–${m(hiU)} per hour. I am flexible and open to discussing the full offer.` }];
    const notes = [];
    if (posted.unit === 'year') notes.push('The posting states a yearly salary; it may describe the job code rather than the internship.');
    if (posted.unit !== 'hour') notes.push(`Converted to an hourly rate from the posting's pay ${UNIT_WORD[posted.unit] || ''} (${HOURS_YEAR} working hours a year).`);
    if (posted.hourlyHi > 100) notes.push('Over $100 an hour is unusual for an internship; check that this range is for the internship.');
    return { basis: 'posting', label: g ? `From the posting, ${deg}'s rate` : 'From the posting', lo: loU, hi: hiU, unit, postedUnit: posted.unit, currency: posted.currency || 'USD', single, tier: g ? deg : '', askText, answers, notes };
  }
  /* A pay text you typed in Profile ("at least $35/hr", "Flexible, no minimum") as a minimum per hour, or 0. */
  function minHourlyOf(text) { if (/no minimum|flexible|open|negotiable/i.test(text || '') && !/\d/.test(text || '')) return 0; const p = parsePay(text); return p ? p.hourlyLo : 0; }

  /* "Less than two years of experience" is a ceiling, not a minimum, whatever number the reading put in the field. */
  function yearsMin(au) {
    const y = (au || {}).yearsExperience;
    if (typeof y !== 'number' || y <= 0) return null;
    return /\b(less than|fewer than|under|no more than|not more than|at most|up to|maximum(?: of)?)\s+(?:\w+\s+){0,2}?(?:\d+|one|two|three|four|five)\b[^.;]{0,20}\byears?\b/i.test(au.evidence || '') ? null : y;
  }
  /* The posting's deadline. One that falls after the job starts is a typing error in the posting: shown with a note, never scheduled. */
  function deadlineOf(a) {
    const t = (a || {}).timing || {}, d = /^\d{4}-\d{2}-\d{2}$/.test(t.deadline || '') ? t.deadline : '';
    const s = /^\d{4}-\d{2}/.test(t.start || '') ? t.start : '', y = /\b(20\d\d)\b/.exec(t.term || '');
    const doubt = !!d && (s ? d.slice(0, s.length) > s : !!y && d.slice(0, 4) > y[1]);
    return { date: doubt ? '' : d, stated: d, doubt };
  }
  /* Which job is it? The employer's own number for it, read from the address: the same requisition has many addresses
     (language folder, city spelling, an /apply/ step, a "-1" repost). clips.py job_ref() is the same function; tests/test_parity.py keeps them identical. */
  const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  const REFS = [ // [name, host, address after the host, does the number need the host to be unique?]
    ['workday', /\.myworkday(?:jobs|site)\.com$/, /\/job\/(?:[^?#]*?)_([a-z]{0,4}[-_]?\d[\da-z]*(?:-\d+)*)(?:\/|[?#]|$)/, true],
    ['lever', /(?:^|\.)lever\.co$/, new RegExp(`/(${UUID})`), false],
    ['ashby', /(?:^|\.)ashbyhq\.com$/, new RegExp(`/(${UUID})`), false],
    ['greenhouse', /(?:^|\.)greenhouse\.io$/, /(?:\/jobs\/|[?&](?:token|gh_jid)=)(\d{4,})/, false],
    ['linkedin', /(?:^|\.)linkedin\.com$/, /(?:\/jobs\/view\/(?:[^/?#]*?-)?|[?&]currentjobid=)(\d{6,})/, false],
    ['handshake', /(?:^|\.)joinhandshake\.com$/, /(?:\/(?:jobs|job-search|stu\/postings)\/|[?&]jobid=)(\d{5,})/, false],
    ['smartrecruiters', /(?:^|\.)smartrecruiters\.com$/, /\/(\d{9,})/, false],
    ['icims', /\.icims\.com$/, /\/jobs\/(\d+)/, true],
    ['jobvite', /(?:^|\.)jobvite\.com$/, /\/job\/(\w{6,})/, false],
    ['workable', /(?:^|\.)workable\.com$/, /\/j\/(\w{6,})/, false],
    ['amazon', /(?:^|\.)amazon\.jobs$/, /\/jobs\/(\d{5,})/, false],
    ['oracle', /\.oraclecloud\.com$/, /\/job\/(\d+)/, true],
    ['eightfold', /\.eightfold\.ai$|^apply\.careers\.microsoft\.com$/, /(?:\/careers\/job\/|[?&]pid=)(\d{6,})/, true],
    ['avature', /\.avature\.net$|^careers\.ibm\.com$/, /\/jobdetail(?:[^?#]*\/|[^#]*[?&]jobid=)(\d{4,})/, true],
    ['csod', /\.csod\.com$/, /\/requisition\/(\d+)/, true],
    ['adp', /^myjobs\.adp\.com$/, /[?&]reqid=(\d{6,})/, true],
    ['greenhouse', null, /[?&]gh_jid=(\d{4,})/, false],
    ['successfactors', null, /\/job\/[^/?#]+\/(\d{8,})(?:\/|[?#]|$)/, true],
  ];
  function jobRef(u) {
    const m = /^https?:\/\/(?:www\.)?([^/?#:]+)(?::\d+)?([^\s]*)$/.exec(String(u || '').trim().toLowerCase()); if (!m) return '';
    for (const [name, h, path, perHost] of REFS) {
      if (h && !h.test(m[1])) continue;
      const r = path.exec(m[2]);
      if (r) return `${name}:${name === 'workday' ? m[1].split('.')[0] : perHost ? m[1] : ''}:${name === 'workday' ? r[1].replace(/(\d{5,})-\d{1,2}$/, '$1') : r[1]}`;
      if (h) return '';
    }
    return '';
  }
  /* true or false when both addresses carry a number from the same system, null when that says nothing. */
  function sameJob(a, b) {
    const x = jobRef(a), y = jobRef(b), sys = (s) => s.slice(0, s.lastIndexOf(':'));
    return !x || !y || sys(x) !== sys(y) ? null : x === y;
  }
  return { ROLE_NAME, placeHit, jobRef, sameJob, yearsMin, deadlineOf, SKILL_NAMES, DEFAULTS, calibration, followUpMessage, introMessage, outreach, messageCheck, gmailAs, gmailUrl, readerOf, sayRole, NOTE_MAX, MAIL_MAX, proofOf, proofPoint, jobId, countryOf, foreignOnly, unsupportedSkills, degreeExcluded, profileCatalogSkills, companyLoad, coKey, workAuthPlan, pathOf, wageLevelSummary, employerKey, capExemptGuess, employerFacts, authStatus, AUTH_TEXT, redFlagsFor, isInternship, listingIsInternship, inferTrack, degreesOf, sponsorOf, trackOf, daysBetween, signals, factsOf, score, action, cutoffs, merge3, mergeById, mergeSet, mergeObject, mergeDeep, stable,
    FIT_KEYS, FIT_LABEL, FIT_WEIGHTS, fitWeights, RISK_CAP, BLOCKED_CAP, GAP_CAP, MIN_COVERAGE, fit, keywordScore, skillSet, hasSkill, claimable, skillDepth, DEPTH_LABEL, nk, ALIAS,
    resumeScore, requirementMap, RS_WEIGHTS, WEAK_START, PRESENT_OPENER, WITH_PEOPLE, VAGUE, OUTCOME, metricSpan, splitTerms, factCheck, numberMeaning, OPT_EXCLUDED, saveFailure, retryDelay,
    parsePay, payRangeOf, payAdvice, payLabel, minHourlyOf, HOURS_YEAR };
});
