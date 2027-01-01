/* Internship Tracker studio · Job data: analysis, resumes and letters, and saving them.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- jobs ---------- */
const JOBS = new Map(); // key -> { loading, job, resume, error }
const ST = { key: null, model: null, notes: null, fit: null, fitT: null, saveT: null, busy: '', rw: null, paste: false, sec: {}, err: null };
function resolveJob(id) {
  const S = I.S, L = I.scored();
  let app = S.apps.find((a) => a.id === id) || null;
  let l = L.find((x) => x.id === id) || null;
  if (app && !l) l = L.find((x) => (app.listingId && x.id === app.listingId) || (I.urlKey(x.url) && I.urlKey(x.url) === I.urlKey(app.url))) || null;
  if (!app && l && l.dup) app = l.dup;
  if (!app && !l) return null;
  const b = app || l, url = (app && app.url) || (l && l.url) || '';
  return { id, app, l, company: b.company, role: b.role, url, location: (app && app.location) || (l && l.location) || '',
    locations: l ? (l.locations && l.locations.length ? l.locations : [l.location]) : [app.location].filter(Boolean),
    track: (app && app.track) || (l && TRACKS.includes(l.t) && l.t) || C.inferTrack(b.role), // 'Other' when it is none of yours (was: SWE by default) h1b: l ? l.h1b : null, lca: l ? l.lca : null, l0: l,
    deadline: (app && app.deadline) || (l && l.deadline) || '', posted: (l && l.posted) || (app && app.posted) || '', key: I.listingKey({ url, company: b.company, role: b.role }) };
}
const curId = () => decodeURIComponent((location.hash.split('/')[1] || ''));
let JOB = null;
async function loadJob(J) {
  const st = { loading: true }; JOBS.set(J.key, st);
  try { const d = await api('GET', 'api/job?key=' + encodeURIComponent(J.key)); Object.assign(st, d, { loading: false }); }
  catch (e) { Object.assign(st, { loading: false, error: e.message }); }
  if (I.route() === 'job' && JOB && JOB.key === J.key) I.render();
}
const meta = (J) => ({ key: J.key, company: J.company, role: J.role, url: J.url, location: J.location });

/* resume model */
const SEC_TITLE = { summary: 'Summary', education: 'Education', skills: 'Technical Skills', experience: 'Professional Experience', projects: 'Projects', leadership: 'Leadership & Activities' };
/* Standing resume rules applied to every resume, new or saved: the Profile's name in the header, no "Additional"
   section, and Professional Experience directly under Technical Skills. Returns true when it changed something. */
const isAdditional = (s) => s.kind === 'list' && /^additional\b/i.test(String(s.title || '').trim());
/* Resume model v2 (Nov 2026): entries carry "loc" (city, right of the organization); education details are one line
   each; bullets carry "gen" (their text when Claude wrote them, so an edit clears Claude's "unverified" mark).
   normResume() upgrades any older model on load; there is no separate migration step. */
const RESUME_V = 3;
function normResume(m) {
  if (!m || !Array.isArray(m.sections)) return false;
  const sig = () => JSON.stringify([m.v, m.header && m.header.name, m.sections.map((s) => [s.id || s.title, (s.entries || []).map((e) => e.title + '|' + (e.loc || '') + '|' + (e.lines || []).join('|'))])]), before = sig();
  if ((m.v || 1) < 2) {
    for (const s of m.sections) if (s.key === 'education') for (const e of s.entries || []) e.lines = (e.lines || []).flatMap((l) => String(l).split(/\s+\|\s+/)).map((l) => l.trim().replace(/^(Relevant )?Coursework:/, 'Relevant Coursework:')).filter(Boolean);
    m.v = 2;
  }
  if (m.v < 3) {
    /* Bullets written before v2 kept Claude's "unverified" mark forever. Re-check them now: when every cited fact
       exists and the fact check finds nothing, the mark goes. A real problem still shows through factIssues. */
    if (P.data) for (const s of m.sections) for (const e of s.entries || []) for (const b of e.bullets || []) {
      if (!b.unverified || b.gen !== undefined) continue;
      const ids = String(b.src || '').split(',').map((x) => x.trim()).filter(Boolean);
      if (ids.length && ids.every((x) => pointText(x) !== null) && !factIssues(b).length) b.unverified = false;
    }
    m.v = RESUME_V;
  }
  if (P.data && P.data.basics && P.data.basics.name) m.header = Object.assign({}, m.header, { name: P.data.basics.name });
  m.sections = m.sections.filter((s) => !isAdditional(s));
  for (const s of m.sections) for (const e of s.entries || []) {
    if (e.loc || s.key === 'projects' || !e.title) continue;
    const pe = profileEntryOf(e), L = pe && pe.location;
    if (L && e.title.endsWith(', ' + L)) { e.title = e.title.slice(0, -(L.length + 2)); e.loc = L; if (!e.date && e.subdate) { e.date = e.subdate; e.subdate = ''; } }
  }
  const ex = m.sections.findIndex((s) => s.key === 'experience'), sk = m.sections.findIndex((s) => s.kind === 'skills');
  if (ex >= 0 && sk >= 0 && ex !== sk + 1) { const [e] = m.sections.splice(ex, 1); m.sections.splice(m.sections.findIndex((s) => s.kind === 'skills') + 1, 0, e); }
  return sig() !== before;
}
/* Posting keywords this resume really contains (the same matching as the keyword panel, aliases included). The
   preview and the .docx/.pdf exports set them in bold in bullets and the summary. Soft skills are never bolded. */
/* Bold only what a recruiter scans for: the posting's important tools and skills (importance 2-3, required skills
   first), never soft skills or generic words. Returned in priority order; the renderer bolds at most two per bullet. */
function boldTerms(m, keywords, extra, required) {
  const softs = new Set((keywords || []).filter((k) => k.kind === 'soft' || k.kind === 'credential' || k.kind === 'domain').map((k) => C.nk(k.term)));
  const req = new Set((required || []).flatMap((x) => String(x).split('|')).map((x) => C.nk(x.trim())));
  const tech = (keywords || []).filter((k) => (k.kind === 'tool' || k.kind === 'skill' || !k.kind) && (+k.importance || 1) >= 2);
  const more = (extra || []).filter((x) => typeof x === 'string' && !softs.has(C.nk(x)) && !tech.some((k) => C.nk(k.term) === C.nk(x))).map((t) => ({ term: t, importance: 1 }));
  const hit = C.keywordScore(resumeText(m), [...tech, ...more]).hit;
  const rank = (k) => (req.has(C.nk(k.term)) ? 10 : 0) + (+k.importance || 1);
  const forms = [];
  for (const k of hit.slice().sort((x, y) => rank(y) - rank(x))) {
    const key = C.nk(k.term), fs = [String(k.term).trim(), ...Object.entries(C.ALIAS || {}).filter(([, v]) => v === key).map(([a]) => a)];
    for (const f of fs) if (f && f.length >= 2 && !forms.some((x) => x.toLowerCase() === f.toLowerCase()) && !/^(database|data|ml|ai|js|py)$/i.test(f)) forms.push(f);
  }
  return forms;
}
/* Recompute the bold terms of job J's resume from its analysis and Claude's notes; true when they changed. */
function applyBold(m, J) {
  if (!m || !J) return false;
  const st = JOBS.get(J.key), a = st && st.job && st.job.analysis, n = JOB && JOB.key === J.key ? ST.notes : st && st.resume && st.resume.notes;
  if (!a && !(n && (n.keywordsUsed || []).length)) return false;
  const terms = boldTerms(m, a ? a.keywords : [], n && n.keywordsUsed, a ? a.requiredSkills : []);
  if (JSON.stringify(terms) === JSON.stringify(m.bold || [])) return false;
  m.bold = terms; return true;
}
/* Same rule as resume_export.bold_segments: the first two terms (in priority order) found in the text, first occurrence. */
function boldHtml(text, m, limit = 2, metric = false) {
  const terms = m && m.boldKeywords !== false ? (m.bold || []) : [], t = String(text || '');
  /* The bullet's key number (resume_export.metric_span) is bolded too and does not count against the keyword limit. */
  const ms = metric && m && m.boldMetrics !== false ? C.metricSpan(t) : null, spans = ms ? [ms] : [];
  for (const term of terms) {
    if (spans.length - (ms ? 1 : 0) >= limit) break;
    const r = new RegExp('(?<![A-Za-z0-9])' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9+#])', 'i').exec(t);
    if (r && !spans.some(([a, b]) => r.index < b && a < r.index + r[0].length)) spans.push([r.index, r.index + r[0].length]);
  }
  if (!spans.length) return esc(t);
  let out = '', i = 0;
  for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) { out += esc(t.slice(i, a)) + `<b>${esc(t.slice(a, b))}</b>`; i = b; }
  return out + esc(t.slice(i));
}
const dates = (e) => [e.start, e.end].filter(Boolean).join(' – ');
/* Header contact line. A link given twice (GitHub also entered as Website) appears once. */
function contactLine(b) {
  const key = (x) => String(x).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''), seen = new Set();
  return [b.location, b.phone, b.email, b.linkedin, b.github, b.website].filter((x) => x && String(x).trim() && !seen.has(key(x)) && seen.add(key(x))).join(' | ');
}
function baseResume(p, track) {
  /* Everything goes in, but extras start hidden (toggle them on in the editor) so the base resume starts close to one page. */
  const LIMIT = { experience: [6, 2], projects: [4, 3], leadership: [1, 1] }, SHOWN = { experience: 3, projects: 3, leadership: 2 };
  const bullets = (e, k, rank) => e.points.filter((x) => x.kind === 'bullet' && !x.confirm && x.text).map((x, i) => ({ id: sid(), text: x.text, src: x.id, hidden: i >= (rank ? LIMIT[k][1] : LIMIT[k][0]) }));
  const order = (arr) => arr.filter((e) => !e.hidden && e.master !== false).map((e, i) => ({ e, i, s: track && (e.bestFor || []).includes(track) ? 0 : 1 })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.e);
  const ent = (k, e, rank) => k === 'education' ? { id: sid(), title: e.org || '', loc: e.location || '', date: e.end || dates(e), subtitle: e.degree || '', lines: [e.gpa ? 'GPA: ' + e.gpa : '', e.coursework ? 'Relevant Coursework: ' + e.coursework : '', ...e.points.filter((x) => x.kind === 'bullet' && !x.confirm).map((x) => x.text)].filter(Boolean), bullets: [] }
    : k === 'experience' ? { id: sid(), title: e.org || '', loc: e.location || '', date: dates(e), subtitle: [e.title, e.team].filter(Boolean).join(', '), subdate: '', lines: [], bullets: bullets(e, k, rank) }
      : k === 'projects' ? { id: sid(), title: e.name || '', date: dates(e), subtitle: e.context || '', lines: [], bullets: bullets(e, k, rank) }
        : { id: sid(), title: e.org || '', loc: e.location || '', date: dates(e), subtitle: e.title || '', lines: [], bullets: bullets(e, k, rank) };
  const sections = [];
  if (p.preferences.headline) sections.push({ id: sid(), kind: 'summary', title: SEC_TITLE.summary, text: p.preferences.headline, hidden: true });
  const E = (k) => { const list = (k === 'education' ? p[k].filter((e) => !e.hidden && e.master !== false) : order(p[k])).map((e, i) => Object.assign(ent(k, e, i), { hidden: k !== 'education' && i >= SHOWN[k] })); if (list.length) sections.push({ id: sid(), kind: 'entries', key: k, title: SEC_TITLE[k], entries: list }); };
  E('education');
  if (p.skills.length) sections.push({ id: sid(), kind: 'skills', title: SEC_TITLE.skills, lines: p.skills.filter((s) => s.value).map((s) => ({ label: s.label, value: s.value })) });
  E('experience'); E('projects'); E('leadership');
  if ((p.resumeActivities || 'auto') === 'never') sections.forEach((x) => { if (x.key === 'leadership') x.hidden = true; });
  return { v: 1, font: 'serif', size: 10.5, header: { name: p.basics.name, contact: contactLine(p.basics) }, sections };
}
function fromAI(r, p) {
  const sections = [];
  const tidy = (t) => String(t || '').trim().replace(/\s*\.$/, '');
  const ent = (e) => ({ id: sid(), title: e.title, loc: e.location || '', date: e.date, subtitle: e.subtitle, subdate: '', lines: e.lines || [], bullets: (e.bullets || []).map((b) => ({ id: sid(), text: tidy(b.text), gen: tidy(b.text), src: b.source, unverified: !!b.unverified, issues: b.issues || [] })) });
  for (const k of (r.sectionOrder && r.sectionOrder.length ? r.sectionOrder : ['education', 'skills', 'experience', 'projects', 'leadership'])) {
    if (k === 'summary' && r.summary) sections.push({ id: sid(), kind: 'summary', title: SEC_TITLE.summary, text: r.summary });
    else if (k === 'skills' && (r.skills || []).length) sections.push({ id: sid(), kind: 'skills', title: SEC_TITLE.skills, lines: r.skills });
    else if (['education', 'experience', 'projects', 'leadership'].includes(k) && (r[k] || []).length) sections.push({ id: sid(), kind: 'entries', key: k, title: SEC_TITLE[k], entries: r[k].map(ent) });
  }
  const m = { v: RESUME_V, font: (ST.model && ST.model.font) || 'serif', size: (ST.model && ST.model.size) || 10.5, header: { name: p.basics.name, contact: contactLine(p.basics) }, sections };
  if (ST.model && ST.model.boldKeywords === false) m.boldKeywords = false;
  if (ST.model && ST.model.boldMetrics === false) m.boldMetrics = false;
  /* A GPA of 3.0 or higher is shown as its own line (Rice CCD guide), unless Profile › Resume rules › GPA is set to
     Hide: then no GPA or rank line is written on any resume. */
  const hideGpa = p.resumeGpa === 'hide';
  const edu = sections.find((x) => x.key === 'education');
  for (const e of (edu && edu.entries) || []) {
    const pe = (p.education || []).find((x) => x.org && String(e.title || '').toLowerCase().startsWith(String(x.org).toLowerCase())), g = pe && String(pe.gpa || '').trim();
    const val = g && parseFloat(g), scale = g && parseFloat((/\/\s*([\d.]+)/.exec(g) || [])[1] || '4');
    e.lines = (e.lines || []).flatMap((l) => String(l).split(/\s+\|\s+/)).map((l) => l.trim()).filter(Boolean);
    if (hideGpa) e.lines = e.lines.filter((l) => !/\bGPA\b|\bRank \d+\s*\/\s*\d+/i.test(l));
    else if (val && val / scale >= 0.75 && !e.lines.some((l) => /^GPA\b/i.test(l))) e.lines.unshift('GPA: ' + g);
  }
  normResume(m); return m;
}
/* The current page as text for Claude: its sections and entries in order, and each bullet with its Profile source ids,
   so an update edits this page instead of writing a new one. Hidden items are left out. */
function draftText(m) {
  const out = [];
  for (const s of m.sections) {
    if (s.hidden) continue;
    out.push('## ' + s.title);
    if (s.kind === 'summary' && s.text) out.push(s.text);
    for (const l of s.lines || []) if (!l.hidden && l.value) out.push(`- ${l.label}: ${l.value}`);
    for (const x of s.items || []) out.push('- ' + x);
    for (const e of s.entries || []) {
      if (e.hidden) continue;
      out.push('### ' + [e.title, e.loc, e.date].filter(Boolean).join(' | '));
      if (e.subtitle || e.subdate) out.push('_' + [e.subtitle, e.subdate].filter(Boolean).join(' | ') + '_');
      for (const l of e.lines || []) out.push(l);
      /* A bullet the current Profile no longer backs (a fact edited or removed since it was written) is marked, so an
         update never carries an old claim forward. */
      for (const b of e.bullets || []) if (!b.hidden && b.text) { const iss = factIssues(b); out.push(`- ${b.src ? '(' + b.src + ') ' : ''}${b.text}${iss.length ? ` [NOT BACKED by the current Profile: ${iss.join('; ')}]` : ''}`); }
    }
  }
  return out.join('\n');
}
function resumeText(m) {
  const out = [m.header.name, m.header.contact];
  for (const s of m.sections) {
    if (s.hidden) continue;
    out.push(s.title, s.text || '', ...(s.lines || []).filter((l) => !l.hidden).map((l) => `${l.label}: ${l.value}`), ...(s.items || []));
    for (const e of s.entries || []) if (!e.hidden) out.push(e.title, e.subtitle, ...(e.lines || []), ...(e.bullets || []).filter((b) => !b.hidden).map((b) => b.text));
  }
  return out.filter(Boolean).join('\n');
}
function pointText(id) {
  for (const k of ['education', 'experience', 'projects', 'leadership']) for (const e of P.data[k]) { if (e.id === id) return entryFacts(e); for (const x of e.points) if (x.id === id) return x.confirm ? null : x.text; }
  return null;
}
/* What a citation can back, for the truth check (mirrors profile_points in ai.py): a cited point plus its entry's own
   facts (title, dates, team, tech), or a cited entry id (e.g. "rice") with those facts. Letters may also state the
   availability and graduation date from Profile without citing an entry. */
const ENTRY_FACTS = ['title', 'name', 'org', 'degree', 'location', 'start', 'end', 'team', 'context', 'tech', 'coursework'];
const entryFacts = (e) => ENTRY_FACTS.map((k) => e[k]).filter(Boolean).join(' | ');
function sourceText(src, standing) {
  const ids = String(src || '').split(',').map((x) => x.trim()).filter(Boolean), out = [];
  /* A hidden entry is left off new resumes, but its facts are still true: a page that cites it is backed. */
  for (const k of ['education', 'experience', 'projects', 'leadership']) for (const e of P.data[k] || []) {
    if (ids.indexOf(e.id) >= 0) out.push(entryFacts(e));
    for (const x of e.points || []) if (ids.indexOf(x.id) >= 0 && !x.confirm) out.push(x.text, entryFacts(e));
  }
  if (standing) { const pr = P.data.preferences || {}, cl = P.data.coverLetter || {}; out.push(pr.availability, cl.availability, pr.graduation); }
  return out.filter(Boolean).join('\n');
}
/* You said a line is true: kept for these words and these facts only. Change either one and the check runs again. */
const okStamp = (b) => [...(b.text + '\n' + sourceText(b.src))].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7).toString(36);
/* Issues the token-free check finds in a bullet whose sources exist: numbers, tools or "Led" verbs that the cited facts do not support. */
function factIssues(b) {
  if (!P.data || !b || !b.text || (b.ok && b.ok === okStamp(b))) return [];
  return C.factCheck(b.text, sourceText(b.src), C.skillSet(P.data, I.S.settings));
}
/* Claude's own "unverified" mark applies to the wording it wrote; once you edit the bullet only the token-free fact
   check decides (it re-runs on every change, so a fixed bullet clears itself). */
const needsCheck = (b) => (!!b.unverified && (b.gen === undefined || b.gen === b.text) && !cleared(b)) || factIssues(b).length > 0;
/* The server marked it only for something this page checks too, and that check finds nothing now (a fact was added, or the check learned to read it). */
const cleared = (b) => !!P.data && (b.issues || []).length > 0 && b.issues.every((x) => /not in the cited facts$/.test(x)) && String(b.src || '').split(',').every((x) => pointText(x.trim()) !== null);
/* The bullets that print: nothing in a hidden section or entry, and no hidden bullet. */
const shownBullets = (m) => ((m && m.sections) || []).filter((s) => !s.hidden).flatMap((s) => (s.entries || []).filter((e) => !e.hidden).flatMap((e) => (e.bullets || []).filter((b) => !b.hidden && b.text).map((b) => ({ b, e, s }))));
/* Letter paragraphs are checked sentence by sentence. A sentence with no number or tool (thanks, availability) needs no
   source; one that states a checkable fact must be backed by the paragraph's cited Profile facts. */
const SENT = (t) => String(t || '').split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/).map((x) => x.trim()).filter(Boolean);
/* Letter rules checked without tokens; mirrors letter_style_issues in ai.py. */
const L_APH = /\bmatters?\b[^.;]{0,30}\b(?:most|more|only)\b[^.;]{0,15}\b(?:when|if)\b|\bis only (?:useful|valuable|helpful|worth \w+|as good as|as strong as)\b|\bonly (?:works|matters|helps|counts) (?:when|if)\b|\bthat(?:'s| is) what \w+(?: \w+)? (?:is|are) (?:all )?about\b|\bat the end of the day\b|^(?:good|great|real|the best|every good) \w+(?: \w+)? (?:is|are|starts?|begins?|means?)\b/i;
const L_OPEN_BAD = /^(?:your|our|the role|this role|the position|this position|the team|this team|the job|this job|as (?:the|your) (?:posting|job description))\b/i;
const L_OPEN_OK = /\b(?:I|my|My)\b|^Thank you\b/;
const L_COPY = 7, L_URL_SKIP = new Set(['https', 'careers', 'career', 'greenhouse', 'lever', 'workday', 'myworkdayjobs', 'ashbyhq', 'jobs', 'boards', 'apply', 'posting', 'position', 'details']);
const lWords = (t) => String(t || '').toLowerCase().match(/[a-z0-9]+(?:['’][a-z]+)?/g) || [];
const lGrams = (w, n) => { const out = new Set(); for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(' ')); return out; };
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let L_CTX = null;
function letterCtx() {
  const J = JOB, st = J && JOBS.get(J.key), posting = (st && st.job && st.job.text) || '', url = (J && J.url) || '';
  const company = (LT.notes && LT.notes.companyName) || (J && J.company) || '';
  const sig = posting.length + '|' + url + '|' + company + '|' + JSON.stringify(P.data ? ['experience', 'projects', 'leadership'].map((k) => (P.data[k] || []).map((e) => [e.letterName, e.name, e.title])) : '');
  if (L_CTX && L_CTX.sig === sig) return L_CTX;
  const names = [];
  for (const k of ['experience', 'projects', 'leadership']) for (const e of (P.data && P.data[k]) || []) {
    const ln = (e.letterName || '').trim(); if (!ln || e.hidden) continue;
    names.push([ln, [e.name, k === 'projects' ? e.title : ''].concat(e.letterAliases || []).map((x) => (x || '').trim()).filter((a) => a.length >= 4 && !ln.toLowerCase().includes(a.toLowerCase()))]);
  }
  const pw = new Set(lWords(posting)); let urlBad = [];
  if (url && posting) { try { const u = new URL(url); urlBad = [...new Set((u.hostname + ' ' + u.pathname).toLowerCase().match(/[a-z0-9]{5,}/g) || [])].filter((t) => !pw.has(t) && !/^\d+$/.test(t) && !L_URL_SKIP.has(t)); } catch (e) { /* not a URL */ } }
  return (L_CTX = { sig, grams: posting ? lGrams(lWords(posting), L_COPY) : new Set(), names, urlBad, co: company.split(/\s+/)[0] || '' });
}
function letterStyle(p, first) {
  const txt = typeof p === 'string' ? p : (p && p.text) || ''; if (!txt.trim()) return [];
  const c = letterCtx(), sents = SENT(txt), out = [];
  const s0 = sents[0] || '';
  const startsCo = c.co.length > 1 && new RegExp('^' + reEsc(c.co) + '\\b', 'i').test(s0);
  if (s0 && !(first && startsCo) && (startsCo || L_OPEN_BAD.test(s0) || !L_OPEN_OK.test(s0)) && !c.names.some(([ln]) => s0.startsWith(ln))) out.push('First sentence: make “I” or your project the subject');
  for (const x of sents) {
    const w = x.split(/\s+/).filter(Boolean).length;
    if (w > 30) out.push(`${w}-word sentence: split it (“${x.split(/\s+/).slice(0, 6).join(' ')}…”)`);
    if (L_APH.test(x)) out.push(`Maxim, not a fact: “${x.split(/\s+/).slice(0, 8).join(' ')}…”`);
    if (c.grams.size) { const hit = [...lGrams(lWords(x), L_COPY)].find((g) => c.grams.has(g)); if (hit) out.push(`Copied from the posting: “${hit}”`); }
  }
  for (const [ln, alts] of c.names) for (const a of alts) if (new RegExp('(^|[^\\w])' + reEsc(a) + '($|[^\\w])', 'i').test(txt)) out.push(`Call it “${ln}”, not “${a}”`);
  for (const t of c.urlBad) if (new RegExp('\\b' + t + '\\b', 'i').test(txt)) out.push(`“${t}” comes from the URL: use the company name the posting uses`);
  return out;
}
function paraIssues(p) {
  if (!P.data || !p || !p.text) return [];
  const src = sourceText(p.src, true), S = C.skillSet(P.data, I.S.settings), out = [];
  const posting = ((JOB && JOBS.get(JOB.key)) || {}).job ? JOBS.get(JOB.key).job.text || '' : '';
  for (const sent of SENT(p.text)) {
    const iss = src ? C.factCheck(sent, src, S, posting) : (/\d/.test(sent) || C.SKILL_NAMES.some((n) => n.length > 2 && new RegExp('(^|[^a-z0-9+#])' + n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9+#])').test(sent.toLowerCase())) ? ['States a fact with no Profile source'] : []);
    for (const x of iss) if (!out.includes(x)) out.push(x);
  }
  return out;
}

/* preview: the server's exact layout as SVG pages (same line breaks as the .docx and .pdf); HTML only until the first layout arrives */
const SVG_FONT = { serif: "'Times New Roman',Times,'Liberation Serif',Tinos,serif", sans: "Arial,Helvetica,'Liberation Sans',Arimo,sans-serif" };
function svgPages(f) {
  return f.render.map((items, i) => `<svg class="pg${i ? ' extra' : ''}" viewBox="0 0 612 792" role="img" aria-label="Resume page ${i + 1}" style="font-family:${SVG_FONT[f.font] || SVG_FONT.serif}"><rect width="612" height="792" fill="#fff"/>${items.map((o) => o[0] === 't'
    ? `<text x="${o[1]}" y="${o[2]}" font-size="${o[5]}"${o[4] === 'b' ? ' font-weight="700"' : o[4] === 'i' ? ' font-style="italic"' : ''}>${esc(o[3])}</text>`
    : `<line x1="${o[1]}" y1="${o[2]}" x2="${o[3]}" y2="${o[2]}" stroke="#000" stroke-width=".6"/>`).join('')}${((f.marks || [])[i] || []).map(([t, b2, id, x, w]) => { const g = String(id).includes(':') ? String(id) : 'bul:' + id;
    return `<rect class="pv-hit" x="${x === undefined ? 36 : x}" y="${t}" width="${w === undefined ? 540 : w}" height="${Math.max(6, b2 - t)}" data-goto="${esc(g)}"><title>Edit ${esc(pvWhat(g))}</title></rect>`; }).join('')}</svg>`).join('');
}
/* What a click on the page opens, for its tooltip: "Edit this bullet", "Edit the dates", … */
function pvWhat(g) {
  if (g.startsWith('bul:')) return 'this bullet';
  const k = g.split('.').pop();
  return ({ name: 'your name', contact: 'the contact line', loc: 'the location', date: 'the dates', subdate: 'the dates', subtitle: 'this line', lines: 'these lines', items: 'these lines', value: 'this skills line', text: 'the summary' })[k]
    || (/^rs:sections\.\d+\.title$/.test(g) ? 'the section title' : 'this title');
}
function paper(m, size) {
  if (ST.fit && ST.fit.render) return svgPages(ST.fit);
  const sz = size || m.size || 10.5;
  const ent = (e) => { const r1 = e.loc || e.date, r2 = e.loc ? [e.date, e.subdate].filter(Boolean).join(' – ') : e.subdate;
    return `<div class="rp-e"><div class="rp-r"><b>${esc(e.title)}</b><i>${esc(r1)}</i></div>${e.subtitle || r2 ? `<div class="rp-r"><i>${esc(e.subtitle)}</i><i>${esc(r2)}</i></div>` : ''}${(e.lines || []).length ? `<ul>${e.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${(e.bullets || []).filter((b) => !b.hidden && b.text).length ? `<ul>${e.bullets.filter((b) => !b.hidden && b.text).map((b) => `<li>${boldHtml(b.text, m, 2, true)}</li>`).join('')}</ul>` : ''}</div>`; };
  const body = m.sections.filter((s) => !s.hidden).map((s) => {
    const inner = s.kind === 'summary' ? `<div>${boldHtml(s.text, m)}</div>` : s.kind === 'skills' ? (s.lines || []).filter((l) => !l.hidden && l.value).map((l) => `<div><b>${esc(l.label)}:</b> ${esc(l.value)}</div>`).join('')
      : s.kind === 'list' ? (s.items || []).map((x) => `<div>${esc(x)}</div>`).join('') : (s.entries || []).filter((e) => !e.hidden).map(ent).join('');
    return inner ? `<div class="rp-h">${esc(s.title)}</div>${inner}` : '';
  }).join('');
  return `<div class="paper ${m.font === 'sans' ? 'sans' : ''}" style="--fs:${sz}pt"><div class="rp-name">${esc(m.header.name)}</div><div class="rp-contact">${esc(m.header.contact)}</div>${body}</div>`;
}
function fitPaper() {
  const box = $('#rsPaper'); if (!box) return;
  const pg = box.querySelector('.paper'); if (!pg) { box.style.height = ''; return; }
  const sc = ST.zoom === 'actual' ? 1 : Math.min(1, box.clientWidth / 816);
  pg.style.transform = `scale(${sc})`; box.style.height = (Math.max(1056, pg.scrollHeight) * sc) + 'px';
  box.classList.toggle('over', pg.scrollHeight > 1056 + 2);
}
function scheduleFit() {
  clearTimeout(ST.fitT);
  const seq = (ST.fitSeq = (ST.fitSeq || 0) + 1), key = ST.key;
  ST.fitT = setTimeout(async () => {
    if (!ST.model) return;
    if (JOB && JOB.key === key && !lockedSent((JOBS.get(key) || {}).resume, ST.model, 'resume') && applyBold(ST.model, JOB)) scheduleSave(); // a sent page is never touched
    let fit = null;
    try { fit = await api('POST', 'api/resume/fit', { resume: ST.model }); } catch (_) { fit = null; }
    if (ST.fitSeq !== seq || ST.key !== key) return; // a newer edit or another job: this layout is stale
    ST.fit = fit; updateLive();
  }, 350);
}
/* ---------- saving resumes and letters ----------
   Every save is bound to the job it was made for: the model is copied when the save is queued, so switching jobs (or a
   late Claude answer) can never write one job's document into another. Each save sends the revision it was based on;
   if another tab saved first, your edits are kept as a named version and the newer document is shown. */
const PEND = new Map(); // 'resume|<key>' or 'letter|<key>' -> { kind, J, model, notes, t }
const DOC_STATE = { resume: '#rsState', letter: '#ltState' };
function setDocState(kind, J, t, warn) {
  if (!JOB || !J || JOB.key !== J.key) return;
  const el = $(DOC_STATE[kind]); if (el) { el.textContent = t; el.classList.toggle('warn', !!warn); }
}
function adopt(kind, J, doc) {
  const st = JOBS.get(J.key); if (st) st[kind] = doc;
  if (!JOB || JOB.key !== J.key) return;
  if (kind === 'resume') { ST.model = I.clone(doc.current); ST.notes = doc.notes || null; scheduleFit(); }
  else { LT.model = I.clone(doc.current); LT.notes = doc.notes || null; letterFit(); }
}
/* One PUT with the revision check. Returns the saved document. */
/* Saves of one document go out one at a time. Each names the revision it was based on, so two at once from this tab
   would look like a conflict with another tab, and the second (such as "Mark reviewed") would be lost. */
const SAVING = new Map();
function putDoc(kind, J, model, extra) {
  const id = kind + '|' + J.key, sent = I.clone(model);
  const run = (SAVING.get(id) || Promise.resolve()).catch(() => {}).then(() => sendDoc(kind, J, sent, extra));
  SAVING.set(id, run);
  const done = () => { if (SAVING.get(id) === run) SAVING.delete(id); };
  run.then(done, done);
  return run;
}
async function sendDoc(kind, J, model, extra) {
  const st = JOBS.get(J.key) || {}, base = st[kind] && st[kind].updatedAt;
  const body = Object.assign(meta(J), { resume: model, baseUpdatedAt: base || undefined }, extra || {});
  try {
    const r = await api('PUT', 'api/' + kind, body);
    if (JOBS.get(J.key)) JOBS.get(J.key)[kind] = r.resume;
    return r.resume;
  } catch (e) {
    if (e.status !== 409 || !e.data || !e.data.resume) throw e;
    /* Someone else saved first: keep my edits as a version, show theirs. Nothing is overwritten. */
    const r = await api('PUT', 'api/' + kind, Object.assign(meta(J), { resume: model, label: 'Your edits (saved while another tab changed it)', by: 'you', keepCurrent: true, notes: (extra && extra.notes) || {} }));
    adopt(kind, J, r.resume);
    I.toast(`This ${kind === 'letter' ? 'cover letter' : 'resume'} was changed in another tab. Its version is shown; yours is kept under Versions.`);
    if (JOB && JOB.key === J.key) I.render();
    return r.resume;
  }
}
function queueSave(kind, J, model) {
  if (!J || !model) return;
  const id = kind + '|' + J.key, old = PEND.get(id);
  if (old) clearTimeout(old.t);
  const p = { kind, J, model: I.clone(model) };
  p.t = setTimeout(() => flushDoc(id), 900);
  PEND.set(id, p);
  setDocState(kind, J, 'Saving…');
}
async function flushDoc(id) {
  const p = PEND.get(id); if (!p) return;
  PEND.delete(id); clearTimeout(p.t);
  try {
    const doc = await putDoc(p.kind, p.J, p.model); setDocState(p.kind, p.J, 'Saved');
    const lc = JOB && JOB.key === p.J.key && $(p.kind === 'letter' ? '#ltState' : '#rsState');
    const strip = lc && lc.closest('.rs-origin') && lc.closest('.rs-origin').querySelector('.lc');
    if (strip) strip.outerHTML = lifecycle(doc, p.kind, p.J);
  }
  catch (e) {
    setDocState(p.kind, p.J, 'Not saved: ' + e.message + ' · retrying', true);
    if (!PEND.has(id)) { p.t = setTimeout(() => flushDoc(id), 5000); PEND.set(id, p); }
  }
}
/* Save everything queued for one job (or all jobs) now, e.g. before an export or a version. */
const flushJob = (J, kind) => Promise.all([...PEND.keys()].filter((id) => (!J || id.endsWith('|' + J.key)) && (!kind || id.startsWith(kind + '|'))).map(flushDoc));
window.addEventListener('beforeunload', (e) => { if (PEND.size) { flushJob(); e.preventDefault(); e.returnValue = ''; } });
function scheduleSave() { queueSave('resume', JOB, ST.model); }
/* A named version of the resume. Bound to J and the model given (default: the open job and its editor). */
async function saveVersion(label, by, J, model, notes) {
  J = J || JOB; model = model || ST.model; notes = notes !== undefined ? notes : ST.notes;
  await flushJob(J, 'resume');
  const doc = await putDoc('resume', J, model, { label, by, notes: notes || {} });
  I.loadKit(); return doc;
}
/* One-page status above the editor: a warning with a fix when it runs over, or what was hidden to make it fit. */
function pageNote() {
  if (ST.fit && ST.fit.pages > 1) return `<div class="notice warn"><span><b>${ST.fit.pages} pages.</b> Recruiters expect one page for an internship. Fit it automatically (hides the least relevant items first; you can turn any back on), or shorten bullets yourself.</span><button class="btn sm primary" type="button" data-jb="fit1">Fit to one page</button></div>`;
  if (ST.fit && ST.fit.pages === 1 && (ST.fit.size < COMFORT_PT || ST.fit.tight < 1)) return `<div class="notice"><span><b>Crowded:</b> it only fits at ${ST.fit.size} pt${ST.fit.tight < 1 ? ' with tightened spacing' : ''}. Recruiters skim a page with some air faster. Hide one or two weaker bullets, or let the tracker pick them.</span><button class="btn sm" type="button" data-jb="fit1">Make it roomier</button></div>`;
  if (ST.fit && ST.fit.pages === 1 && ST.fit.fill < 0.8 && !(ST.trimmed && ST.trimmed.length)) return `<div class="notice"><span><b>The page is ${Math.round(ST.fit.fill * 100)}% full.</b> There is room for about ${ST.fit.fill < 0.75 ? 'one more project or 3–4 bullets' : '1–2 more bullets'}: turn a hidden item back on with its eye button, or add your strongest missing project.</span></div>`;
  if (ST.trimmed && ST.trimmed.length) return `<div class="notice"><span><b>Hidden to keep one page:</b> ${esc(trimText(ST.trimmed).replace(/\.$/, ''))}. Turn any back on with its eye button, then hide something else.</span><button class="btn sm ghost" type="button" data-jb="trim-ok">OK</button></div>`;
  return '';
}
function updateLive() {
  if (!ST.model) return;
  const pn = $('#rsPageNote'); if (pn) pn.innerHTML = pageNote();
  const pv = $('#rsPaper'); if (pv) { pv.innerHTML = paper(ST.model, ST.fit && ST.fit.size); pv.classList.toggle('over', !!(ST.fit && ST.fit.pages > 1)); fitPaper(); }
  const kw = $('#rsKw'); if (kw) kw.innerHTML = kwPanel();
  const sc = $('#rsScore'); if (sc) { const was = {}; sc.querySelectorAll('details[class]').forEach((d) => { was[d.className] = d.open; }); sc.innerHTML = scorePanel(); sc.querySelectorAll('details[class]').forEach((d) => { if (d.className in was) d.open = was[d.className]; }); }
  /* The Review tab's badge follows the page as you edit. */
  const rb = $('#rst-review .rs-badge'), r2 = rsScore(ST.model, JOB); if (rb && r2 && r2.total !== null && !rb.classList.contains('issue')) { rb.textContent = r2.total; rb.className = 'rs-badge ' + (r2.total >= 80 ? 'good' : 'warn'); }
  const ft = $('#rsFit'); if (ft) ft.innerHTML = fitText();
  const ck = $('#rsChecks'); if (ck) { const open = ck.querySelector('details') && ck.querySelector('details').open; ck.innerHTML = checksBox(resumeChecks(ST.model, ST.fit), 'Resume checklist'); if (open !== undefined && ck.querySelector('details')) ck.querySelector('details').open = open || ck.querySelector('details').open; }
}
function fitText() {
  const f = ST.fit; if (!f) return '<span class="sub">Checking page fit…</span>';
  return f.pages === 1 ? `<span class="pos">Fits one page</span> <span class="sub">at ${f.size} pt${f.tight < 1 ? ', tighter spacing' : ''} · ${Math.round(f.fill * 100)}% full</span>` : `<span class="neg">${f.pages} pages at 10 pt</span> <span class="sub">hide or shorten a few bullets (Rice guide: no smaller than 10 pt)</span>`;
}
function kwPanel(compact) {
  const st = JOBS.get(JOB && JOB.key), a = st && st.job && st.job.analysis;
  if (!a) return compact ? '' : '<p class="empty">Analyze the job to see which of its keywords this resume covers.</p>';
  /* Soft skills and credentials are shown by what the bullets and education say, not by a matching word, so they are
     listed apart and left out of the percentage. */
  const SOFT = (k) => k.kind === 'soft' || k.kind === 'credential';
  const txt = resumeText(ST.model), all = a.keywords || [];
  const ks = C.keywordScore(txt, all.filter((k) => !SOFT(k))), soft = C.keywordScore(txt, all.filter(SOFT)), Sk = C.skillSet(P.data, I.S.settings);
  const can = ks.miss.filter((k) => C.claimable(k.term, Sk)), cannot = ks.miss.filter((k) => !C.claimable(k.term, Sk));
  const softChips = [...soft.hit.map((k) => `<span class="chip v-yes">${esc(k.term)}</span>`), ...soft.miss.map((k) => `<span class="chip">${esc(k.term)}</span>`)].join('');
  return `${compact ? '' : `<div class="kw-head">${I.ringH(ks.score, 'sm', 'Keyword coverage')}<div><b>Keyword coverage ${ks.score}%</b><div class="sub">${ks.hit.length} of ${ks.hit.length + ks.miss.length} technical keywords from the posting appear in this resume, weighted by importance. Wording only: it does not change your fit, and it is not any employer’s ATS score</div></div></div>`}
    ${can.length ? `<div class="kw-l"><span class="sk-l">In your profile, not on this resume</span>${can.map((k) => `<span class="chip kw-can" title="Importance ${k.importance}">${esc(k.term)}</span>`).join('')}</div>` : ''}
    ${ks.negated.length ? `<p class="sub">Not counted because the resume negates them (“no …”, “without …”): ${ks.negated.map((k) => esc(k.term)).join(', ')}</p>` : ''}
    ${ks.hit.length ? `<div class="kw-l"><span class="sk-l">Covered</span>${ks.hit.map((k) => `<span class="chip v-yes">${esc(k.term)}</span>`).join('')}</div>` : ''}
    ${cannot.length ? `<div class="kw-l"><span class="sk-l">Not in your Profile</span>${cannot.map((k) => `<span class="chip miss">${esc(k.term)}</span>`).join('')}</div>` : ''}
    ${softChips ? `<div class="kw-l"><span class="sk-l" title="Shown by what your bullets describe; not counted in the percentage">Soft skills · not scored</span>${softChips}</div>` : ''}
    ${cannot.length ? `<p class="sub">Have one of these? Add it to Profile › Skills first; tailoring only uses what your Profile says.</p>` : ''}`;
}
