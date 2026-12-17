/* Internship Tracker page. Pure scoring, track inference and merging live in core.js (IATCore). */
(function () {
'use strict';
const C = window.IATCore;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];

/* ---- Text fields never hide their text (DESIGN.md §13) ----
   Every textarea grows with its content: on typing, on render, whenever its width changes (window resize, panes,
   a section opening) and once fonts load. Past a maximum height (CSS) it scrolls with the wheel and keyboard instead
   of clipping. A textarea.one is a one-line field that wraps: Enter acts as in a single-line field (it submits a
   form, or does nothing) and pasted line breaks become spaces. Single-line inputs show an ellipsis at rest and the
   whole value on hover when it does not fit. */
const FIT = (() => {
  const scroller = () => document.scrollingElement || document.documentElement;
  function fit(t) {
    if (!t || t.tagName !== 'TEXTAREA' || 'fixed' in t.dataset || !t.isConnected || !t.offsetParent) return;
    const cs = getComputedStyle(t), bd = cs.boxSizing === 'border-box' ? parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) : 0;
    const sc = scroller(), y = sc.scrollTop, boxes = []; // keep every scroll position while the height is re-measured
    for (let p = t.parentElement; p; p = p.parentElement) if (p.scrollTop) boxes.push([p, p.scrollTop]);
    t.style.height = 'auto';
    t.style.height = Math.ceil(t.scrollHeight + bd) + 'px';
    for (const [p, top] of boxes) p.scrollTop = top;
    sc.scrollTop = y;
  }
  const ro = 'ResizeObserver' in window ? new ResizeObserver((es) => { for (const e of es) { const t = e.target, w = Math.round(e.contentRect.width); if (t._fitW !== w) { t._fitW = w; if (w) fit(t); } } }) : null;
  function watch(root) {
    for (const t of (root || document).querySelectorAll('textarea')) { if (ro && !t._fitOn) { t._fitOn = 1; ro.observe(t); } fit(t); }
  }
  let pend = 0;
  const later = () => { if (pend) return; pend = requestAnimationFrame(() => { pend = 0; watch(document); }); };
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.tagName === 'TEXTAREA' || n.querySelector('textarea'))) return later(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('toggle', (e) => { if (e.target.tagName === 'DETAILS' && e.target.open) watch(e.target); }, true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => watch(document));
  document.addEventListener('input', (e) => {
    const t = e.target; if (t.tagName !== 'TEXTAREA') return;
    if (t.classList.contains('one') && /[\r\n]/.test(t.value)) { const p = t.selectionStart, v = t.value.replace(/\s*[\r\n]+\s*/g, ' '); t.value = v; t.setSelectionRange(Math.min(p, v.length), Math.min(p, v.length)); }
    fit(t);
  }, true);
  document.addEventListener('keydown', (e) => {
    const t = e.target; if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !t.classList || !t.classList.contains('one')) return;
    e.preventDefault(); if (t.form && !e.shiftKey) t.form.requestSubmit();
  }, true);
  document.addEventListener('pointerover', (e) => {
    const t = e.target; if (t.tagName !== 'INPUT' || !/^(text|email|url|search|tel)$/.test(t.type)) return;
    if (t.scrollWidth > t.clientWidth + 1 && t.value) { if (!t.title || t.dataset.autoTitle) { t.title = t.value; t.dataset.autoTitle = '1'; } }
    else if (t.dataset.autoTitle) { t.removeAttribute('title'); delete t.dataset.autoTitle; }
  });
  return { fit, watch };
})();
window.IATFit = FIT;
const KEY = 'iat-v1', SCHEMA = 3;
const uid = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 12);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (x) => JSON.parse(JSON.stringify(x));
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = IS_MAC ? '⌘' : 'Ctrl';

/* ---------- dates ---------- */
let TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const rel = (n) => { const d = new Date(TODAY); d.setDate(d.getDate() + n); return iso(d); };
const parse = (s) => { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const daysFrom = (s) => { const p = parse(s); return p ? Math.round((p - TODAY) / 864e5) : null; };
const fmt = (s) => { const p = parse(s); if (!p) return '—'; const o = { month: 'short', day: 'numeric' }; if (p.getFullYear() !== TODAY.getFullYear()) o.year = 'numeric'; return p.toLocaleDateString('en-US', o); };
const maxDate = (x, y) => (!y || (x && x > y)) ? x : y;
const ago = (s) => { const n = -daysFrom(s); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago'; };
/* Disclosure glyphs (DESIGN.md §12): a pull-down ends in a chevron, never a ▾ character. */
const CHEV_DOWN = '<svg class="chev" aria-hidden="true" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.75 5 6.25l2.5-2.5"/></svg>';
const dueText = (n) => n < 0 ? `${-n}d overdue` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
const dueCls = (n) => n <= 0 ? 'hot' : n <= 3 ? 'soon' : ''; // red = due today or overdue; orange = within 3 days (DESIGN.md §4)
const plural = (n, w, p) => `${n} ${n === 1 ? w : (p || w + 's')}`;

/* ---------- links ---------- */
function normUrl(u) { u = (u || '').trim(); if (!u) return ''; if (!/^[a-z][a-z0-9+.-]*:/i.test(u) && /^[\w-]+(\.[\w-]+)+(\/|$)/.test(u)) u = 'https://' + u; return u; }
const safeUrl = (u) => { u = normUrl(u); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
const urlKey = (u) => safeUrl(u).toLowerCase().replace(/#.*$/, '').replace(/\/+$/, '');

/* ---------- model ---------- */
const STAGES = [['saved', 'Saved'], ['applied', 'Applied'], ['oa', 'Assessment'], ['interview', 'Interviewing'], ['offer', 'Offer'], ['rejected', 'Rejected'], ['withdrawn', 'Withdrawn'], ['missed', 'Missed deadline'], ['ghosted', 'No response'], ['expired', 'Posting closed']];
const LABEL = Object.fromEntries(STAGES);
const ORDER = { saved: 0, applied: 1, oa: 2, interview: 3, offer: 4, rejected: 5, withdrawn: 6, missed: 7, ghosted: 8, expired: 9 };
const CLOSED = ['rejected', 'withdrawn', 'missed', 'ghosted', 'expired'];
const FLOW = ['saved', 'applied', 'oa', 'interview', 'offer'];
const TRACKS = ['SWE', 'DE', 'DA', 'DS', 'BIE'];
const TRACK_NAME = { SWE: 'Software Eng.', DE: 'Data Eng.', DA: 'Data Analyst', DS: 'Data Science', BIE: 'BI Engineer', Quant: 'Quant', Other: 'Other' };
const SPONSOR = { yes: 'Sponsorship: yes', no: 'Sponsorship: no', unknown: 'Sponsorship: not stated' };
const DEFAULTS = C.DEFAULTS;
const WEIGHT_LABEL = { fit: 'Role fit', skills: 'Skill match', sponsor: 'Sponsorship evidence', recency: 'Recency', degree: 'Degree', location: 'Preferred location' };
const WEIGHT_HINT = { fit: 'title matches a target track', skills: 'posting skills on your resume', sponsor: 'H-1B history, CPT/OPT wording', recency: 'halves every few days', degree: 'Master’s listed', location: 'one of your preferred places' };
const ROUND_KINDS = ['Recruiter call', 'Technical', 'Behavioral', 'Case / take-home', 'Hiring manager', 'Final round', 'Other'];
const DISMISS_REASONS = [['location', 'Location doesn’t work'], ['skills', 'Skills gap too big'], ['role', 'Role isn’t a fit'], ['company', 'Not interested in the company'], ['sponsor', 'Sponsorship concern'], ['timing', 'Dates or term don’t work'], ['other', 'Other']];
const DISMISS_LABEL = Object.fromEntries(DISMISS_REASONS);
const CLOSE_REASONS = [['rejected', 'Rejected', 'They said no'], ['withdrawn', 'Withdrawn', 'You stepped back'], ['ghosted', 'No response', 'Silent for weeks'], ['missed', 'Missed deadline', 'Saved but not submitted'], ['expired', 'Posting closed', 'The job was taken down']];

/* Pay: what you entered, else the posting's pay as Claude read it (display only, never written back). */
function payOf(a) { return (a && a.pay) || ((typeof kitOf === 'function' && kitOf(a)) || {}).pay || ''; }
/* The salary guide's suggestion, shown as the Expected pay field's placeholder (the field itself stays yours). */
function expectedHint(a) { try { const g = window.IATPay && window.IATPay.adviceFor(a); return g && g.ask ? `Suggested: ${g.askText}` : 'e.g. $45/hr'; } catch (_) { return 'e.g. $45/hr'; } }
/* A follow-up email for an application with no reply: short, specific, from your Profile. Copied, never sent. */
/* Follow-ups, grouped by company (one message covers every role there) and ranked by how much a message is likely to
   help: a strong fit, a person to write to, and an application still inside the usual reply window come first. A group
   quiet for 30+ days, or already followed up once, is better closed as No response than chased again. */
function fuContact(g) {
  const all = [...g.flatMap((a) => (a.contacts || []).map((c) => Object.assign({ app: a.id }, c))), ...(S.people || []).filter((p) => companyKey(p.company) === companyKey(g[0].company))];
  return all.find((c) => c.email) || all.find((c) => c.name || c.link) || null;
}
function fuGroups() {
  const by = new Map();
  for (const a of followUps()) { const k = companyKey(a.company); if (!by.has(k)) by.set(k, []); by.get(k).push(a); }
  return [...by.values()].map((g) => {
    const c = fuContact(g), q = Math.max(...g.map(quietDays)), followed = g.every((a) => (a.followLog || []).length);
    const close = q >= 30 || followed, fit = Math.max(...g.map((a) => { const v = eligOf(a); return v && typeof v.total === 'number' ? v.total : typeof a.score === 'number' ? a.score : 50; }));
    return { g, c, q, close, followed, rank: fit + (c && c.email ? 15 : c ? 8 : 0) - (close ? 60 : 0) - Math.max(0, q - 21) };
  }).sort((x, y) => y.rank - x.rank);
}
function fuMessage(g, c) {
  const req = [...new Set(g.flatMap((a) => (((kitOf(a) || {}).fitIn || {}).requiredSkills) || []))];
  const proof = HOOKS.proofFor ? HOOKS.proofFor(req, g[0].track) : '';
  const apps = g.map((a) => ({ company: a.company, role: a.role, url: a.url, appliedOn: ((a.history || []).filter((h) => h.s === 'applied').map((h) => h.d).sort()[0]) || a.applied }));
  return C.followUpMessage(apps, HOOKS.me ? HOOKS.me() : null, c, proof);
}
const fuSearch = (co, school) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(co + ' university recruiter' + (school ? '' : ''))}`;
function fuLog(g, how) { checkpoint(); for (const a of g) { logFollowUp(a, iso(TODAY)); a.snoozeUntil = ''; } save(); render(); toast(`${g[0].company}: follow-up logged${how ? ' · ' + how : ''}`, true); }
function fuClose(g) { checkpoint(); for (const a of g) moveTo(a, 'ghosted'); save(); render(); toast(`${g[0].company}: closed as No response`, true); }
function fuPreview(G) {
  const { g, c } = G, m = fuMessage(g, c), co = g[0].company;
  openDialog(`<div class="mbody fu-dlg"><h2 id="dlgTitle">Follow up with ${esc(co)}</h2>
    <p class="sub">${c ? `To ${esc(c.name || c.email)}${c.title ? ' · ' + esc(c.title) : ''}${c.email ? ' · ' + esc(c.email) : ''}` : 'No contact yet: find a recruiter or an alum on LinkedIn and send the short note there.'}</p>
    <label class="field"><span>Subject</span><input id="fuS" type="text" value="${esc(m.subject)}"></label>
    <label class="field"><span>Email <span class="hint" id="fuW">${m.words} words</span></span><textarea id="fuB" rows="9">${esc(m.body)}</textarea></label>
    <label class="field"><span>LinkedIn note <span class="hint" id="fuN">${m.note.length} / 300 characters</span></span><textarea id="fuL" rows="4" maxlength="300">${esc(m.note)}</textarea></label>
    <p class="hint">The middle sentence comes from your confirmed Profile bullets${m.jobId ? `; ${esc(m.jobId)} is the posting's job ID` : ''}. Edit anything before you send it.</p>
    <div class="mfoot"><button class="btn ghost" type="button" data-close-dlg>Close</button><span class="spacer"></span>
      <button class="btn" type="button" id="fuCopyL">Copy LinkedIn note</button><button class="btn" type="button" id="fuCopyE">Copy email</button>${c && c.email ? '<button class="btn primary" type="button" id="fuMail">Open in Mail</button>' : ''}</div>
    <div class="fu-after" id="fuAfter" hidden><span>Sent it?</span><button class="btn sm primary" type="button" id="fuDone">Mark followed up</button></div></div>`);
  const after = () => { $('#fuAfter').hidden = false; };
  $('#fuB').addEventListener('input', (e) => { $('#fuW').textContent = `${e.target.value.trim().split(/\s+/).filter(Boolean).length} words`; });
  $('#fuL').addEventListener('input', (e) => { $('#fuN').textContent = `${e.target.value.length} / 300 characters`; });
  $('#fuCopyE').addEventListener('click', () => copyText(`Subject: ${$('#fuS').value}\n\n${$('#fuB').value}`).then(() => { toast('Email copied'); after(); }));
  $('#fuCopyL').addEventListener('click', () => copyText($('#fuL').value).then(() => { toast('LinkedIn note copied'); after(); }));
  const mb = $('#fuMail'); if (mb) mb.addEventListener('click', () => { location.href = `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent($('#fuS').value)}&body=${encodeURIComponent($('#fuB').value)}`; after(); });
  $('#fuDone').addEventListener('click', () => { dlg.close(); fuLog(g); });
}
function copyFollowUp(a) { const G = fuGroups().find((x) => x.g.some((y) => y.id === a.id)) || { g: [a], c: fuContact([a]) }, m = fuMessage(G.g, G.c); copyText(`Subject: ${m.subject}\n\n${m.body}`).then(() => toast('Follow-up email copied')).catch(() => toast('Could not copy. Open the application and write it there.')); }
function hist(...p) { return p.map(([s, n]) => ({ s, d: rel(n) })); }
function blankApp(o) {
  return Object.assign({ id: uid(), company: '', role: '', track: '', status: 'saved', priority: 2, sponsor: 'unknown', location: '', pay: '', expectedPay: '', url: '', posted: '', deadline: '', applied: '', resume: '', notes: '',
    nextText: '', nextDate: '', followedUp: '', snoozeUntil: '', followLog: [], rounds: [], contacts: [], history: [] }, o);
}
/* Follow-ups are logged separately from stage history so they never change the application's stage. */
function logFollowUp(a, d) { a.followLog = [...new Set([...(a.followLog || []), d])].filter((x) => parse(x)).sort(); a.followedUp = a.followLog[a.followLog.length - 1] || ''; }
function followText(a) { const n = (a.followLog || []).length; return n ? `Followed up ${fmt(a.followedUp)}${n > 1 ? ` · ${n}×` : ''}` : ''; }
function sampleApps() {
  const a = (o) => blankApp(Object.assign({ sample: true }, o));
  return [
    a({ company: 'Pelican Logistics', role: 'Business Intelligence Engineer Intern', track: 'BIE', location: 'Seattle, WA', status: 'saved', priority: 3, deadline: rel(9), resume: 'Resume_PelicanLogistics.docx', nextText: 'Submit application', nextDate: rel(1), history: hist(['saved', -1]) }),
    a({ company: 'Copperline Software', role: 'Business Data Analyst Intern, Strategy & Planning', track: 'DA', location: 'Mountain View, CA', status: 'saved', priority: 2, deadline: rel(5), nextText: 'Tailor resume', nextDate: rel(0), history: hist(['saved', -3]) }),
    a({ company: 'Brightwater Cloud', role: 'Software Engineer Intern', track: 'SWE', location: 'San Francisco, CA', status: 'saved', priority: 1, history: hist(['saved', -6]) }),
    a({ company: 'Summit Semiconductor', role: 'AI Data Science Intern (MS)', track: 'DS', location: 'Santa Clara, CA', status: 'applied', priority: 3, applied: rel(-12), resume: 'Resume_SummitSemiconductor.docx', score: 82, history: hist(['saved', -14], ['applied', -12]) }),
    a({ company: 'Mosaic Social', role: 'Data Science Intern', track: 'DS', location: 'San Francisco, CA', status: 'applied', priority: 2, applied: rel(-19), resume: 'Resume_MosaicSocial.docx', score: 64, history: hist(['saved', -22], ['applied', -19]) }),
    a({ company: 'Glacier Data', role: 'Data Engineer Intern', track: 'DE', location: 'San Mateo, CA', status: 'applied', priority: 2, applied: rel(-7), history: hist(['saved', -9], ['applied', -7]) }),
    a({ company: 'Vector AI Labs', role: 'Data Science Intern', track: 'DS', location: 'Redwood City, CA', status: 'oa', priority: 2, applied: rel(-18), resume: 'Resume_VectorAILabs.docx', nextText: 'Finish online assessment', nextDate: rel(3), score: 77, history: hist(['saved', -20], ['applied', -18], ['oa', -4]) }),
    a({ company: 'Keystone Bank', role: 'Data Analyst Intern', track: 'DA', location: 'McLean, VA', status: 'interview', priority: 3, applied: rel(-26), score: 79,
      rounds: [{ id: uid(), date: rel(-3), time: '10:00', kind: 'Recruiter call', with: 'Recruiter', notes: 'Asked about SQL projects and start date.' }, { id: uid(), date: rel(6), time: '14:00', kind: 'Final round', with: 'Analytics manager', notes: '' }],
      contacts: [{ id: uid(), name: 'Recruiter (add name)', title: 'Campus recruiting', email: '', link: '', note: '' }], history: hist(['saved', -28], ['applied', -26], ['oa', -15], ['interview', -3]) }),
    a({ company: 'Corner Market Co.', role: 'Data Science Intern', track: 'DS', location: 'Irving, TX', status: 'rejected', priority: 2, applied: rel(-30), score: 58, history: hist(['saved', -33], ['applied', -30], ['rejected', -9]) }),
  ];
}
function sampleListings() {
  const l = (o) => Object.assign({ id: 'ex-' + uid(), degree: 'BS/MS', sponsor: 'unknown', sample: true, source: 'example' }, o, { url: 'https://simplify.jobs/?example=' + encodeURIComponent(o.company) });
  return [
    l({ company: 'Bayou Grid Energy', role: 'Data Analytics Intern – Summer 2027', location: 'Houston, TX', posted: rel(-1), deadline: rel(6), skillsFound: ['SQL', 'Python', 'Tableau'] }),
    l({ company: 'Lattice Freight', role: 'Data Engineer Intern', location: 'Remote (US)', posted: rel(-2), sponsor: 'yes', skillsFound: ['Python', 'SQL', 'Airflow', 'AWS'] }),
    l({ company: 'Quarry Health', role: 'Data Science Intern, MS', location: 'Austin, TX', posted: rel(-3), degree: 'MS', sponsor: 'yes', deadline: rel(24), skillsFound: ['Python', 'Machine learning', 'Statistics'] }),
    l({ company: 'Harbor & Pine Retail', role: 'Business Intelligence Intern', location: 'Seattle, WA', posted: rel(-5), skillsFound: ['SQL', 'Power BI', 'Excel'] }),
    l({ company: 'Northwind Robotics', role: 'Software Engineer Intern', location: 'Pittsburgh, PA', posted: rel(-8), sponsor: 'yes', skillsFound: ['C/C++', 'Python', 'Linux'] }),
    l({ company: 'Meridian Quant', role: 'Quantitative Research Intern', location: 'New York, NY', posted: rel(-4), degree: 'PhD', sponsor: 'yes' }),
    l({ company: 'Cobalt Payments', role: 'Data Analyst Intern', location: 'Dallas, TX', posted: rel(-12), sponsor: 'no' }),
    l({ company: 'Fieldnote Labs', role: 'Machine Learning Intern', location: 'San Francisco, CA', posted: rel(-20), degree: 'MS' }),
    l({ company: 'Pelican Logistics', role: 'Business Intelligence Engineer Internship – 2027', location: 'Seattle, WA', posted: rel(-6) }),
  ];
}
const defaultUi = () => ({ q: '', track: '', sponsor: '', stage: 'open' });
function fresh() { return { v: SCHEMA, apps: [], manualListings: [], dismissed: [], dismissLog: [], people: [], settings: clone(DEFAULTS), ui: defaultUi() }; }

/* Older listings stored pre-computed values; keep the raw facts (same as fetcher.upgrade_listing). */
function upgradeListing(l) {
  if ('skillsFound' in l) return l;
  l = Object.assign({}, l);
  const sk = l.skills || {}; delete l.skills;
  l.skillsFound = [...(sk.matched || []), ...(sk.missing || [])];
  const flags = l.flags || []; delete l.flags;
  l.noSponsor = flags.includes('No sponsorship') || l.sponsor === 'no';
  l.friendly = (flags.includes('CPT/OPT friendly') || l.sponsor === 'yes') && !l.noSponsor;
  delete l.v; delete l.penalty;
  return l;
}
function migrate(d) {
  d = d || {};
  const ds = d.settings || {};
  const settings = Object.assign(clone(DEFAULTS), ds, {
    weights: Object.assign({}, DEFAULTS.weights, ds.weights && ds.weights.skills !== undefined ? ds.weights : {}),
    resumes: Object.assign({}, DEFAULTS.resumes, ds.resumes || {}),
  });
  if (!Array.isArray(settings.mySkills)) settings.mySkills = DEFAULTS.mySkills.slice();
  /* Scoring v2: weights and half-life still at the old defaults move to the new ones; weights you changed stay. */
  if (!ds.scoringV2) {
    const OLD = { fit: 30, skills: 25, sponsor: 20, recency: 15, degree: 5, location: 5 };
    if (C.WEIGHT_KEYS.every((k) => +settings.weights[k] === OLD[k])) settings.weights = clone(DEFAULTS.weights);
    if (+settings.recencyHalfLife === 5) settings.recencyHalfLife = DEFAULTS.recencyHalfLife;
    settings.scoringV2 = true;
  }
  const legacy = Array.isArray(d.listings) ? d.listings : [];
  const s = {
    v: SCHEMA, apps: Array.isArray(d.apps) ? d.apps : [],
    manualListings: (Array.isArray(d.manualListings) ? d.manualListings : legacy.filter((l) => l && l.source !== 'simplify')).filter((l) => l && l.company).map(upgradeListing),
    dismissed: Array.isArray(d.dismissed) ? d.dismissed.slice(-3000) : [],
    dismissLog: Array.isArray(d.dismissLog) ? d.dismissLog.slice(-2000) : [],
    /* Contacts not tied to one application (a recruiter met at a career fair, an alum at a company you have not applied to). */
    people: Array.isArray(d.people) ? d.people.filter((x) => x && typeof x === 'object' && x.id) : [],
    settings, ui: Object.assign(defaultUi(), d.ui),
  };
  if (!s.ui.sorts) { const o = s.ui.sort || {}; s.ui.sorts = { active: ['company', 'status', 'applied', 'action', 'resume', 'sponsor'].includes(o.key) ? o : { key: 'action', dir: 1 } }; }
  delete s.ui.sort;
  if (!STAGE_F[s.ui.stage]) s.ui.stage = s.ui.showClosed ? 'all' : 'open';
  delete s.ui.showClosed;
  s.apps = s.apps.filter((a) => a && a.company).map((a) => {
    const b = blankApp(a); b.url = safeUrl(b.url); if (!LABEL[b.status]) b.status = 'saved'; b.priority = Math.min(3, Math.max(1, +b.priority || 2));
    if (!['yes', 'no', 'unknown'].includes(b.sponsor)) b.sponsor = 'unknown';
    b.history = (Array.isArray(b.history) ? b.history : []).filter((h) => h && LABEL[h.s] && parse(h.d)); if (!b.history.length) b.history = [{ s: b.status, d: b.applied || iso(TODAY) }];
    if (!b.applied) { const ha = b.history.find((h) => h.s === 'applied'); if (ha) b.applied = ha.d; }
    b.followLog = (Array.isArray(b.followLog) ? b.followLog : []).filter((x) => parse(x)); if (b.followedUp && parse(b.followedUp) && !b.followLog.includes(b.followedUp)) b.followLog.push(b.followedUp); b.followLog.sort();
    b.rounds = (Array.isArray(b.rounds) ? b.rounds : []).filter((r) => r && typeof r === 'object').map((r) => Object.assign({ id: uid(), date: '', time: '', kind: 'Other', with: '', notes: '' }, r));
    b.contacts = (Array.isArray(b.contacts) ? b.contacts : []).filter((c) => c && typeof c === 'object').map((c) => Object.assign({ id: uid(), name: '', title: '', email: '', link: '', note: '' }, c));
    if (typeof b.contact === 'string' && b.contact.trim() && !b.contacts.length) b.contacts.push({ id: uid(), name: b.contact.trim(), title: '', email: '', link: '', note: 'Moved from the old Contact field' });
    delete b.contact;
    /* A track guessed when a job came from Chrome follows the current rules until you pick one (the Amazon data-center
       job was saved as SWE before facilities roles were recognised). */
    if (b.trackAuto === undefined && /with the Chrome extension/.test(b.notes || '')) b.trackAuto = true;
    if (b.trackAuto) b.track = inferTrack(b.role);
    if (typeof b.score !== 'number' && typeof b.matchScore === 'number') b.score = b.matchScore;
    delete b.matchScore;
    if (typeof b.score !== 'number') { const m = /(?:Match score|Listing priority) (\d{1,3}) when tracked/.exec(b.notes || ''); if (m) b.score = +m[1]; }
    return b;
  });
  if (ds.onboarded === undefined && (s.apps.length || legacy.length)) s.settings.onboarded = true;
  return s;
}
function normFeed(d) { d = d || {}; return { lrev: +d.lrev || 0, listings: (Array.isArray(d.listings) ? d.listings : []).filter((l) => l && l.company).map(upgradeListing).map((l) => Object.assign({}, l, { url: safeUrl(l.url) })), fetch: d.fetch || null, notice: d.notice || '', closures: Array.isArray(d.closures) ? d.closures : [], savedDeadlines: d.savedDeadlines || {},
  degreeHidden: (Array.isArray(d.degreeHidden) ? d.degreeHidden : []).filter((x) => x && x.company).map((x) => Object.assign({}, x, { url: safeUrl(x.url) })) }; }
const userData = () => ({ v: SCHEMA, apps: S.apps, manualListings: S.manualListings, dismissed: S.dismissed, dismissLog: S.dismissLog, people: S.people || [], settings: S.settings, ui: Object.assign({}, S.ui, { q: '' }) });
const listingKey = (l) => urlKey(l.url) || ('k:' + norm(l.company) + '|' + norm(l.role));

/* ---------- storage: data/tracker.json via server.py (revision-checked, merged on conflict), else this browser ---------- */
const bc = ('BroadcastChannel' in window) ? new BroadcastChannel('iat-sync') : null;
const Store = {
  mode: 'local', rev: 0, base: null, t: null, busy: false, queued: null, destructive: false, tries: 0,
  async init() {
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 2500);
      const [r, rl] = await Promise.all([fetch('api/state', { cache: 'no-store', signal: ctl.signal }), fetch('api/listings', { cache: 'no-store', signal: ctl.signal })]);
      if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
        const d = await r.json();
        if (d === null || (d && Array.isArray(d.apps))) {
          this.mode = 'file';
          const feed = rl.ok ? await rl.json() : {};
          if (d) { this.rev = +d.rev || 0; this.base = d; }
          return { user: d, feed };
        }
      }
    } catch (e) { /* not served by server.py */ }
    try { const raw = localStorage.getItem(KEY); return { user: raw ? JSON.parse(raw) : null, feed: {} }; } catch (e) { return { user: null, feed: {} }; }
  },
  async latest() { try { const r = await fetch('api/state', { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } },
  async latestFeed() { try { const r = await fetch('api/listings', { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } },
  save(d, destructive) {
    if (destructive) this.destructive = true;
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* quota or private mode */ }
    if (this.mode !== 'file') { setSaved('Saved in this browser only', true); return; }
    this.queued = d; clearTimeout(this.t); if (this.blocked) return; setSaved('Saving…'); this.t = setTimeout(() => this.flush(), 300);
  },
  /* Resolves once nothing is queued or in flight (or after 10 s). */
  async settled() {
    for (let i = 0; i < 100 && (this.busy || this.queued); i++) { if (this.queued && !this.busy) this.flush(); await new Promise((r) => setTimeout(r, 100)); }
  },
  async flush() {
    if (this.busy || !this.queued) return;
    const d = this.queued; this.queued = null; this.busy = true; const backup = this.destructive; this.destructive = false;
    try {
      const headers = { 'Content-Type': 'application/json' }; if (backup) headers['X-Backup'] = '1';
      const r = await fetch('api/state', { method: 'PUT', headers, body: JSON.stringify(Object.assign({}, d, { baseRev: this.rev })) });
      if (r.status === 409) {
        const body = await r.json(), latest = body.state || {};
        if (this.tries++ > 3) throw new Error('conflict loop');
        const { merged, conflicts } = C.merge3(this.base || {}, clone(d), latest);
        this.rev = +latest.rev || 0; this.base = latest;
        adoptUser(merged, { keepUi: true }); UI.scoredRev++;
        this.queued = userData();
        if ($('#drawer').hidden) render();
        toast(conflicts ? `Merged with changes from another tab. Where both changed the same item, your version was kept (${conflicts}).` : 'Merged with changes from another tab');
      } else if (!r.ok) {
        let body = {}; try { body = await r.json(); } catch (_) { /* no JSON body */ }
        const err = new Error(body.error || 'HTTP ' + r.status); err.status = r.status; err.body = body; throw err;
      } else {
        const res = await r.json(); this.tries = 0; this.fails = 0; this.blocked = null; this.rev = +res.rev || this.rev; this.base = Object.assign(clone(d), { rev: this.rev });
        setSaved('Saved to data/tracker.json'); saveIssue(null); if (bc) bc.postMessage({ rev: this.rev });
      }
    } catch (e) {
      if (!this.queued) this.queued = d; // never drop unsaved changes; they are also in this browser's storage
      const kind = C.saveFailure(e.status || 0);
      clearTimeout(this.rt);
      if (kind === 'rejected' || kind === 'corrupt' || e.message === 'conflict loop') {
        this.blocked = { kind: e.message === 'conflict loop' ? 'rejected' : kind, msg: (e.body && e.body.error) || e.message, hint: e.body && e.body.hint, problems: (e.body && e.body.problems) || [] };
        setSaved('Not saved · see the message above', true); saveIssue(this.blocked);
      } else {
        const wait = C.retryDelay((this.fails = (this.fails || 0) + 1) - 1);
        setSaved(kind === 'offline' ? `Offline · retrying in ${wait}s` : `Server error · retrying in ${wait}s`, true);
        saveIssue({ kind, msg: kind === 'offline' ? 'The local server is not reachable, so changes are kept in this browser for now.' : (e.body && e.body.error) || 'The local server had a problem saving.', hint: `Retrying in ${wait} seconds. Your changes are safe in this browser.` });
        this.rt = setTimeout(() => this.flush(), wait * 1000);
      }
      return;
    } finally { this.busy = false; }
    if (this.queued && this.tries < 5) this.flush();
  },
};
/* A save problem that needs you: shown above the page until it is solved. kind: offline | server | rejected | corrupt */
function saveIssue(x) {
  let el = $('#saveIssue');
  if (!x) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'saveIssue'; el.className = 'saveissue'; el.setAttribute('role', 'alert'); $('#banner').after(el); }
  const stuck = x.kind === 'rejected' || x.kind === 'corrupt';
  el.innerHTML = `<div class="si-t"><b>${esc(x.msg || 'Not saved')}</b>${x.hint ? `<span>${esc(x.hint)}</span>` : ''}${(x.problems || []).length ? `<details><summary>Details</summary><ul>${x.problems.slice(0, 8).map((p) => `<li>${esc(p)}</li>`).join('')}</ul></details>` : ''}</div>
    <div class="si-a">${x.kind === 'corrupt' ? '<a class="btn sm" href="#settings/data">Open Settings › Your data</a>' : ''}${stuck ? '<button class="btn sm" type="button" data-action="save-download">Download unsaved changes</button>' : ''}<button class="btn sm tint" type="button" data-action="save-retry">Retry now</button></div>`;
  el.hidden = false;
}
function downloadUnsaved() {
  const d = Store.queued || userData(), n = new Date(), p2 = (x) => String(x).padStart(2, '0'), stamp = `${iso(n)}-${p2(n.getHours())}${p2(n.getMinutes())}`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
  a.download = `tracker-unsaved-${stamp}.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('Downloaded. Restore it later in Settings › Your data.');
}
/* Sidebar footer: short text ("Saved · 5:52 PM"); the full detail is in the tooltip. */
function setSaved(t, warn) {
  const el = $('#saveState'); let short = t, tip = t;
  if (t === 'Saved to data/tracker.json') { const at = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); short = 'Saved · ' + at; tip = 'Saved to data/tracker.json on this Mac at ' + at; }
  else if (t === 'Saved in this browser only') short = 'Saved in this browser';
  el.textContent = short; el.title = tip; el.classList.toggle('warn', !!warn);
}
let S, F = normFeed({}), pendingExt = null;
function save(destructive) { Store.save(userData(), destructive); }
function adoptUser(d, o) { const ui = S ? S.ui : null; S = migrate(d); if (o && o.keepUi && ui) S.ui = ui; }
function applyExternal(d, msg) {
  if (!d) return;
  if (!$('#drawer').hidden) { pendingExt = { d, msg }; return; }
  adoptUser(d, { keepUi: true }); Store.rev = +d.rev || Store.rev; Store.base = d; undoStack.length = 0; pendingExt = null; render(); if (msg) toast(msg);
}
function applyFeed(d, msg) {
  if (!d) return;
  F = normFeed(d); UI.scoredRev++;
  applyClosures();
  if (!$('#drawer').hidden) return;
  render(); if (msg) toast(msg);
  notifyCheck();
}
/* The refresh reports Saved applications whose posting closed; move them to Closed here (the server never edits your data). */
function applyClosures() {
  const names = [];
  let filled = 0;
  for (const [id, d] of Object.entries(F.savedDeadlines || {})) { const a = S.apps.find((x) => x.id === id); if (a && !a.deadline && parse(d)) { a.deadline = d; filled++; } } // fill only; never overwrite a date you entered
  for (const c of F.closures) {
    const a = S.apps.find((x) => x.id === c.id);
    if (!a || a.status !== 'saved' || a.keepOpen) continue;
    setStatus(a, 'expired', parse(c.day) ? c.day : iso(TODAY));
    a.notes = ((a.notes || '') + ` Posting closed (${c.why}), detected ${c.day}.`).trim();
    names.push(a.company);
  }
  if (names.length) UI.closedNotice = names;
  if (names.length || filled) save();
}
if (bc) bc.onmessage = async (e) => {
  if (Store.mode !== 'file' || !e.data) return;
  if (e.data.rev > Store.rev && !Store.busy && !Store.queued) applyExternal(await Store.latest(), 'Updated from another tab');
  if (e.data.lrev > F.lrev) applyFeed(await Store.latestFeed());
};
window.addEventListener('storage', (e) => { if (e.key !== KEY || !e.newValue || Store.mode === 'file') return; try { applyExternal(JSON.parse(e.newValue), 'Updated from another tab'); } catch (_) { /* ignore */ } });
/* Jobs added from Chrome or by hand get a listing priority from the same raw facts and the same formula as feed
   listings (skills found in the posting, degree, H-1B record, sponsorship wording, freshness, location). */
function factScore(a, f) {
  const l = Object.assign({ company: a.company, role: a.role, track: a.track || '', location: a.location, posted: a.posted, source: 'extension' }, f);
  return C.score(l, scoringSettings(), iso(TODAY));
}
function applyFacts(a, f) {
  const sc = factScore(a, f);
  a.score = sc.total; a.facts = Object.assign({}, f, { matched: sc.matched, missing: sc.missing, flags: sc.flags });
  if (f.noSponsor && a.sponsor === 'unknown') a.sponsor = 'no'; else if (f.friendly && a.sponsor === 'unknown') a.sponsor = 'yes';
}
/* Once per visit: open jobs with no priority yet (added from Chrome or by hand before this existed) whose posting
   text the tracker has saved. */
/* Sponsorship on an application follows its analysis (corrected reading) unless you set it yourself. */
function syncSponsorFromKit() {
  let n = 0;
  for (const a of S.apps) {
    const k = kitOf(a); if (!k || !k.fitIn || !k.fitIn.sponsorship) continue;
    const sp = C.authStatus(k.fitIn.sponsorship);
    const want = ['sponsors', 'cpt_opt_ok'].includes(sp) ? 'yes' : ['no_sponsorship', 'citizens_only', 'clearance_required'].includes(sp) ? 'no' : 'unknown';
    if (a.sponsorFrom === 'analysis' && a.sponsor !== want) { a.sponsor = want; n++; }
    else if (!a.sponsorFrom && a.sponsor === 'no' && sp === 'auth_required') { a.sponsor = 'unknown'; a.sponsorFrom = 'analysis'; n++; } // the old misreading
  }
  return n;
}
let factsDone = false;
async function backfillFacts() {
  if (S && Store.mode === 'file' && syncSponsorFromKit()) { save(); render(); }
  if (factsDone || Store.mode !== 'file' || !S) return; factsDone = true;
  const todo = S.apps.filter((a) => typeof a.score !== 'number' && !CLOSED.includes(a.status));
  if (!todo.length) return;
  try {
    const r = await fetch('api/facts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: todo.map((a) => ({ key: listingKey(a), company: a.company })) }) });
    if (!r.ok) return;
    const got = (await r.json()).facts || {}; let n = 0;
    for (const a of todo) { const f = got[listingKey(a)]; if (f) { applyFacts(a, f); n++; } }
    if (n) { save(); render(); }
  } catch (_) { /* offline: next visit */ }
}
/* Jobs sent from the Chrome extension wait on the server until this page adds them (one step, with Undo). */
let clipping = false;
async function ingestClips() {
  if (Store.mode !== 'file' || clipping || !S) return;
  clipping = true;
  try {
    const r = await fetch('api/clips', { cache: 'no-store' }); if (!r.ok) return;
    const list = (await r.json()).pending || []; if (!list.length) return;
    const added = [], skipped = [];
    for (const c of list) {
      if (S.apps.some((a) => a.id === c.id)) continue;            // already added: the ack below confirms it once saved
      if (findDup(c.company, c.role, c.url)) { skipped.push(c.id); continue; }
      if (!added.length) checkpoint();
      const d = (c.at || '').slice(0, 10) || iso(TODAY);
      const a = blankApp({ id: c.id, company: c.company, role: c.role, track: c.track || inferTrack(c.role), trackAuto: !c.track || c.track === inferTrack(c.role), location: c.location, url: safeUrl(c.url), posted: c.posted, deadline: c.deadline,
        sponsor: c.sponsor || 'unknown', source: c.source || '', pay: String(c.pay || '').slice(0, 80), notes: [c.source ? `Added from ${c.source} with the Chrome extension.` : 'Added with the Chrome extension.', c.pay ? `Pay: ${c.pay}.` : '', c.workMode ? `Work mode: ${c.workMode}.` : '', c.notes].filter(Boolean).join(' '),
        history: [{ s: 'saved', d }] });
      if (c.status === 'applied') setStatus(a, 'applied');
      if (c.facts) applyFacts(a, c.facts);
      S.apps.push(a); added.push(a);
    }
    if (added.length) {
      UI.scoredRev++; save(); render();
      toast(added.length > 1 ? `${added.length} jobs added from Chrome` : `${added[0].company} added from Chrome · ${added[0].status === 'applied' ? 'Applied' : 'Saved'}`, true);
      await Store.settled();
    }
    /* The server removes an added clip from its queue only after tracker.json contains it, so a failed save never loses it. */
    const ids = list.map((c) => c.id).filter((id) => S.apps.some((a) => a.id === id));
    await fetch('api/clips/ack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ added: ids, skipped }) });
    loadKit();
  } catch (_) { /* server offline: try again on the next check */ } finally { clipping = false; }
}
async function checkRemote() {
  if (Store.mode !== 'file') return;
  ingestClips();
  if (!pollT || !refreshing) pollFetch();
  if (!Store.busy && !Store.queued) { const l = await Store.latest(); if (l && (+l.rev || 0) > Store.rev) applyExternal(l, 'Updated from another tab'); }
  const f = await Store.latestFeed(); if (f && (+f.lrev || 0) > F.lrev) applyFeed(f, refreshMessage(f.fetch));
  const was = JSON.stringify(KIT); await loadKit();
  if (JSON.stringify(KIT) !== was && ['inbox', 'dashboard'].includes(route()) && $('#drawer').hidden) render();
}
function takeDailySnapshot() {
  try {
    const k = KEY + '-snap-' + iso(TODAY); if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(userData()));
    const keys = Object.keys(localStorage).filter((x) => x.startsWith(KEY + '-snap-')).sort(); while (keys.length > 7) localStorage.removeItem(keys.shift());
  } catch (e) { /* ignore */ }
}
function snapshots() { try { return Object.keys(localStorage).filter((x) => x.startsWith(KEY + '-snap-')).sort().reverse(); } catch (e) { return []; } }

/* ---------- undo ---------- */
const undoStack = [];
function checkpoint(withSettings) { undoStack.push(JSON.stringify({ apps: S.apps, manualListings: S.manualListings, dismissed: S.dismissed, dismissLog: S.dismissLog, people: S.people || [], settings: withSettings ? S.settings : null })); if (undoStack.length > 30) undoStack.shift(); }
function undo() {
  const j = undoStack.pop(); if (!j) return toast('Nothing to undo');
  const d = JSON.parse(j); S.apps = d.apps; S.people = d.people || []; S.manualListings = d.manualListings || []; S.dismissed = d.dismissed || []; S.dismissLog = d.dismissLog || []; if (d.settings) S.settings = d.settings;
  UI.scoredRev++; save(true); render(); toast(undoStack.length ? `Undone · ${plural(undoStack.length, 'more step')} available` : 'Undone');
}

/* ---------- logic ---------- */
function syncApplied(a) { const h = a.history.find((x) => x.s === 'applied'); if (h) a.applied = h.d; else if (a.status === 'saved') a.applied = ''; }
function setStatus(a, s, d) {
  if (a.status === s) return;
  if (CLOSED.includes(a.status) && !CLOSED.includes(s)) a.keepOpen = true; // reopened by you: the daily check will not close it again
  a.status = s; a.history.push({ s, d: d || iso(TODAY) }); syncApplied(a);
  if (s === 'applied' && HOOKS.onApplied) HOOKS.onApplied(a); // freeze the resume and letter you sent
}
function moveTo(a, s) {
  if (s === 'applied' && a.status !== 'applied' && HOOKS.onApplied) setTimeout(() => HOOKS.onApplied(a), 0);
  const last = a.history[a.history.length - 1];
  const back = FLOW.includes(s) && FLOW.includes(a.status) && FLOW.indexOf(s) < FLOW.indexOf(a.status);
  if (back && last && last.s === a.status && a.history.length > 1) { a.history.pop(); a.status = s; if (a.history[a.history.length - 1].s !== s) a.history.push({ s, d: iso(TODAY) }); syncApplied(a); }
  else setStatus(a, s);
}
const reached = (a, s) => a.history.some((h) => h.s === s) || a.status === s;
const norm = (s) => (s || '').toLowerCase().replace(/\b(summer|fall|winter|spring|internship|intern|co-?op)\b|\b20\d\d\b/g, '').replace(/[^a-z0-9]/g, '');
/* Same as norm() but keeps season and year: "Intern (Summer 2026)" and "(Summer 2027)" are different jobs. */
const normStrict = (s) => (s || '').toLowerCase().replace(/\b(internship|intern|co-?op)\b/g, '').replace(/[^a-z0-9]/g, '');
/* A duplicate is the same link, or the same company and title (season and year included) when one side has no link.
   Two different links with the same title are different requisitions, not duplicates. */
function findDup(company, role, url, exceptId) {
  const k = norm(company) + '|' + normStrict(role), u = urlKey(url);
  return S.apps.find((a) => {
    if (a.id === exceptId) return false;
    const au = urlKey(a.url);
    if (u && au) return u === au;
    return (norm(a.company) + '|' + normStrict(a.role)) === k;
  });
}
const inferTrack = (role) => { const t = C.inferTrack(role); return TRACKS.includes(t) ? t : ''; };
/* Every listing scored under the current settings (cached until data or settings change). */
const UI = { justSaved: new Set(), expanded: new Set(), limits: {}, attnAll: false, tableLimit: 25, scoredRev: 0, cache: null, select: false, selected: new Set(), closedNotice: null, editGoal: null, baseline: null, peek: null, lastPick: null, anFailed: new Set(), anWhy: {}, anIds: null, anProg: null };
/* The skills the listing priority reads: your Profile's (the same ones the per-job fit uses), unless Settings says
   to use the hand-ticked list. Falls back to the ticked list until the Profile has loaded. */
function profileSkills() { return S.settings.skillsSource === 'manual' || !HOOKS.profileSkills ? null : HOOKS.profileSkills(); }
/* Listing scores read the Profile: skills you can claim, and countries outside the U.S. where you can already work. */
function scoringSettings() {
  const ps = profileSkills(), wc = HOOKS.workCountries ? HOOKS.workCountries() : '';
  return ps || wc ? Object.assign({}, S.settings, ps ? { mySkills: ps } : {}, wc ? { workCountries: wc } : {}) : S.settings;
}
/* An employer whose filings are under another name (Lucid Motors files as "Lucid USA, Inc."): the records you looked up
   for its legal name replace the brand-name match, so the sponsorship evidence and the priority use them. */
function withLegal(l) {
  const f = (S.settings.employers || {})[C.employerKey(l.company)], sp = f && f.legal && f.sp;
  return sp ? Object.assign({}, l, { h1b: sp.h1b, h1bApprox: sp.h1bApprox, lca: sp.lca, lcaAll: sp.lcaAll, lcaApprox: sp.lcaApprox, lcaLevels: sp.lcaLevels, legalName: f.legal }) : l;
}
function scored() {
  const st = scoringSettings();
  const deg = HOOKS.degreePursuing ? HOOKS.degreePursuing() : '';
  const key = UI.scoredRev + '|' + KIT_REV + '|' + (S.settings.degreeAllow || []).length + '|' + iso(TODAY) + '|' + JSON.stringify(st) + '|' + deg + '|' + S.apps.map((a) => a.status + (a.track || '')).join('') + '|' + S.dismissed.length + '|' + S.manualListings.length;
  if (UI.cache && UI.cache.key === key) return UI.cache.list;
  /* Jobs scored from their own facts follow the current settings, Profile skills and track, like feed listings. */
  for (const a of S.apps) if (a.facts && !CLOSED.includes(a.status)) { const t = factScore(a, a.facts).total; if (t !== a.score) a.score = t; }
  const dis = new Set(S.dismissed), today = iso(TODAY), load = C.companyLoad(S.apps);
  /* Not shown at all: listings that name degree levels other than the one you are pursuing (Bachelor's only, PhD only). */
  UI.degreeHidden = 0; UI.degreeHiddenList = [];
  const allow = new Set(S.settings.degreeAllow || []);
  const list = [...S.manualListings, ...F.listings].filter((l) => !dis.has(listingKey(l)) && (urlKey(l.url) || !dis.has('k:' + norm(l.company) + '|' + norm(l.role))))
    .filter((l) => { const x = C.degreeExcluded(l, deg) && !allow.has(listingKey(l)); if (x) { UI.degreeHidden++; UI.degreeHiddenList.push(l); } return !x; }).map((l0) => {
    const l = withLegal(l0), sc = C.score(l, st, today), dup = findDup(l.company, l.role, l.url), co = load(l.company) - (dup && !CLOSED.includes(dup.status) ? 1 : 0);
    /* Many employers consider only a few applications per candidate at a time: flag it, never hide it. */
    if (co >= 1) sc.flags = [...sc.flags, `${co} open at ${l.company}`];
    const out = Object.assign({}, l, sc, { t: sc.track, sponsor: sc.sponsor, dup, coApps: co, priority: sc.total, kind: 'priority' });
    /* Analyzed: the Fit from your Profile replaces the rough listing priority in rings, groups and order. */
    const v = HOOKS.verdictOf ? HOOKS.verdictOf(out) : null;
    if (v && v.total !== null) Object.assign(out, { total: v.total, kind: 'fit', verdict: v.verdict });
    return out;
  });
  /* Estimates on the Fit scale: once 8+ analyzed jobs have both numbers, shift every remaining estimate by the median gap
     between your Fit and the estimate (DESIGN.md §34). The raw estimate stays in l.priority; the ring says it is calibrated. */
  const cal = C.calibration(list.filter((l) => l.kind === 'fit').map((l) => ({ priority: l.priority, fit: l.total, blocked: l.verdict === 'blocked' })));
  UI.calib = cal;
  if (cal && cal.off) for (const l of list) if (l.kind === 'priority') { l.total = Math.max(0, Math.min(100, l.total + cal.off)); l.calibrated = cal.off; }
  /* The same company and role posted more than once (one per city, or a feed duplicate) is one decision: keep the
     best-scored copy, list every place on it, and dismiss them together. */
  const best = new Map();
  for (const l of list) { const k = norm(l.company) + '|' + normStrict(l.role); const b = best.get(k); if (!b || l.total > b.total) best.set(k, l); }
  for (const l of list) {
    const k = norm(l.company) + '|' + normStrict(l.role), b = best.get(k); if (b === l) continue;
    b.twins = [...(b.twins || []), listingKey(l)];
    const locs = (x) => (Array.isArray(x.locations) && x.locations.length ? x.locations : x.location ? [x.location] : []);
    b.locations = [...new Set([...locs(b), ...locs(l)])];
    l.merged = true;
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].merged) list.splice(i, 1);
  UI.cut = C.cutoffs(list.filter((l) => l.kind === 'priority' && !l.dup && !l.hardBlock).map((l) => l.total), S.settings);
  UI.cache = { key, list };
  return list;
}
const visibleListings = () => scored().filter((l) => !(S.settings.hideNoSponsor && l.sponsor === 'no'));
/* ---------- Freshness (DESIGN.md §19) ----------
   New listings already expire on their own: each refresh keeps only postings from the last windowDays, and drops closed
   postings and passed deadlines. What piles up is jobs you saved and never sent. The chance of an interview falls as a
   posting ages, so once a saved job's posting is more than settings.maxPostAge days old (default 30; 0 = off), it is
   closed. */
const maxPostAge = () => { const v = S.settings.maxPostAge; return v === 0 || v === '0' ? 0 : Math.max(7, Math.min(120, +v || 30)); };
/* Saved jobs never sent whose posting is older than the limit (no posting date: counted from the day you saved it). */
function staleSaved() {
  const m = maxPostAge(); if (!m) return [];
  return S.apps.filter((a) => a.status === 'saved' && !snoozed(a)).map((a) => {
    const d = a.posted || ((a.history || []).find((h) => h.s === 'saved') || {}).d || ''; return { a, n: d ? -daysFrom(d) : null };
  }).filter((x) => x.n !== null && x.n > m && !(x.a.deadline && daysFrom(x.a.deadline) >= 0)).sort((x, y) => y.n - x.n);
}
/* Once a day (on by default; Settings › Job search): close those as “Missed deadline”, with Undo. Nothing is deleted:
   they stay in Closed and in your statistics, and reopen from their ⋯ menu. A future deadline keeps a job open. */
function autoTidy() {
  if (S.settings.autoCloseOld === false || !maxPostAge()) return;
  const today = iso(TODAY); if (S.settings.tidyRan === today) return;
  const L = staleSaved(); S.settings.tidyRan = today;
  if (!L.length) { save(); return; }
  checkpoint(true);
  for (const { a, n } of L) { setStatus(a, 'missed'); a.notes = ((a.notes || '').trim() + `\nClosed automatically on ${today}: saved but not sent, posted ${n} days ago.`).trim(); }
  save(); render();
  toast(`Closed ${plural(L.length, 'saved job')} posted over ${maxPostAge()} days ago and never sent: ${L.slice(0, 3).map((x) => x.a.company).join(', ')}${L.length > 3 ? '…' : ''}`, true);
}
/* Listing priority label (Apply now / Tailor first / Low priority). An analyzed posting that fails an eligibility check
   (studio.js computes it from your Profile) is "Not eligible", whatever its priority score. */
const eligOf = (x) => (HOOKS.verdictOf ? HOOKS.verdictOf(x) : null);
/* Fit (analyzed) is judged on its absolute bands; listing priority relative to today's listings (top / bottom share). */
const action = (l) => {
  const v = eligOf(l); if (v && v.verdict === 'blocked') return ['blocked', 'Not eligible'];
  if (l.kind === 'fit') return l.total >= (+S.settings.topScore || 75) && l.verdict === 'ok' ? ['now', 'Apply now'] : l.total < (+S.settings.minScore || 55) ? ['low', 'Low priority'] : ['tailor', 'Tailor first'];
  return C.action(l, S.settings, UI.cut);
};
/* Search: every word must appear somewhere in the item (any order), case and punctuation ignored, so
   "dallas tx", "python", "c++" and "data engineer" all work. */
const sNorm = (s) => ' ' + String(s || '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
const qTokens = (q) => sNorm(q).trim().split(' ').filter(Boolean);
const qMatch = (hay, toks) => toks.every((t) => hay.includes(t));
const listingHay = (l) => sNorm([l.company, l.role, l.location, l.t, TRACK_NAME[l.t], l.category, l.term, l.degree, ...(l.degrees || []), ...(l.matched || []), ...(l.missing || []), ...(l.skillsFound || []),
  ...(l.flags || []), l.sponsor === 'yes' ? 'sponsors visa sponsorship' : l.sponsor === 'no' ? 'no sponsorship' : '', l.isNew ? 'new' : '', l.dup ? 'tracking ' + LABEL[l.dup.status] : ''].join(' '));
function filtered() {
  const { q, track, sponsor } = S.ui; const t = (q || '').toLowerCase().trim();
  return S.apps.filter((a) => (!t || [a.company, a.role, a.location, a.notes, ...(a.contacts || []).map((c) => c.name + ' ' + c.title), ...(a.rounds || []).map((r) => r.kind + ' ' + r.with + ' ' + r.notes)].join(' ').toLowerCase().includes(t)) && (!track || a.track === track) && (!sponsor || a.sponsor === sponsor));
}
function lastDate(a) { const l = a.history[a.history.length - 1]; return l ? l.d : a.applied; }
const quietDays = (a) => -daysFrom(maxDate(lastDate(a), a.followedUp));
const snoozed = (a) => a.snoozeUntil && daysFrom(a.snoozeUntil) > 0;
function staleApps() { const sd = +S.settings.staleDays || 45; return S.apps.filter((a) => a.status === 'applied' && !snoozed(a) && quietDays(a) >= sd); }
function followUps() { const fu = +S.settings.followUpDays || 14, sd = +S.settings.staleDays || 45; return S.apps.filter((a) => a.status === 'applied' && !snoozed(a) && quietDays(a) >= fu && quietDays(a) < sd); }
/* Score bands use your own Top and Minimum scores (Settings › Scoring), never today's relative cut-offs: one rule for every ring. */
const band = (s) => { const top = +S.settings.topScore || 75, low = +S.settings.minScore || 55; return s >= top ? 'b1' : s >= low ? 'b2' : 'b3'; };
const BAND_WORD = { b1: 'strong', b2: 'okay', b3: 'low' };
const resumeFor = (l) => (S.settings.resumes || DEFAULTS.resumes)[l.t || l.track] || 'SWE';
const appliedOn = (d) => S.apps.filter((a) => a.history.some((h) => h.s === 'applied' && h.d === d)).length;
function weekStart() { const s = new Date(TODAY); s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); return s; }
function appliedThisWeek() { const from = iso(weekStart()); return S.apps.filter((a) => a.history.some((h) => h.s === 'applied' && h.d >= from && h.d <= iso(TODAY))).length; }
/* Saved applications: you chose to apply. They lead today's queue (the saved workflow). */
const savedOn = (a) => { const h = a.history.find((x) => x.s === 'saved'); return h ? h.d : (a.history[0] || {}).d || iso(TODAY); };
const savedDays = (a) => Math.max(0, -daysFrom(savedOn(a)));
const savedApps = () => S.apps.filter((a) => a.status === 'saved');
/* Anything with a deadline within 7 days goes first. */
function soonDl(x) { const n = daysFrom(x.deadline); return n !== null && n >= 0 && n <= 7 ? 0 : 1; }
/* Saved applications not applied to yet, most urgent first: deadline, then score, then the longest waiting. */
function savedQueue() {
  return savedApps().filter((a) => !(a.deadline && daysFrom(a.deadline) < 0) && !snoozed(a))
    .sort((x, y) => soonDl(x) - soonDl(y) || (x.deadline && soonDl(x) === 0 ? x.deadline.localeCompare(y.deadline) : 0) || (y.score ?? -1) - (x.score ?? -1) || savedOn(x).localeCompare(savedOn(y)));
}
/* Priority order: a measured Fit (posting read against your Profile) before an estimate from the listing alone, then the
   higher score. The two scales are not the same ruler (a listing naming one skill you have scores its skills in full), so a
   measured 72 is not put behind an estimated 73. */
const byPriority = (a, b) => ((b.kind === 'fit') - (a.kind === 'fit')) || b.total - a.total;
/* Deadline order: an open deadline first, the nearest first; no deadline (or one past) after, in priority order. */
const dlKey = (l) => { const n = daysFrom(l.deadline); return n !== null && n >= 0 ? n : Infinity; };
const dlCmp = (a, b) => { const x = dlKey(a), y = dlKey(b); return x === y ? 0 : x - y; };
function listingPicks() { return visibleListings().filter((l) => !l.dup && action(l)[0] === 'now' && (!stayOnly() || staysOk(l))).sort((a, b) => soonDl(a) - soonDl(b) || byPriority(a, b)); }
/* Today's queue: saved applications before new picks; anything due within 7 days first of all. */
function queueList() {
  const lim = Math.max(5, (+S.settings.dailyGoal || 3) + 2);
  const sv = savedQueue().map((a) => ({ kind: 'app', id: a.id, a, soon: soonDl(a) })), ls = listingPicks().map((l) => ({ kind: 'listing', id: l.id, l, soon: soonDl(l) }));
  return [...sv.filter((x) => !x.soon), ...ls.filter((x) => !x.soon), ...sv.filter((x) => x.soon), ...ls.filter((x) => x.soon)].sort((x, y) => x.soon - y.soon).slice(0, lim);
}
const qMoreSaved = (Q) => Math.max(0, savedQueue().length - Q.filter((x) => x.kind === 'app').length);
/* Applications › List stage filter. */
/* One vocabulary on every page: Open = To apply + In progress (the sidebar badge); Sent = ever submitted, closed ones included (Results, Insights). */
const STAGE_F = { open: ['Open', (a) => !CLOSED.includes(a.status), 'To apply + In progress'], todo: ['To apply', (a) => a.status === 'saved', 'Saved, not sent yet'], active: ['In progress', (a) => ['applied', 'oa', 'interview', 'offer'].includes(a.status), 'Sent and still open'], closed: ['Closed', (a) => CLOSED.includes(a.status), 'Rejected, withdrawn, no response or posting closed'], all: ['All', () => true, 'Every application'] };
const filtersOn = () => !!(S.ui.q || S.ui.track || S.ui.sponsor);
const upcomingRounds = (a) => (a.rounds || []).filter((r) => parse(r.date) && daysFrom(r.date) >= 0).sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));

/* ---------- small renderers ---------- */
const stChip = (s) => `<span class="chip st s-${s}">${LABEL[s]}</span>`;
const spChip = (s) => `<span class="chip v-${s}">${SPONSOR[s] || SPONSOR.unknown}</span>`;
const prio = (p) => `<span class="prio" role="img" aria-label="Your priority ${p} of 3" title="Your priority: ${['', 'low', 'medium', 'high'][p] || p}">${[1, 2, 3].map((i) => `<i class="${i <= p ? 'on' : ''}"></i>`).join('')}</span>`;
const opts = (list, val) => list.map(([v, l]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`).join('');
const link = (u, txt, cls = 'btn sm ghost') => { u = safeUrl(u); return u ? `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${txt}</a>` : ''; };
/* Changes apply at once (said once, in the page subtitle); only the exceptions are labelled, quietly. */
const eff = (now) => now ? '' : '<span class="eff later" title="Takes effect from the next listings refresh">applies at the next refresh</span>';
/* A ring means a measured score (DESIGN.md §27): the arc's length is the score, rounded caps from 12 o'clock; a strong score
   (your Top score and up) is blue with a soft blue disc behind the figures. An estimate from the listing alone never wears a ring: it is "~62". */
const ringSvg = (n) => { const v = Math.max(0, Math.min(100, Math.round(+n || 0))); return `<svg class="rg" viewBox="0 0 36 36" aria-hidden="true"><circle class="rg-t" cx="18" cy="18" r="15.5"/>${v ? `<circle class="rg-a" cx="18" cy="18" r="15.5" pathLength="100" stroke-dasharray="${v} 100"/>` : ''}</svg>`; };
const ringH = (n, cls, what) => { const b = band(n), w = what || 'Score'; return `<span class="ring ${cls || ''} ${b}" role="img" aria-label="${w} ${n} of 100, ${BAND_WORD[b]}" title="${w} ${n} of 100 · ${BAND_WORD[b]}">${ringSvg(n)}<span aria-hidden="true">${n}</span></span>`; };
const ring = (n, kind) => kind === 'fit'
  ? ringH(n, 'sm fit', 'Fit').replace(/title="Fit (\d+) of 100 · (\w+)"/, 'title="Fit $1 of 100 · $2: your Profile against Claude’s reading of the posting"')
  : `<span class="est" role="img" aria-label="Estimate ${n} of 100, not analyzed yet" title="Estimate ${n} of 100 from the listing alone${UI.calib && UI.calib.off ? `, shifted ${UI.calib.off > 0 ? '+' : '−'}${Math.abs(UI.calib.off)} to match the Fit of your ${UI.calib.n} analyzed jobs` : ''} · Analyze to measure the Fit"><svg class="est-r" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.25" pathLength="96"/></svg><span aria-hidden="true">${n}</span></span>`;
/* The score an application shows: its Fit once analyzed, else the listing priority it got. */
const appScore = (a) => { const v = eligOf(a); return v && v.total !== null ? { n: v.total, kind: 'fit' } : typeof a.score === 'number' ? { n: a.score, kind: 'priority' } : null; };

/* ---------- views ---------- */
const VIEWS = {
  dashboard: ['Dashboard', () => TODAY.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })],
  board: ['Applications', () => 'Drag a card to change its stage'],
  table: ['Applications', () => 'Select a row to see it, or a column to sort'],
  insights: ['Insights', () => 'Results, pace and what is linked to progress, from your own applications'],
  inbox: ['New listings', () => 'Ranked by your own rules. Select a row to see why.'],
  contacts: ['Contacts', () => 'Everyone you have talked to, across your applications'],
  settings: ['Settings', () => 'How the app works for you: the feed, scoring, reminders, Claude and your data. Saved right away; undo with ' + MOD + 'Z.', () => backCrumb()],
};
/* Settings, Profile and Documents remember the page you came from, so a "← Back to …" link returns you there. */
function backCrumb() {
  return null; // Settings, Profile and Documents are top-level pages: the sidebar is the way back (DESIGN.md §6).
  const h = UI.backTo; if (!h) return null; // eslint-disable-line no-unreachable
  const v = h.slice(1).split('/')[0], name = UI.backName || (VIEWS[v] || [''])[0];
  return name ? [h, 'Back to ' + name] : null;
}
const R = {};
/* Extension points for studio.js (Profile, Job details, Resume studio). */
const HOOKS = { afterRender: [], settings: null, jobNav: null, verdictOf: null, onApplied: null, dataCheck: null, profileSkills: null, degreePursuing: null, workCountries: null, todo: null, aiReady: null, analyzeListings: null };

/* Per-job progress from the server (analysis, resume, cover letter), so rows show how far each application is. */
let KIT = {}, KIT_REV = 0;
async function loadKit() { if (Store.mode !== 'file') return; try { const r = await fetch('api/studio/index', { cache: 'no-store' }); if (r.ok) { const k = await r.json(); if (JSON.stringify(k) !== JSON.stringify(KIT)) { KIT = k; KIT_REV++; } } } catch (_) { /* offline: rows just show no progress */ } }
const kitOf = (x) => KIT[listingKey({ url: x.url, company: x.company, role: x.role })] || null;
/* The next step for an application you saved, and where it lives on the job page. */
function nextStep(x) {
  const k = kitOf(x);
  if (!k || !k.analyzed) return ['Analyze', 'overview', 'Analyze the posting, then build the resume'];
  if (!k.resume) return ['Write resume', 'resume', 'Build the resume for this job'];
  return ['Apply', 'apply', 'Resume ready: download it and apply'];
}
function kitLine(x, always) {
  const k = kitOf(x) || {};
  if (!always && !k.analyzed && !k.resume && !k.letter) return '';
  const st = [['Analyzed', k.analyzed], [k.resume === 'ai' ? 'Tailored resume' : k.resume ? 'Master resume' : 'Resume', !!k.resume], ['Letter', !!k.letter]];
  return `<span class="kit" title="Application kit: ${st.map(([l, on]) => `${l} ${on ? 'done' : 'not yet'}`).join(', ')}">${st.map(([l, on]) => `<i class="${on ? 'on' : ''}">${l}</i>`).join('')}</span>`;
}
const savedBadge = (a) => appScore(a) ? ring(appScore(a).n, appScore(a).kind) : `<span class="qbadge" title="Saved by you" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 2.5h8v11l-4-3-4 3z"/></svg></span>`;
const savedAgo = (a) => { const d = savedDays(a); return d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };
const dlTag = (d) => { const n = daysFrom(d); return n === null ? '' : `<span class="dl ${n <= 0 ? 'hot' : n <= 7 ? 'soon' : ''}" title="Application deadline">${n < 0 ? 'Deadline passed' : 'Deadline ' + fmt(d)}${n >= 0 && n <= 7 ? ' · ' + dueText(n).toLowerCase() : ''}</span>`; };
const appliedBtn = (a, cls = 'btn sm tint') => `<button class="${cls}" type="button" data-applied-app="${a.id}" title="Mark as applied today">Applied ✓</button>`;
const skipBtn = (a) => `<button class="btn sm ghost" type="button" data-skip-app="${a.id}" title="You decided not to apply: moves to Closed (Withdrawn); Undo is available">Not applying</button>`;
/* ---------- employer checks (E-Verify you confirmed on USCIS's search; H-1B cap) ---------- */
const EV_SEARCH = 'https://bigdataanalyticspub-sb.uscis.dhs.gov/views/E-VerifyEmployerSearch_17259895596010/Dashboard?:embed=y&:showVizHome=no&:toolbar=bottom';
const empOf = (company) => C.employerFacts(S.settings, company);
const pathFor = (l) => C.pathOf(l, empOf(l && l.company));
/* "A path to stay" strategy: listings you could intern at but not stay after leave today's queue and Top priority. */
const stayOnly = () => S.settings.strategy === 'stay';
const staysOk = (l) => { const p = pathFor(l); return !p || !['unlikely', 'blocked'].includes(p.level); };
/* Short facts for rows and the job page: only what changes a decision (enrolled, not found, cap-exempt). */
/* ---------- Watchlist (DESIGN.md §15) ----------
   Companies whose internships you want the moment they open (Simplify's open alerts, Trackr's opening dates). Stored
   in settings.watch by employer key, so it merges per field like the other employer facts and undoes with ⌘Z. A
   company counts as open when the feed has a listing from it that is not already in your Applications. */
const watchOf = () => S.settings.watch || {};
const watchKeyOf = (company) => C.employerKey(company);
const watched = (company) => { const k = watchKeyOf(company); return !!(k && watchOf()[k]); };
function watchOpen(key) { return visibleListings().filter((l) => !l.dup && watchKeyOf(l.company) === key); }
function watchRows() {
  return Object.entries(watchOf()).map(([k, w]) => { const open = watchOpen(k), n = w.opens ? daysFrom(w.opens) : null; return { k, w, open, n }; })
    .sort((x, y) => (y.open.length > 0) - (x.open.length > 0) || (x.n ?? 1e9) - (y.n ?? 1e9) || x.w.name.localeCompare(y.w.name));
}
function setWatch(name, patch) {
  const k = watchKeyOf(name); if (!k) return;
  checkpoint(true);
  const m = Object.assign({}, watchOf());
  if (patch === null) delete m[k]; else m[k] = Object.assign({ name, added: iso(TODAY) }, m[k] || {}, patch, { name: (patch && patch.name) || (m[k] && m[k].name) || name });
  S.settings.watch = m; save(); render();
}
function watchDialog(name) {
  const k = name ? watchKeyOf(name) : '', w = (k && watchOf()[k]) || {};
  openDialog(`<form class="mbody" id="watchForm" method="dialog" novalidate><h2 id="dlgTitle">${w.name ? 'Edit watched company' : 'Watch a company'}</h2>
    <p class="sub">When the listings feed has a new internship from this company, the Dashboard and New listings say it is open. Most large tech companies open Summer internships between July and September, so apply in the first week.</p>
    <div class="dgrid"><label class="field full"><span>Company</span><input id="wName" type="text" required autocomplete="off" value="${esc(w.name || name || '')}" placeholder="e.g. Northwind Robotics"></label>
      <label class="field"><span>Usually opens <span class="hint">optional</span></span><input id="wOpens" type="date" value="${esc(w.opens || '')}"></label>
      <label class="field"><span>Careers page <span class="hint">optional</span></span><input id="wUrl" type="url" value="${esc(w.url || '')}" placeholder="https://"></label>
      <label class="field full"><span>Note <span class="hint">optional</span></span><textarea id="wNote" class="one" rows="1" placeholder="e.g. STEP program; ask Priya for a referral">${esc(w.note || '')}</textarea></label></div>
    <div id="wErr" class="err" hidden role="alert"></div>
    <div class="mfoot">${w.name ? '<button class="btn ghost danger" type="button" data-watch-rm>Stop watching</button>' : ''}<span class="spacer"></span><button class="btn ghost" type="button" data-close-dlg>Cancel</button><button class="btn primary" type="submit">${w.name ? 'Save' : 'Watch'}</button></div></form>`);
  const f = $('#watchForm');
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nm = $('#wName').value.trim(), url = safeUrl($('#wUrl').value.trim());
    if (!nm) { const e2 = $('#wErr'); e2.textContent = 'Enter the company name.'; e2.hidden = false; $('#wName').setAttribute('aria-invalid', 'true'); return $('#wName').focus(); }
    if ($('#wUrl').value.trim() && !url) { const e2 = $('#wErr'); e2.textContent = 'The careers page needs to be a full web address (https://…).'; e2.hidden = false; return $('#wUrl').focus(); }
    if (k && watchKeyOf(nm) !== k) setWatch(w.name, null);
    setWatch(nm, { name: nm, opens: $('#wOpens').value, url: url || '', note: $('#wNote').value.trim() });
    dlg.close(); toast(`Watching ${nm}`, true);
  });
  const rm = f.querySelector('[data-watch-rm]'); if (rm) rm.addEventListener('click', () => { setWatch(w.name, null); dlg.close(); toast(`Stopped watching ${w.name}`, true); });
  setTimeout(() => $(name ? '#wOpens' : '#wName').focus(), 0);
}
function watchSection() {
  const rows = watchRows(); if (!rows.length) return '';
  const nOpen = rows.filter((r) => r.open.length).length, isOpen = (S.ui.sec || {}).watch !== undefined ? S.ui.sec.watch : true;
  const status = (r) => r.open.length ? `<b class="pos">Open now</b> · ${plural(r.open.length, 'listing')}`
    : r.n === null ? '<span class="sub">Not open yet</span>'
      : r.n > 0 ? `<span class="${r.n <= 7 ? 'due soon' : 'sub'}">Usually opens ${fmt(r.w.opens)}${r.n <= 30 ? ` · in ${plural(r.n, 'day')}` : ''}</span>`
        : `<span class="due soon">Expected since ${fmt(r.w.opens)} · check the careers page</span>`;
  return `<section class="lsec watch-sec" aria-label="Watchlist"><div class="lsec-hrow"><button class="lsec-h" type="button" data-sec="watch" aria-expanded="${isOpen}">Watchlist <span class="cnt">${rows.length}</span><span class="hint">${nOpen ? `${nOpen} open now` : 'companies you want the moment they open'}</span><span class="car" aria-hidden="true">›</span></button></div>
    ${isOpen ? `<ul class="watch-l">${rows.map((r) => `<li><span class="w-main"><b>${esc(r.w.name)}</b>${r.w.note ? `<span class="sub">${esc(r.w.note)}</span>` : ''}</span><span class="w-st">${status(r)}</span>
      <span class="w-acts">${r.open.length ? `<button class="btn sm" type="button" data-watch-show="${esc(r.w.name)}">Show listings</button>` : ''}${safeUrl(r.w.url) ? `<a class="btn sm plain" href="${esc(safeUrl(r.w.url))}" target="_blank" rel="noopener">Careers page ↗</a>` : ''}<button class="btn sm ghost icon more-btn" type="button" data-watch-edit="${esc(r.w.name)}" aria-label="Edit ${esc(r.w.name)}" title="Edit"><svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.4"></circle><circle cx="8" cy="8" r="1.4"></circle><circle cx="12.5" cy="8" r="1.4"></circle></svg></button></span></li>`).join('')}</ul>
      <div class="w-foot"><button class="btn sm plain" type="button" data-action="watch-add">+ Watch a company</button></div>` : ''}</section>`;
}
/* Dashboard: one line per watched company that has opened, or whose usual opening date is within a week or passed. */
function watchTidy() {
  const out = [];
  for (const r of watchRows()) {
    if (r.open.length) out.push({ tone: 'ok', html: `<b>${esc(r.w.name)}</b> is open: ${plural(r.open.length, 'new listing')} in the feed. Apply in the first week.`, btn: `<button class="btn sm" type="button" data-watch-show="${esc(r.w.name)}">Show listings</button>` });
    else if (r.n !== null && r.n <= 7 && r.n >= -21) out.push({ tone: 'info', html: `<b>${esc(r.w.name)}</b> ${r.n >= 0 ? `usually opens ${r.n === 0 ? 'today' : 'in ' + plural(r.n, 'day')}` : `was expected to open ${fmt(r.w.opens)}`}; nothing in the feed yet.`, btn: safeUrl(r.w.url) ? `<a class="btn sm" href="${esc(safeUrl(r.w.url))}" target="_blank" rel="noopener">Careers page ↗</a>` : `<button class="btn sm" type="button" data-watch-edit="${esc(r.w.name)}">Add careers page</button>` });
  }
  return out;
}
function empTags(company) {
  const f = empOf(company), t = [];
  if (f.everify === 'yes') t.push(['pos', 'E-Verify', `Enrolled in E-Verify (you checked ${fmt(f.everifyAt)}): eligible for the STEM OPT extension`]);
  else if (f.everify === 'no') t.push(['warn', 'Not in E-Verify', `Not found in USCIS's E-Verify search (you checked ${fmt(f.everifyAt)}): the STEM OPT extension needs an enrolled employer`]);
  if (f.cap === 'exempt') t.push(['pos', 'Cap-exempt', 'H-1B petitions outside the lottery (you confirmed)']);
  else if (f.cap === 'likely') t.push(['pos', 'Likely cap-exempt', 'A university or college files H-1B petitions outside the lottery. For-profit schools are not exempt: confirm with the employer']);
  if (watched(company)) t.push(['watch', 'Watching', 'On your Watchlist (New listings)']);
  return t;
}
const empTagsHtml = (company) => empTags(company).map(([c, l, tip]) => `<span class="emp-tag ${c}" title="${esc(tip)}">${esc(l)}</span>`).join('');
const legalRecords = (sp) => [typeof sp.h1b === 'number' ? `${sp.h1b.toLocaleString('en-US')} H-1B approvals` : 'no H-1B approvals found', typeof sp.lca === 'number' ? `${sp.lca.toLocaleString('en-US')} tech H-1B filings` : ''].filter(Boolean).join(' · ');
function setEmployer(company, patch) {
  const k = C.employerKey(company); if (!k) return;
  checkpoint(true);
  const m = Object.assign({}, S.settings.employers || {}), cur = Object.assign({}, m[k] || {}, { name: company });
  for (const [f, v] of Object.entries(patch)) { if (v) cur[f] = v; else delete cur[f]; }
  if (Object.keys(cur).some((x) => x !== 'name')) m[k] = cur; else delete m[k];
  S.settings.employers = m; UI.scoredRev = (UI.scoredRev || 0) + 1; save(); render();
}
function employerChecks(company, item) {
  if (!company) return '';
  const p = item ? C.pathOf(item, empOf(company)) : null;
  const f = empOf(company), co = esc(company), set = (v, label, cls) => `<button class="btn xs ${cls || 'plain'}" type="button" data-emp="${co}" data-emp-set="${v}">${label}</button>`;
  const ev = f.everify === 'yes' ? '<b class="pos">Enrolled</b>' : f.everify === 'no' ? '<b class="warn">Not found</b>' : '<span class="sub">Not checked</span>';
  const cap = f.cap === 'exempt' ? '<b class="pos">Cap-exempt</b> <span class="sub">· you confirmed</span>'
    : f.cap === 'subject' ? 'Lottery (cap-subject) <span class="sub">· you confirmed</span>'
    : f.cap === 'likely' ? '<b class="pos">Likely cap-exempt</b> <span class="sub">· from the name; for-profit schools are not exempt</span>'
    : '<span class="sub">Lottery, unless it is a university, an affiliated nonprofit or a nonprofit research organization</span>';
  return `<section class="pk-sec emp-ck"><h3>Employer checks</h3>${p ? `<div class="path-line path-${p.level}"><b>After the internship: ${esc(p.label)}</b><span class="sub">${esc(p.reasons.join(' · '))}</span></div>` : ''}
    <div class="emp-row"><span class="emp-l" title="The name the employer files under. H-1B, LCA and E-Verify records use it">Legal name</span><span class="emp-v">${f.legal ? `${esc(f.legal)}${f.sp ? `<span class="sub"> · ${esc(legalRecords(f.sp))}</span>` : ''}` : '<span class="sub">Same as listed</span>'}</span>
      <span class="emp-a"><form class="emp-legal" data-legal-for="${co}" hidden><input type="text" name="legal" value="${esc(f.legal || '')}" placeholder="e.g. Lucid USA, Inc." aria-label="Legal name of ${co}" autocomplete="off"><button class="btn xs primary" type="submit">Look up</button><button class="btn xs plain" type="button" data-legal-cancel>Cancel</button></form><button class="btn xs plain" type="button" data-legal-edit>${f.legal ? 'Change' : 'Set legal name'}</button>${f.legal ? set('legal:', 'Clear') : ''}</span></div>
    <div class="emp-row"><span class="emp-l" title="The 24-month STEM OPT extension needs an employer enrolled in E-Verify">E-Verify</span><span class="emp-v">${ev}${f.everifyAt ? `<span class="sub"> · checked ${esc(fmt(f.everifyAt))}</span>` : ''}</span>
      <span class="emp-a"><button class="btn xs" type="button" data-evcheck="${esc(f.legal || company)}">Check on USCIS ↗</button>${f.everify !== 'yes' ? set('everify:yes', 'Enrolled') : ''}${f.everify !== 'no' ? set('everify:no', 'Not found') : ''}${f.everify ? set('everify:', 'Clear') : ''}</span></div>
    <div class="emp-row"><span class="emp-l" title="Universities, their affiliated nonprofits and nonprofit research organizations file H-1B petitions outside the lottery">H-1B cap</span><span class="emp-v">${cap}</span>
      <span class="emp-a">${f.cap !== 'exempt' ? set('cap:exempt', 'Exempt') : ''}${f.cap !== 'subject' ? set('cap:subject', 'Lottery') : ''}${f.capSource === 'you' ? set('cap:', 'Clear') : ''}</span></div>
    <details class="why"><summary>How to check E-Verify</summary><p class="hint">In the USCIS search, type the name first, then set Date Enrolled to Last 40 years. Employers enroll under their legal name, so “not found” is not proof until you have tried it.</p></details><p class="hint">Saved for every job at ${co}.</p></section>`;
}
const visIcon = (s) => s === 'yes' ? '<span class="vis yes" title="Sponsors visa / CPT-OPT friendly" aria-label="Sponsors visa">✓</span>' : s === 'no' ? '<span class="vis no" title="No sponsorship" aria-label="No sponsorship">✕</span>' : '<span class="na-s" title="The posting does not say" aria-label="Unknown">—</span>';

/* Weekly chart drawn at the box's real pixel width, so labels stay 11px on any screen. */
function weekSvg(width) {
  const { wk, goalW } = UI.week || { wk: [], goalW: 0 }; if (!wk.length) return '';
  const N = wk.length, last = N - 1, hasR = wk.some((w) => 'r' in w);
  /* The axis fits the data, not the goal: a goal far above the bars would squash them into the bottom third. */
  const dmx = Math.max(...wk.map((w) => Math.max(w.c, w.r || 0))), mx = goalW && goalW <= dmx * 1.25 ? Math.max(goalW, dmx) : dmx;
  /* A round top with room above the tallest bar for its number: steps of 1, 2, 5 or 10 (three gridlines). */
  const step = [1, 2, 5, 10, 20, 50].find((s) => s * 2 >= mx * 1.12) || Math.ceil(mx * 1.12 / 2 / 50) * 50, top = Math.max(2, step * 2), goalIn = goalW && goalW <= top;
  const W = Math.max(280, Math.round(width)), H = 170, L = 28, B = 24, T = 16, Rp = 6, pw = W - L - Rp, ph = H - B - T, bw = pw / N, y = (v) => T + ph - (v / top) * ph, narrow = bw < 62;
  const desc = `Applications sent per week over the last ${N} weeks: ${wk.map((w) => w.c).join(', ')}` + (UI.week.stacked ? `. Reached an assessment or interview: ${wk.map((w) => w.seg.adv).join(', ')}` : '') + (hasR ? `. Reached an assessment or interview: ${wk.map((w) => w.r).join(', ')}` : '');
  /* With selectable weeks the chart is a group of buttons, not a picture (an image cannot hold controls). */
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="${UI.week.stacked ? 'group' : 'img'}" aria-label="${desc}">`
    + '<defs><pattern id="iat-hatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="4.5" style="fill:var(--surface)"/><rect width="1.5" height="4.5" style="fill:var(--tertiary)"/></pattern>'
    + '<pattern id="iat-hatch-now" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="4.5" style="fill:var(--surface)"/><rect width="1.5" height="4.5" style="fill:var(--tint)"/></pattern></defs>';
  for (const g of [0, top / 2, top]) svg += `<line class="gl" x1="${L}" x2="${W - Rp}" y1="${y(g)}" y2="${y(g)}"/><text x="${L - 8}" y="${y(g) + 4}" text-anchor="end">${g}</text>`;
  const cx = (i) => L + bw * i + bw / 2;
  const stacked = UI.week && UI.week.stacked;
  wk.forEach((w, i) => {
    const bwid = Math.min(40, bw * 0.56), x = cx(i) - bwid / 2, h = ph * (w.c / top);
    if (stacked && w.c) {
      /* One week's applications, stacked by what has happened to them since (DESIGN.md §20). */
      let y0 = T + ph;
      const tip = `${w.c} sent the week of ${w.d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ` + OUTCOMES.filter(([o]) => w.seg[o]).map(([o, l]) => `${w.seg[o]} ${l.toLowerCase()}`).join(', ');
      const on = UI.week.sel === iso(w.d);
      svg += `<g class="stk${UI.week.sel && !on ? ' dim' : ''}${on ? ' on' : ''}" data-wk="${iso(w.d)}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${esc(tip)}. Show these applications."><title>${tip}</title><rect class="hit" x="${cx(i) - bw / 2 + 2}" y="${T}" width="${bw - 4}" height="${ph}" rx="4"/>`;
      for (const [o, , , fill] of OUTCOMES) { const n = w.seg[o]; if (!n) continue; const hh = ph * (n / top); y0 -= hh; svg += `<rect class="seg-${o}" x="${x}" y="${y0}" width="${bwid}" height="${Math.max(0, hh - 2)}" style="fill:${fill}"/>`; }
      svg += '</g>';
    } else svg += `<rect class="bar${i === last ? ' now' : ''}" x="${x}" y="${T + ph - h}" width="${bwid}" height="${h}" rx="2"><title>${w.c} sent${hasR ? ` · ${w.r} reached an assessment or interview` : ''}</title></rect>`;
    if (w.c) svg += `<text class="val" x="${cx(i)}" y="${T + ph - h - 5}" text-anchor="middle">${w.c}</text>`;
    if (bw >= 44 || (last - i) % 2 === 0) svg += `<text x="${cx(i)}" y="${H - 6}" text-anchor="middle">${i === last ? (narrow ? 'Now' : 'This week') : narrow ? `${w.d.getMonth() + 1}/${w.d.getDate()}` : w.d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</text>`;
  });
  if (hasR) {
    svg += `<polyline class="prog" fill="none" points="${wk.map((w, i) => `${cx(i)},${y(w.r)}`).join(' ')}"/>`;
    wk.forEach((w, i) => { if (w.r) svg += `<circle class="prog-d" cx="${cx(i)}" cy="${y(w.r)}" r="3"/>`; });
  }
  for (const m of (UI.week.marks || [])) { const x = cx(m.i) - bw / 2; svg += `<g class="mark"><title>${fmt(m.d)}: ${m.what.join(', ')} changed</title><line x1="${x}" x2="${x}" y1="${T - 4}" y2="${T + ph}"/><path d="M${x - 4} ${T - 10}h8l-4 6z"/></g>`; }
  if (goalIn) svg += `<line class="goal" x1="${L}" x2="${W - Rp}" y1="${y(goalW)}" y2="${y(goalW)}"/>`; // its label is in the legend, so it never sits on a bar's number
  return svg + '</svg>';
}
function fitChart() {
  const box = $('#weekChart'); if (!box || !box.clientWidth) return;
  /* Redrawn at the real width: keep keyboard focus on the same week's bar. */
  const ae = document.activeElement, keep = ae && box.contains(ae) && ae.dataset ? ae.dataset.wk : UI.wkFocus || '';
  box.innerHTML = weekSvg(box.clientWidth); UI.wkFocus = '';
  if (keep) { const g = box.querySelector(`[data-wk="${keep}"]`); if (g) g.focus(); }
}

R.dashboard = () => {
  const A = S.apps, appliedA = A.filter((a) => reached(a, 'applied')), applied = appliedA.length;
  const replied = appliedA.filter((a) => ['oa', 'interview', 'offer', 'rejected'].some((s) => reached(a, s))).length;
  const intv = A.filter((a) => reached(a, 'interview')).length, offers = A.filter((a) => reached(a, 'offer')).length;
  const toApply = savedApps().length;
  const SMALL = 20, small = applied > 0 && applied < SMALL;
  const pct = (n, d) => d ? Math.round(n / d * 100) + '%' : '—';
  const smallNote = small ? ` · <span class="small" title="With fewer than ${SMALL} applications one reply moves this by ${Math.round(100 / applied)} points">small sample</span>` : '';
  const items = attentionItems();
  const urg = (i) => i.missed || (i.n < 0 && !i.fu) ? 'u-hot' : (i.fu || i.saved || i.n <= 3) ? 'u-soon' : '';
  /* Follow-ups: one visible action (copy the email); "Followed up" and "Snooze" sit in the row's ··· menu. */
  /* One action per follow-up, chosen by the situation: close it, write to the person you know, or find someone. */
  const me0 = HOOKS.profileIntro ? HOOKS.profileIntro() : null;
  const fuMain = (G) => G.close ? `<button class="btn sm" type="button" data-fu="close" data-id="${G.g[0].id}" title="Quiet for ${G.q} days${G.followed ? ' after a follow-up' : ''}: a message now rarely helps. Moves to Closed (No response); Undo is available">Close as no response</button>`
    : G.c && G.c.email ? `<button class="btn sm" type="button" data-fu="preview" data-id="${G.g[0].id}" title="Review the message to ${esc(G.c.email)}, then open it in Mail">Email ${esc((G.c.name || G.c.email).split(/[\s@]/)[0])}</button>`
    : `<a class="btn sm" href="${esc(`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(G.g[0].company + ' recruiter' + (me0 && me0.school ? ' ' + me0.school : ''))}`)}" target="_blank" rel="noopener noreferrer" title="LinkedIn people search: recruiters at ${esc(G.g[0].company)}${me0 && me0.school ? ' who went to ' + esc(me0.school) : ''}. Add the person as a contact, then email them from here">Find a recruiter ↗</a>`;
  const attActs = (i) => i.fu ? `<span class="mini">${fuMain(i.G)}<button class="btn sm ghost more" type="button" data-fu="more" data-id="${i.a.id}" aria-label="More for ${esc(i.a.company)}" aria-haspopup="menu">···</button></span>`
    : i.debrief ? `<span class="mini"><button class="btn sm" type="button" data-open="${i.a.id}">Add notes</button></span>`
    : i.missed ? `<span class="mini"><span class="due hot">${dueText(i.n)}</span><button class="btn sm" type="button" data-missed="${i.a.id}">Mark missed</button></span>`
      : i.saved ? `<span class="mini">${appliedBtn(i.a)}<button class="btn sm" type="button" data-skip-app="${i.a.id}" title="You decided not to apply: moves to Closed (Withdrawn); Undo is available">Not applying</button><button class="btn sm ghost" type="button" data-fu="snooze" data-id="${i.a.id}">Keep 7d</button></span>`
        : i.stale ? `<span class="mini"><button class="btn sm" type="button" data-ghost="${i.a.id}">Close as no response</button><button class="btn sm ghost" type="button" data-fu="snooze" data-id="${i.a.id}">Keep</button></span>`
          : `<span class="due ${dueCls(i.n)}">${dueText(i.n)}</span>`;
  /* Today's three most useful follow-ups; the rest wait behind Show all. */
  const shown = UI.attnAll ? items : items.filter((i) => !i.fu || i.fuRank < 3).slice(0, 5);
  const todo = items.length ? `<ul class="todo">${shown.map((i) => `<li class="${urg(i)}"><span class="kind">${i.kind}</span>${i.p ? `<button class="what" type="button" data-person-edit="${esc(i.p.id)}"><b>${esc(i.p.company || i.p.name || 'Contact')}</b><span>${esc(i.text)}</span></button>` : `<button class="what" type="button" data-peek="a:${i.a.id}" aria-controls="peek"><b>${esc(i.a.company)}</b><span>${esc(i.text)}${i.G && i.G.g.length > 1 ? '' : ' · ' + esc(i.a.role)}</span></button>`}${attActs(i)}</li>`).join('')}</ul>
    ${(() => { const nf = items.filter((i) => i.fu).length; const hid = items.length > shown.length || UI.attnAll; return hid || nf > 1 ? `<div class="panel-foot">${hid ? `<button class="btn sm ghost" type="button" data-action="attn-all">${UI.attnAll ? 'Show fewer' : `Show all ${items.length}`}</button>` : ''}${(() => { const G = fuGroups(), op = G.filter((x) => !x.close).flatMap((x) => x.g), cl = G.filter((x) => x.close).flatMap((x) => x.g); return `<span class="grow"></span>${cl.length > 1 ? `<button class="btn sm ghost" type="button" data-action="fu-close-all" title="Move every application listed under Close to No response; Undo is available">Close ${cl.length} quiet ones</button>` : ''}${op.length > 1 ? `<button class="btn sm" type="button" data-action="fu-all" title="Log a follow-up today for every application listed under Follow up; Undo is available">Mark ${op.length} followed up</button>` : ''}`; })()}</div>` : ''; })()}` : `<p class="empty">Nothing due in the next 7 days.</p>`;
  const topS = +S.settings.topScore || 75;
  const best = visibleListings().filter((l) => !l.dup && action(l)[0] === 'now');
  const picks = queueList(), moreSaved = qMoreSaved(picks);
  /* Role on its own line (may be cut); the deadline and any warning on a line of their own, never cut. */
  const fitWarn = (x) => { const v = eligOf(x); return !v ? '' : v.verdict === 'blocked' ? '<span class="q-warn">Not eligible</span>' : v.total === null ? '<span class="q-note" title="The posting gives too few details to score your fit">Fit unknown</span>' : v.total < (+S.settings.minScore || 55) ? `<span class="q-note" title="Fit below your minimum in Settings › Scoring">Weak fit ${v.total}</span>` : ''; };
  const meta = (bits) => { const b = bits.filter(Boolean); return b.length ? `<span class="q-meta">${b.join('<span aria-hidden="true"> · </span>')}</span>` : ''; };
  const qli = (x) => x.kind === 'app'
    ? `<li class="qsaved${peekCls('a:' + x.a.id)}" data-ref="a:${x.a.id}">${savedBadge(x.a)}<button class="what" type="button" data-peek="a:${x.a.id}" aria-controls="peek" aria-expanded="${UI.peek === 'a:' + x.a.id}"><b>${esc(x.a.company)}<span class="sr">, saved</span></b><span>${esc(x.a.role)}</span>${meta([x.a.deadline ? `<span class="due ${dueCls(daysFrom(x.a.deadline))}">Apply by ${fmt(x.a.deadline)}</span>` : `Saved ${savedAgo(x.a)}`, fitWarn(x.a)])}</button>${acts(primaryFor('a:' + x.a.id), 'a:' + x.a.id, x.a.company)}</li>`
    : `<li class="${peekCls('l:' + x.l.id)}" data-ref="l:${esc(x.l.id)}">${ring(x.l.total, x.l.kind)}<button class="what" type="button" data-peek="l:${esc(x.l.id)}" aria-controls="peek" aria-expanded="${UI.peek === 'l:' + x.l.id}"><b>${esc(x.l.company)}</b><span>${esc(x.l.role)}</span>${meta([x.l.isNew ? '<span class="new-t">New</span>' : '', x.l.deadline ? dlTag(x.l.deadline) : '', x.l.permit ? `<span class="q-warn">Needs a ${esc(x.l.abroad.join(' / '))} work permit</span>` : '', !x.l.deadline && !x.l.permit ? esc(firstLoc(x.l.location) || '') : ''])}</button>${acts(primaryFor('l:' + x.l.id), 'l:' + x.l.id, x.l.company)}</li>`;
  const QMAX = 8, shownQ = picks.slice(0, QMAX);
  /* Row actions are never filled (DESIGN.md §6); the queue order already puts the next action first. */
  const topPanel = picks.length ? `<ul class="tmatch">${shownQ.map((x) => qli(x)).join('')}</ul>
    <div class="panel-foot">${picks.length > QMAX ? `<a class="btn sm plain" href="#inbox">${picks.length - QMAX} more in the queue ›</a>` : ''}${moreSaved ? `<button class="btn sm plain" type="button" data-action="show-saved">${moreSaved} more saved ›</button>` : ''}<a class="btn sm plain" href="#inbox">All new listings · ${best.length} top priority ›</a></div>`
    : `<p class="empty">Nothing queued. Save listings you want to apply to, or check New listings after the next refresh.</p>`;
  const fst = [['applied', 'Sent'], ['oa', 'Assessment'], ['interview', 'Interview'], ['offer', 'Offer']];
  const fc = fst.map(([s]) => A.filter((a) => reached(a, s)).length), base = Math.max(fc[0], 1);
  const funnel = fst.map(([s, l], i) => `<div class="frow${fc[i] ? '' : ' zero'}"><span>${l}</span><div class="fbar" aria-hidden="true">${fc[i] ? `<span style="width:${Math.max(3, fc[i] / base * 100)}%"></span>` : ''}</div><span class="num"><b>${fc[i]}</b>${i && fc[i] ? ` · ${Math.round(fc[i] / base * 100)}%` : ''}</span></div>`).join('');
  const start = weekStart(); start.setDate(start.getDate() - 49);
  const wk = Array.from({ length: 8 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + 7 * i); return { d, c: 0 }; });
  for (const a of A) { const h = a.history.find((x) => x.s === 'applied'); const d = parse(h ? h.d : a.applied); if (!d) continue; const i = Math.floor((d - start) / (7 * 864e5)); if (i >= 0 && i < 8) wk[i].c++; }
  const goalW = Math.max(0, +S.settings.weeklyGoal || 0);
  UI.week = { wk, goalW };
  const segs = [['saved', 'Saved'], ['active', 'In progress'], ['closed', 'Closed']];
  const tcol = { saved: 'var(--line-strong)', active: 'var(--tint)', closed: 'var(--fill-2)' };
  const tmax = Math.max(1, ...TRACKS.map((t) => A.filter((a) => a.track === t).length));
  const trows = TRACKS.map((t) => {
    const at = A.filter((a) => a.track === t); const c = { saved: at.filter((a) => a.status === 'saved').length, active: at.filter((a) => ['applied', 'oa', 'interview', 'offer'].includes(a.status)).length, closed: at.filter((a) => CLOSED.includes(a.status)).length };
    return `<div class="trow" role="img" aria-label="${t}: ${c.saved} saved, ${c.active} in progress, ${c.closed} closed"><b>${t}</b><div class="seg" style="width:${Math.max(at.length ? 8 : 0, at.length / tmax * 100)}%">${segs.map(([k]) => c[k] ? `<span style="flex:${c[k]};background:${tcol[k]}"></span>` : '').join('')}</div><span class="num">${at.length}</span></div>`;
  }).join('');
  const dG = +S.settings.dailyGoal || 3, dDone = appliedOn(iso(TODAY));
  const wDone = appliedThisWeek(), wG = goalW || 10;
  const due3 = items.filter((i) => i.n <= 3), overdue = due3.filter((i) => i.n < 0 && !i.fu).length;
  const goalForm = (k, v, max) => `<form data-goalform="${k}"><label class="sr" for="g-${k}">${k === 'daily' ? 'Daily' : 'Weekly'} goal</label><input id="g-${k}" type="number" min="1" max="${max}" value="${v}" class="mono"><button class="btn sm tint" type="submit">Save</button><button class="btn sm ghost" type="button" data-action="goal-cancel">Cancel</button></form>`;
  const goalBtn = (k, n, g) => `<button class="sv mono" type="button" data-goal="${k}" title="Edit your ${k} goal" aria-label="${n}/${g}, edit your ${k} goal">${n}<span>/${g}</span></button>`;
  const meter = (n, g) => `<span class="meter${n >= g ? ' done' : ''}" aria-hidden="true"><i style="width:${Math.min(100, n / g * 100)}%"></i></span>`;
  /* One quiet status line instead of hero tiles: today's pace, the week, what needs you, what you saved. */
  const strip = `<div class="strip" role="group" aria-label="Today">
    <div class="si"><span class="sk">Today</span>${UI.editGoal === 'daily' ? goalForm('daily', dG, 20) : `${goalBtn('daily', dDone, dG)}${meter(dDone, dG)}<span class="ss">${dDone >= dG ? 'Daily goal met' : 'applied'}</span>`}</div>
    <div class="si"><span class="sk">This week</span>${UI.editGoal === 'weekly' ? goalForm('weekly', wG, 60) : `${goalBtn('weekly', wDone, wG)}${meter(wDone, wG)}<span class="ss">${wDone >= wG ? 'Weekly goal met' : `${wG - wDone} to go`}</span>`}</div>
    <div class="si"><span class="sk">Needs you</span>${due3.length ? `<button class="sv mono" type="button" data-action="attn-focus" aria-label="${due3.length} need you, show them">${due3.length}</button><span class="ss">${overdue ? `<span class="due hot">${overdue} overdue</span>` : 'within 3 days'}</span>` : '<span class="sv mono is-zero">0</span><span class="ss">due within 3 days</span>'}</div>
    <div class="si"><span class="sk">To apply</span>${toApply ? `<button class="sv mono" type="button" data-action="show-saved" aria-label="${toApply} saved to apply, review">${toApply}</button><span class="ss">saved</span>` : '<span class="sv mono is-zero">0</span><span class="ss">saved</span>'}</div>
  </div>${(() => { const n = toApply, lim = +S.settings.savedLimit || 15; return n > lim ? `<div class="notice warn"><span><b>${n} saved applications</b>, more than your limit of ${lim}. Apply to or drop a few before saving more.</span><button class="btn sm" type="button" data-action="show-saved">Review saved</button></div>` : ''; })()}${UI.closedNotice ? `<div class="notice"><span class="grow">Closed since the last refresh: <b>${UI.closedNotice.map(esc).join(', ')}</b> moved from Saved to Closed.</span><button class="btn sm ghost" type="button" data-action="notice-ok">OK</button></div>` : ''}`;
  const showTrack = replied >= 5;
  const rates = applied ? `<span class="rates"><span title="Share of applications that got any reply: an assessment, interview, offer or rejection.">Replies <b class="mono">${pct(replied, applied)}</b>${(() => { const rj = appliedA.filter((a) => a.history.some((h) => h.s === 'rejected')).length; return rj ? ` <small>(${rj} rejection${rj > 1 ? 's' : ''})</small>` : ''; })()}</span><span title="Share of applications that reached an interview.">Interview <b class="mono">${pct(intv, applied)}</b></span>${small ? `<span class="small" title="With fewer than ${SMALL} applications one reply moves a rate by ${Math.round(100 / applied)} points">small sample</span>` : ''}</span>` : '';
  /* Housekeeping that keeps the numbers and documents honest: shown with the dated items, one action each. */
  const tidy = [...watchTidy(), ...(HOOKS.todo ? HOOKS.todo() : [])];
  { const st = staleSaved(); if (st.length) tidy.unshift({ tone: 'info', text: `${plural(st.length, 'saved job')} posted over ${maxPostAge()} days ago and not sent yet. Late applications rarely get a reply: apply this week or close them.`, action: 'stale-saved', label: 'Review' }); }
  const staleKeys = Object.keys(KIT).filter((k) => KIT[k].stale);
  if (staleKeys.length) {
    /* One link per job, named by company and the start of the role ("Qualcomm · Deep Learning…") so repeats are told apart. */
    const who = staleKeys.map((k) => { const a = S.apps.find((x) => listingKey(x) === k), l = !a && scored().find((x) => listingKey(x) === k), id = a ? a.id : l ? (l.dup ? l.dup.id : l.id) : null, x = a || l;
      if (!id) return ''; const same = staleKeys.filter((k2) => { const y = S.apps.find((z) => listingKey(z) === k2) || scored().find((z) => listingKey(z) === k2); return y && y.company === x.company; }).length;
      const role = String(x.role || '').replace(/^(FY\d+\s*)?Intern(ship)?\s*[-–]\s*/i, '');
      return `<a href="${jobHref(id, 'analyze')}">${esc(x.company)}${same > 1 ? ' · ' + esc(role.length > 22 ? role.slice(0, 21) + '…' : role) : ''}</a>`; }).filter(Boolean);
    tidy.push({ tone: 'warn', html: `${plural(staleKeys.length, 'analysis', 'analyses')} out of date: the posting text changed (${who.slice(0, 4).join(', ')}${who.length > 4 ? ` +${who.length - 4}` : ''}).`,
      btn: HOOKS.analyzeListings && HOOKS.aiReady && HOOKS.aiReady() ? `<button class="btn sm" type="button" data-reanalyze="${esc(staleKeys.join('\n'))}" ${UI.analyzing ? 'disabled' : ''}>${UI.analyzing ? 'Analyzing…' : `Re-analyze ${staleKeys.length > 1 ? 'all' : ''} · about $${(staleKeys.length * 0.002).toFixed(3)}`}</button>` : '' });
  }
  for (const [c, t] of waPlan().alerts) tidy.push({ tone: c === 'bad' ? 'bad' : 'warn', text: t, href: '#profile/auth', label: 'Timeline' });
  const quietN = cleanupLists().quiet.length;
  if (quietN) tidy.push({ tone: 'info', text: `${plural(quietN, 'application')} quiet for ${quietLimit()}+ days. Closing the ones you have given up on keeps your rates honest.`, action: 'cleanup', label: 'Clean up' });
  const tidyList = tidy.length ? `<h3 class="att-h">To tidy up</h3><ul class="todo-l">${tidy.map((t) => `<li class="${t.tone}"><span>${t.html || esc(t.text)}</span>${t.btn || (t.href ? `<a class="btn sm" href="${t.href}">${esc(t.label)}</a>` : t.action ? `<button class="btn sm" type="button" data-action="${t.action}">${esc(t.label)}</button>` : '')}</li>`).join('')}</ul>` : '';
  const attPanel = items.length || tidy.length ? `<section class="panel a-att" id="attn"><h2>Needs attention <small>${items.length ? `next 7 days · follow up after ${S.settings.followUpDays} quiet days` : 'nothing due in the next 7 days'}</small></h2>${items.length ? todo : ''}${tidyList}</section>`
    : `<section class="panel a-att quiet" id="attn"><h2>Needs attention <small>nothing due in the next 7 days</small></h2></section>`;
  if (!A.length) return `<div class="dashwrap">${strip}<div class="dash v2">
    <section class="panel a-top"><h2>Today’s queue</h2>${topPanel}</section>
    <section class="panel a-att"><h2>Get started</h2><ol class="start-l">
      <li><b>Check your Profile.</b> It is the only source of facts for scores, eligibility and resumes. <a href="#profile">Open Profile ›</a></li>
      <li><b>Save a few listings.</b> New listings ranks jobs for your target roles. <a href="#inbox">Browse listings ›</a></li>
      <li><b>Prepare, then apply.</b> Each saved job gets an analysis, a tailored resume and a cover letter.</li></ol>
      <p class="empty">Pipeline and weekly charts appear after your first application.</p></section></div></div>`;
  return `<div class="dashwrap">
  ${strip}
  <div class="dash v2 ${(UI.attnAll ? items.length : Math.min(5, items.length)) + tidy.length <= 4 ? 'res-right' : 'res-left'}">
    <section class="panel a-top"><h2>Today’s queue <small title="Deadlines first, then saved jobs, then new listings. A ring is your Fit, measured by analysis; “~62” is an estimate from the listing alone.">${plural(picks.length, 'pick')} · ${picks.some((x) => (x.a || x.l).deadline) ? 'deadlines first' : 'saved jobs first, then new listings'}</small></h2>${topPanel}</section>
    ${attPanel}
    ${(() => { /* Outcomes at a glance; the stage chart and the analysis live on Insights only (no duplicate chart here). */
      /* The same outcomes as Insights (DESIGN.md §20), so the cells add up to the number sent. */
      const oc = { adv: 0, rej: 0, none: 0, wait: 0 }; for (const a of appliedA) { const o = outcomeOf(a); oc[o === 'adv' ? 'adv' : o === 'rej' ? 'rej' : a.status === 'applied' ? 'wait' : 'none']++; }
      const offersN = appliedA.filter((a) => reached(a, 'offer')).length;
      const out = [['waiting', oc.wait, 'Applied, no reply yet'], ['advanced', oc.adv, `Reached an assessment, interview or offer${offersN ? ` (${offersN} offer${offersN > 1 ? 's' : ''})` : ''}`],
        ['rejected', oc.rej, 'Rejected after applying'], ['no response', oc.none, 'Closed without a reply: no response, withdrawn or posting closed']];
      return `<section class="panel a-more"><h2>Results <small>${plural(applied, 'application')} sent</small></h2>
      <div class="outcomes" role="list">${out.map(([l, n, t], i) => `<div role="listitem" title="${t}" class="${i === 1 && n ? 'pos' : ''}"><b class="mono">${n}</b><span>${l}${i === 1 && offersN ? ` · ${offersN} offer${offersN > 1 ? 's' : ''}` : ''}</span></div>`).join('')}</div>
      <div class="panel-foot"><a class="btn sm plain" href="#insights">Rates, pace and what is linked to progress ›</a></div></section>`; })()}
  </div></div>`;
};
/* Insights: the charts and analysis that used to sit under the dashboard, so the dashboard is only "what to do today". */
/* Offers side by side (only when there is at least one): pay, place, what the employer means for staying after
   the internship, and when you have to answer. Select a company to edit it. */
function offerCompare() {
  const O = S.apps.filter((a) => a.status === 'offer');
  if (!O.length) return '';
  const path = (a) => { const p = C.pathOf ? C.pathOf(a, empOf(a.company)) : null; return p ? `<span class="path-t path-${p.level}" title="${esc(p.reasons.join(' · '))}">${esc(p.label)}</span>` : '<span class="na-s">—</span>'; };
  const ans = (a) => a.nextDate ? `<span class="${dueCls(daysFrom(a.nextDate)) ? 'due ' + dueCls(daysFrom(a.nextDate)) : ''}">${fmt(a.nextDate)}</span><span class="na-s">${esc(a.nextText || '')}</span>` : '<span class="na-s">Add a next step with the reply date</span>';
  return `<section class="panel offers"><h2>Offers <small>${plural(O.length, 'offer')} · side by side</small></h2>
    <div class="tscroll"><table class="calib offer-t"><thead><tr><th scope="col">Company · Role</th><th scope="col">Pay</th><th scope="col">Location</th><th scope="col">After the internship</th><th scope="col">Answer by</th></tr></thead>
    <tbody>${O.map((a) => `<tr data-open="${a.id}"><td class="co"><button type="button" data-open="${a.id}">${esc(a.company)}</button><span class="sub2">${esc(a.role)}</span></td>
      <td>${payOf(a) ? `<b>${esc(payOf(a))}</b>${a.pay ? '' : '<span class="na-s">from the posting</span>'}` : `<button type="button" class="linkbtn" data-open="${a.id}">Add pay</button>`}${a.expectedPay ? `<span class="na-s">you asked ${esc(a.expectedPay)}</span>` : ''}</td>
      <td>${esc(a.location) || '<span class="na-s">—</span>'}</td><td>${path(a)}</td><td class="dt">${ans(a)}</td></tr>`).join('')}</tbody></table></div></section>`;
}
/* ---------- Contacts (DESIGN.md §16) ----------
   Every contact from every application in one table (Huntr / Teal / Careerflow keep a contact list beside the board).
   People are still edited inside their application, so there is one place for each fact. */
const CF = { all: ['All', () => true, 'Everyone'], due: ['Follow up', (x) => x.due, 'A follow-up date that is due within 3 days or past'], ref: ['Referred me', (x) => x.c.referred, 'People who referred you'] };
function contactList() {
  const out = [];
  for (const a of S.apps) for (const c of a.contacts || []) {
    if (!(c.name || c.email || c.link)) continue;
    const n = c.followUp ? daysFrom(c.followUp) : null;
    out.push({ c, a, n, due: n !== null && n <= 3 && !CLOSED.includes(a.status) });
  }
  for (const c of S.people || []) {
    if (!(c.name || c.email || c.link)) continue;
    const n = c.followUp ? daysFrom(c.followUp) : null;
    out.push({ c, a: null, n, due: n !== null && n <= 3 });
  }
  return out.sort((x, y) => (y.due - x.due) || ((x.n ?? 1e9) - (y.n ?? 1e9)) || String(y.c.contacted || '').localeCompare(String(x.c.contacted || '')) || String(x.c.name || '').localeCompare(String(y.c.name || '')));
}
/* Add a contact from the Contacts page: one button; the application is an optional field in the form, because many people
   (a recruiter at a career fair, an alum at a company with no opening yet) come before any application. */
function contactAdder(primary) {
  return `<div class="row c-adder"><button class="btn${primary ? ' primary' : ' sm'}" type="button" data-person-new="">Add contact</button></div>`;
}
const companyKey = (x) => norm(String(x || '').replace(/,?\s+(inc|llc|ltd|corp|corporation|co)\.?$/i, ''));
/* A contact form for people who are not (yet) part of one application. Choosing an application files the person under it,
   where the application drawer edits them from then on; "None" keeps them on the Contacts page. */
function personDialog(id, pre) {
  const p = (S.people || []).find((x) => x.id === id) || Object.assign({ name: '', title: '', company: '', email: '', link: '', note: '', contacted: '', followUp: '', referred: false }, pre || {});
  const A = S.apps.filter((a) => !CLOSED.includes(a.status)).sort((x, y) => String(x.company).localeCompare(String(y.company)));
  const match = (co) => A.filter((a) => co && companyKey(a.company) === companyKey(co));
  const appOpts = (co) => `<option value="">None: keep on the Contacts page</option>${(match(co).length ? match(co) : A).map((a) => `<option value="${a.id}">${esc(a.company)} · ${esc(a.role)}</option>`).join('')}`;
  const cos = [...new Set([...S.apps.map((a) => a.company), ...visibleListings().slice(0, 300).map((l) => l.company)].filter(Boolean))].sort();
  openDialog(`<form class="mbody" id="personForm" method="dialog" novalidate><h2 id="dlgTitle">${p.id ? 'Edit contact' : 'Add contact'}</h2>
    <div class="dgrid"><label class="field"><span>Name</span><input id="pName" type="text" autocomplete="off" value="${esc(p.name)}" placeholder="Priya Shah"></label>
      <label class="field"><span>Title <span class="hint">optional</span></span><input id="pTitle" type="text" value="${esc(p.title)}" placeholder="University Recruiter"></label>
      <label class="field"><span>Company</span><input id="pCo" type="text" list="pCoList" autocomplete="off" value="${esc(p.company)}" placeholder="Company"><datalist id="pCoList">${cos.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label class="field"><span>Application <span class="hint">optional</span></span><select id="pApp">${appOpts(p.company)}</select></label>
      <label class="field"><span>Email <span class="hint">optional</span></span><input id="pEmail" type="email" value="${esc(p.email)}" placeholder="name@company.com"></label>
      <label class="field"><span>LinkedIn or profile link <span class="hint">optional</span></span><input id="pLink" type="url" value="${esc(p.link)}" placeholder="https://www.linkedin.com/in/…"></label>
      <label class="field"><span>Last contacted</span><input id="pLast" type="date" value="${esc(p.contacted)}"></label>
      <label class="field"><span>Follow up on <span class="hint">shows on the Dashboard</span></span><input id="pFu" type="date" value="${esc(p.followUp)}"></label>
      <label class="field full"><span>Note <span class="hint">optional</span></span><textarea id="pNote" class="one" rows="2" placeholder="Met at the Rice career fair; said to apply by October">${esc(p.note)}</textarea></label>
      <label class="switch full"><input id="pRef" type="checkbox" ${p.referred ? 'checked' : ''}> Referred me</label></div>
    <div id="pErr" class="err" hidden role="alert"></div>
    <div class="mfoot">${p.id ? '<button class="btn ghost danger" type="button" data-person-rm>Delete</button>' : ''}<span class="spacer"></span><button class="btn ghost" type="button" data-close-dlg>Cancel</button><button class="btn primary" type="submit">${p.id ? 'Save' : 'Add contact'}</button></div></form>`);
  const f = $('#personForm');
  $('#pCo').addEventListener('change', () => { const v = $('#pApp').value; $('#pApp').innerHTML = appOpts($('#pCo').value); if ([...$('#pApp').options].some((o) => o.value === v)) $('#pApp').value = v; else if (match($('#pCo').value).length === 1) $('#pApp').value = match($('#pCo').value)[0].id; });
  if (!p.id && match(p.company).length === 1) $('#pApp').value = match(p.company)[0].id;
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = { name: $('#pName').value.trim(), title: $('#pTitle').value.trim(), company: $('#pCo').value.trim(), email: $('#pEmail').value.trim(), link: safeUrl($('#pLink').value.trim()) || '', note: $('#pNote').value.trim(), contacted: $('#pLast').value, followUp: $('#pFu').value, referred: $('#pRef').checked };
    const err = (m, el) => { const e2 = $('#pErr'); e2.textContent = m; e2.hidden = false; el.setAttribute('aria-invalid', 'true'); el.focus(); };
    if (!v.name && !v.email && !v.link) return err('Enter a name, an email or a profile link.', $('#pName'));
    if ($('#pLink').value.trim() && !v.link) return err('The profile link needs to be a full web address (https://…).', $('#pLink'));
    checkpoint();
    const app = S.apps.find((a) => a.id === $('#pApp').value);
    S.people = (S.people || []).filter((x) => x.id !== p.id);
    if (app) { (app.contacts = app.contacts || []).push(Object.assign({ id: uid() }, v)); if (v.referred) app.referral = true; }
    else S.people.push(Object.assign({ id: p.id || uid() }, v));
    save(); dlg.close(); render(); toast(`${v.name || 'Contact'} ${p.id ? 'saved' : 'added'}${app ? ` to ${app.company}` : ''}`, true);
  });
  const rm = f.querySelector('[data-person-rm]'); if (rm) rm.addEventListener('click', () => { checkpoint(); S.people = (S.people || []).filter((x) => x.id !== p.id); save(); dlg.close(); render(); toast(`${p.name || 'Contact'} deleted`, true); });
  setTimeout(() => $('#pName').focus(), 0);
}
/* Who could refer you: companies you are about to apply to (Saved, then Top priority) with nobody on your list yet.
   A referral is the strongest single signal you can add, and an alum of your school is the likeliest yes. */
function referralLeads(max) {
  const have = new Set([...S.apps.filter((a) => (a.contacts || []).some((c) => c.name || c.email || c.link)).map((a) => companyKey(a.company)), ...(S.people || []).map((p) => companyKey(p.company))]);
  const seen = new Set(), out = [];
  const add = (co, role, why) => { const k = companyKey(co); if (!k || have.has(k) || seen.has(k)) return; seen.add(k); out.push({ co, role, why }); };
  for (const a of savedApps()) add(a.company, a.role, 'Saved');
  for (const l of listingPicks()) add(l.company, l.role, 'Top priority');
  return out.slice(0, max);
}
function leadsPanel(empty) {
  const L = referralLeads(5); if (!L.length) return '';
  const me = HOOKS.profileIntro ? HOOKS.profileIntro() : null, school = (me && me.school) || '';
  const li = (co) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(co + (school ? ' ' + school : ''))}`;
  return `<section class="panel c-leads"><h2>Who could refer you <small>companies you are about to apply to, with nobody on your list yet</small></h2>
    <ul class="c-leads-l">${L.map((x) => `<li><span class="cl-co"><b>${esc(x.co)}</b><span class="sub">${esc(x.why)} · ${esc(x.role)}</span></span><a class="btn sm plain" href="${esc(li(x.co))}" target="_blank" rel="noopener noreferrer" title="LinkedIn people search: ${esc(x.co)}${school ? ' and ' + esc(school) : ''}">${school ? 'Find alumni' : 'Find people'} ↗</a><button class="btn sm" type="button" data-person-new="${esc(x.co)}">Add contact</button></li>`).join('')}</ul>
    ${empty ? '' : '<p class="hint">Applications with a referral are compared with cold ones in Insights once there are enough of each.</p>'}</section>`;
}
R.contacts = () => {
  const all = contactList();
  if (!all.length) return `<div class="panel empty-panel center"><svg class="ep-ic" viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 6.5a3 3 0 0 1 0 6M18 14.8c1.8.7 3 2.4 3.5 5.2"/></svg>
    <h2>No contacts yet</h2><p class="sub">Recruiters, referrals, alumni and interviewers you meet, with follow-up dates and who referred you. Follow-ups show on the Dashboard when they are due.</p>${contactAdder(true)}</div>${leadsPanel(true)}`;
  const f = CF[S.ui.cf] ? S.ui.cf : 'all', rows = all.filter(CF[f][1]);
  const bar = `<div class="toolbar" style="margin-bottom:12px"><div class="stagef" role="group" aria-label="Show contacts">${Object.entries(CF).map(([k, [l, fn, tip]]) => `<button type="button" data-cf="${k}" aria-pressed="${k === f}" title="${tip}">${l}<span class="c">${all.filter(fn).length}</span></button>`).join('')}</div><span class="grow"></span>${contactAdder(false)}</div>`;
  const ago = (d) => { const n = -daysFrom(d); return n <= 0 ? 'today' : n + 'd ago'; };
  const cols = [['name', 'Name'], ['co', 'Company · Role'], ['last', 'Last contacted'], ['fu', 'Follow up'], ['ref', 'Referred'], ['', '']];
  const tr = ({ c, a, n, due }) => `<tr><td class="co">${a ? `<button type="button" data-open="${a.id}" title="Open ${esc(a.company)} to edit ${esc(c.name || 'this contact')}">` : `<button type="button" data-person-edit="${esc(c.id)}" title="Edit ${esc(c.name || 'this contact')}">`}${esc(c.name || c.email || 'Unnamed')}</button><span class="sub2">${esc(c.title || '')}</span></td>
    <td>${a ? `<button type="button" class="linkbtn plainlink" data-open="${a.id}">${esc(a.company)}</button><span class="na-s">${esc(a.role)} · ${esc(LABEL[a.status])}</span>` : `${esc(c.company || '—')}<span class="na-s">no application yet</span>`}</td>
    <td class="dt">${c.contacted ? `${fmt(c.contacted)}<span class="na-s">${ago(c.contacted)}</span>` : '<span class="na-s">—</span>'}</td>
    <td class="dt">${c.followUp ? `<span class="${due ? 'due ' + (dueCls(n) || 'soon') : ''}">${fmt(c.followUp)}</span><span class="na-s">${dueText(n).toLowerCase()}</span>` : '<span class="na-s">—</span>'}</td>
    <td>${c.referred ? '<span class="pos-t" aria-label="Referred you">✓ Yes</span>' : '<span class="na-s">—</span>'}</td>
    <td class="acts-c"><div class="lacts ct-acts">${c.email ? `<a class="btn sm plain" href="mailto:${esc(c.email)}">Email</a>` : ''}${safeUrl(c.link) ? `<a class="btn sm plain" href="${esc(safeUrl(c.link))}" target="_blank" rel="noopener">Profile ↗</a>` : ''}<button class="btn sm" type="button" data-ct-log="${esc(a ? a.id : 'p')}|${esc(c.id)}" title="Set Last contacted to today${due ? ' and clear the follow-up date' : ''}">Contacted today</button></div></td></tr>`;
  const table = rows.length ? `<section class="tsec"><div class="tablewrap"><table class="t-contacts"><thead><tr>${cols.map(([k, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => cellLabels(tr(x), cols)).join('')}</tbody></table></div></section>`
    : `<div class="panel"><p class="empty">${f === 'due' ? 'No follow-ups due. Set a “Follow up on” date on a contact to see it here.' : 'Nobody is marked as a referral yet. Tick “Referred me” on a contact.'}</p></div>`;
  return bar + table + leadsPanel(false);
};

/* ---------- Insights (DESIGN.md §14, rebuilt §20) ----------
   Read the way an analyst would read a funnel with slow, censored outcomes:
   - Every sent application has one current outcome: reached an assessment or interview (progress), rejected,
     no reply after 30 days (or closed without one), or too early to tell (sent under 30 days ago, no reply yet).
   - Rates use decided applications only (everything except "too early"), so a burst of recent applications does
     not pull them down, and each rate shows its 95% range (Wilson), which is what a sample this size can tell you.
   - A rejection is a reply but not progress, so progress is the headline, never "replied".
   - Reply timing leaves out dates that were estimated (imported records), and says how many it left out. */
const REPLY_S = ['oa', 'interview', 'offer', 'rejected'], ADV_S = ['oa', 'interview', 'offer'];
const stageDate = (a, st) => { const h = (a.history || []).filter((x) => x.s === st).map((x) => x.d).sort()[0]; return h || (st === 'applied' ? a.applied || '' : ''); };
const sentOn = (a) => stageDate(a, 'applied');
const firstReply = (a) => REPLY_S.map((st) => stageDate(a, st)).filter(Boolean).sort()[0] || '';
const median = (xs) => { if (!xs.length) return null; const v = xs.slice().sort((x, y) => x - y), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const MATURE = 30; // when an application's result counts (Insights); giving up comes later, at quietLimit()
const sentAge = (a) => -daysFrom(sentOn(a) || iso(TODAY));
/* An imported reply date is a placeholder: marked est, or a Notion record whose reply falls on the day it was sent. */
const estReply = (a) => { const f = firstReply(a); return !!f && ((a.history || []).some((h) => h.d === f && h.est && REPLY_S.includes(h.s)) || (a.source === 'notion' && f === sentOn(a))); };
function outcomeOf(a) {
  if (ADV_S.some((st) => reached(a, st))) return 'adv';
  if (reached(a, 'rejected')) return 'rej';
  if (a.status === 'applied' && sentAge(a) < MATURE) return 'early';
  return 'none';
}
/* Outcomes (DESIGN.md §27): the one outcome you want is the only hue; a rejection is information, not an error, so it is dark
   gray, not red; "too early" is a hatch because it is not an outcome yet. Third field: CSS background; fourth: SVG fill. */
const HATCH_CSS = 'repeating-linear-gradient(135deg,var(--tertiary) 0 1.5px,var(--surface) 1.5px 4.5px);box-shadow:inset 0 0 0 1px var(--tertiary)';
const OUTCOMES = [['adv', 'Assessment or interview', 'var(--st-oa)', 'var(--st-oa)'], ['rej', 'Rejected', 'var(--ch-rej)', 'var(--ch-rej)'],
  ['none', `No reply after ${MATURE} days`, 'var(--ch-none)', 'var(--ch-none)'], ['early', `Too early: sent under ${MATURE} days ago`, HATCH_CSS, 'url(#iat-hatch)']];
const INS_PERIODS = [['30', '30 days'], ['90', '90 days'], ['all', 'Season']];
function insPeriod() { const k = (S.ui && S.ui.insP) || 'all'; return INS_PERIODS.some(([x]) => x === k) ? k : 'all'; }
function insStats(A) {
  const g = { adv: 0, rej: 0, none: 0, early: 0 }; for (const a of A) g[outcomeOf(a)]++;
  const dec = g.adv + g.rej + g.none;
  const waits = A.filter((a) => firstReply(a) && !estReply(a)).map((a) => { const d0 = parse(sentOn(a)), d1 = parse(firstReply(a)); return d0 && d1 ? Math.max(0, Math.round((d1 - d0) / 864e5)) : null; }).filter((x) => x !== null);
  return Object.assign(g, { n: A.length, dec, advR: dec ? g.adv / dec : null, ci: dec ? C.wilson(g.adv, dec) : null, rejR: dec ? g.rej / dec : null,
    oa: A.filter((a) => reached(a, 'oa')).length, iv: A.filter((a) => reached(a, 'interview') || reached(a, 'offer')).length, off: A.filter((a) => reached(a, 'offer')).length,
    med: median(waits), nWaits: waits.length, est: A.filter(estReply).length, waiting: A.filter((a) => a.status === 'applied').length });
}
function insRange(k) {
  if (k === 'all') return { from: '', to: iso(TODAY), prevFrom: null, prevTo: null };
  const N = +k, d = (n) => { const x = new Date(TODAY); x.setDate(x.getDate() - n); return iso(x); };
  return { from: d(N - 1), to: iso(TODAY), prevFrom: d(2 * N - 1), prevTo: d(N) };
}
const inRange = (a, f, t) => { const d = sentOn(a); return d && (!f || d >= f) && d <= t; };
function insDelta(cur, prev, kind) {
  if (cur === null || prev === null || prev === undefined) return '';
  const diff = kind === 'rate' ? Math.round((cur - prev) * 100) : kind === 'days' ? Math.round(cur - prev) : cur - prev;
  if (!diff) return '<span class="dl0">same as before</span>';
  const up = diff > 0, unit = kind === 'rate' ? ' pts' : kind === 'days' ? (Math.abs(diff) === 1 ? ' day' : ' days') : '';
  return `<span class="dl0"><span aria-hidden="true">${up ? '↑' : '↓'}</span><span class="sr">${up ? 'up' : 'down'}</span> ${Math.abs(diff)}${unit} vs. previous</span>`;
}
const pct0 = (x) => x === null ? '—' : Math.round(x * 100) + '%';
/* A rate is shown only from this many decided applications; below it the honest answer is "too few to tell" (DESIGN.md §27). */
const RATE_MIN_N = 10;
/* A typical reply time needs at least this many replies; with fewer, one fast or slow reply is the whole answer. */
const MED_MIN_N = 5;
const ciText = (ci) => ci ? `${Math.round(ci[0] * 100)}–${Math.round(ci[1] * 100)}%` : '';
/* "0 of 37": with no successes the honest statement is an upper bound (the 95% Wilson upper limit). */
function rateLine(k, n, ci) {
  if (!n) return 'No decided applications yet';
  return k ? `${k} of ${n} · likely ${ciText(ci)}` : `0 of ${n} · likely under ${Math.max(1, Math.round(ci[1] * 100))}%`;
}
R.insights = () => {
  const A = S.apps, appliedA = A.filter((a) => reached(a, 'applied')), applied = appliedA.length;
  if (!applied) return `<div class="panel"><p class="empty">Insights appear after your first application. Mark one as applied from Applications or a job page.</p></div>`;
  const k = insPeriod(), R0 = insRange(k), label = (INS_PERIODS.find(([x]) => x === k) || [])[1];
  const cur = appliedA.filter((a) => inRange(a, R0.from, R0.to)), prev = R0.prevFrom ? appliedA.filter((a) => inRange(a, R0.prevFrom, R0.prevTo)) : null;
  const c = insStats(cur), p = prev ? insStats(prev) : null, season = insStats(appliedA);
  const seeSeason = k !== 'all' && season.dec >= RATE_MIN_N ? '<button type="button" class="linkbtn see-season" data-insp="all">See the season ›</button>' : '';
  const seg = `<div class="segctl ins-seg" role="group" aria-label="Period">${INS_PERIODS.map(([x, l]) => `<button type="button" data-insp="${x}" aria-pressed="${x === k}">${l}</button>`).join('')}</div>`;
  const tile = (v, l, d, tip, cls) => `<div role="listitem" title="${esc(tip)}"${cls ? ` class="${cls}"` : ''}><b class="mono">${v}</b><span>${l}</span>${d ? `<small>${d}</small>` : ''}</div>`;
  /* One bar, four parts: the whole period at a glance, with the counts in the legend. */
  /* When most of the period is still "too early", a bar of hatching says nothing: draw only what has a result, and say the rest in words. */
  const mostlyEarly = c.n && c.early > c.n / 2, decN = c.n - c.early, barO = OUTCOMES.filter(([o]) => !(mostlyEarly && o === 'early'));
  /* A bar of shares needs enough applications behind it: one rejection drawn full width reads as "everything fails". */
  const barN = mostlyEarly ? decN : c.n, showBar = barN >= RATE_MIN_N;
  const mix = c.n ? `${showBar ? `<div class="omix" role="img" aria-label="${barO.map(([o, l]) => `${l}: ${c[o]}`).join(', ')}">${barO.map(([o, l, col]) => c[o] ? `<span style="flex:${c[o]};background:${col}" title="${esc(l)}: ${c[o]}"></span>` : '').join('')}</div>` : ''}
    ${mostlyEarly && decN && showBar ? `<p class="omix-note">The bar shows the ${plural(decN, 'application')} with a result; the other ${c.early} are too early to tell.</p>` : !showBar && c.n ? `<p class="omix-note">${decN ? `${plural(decN, 'application has', 'applications have')} a result so far` : 'No results yet'}${c.early ? `; ${c.early} ${c.early === 1 ? 'is' : 'are'} too early to tell` : ''}. The share bar appears from ${RATE_MIN_N}.</p>` : ''}
    <div class="legend omix-l">${OUTCOMES.map(([o, l, col]) => `<span><i style="background:${col}"></i>${esc(l)} <b class="mono">${c[o]}</b></span>`).join('')}</div>` : '';
  const kpis = `<div class="outcomes ins-kpi" role="list">
    ${tile(c.n, 'sent', p ? insDelta(c.n, p.n) : '', 'Applications marked applied in this period')}
    ${c.dec >= RATE_MIN_N ? tile(pct0(c.advR), 'advanced', rateLine(c.adv, c.dec, c.ci) + (p && p.dec >= RATE_MIN_N ? ' · ' + insDelta(c.advR, p.advR, 'rate').replace(/<[^>]+>/g, '') : ''), `Advanced = reached an online assessment or an interview. Of the ${c.dec} decided applications (sent ${MATURE}+ days ago or already answered). The range is the 95% interval for a sample this size.`, c.adv ? 'pos' : '')
      : tile('—', 'advanced', (c.dec ? `${c.adv} of ${c.dec} decided · too few to tell` : 'none decided yet') + seeSeason, `Advanced = reached an online assessment or an interview. A rate appears from ${RATE_MIN_N} decided applications (sent ${MATURE}+ days ago or already answered). With fewer, one reply moves it by ${c.dec ? Math.round(100 / c.dec) : 100} points.`)}
    ${c.dec >= RATE_MIN_N ? tile(pct0(c.rejR), 'rejected', `${c.rej} of ${c.dec} decided`, 'A reply, but not progress')
      : tile('—', 'rejected', (c.dec ? `${c.rej} of ${c.dec} decided · too few to tell` : 'none decided yet') + seeSeason, `A rate appears from ${RATE_MIN_N} decided applications.`)}
    ${tile(c.med === null || c.nWaits < MED_MIN_N ? '—' : Math.round(c.med) + (Math.round(c.med) === 1 ? ' day' : ' days'), 'to a reply, typically', c.nWaits && c.nWaits < MED_MIN_N ? `${plural(c.nWaits, 'reply', 'replies')} so far · too few to tell` : c.nWaits ? `median of ${plural(c.nWaits, 'reply', 'replies')}${c.est ? ` · ${c.est} estimated left out` : ''}` : c.est ? `${c.est} estimated dates left out` : '', 'Median days from applying to the first reply (assessment, interview or rejection). Imported dates that were estimated are left out.')}
    ${tile(c.early, 'too early to tell', c.early ? `sent under ${MATURE} days ago` : '', `Applied under ${MATURE} days ago and no reply yet. They join the rates once they are ${MATURE} days old or get a reply.`)}</div>
    ${mix}`;
  /* Funnel of progress only (a rejection is not a stage), each step from the one before. */
  const st = [['Sent', c.n], ['Assessment or further', c.adv], ['Interview', c.iv], ['Offer', c.off]];
  let worst = null;
  const frows = st.map(([l, v], i) => {
    const fromPrev = i ? (st[i - 1][1] ? v / st[i - 1][1] : null) : null;
    if (i && st[i - 1][1] >= 3 && fromPrev !== null && (!worst || fromPrev < worst.r)) worst = { r: fromPrev, a: st[i - 1][0], b: l };
    return `<div class="frow${v ? '' : ' zero'}"><span>${l}</span><div class="fbar" aria-hidden="true">${v ? `<span style="width:${Math.max(3, c.n ? v / c.n * 100 : 0)}%"></span>` : ''}</div><span class="num"><b>${v}</b>${i && c.n ? ` · ${pct0(v / c.n)} of sent` : ''}</span><span class="num conv">${i > 1 ? (fromPrev === null ? '—' : pct0(fromPrev) + ' from ' + st[i - 1][0].toLowerCase().replace(' or further', '')) : ''}</span></div>`;
  }).join('');
  const advice = (w) => w.a === 'Sent' ? 'This is the resume screen: aim at stronger fits, tailor to the required skills, apply in the first week, and look for referrals.' : w.b === 'Interview' ? 'Assessments are where they stop: practice timed problems for your tracks.' : w.b === 'Offer' ? 'Interviews are where they stop: a mock interview for your track may help.' : '';
  const funnel = `<section class="panel"><h2>Where applications stop <small>${label.toLowerCase()} · ${plural(c.n, 'application')} sent</small></h2>
    ${c.n ? `<div class="funnel ins-funnel">${frows}</div>${worst && worst.r < 1 ? `<p class="ins-call"><b>Biggest drop: ${esc(worst.a)} → ${esc(worst.b)}</b> · ${pct0(1 - worst.r)} do not move on${c.early && worst.a === 'Sent' ? ` (${c.early} still too early to tell)` : ''}. ${advice(worst)}</p>` : ''}` : '<p class="empty">No applications sent in this period.</p>'}</section>`;
  /* Cohorts: each week's applications, coloured by what has happened to them since. Pace and results in one chart. */
  const W = 12, start = weekStart(); start.setDate(start.getDate() - 7 * (W - 1));
  const wk = Array.from({ length: W }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + 7 * i); return { d, c: 0, seg: { adv: 0, rej: 0, none: 0, early: 0 } }; });
  const wi = (s) => { const d = parse(s); if (!d) return -1; const i = Math.floor((d - start) / (7 * 864e5)); return i >= 0 && i < W ? i : -1; };
  for (const a of appliedA) { const i = wi(sentOn(a)); if (i >= 0) { wk[i].c++; wk[i].seg[outcomeOf(a)]++; (wk[i].apps = wk[i].apps || []).push(a); } }
  /* Changes worth comparing before and after: each day a base resume was saved (Documents). */
  const marks = []; for (const ev of (HOOKS.changeEvents ? HOOKS.changeEvents() : [])) { const i = wi(ev.d); if (i < 0) continue; const m = marks.find((x) => x.i === i); if (m) { if (!m.what.includes(ev.what)) m.what.push(ev.what); } else marks.push({ i, d: ev.d, what: [ev.what] }); }
  const selKey = UI.insWeek && wk.some((w) => iso(w.d) === UI.insWeek && w.c) ? UI.insWeek : '';
  UI.week = { wk, goalW: Math.max(0, +S.settings.weeklyGoal || 0), stacked: true, marks, sel: selKey };
  const last4 = wk.slice(-4).reduce((t, w) => t + w.c, 0), prev4 = wk.slice(-8, -4).reduce((t, w) => t + w.c, 0);
  const activity = `<section class="panel chart"><h2>Applications by week sent <small>last 12 weeks · ${last4} in the last 4 weeks${prev4 || last4 ? ` (${prev4} in the 4 before)` : ''}</small></h2>
    <div id="weekChart" class="chartbox">${weekSvg(880)}</div>
    <div class="legend">${OUTCOMES.filter(([o]) => wk.some((w) => w.seg[o])).map(([, l, col]) => `<span><i style="background:${col}"></i>${esc(l)}</span>`).join('')}${UI.week.goalW ? (UI.week.goalW <= Math.max(...wk.map((w) => w.c)) * 1.25 ? `<span><i class="dash"></i>Goal ${UI.week.goalW}/week</span>` : `<span class="sub">Goal ${UI.week.goalW}/week, above this scale</span>`) : ''}${marks.length ? '<span><i class="mk" aria-hidden="true"></i>Base resume changed</span>' : ''}</div>
    ${selKey ? weekDetail(wk.find((w) => iso(w.d) === selKey)) : `<details class="why chart-why"><summary>How to read this chart</summary><p>Each bar is one week’s applications, colored by what has happened to them since; select a bar to see them. The heights are exact counts. The colors are not final until an application is ${MATURE} days old, so recent weeks are mostly hatched “too early”: read results from the older weeks${marks.length ? '. A ▼ marks a base resume change; weeks before and after it differ in more than the resume (season, which roles), so treat a difference as a hint, not proof' : ''}.</p></details>`}</section>`;
  /* Waiting for a reply, by age: what to follow up on and what to close. */
  const fu = +S.settings.followUpDays || 14, waitA = appliedA.filter((a) => a.status === 'applied');
  const age = (a) => sentAge(a);
  /* Buckets cut at your own marks: follow up after followUpDays, close as No response after staleDays. */
  const ql = quietLimit(), fuD = Math.min(fu, ql - 1);
  const buckets = [['0–7 days', 0, 7], [`8–${fuD} days`, 8, fuD], [`${fuD + 1}–${ql - 1} days`, fuD + 1, ql - 1], [`${ql}+ days`, ql, 1e9]].filter(([, lo, hi]) => hi >= lo).map(([l, lo, hi]) => ({ l, lo, hi, n: waitA.filter((a) => age(a) >= lo && age(a) <= hi).length }));
  const wmax = Math.max(1, ...buckets.map((b) => b.n)), dueFu = waitA.filter((a) => age(a) >= fu && !(a.followLog || []).length).length, old = waitA.filter((a) => age(a) >= quietLimit()).length;
  const all = insStats(appliedA);
  const waiting = `<section class="panel"><h2>Waiting for a reply <small>${plural(waitA.length, 'open application')} · by days since you applied${all.med !== null ? ` · replies usually come within ${Math.round(all.med)} days` : ''}</small></h2>
    ${waitA.length ? `<div class="ins-age">${buckets.map((b) => `<div class="ag${b.lo >= ql ? ' old' : b.lo > fuD ? ' due' : ''}" title="${b.lo >= ql ? 'Past your close-as-No-response mark' : b.lo > fuD ? 'Past your follow-up mark' : ''}"><span class="ag-l">${b.l}</span><div class="fbar" aria-hidden="true">${b.n ? `<span style="width:${Math.max(4, b.n / wmax * 100)}%"></span>` : ''}</div><b class="mono">${b.n}</b></div>`).join('')}</div>
    <div class="row ins-acts">${dueFu ? `<span class="sub">${plural(dueFu, 'application')} past your ${fu}-day follow-up mark with no follow-up logged.</span><a class="btn sm" href="#dashboard">Follow up on the Dashboard</a>` : '<span class="sub">Nothing past your follow-up mark.</span>'}${old ? `<button type="button" class="btn sm ghost" data-action="cleanup">Close ${old} quiet ${old === 1 ? 'one' : 'ones'}…</button>` : ''}</div>`
    : '<p class="empty">Nothing waiting: every application has a reply or is closed.</p>'}</section>`;
  return `<div class="ins-page">
    <div class="ins-head">${seg}<span class="sub">${k === 'all' ? 'All applications this season' : `Applications sent ${fmt(R0.from)} – ${fmt(R0.to)}, compared with the ${k} days before`}</span><span class="grow"></span><button type="button" class="btn sm" data-action="ins-print" title="Print or save as PDF, for a career advisor or mentor">Export PDF</button></div>
    <p class="print-only ins-print-h">Internship Tracker · Insights · ${esc(label)} · ${fmt(iso(TODAY))}</p>
    ${offerCompare()}
    <section class="panel"><h2>Results <small>${label.toLowerCase()} · rates count applications sent ${MATURE}+ days ago or already answered</small></h2>${kpis}</section>
    ${activity}
    ${waiting}
    ${HOOKS.payInsights ? HOOKS.payInsights(appliedA) : ''}
    ${planPanel(appliedA)}
    ${st.slice(1).some(([, v]) => v) ? funnel : ''}
    ${insightsPanel()}
    <details class="panel ins-about"><summary><h2>About these numbers <small>data gaps, scoring check and the raw data · for tuning and your own analysis</small></h2></summary>
      <div class="ins-about-b">${dataQualityPanel(appliedA)}${agreementPanel()}
      <section class="panel ins-raw"><h2>Raw data <small>one row per sent application, the fields these charts use</small></h2>
        <p class="sub">For your own analysis in Python, R or a spreadsheet: outcome, dates, days to the first reply, track, source, referral, tailoring and Fit. Dates you did not record stay empty; estimated reply dates are flagged.</p>
        <div class="row"><button type="button" class="btn sm" data-action="ins-csv">Download data (.csv)</button></div></section></div></details>
  </div>`;
};
/* One week's applications, opened from its bar: what each became, with what you sent. */
function weekDetail(w) {
  if (!w || !w.apps) return '';
  const end = new Date(w.d); end.setDate(end.getDate() + 6);
  const oc = Object.fromEntries(OUTCOMES.map(([o, l, col]) => [o, [l, col]]));
  const short = { adv: 'Assessment or interview', rej: 'Rejected', none: 'No reply', early: 'Too early' };
  const rows = w.apps.slice().sort((x, y) => sentOn(x).localeCompare(sentOn(y))).map((a) => { const o = outcomeOf(a), v = eligOf(a), t = tailoredOf(a);
    return `<tr><td class="co"><button type="button" data-open="${a.id}" title="Open ${esc(a.company)}">${esc(a.company)}</button><span class="sub2">${esc(a.role)}</span></td>
      <td>${a.track ? `<span class="chip tag">${esc(a.track)}</span>` : '<span class="na-s">—</span>'}</td>
      <td>${v && v.total !== null ? `<span class="mono">${v.total}</span>` : '<span class="na-s" title="Not analyzed">—</span>'}</td>
      <td>${t === true ? 'Tailored' : t === false ? 'Base' : '<span class="na-s">—</span>'}</td>
      <td class="dt">${fmt(sentOn(a))}</td>
      <td><span class="oc-t"><i style="background:${oc[o][1]}" aria-hidden="true"></i>${short[o]}</span></td></tr>`; }).join('');
  return `<div class="wk-detail" id="wkDetail"><div class="wk-h"><b>Week of ${fmt(iso(w.d))}</b><span class="sub">${plural(w.c, 'application')} sent ${fmt(iso(w.d))} – ${fmt(iso(end))}</span><span class="grow"></span><button type="button" class="btn sm ghost" data-wk-close>Done</button></div>
    <div class="tscroll"><table class="calib wk-t"><thead><tr><th scope="col">Company · Role</th><th scope="col">Track</th><th scope="col">Fit</th><th scope="col">Resume</th><th scope="col">Sent</th><th scope="col">Outcome</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
/* Plan: what the current pace and rate add up to over the next four weeks, and how much the rate can be trusted. */
function planPanel(appliedA) {
  const s = insStats(appliedA); if (s.n < 5) return '';
  const start = weekStart(); start.setDate(start.getDate() - 21);
  const last4 = appliedA.filter((a) => { const d = parse(sentOn(a)); return d && d >= start; }).length, pace = Math.round(last4 / 4 * 10) / 10;
  const goalW = +S.settings.weeklyGoal || 0, next = Math.round(pace * 4);
  const lo = s.ci ? s.ci[0] : 0, hi = s.ci ? s.ci[1] : 0;
  const expect = (n, r) => Math.round(n * r);
  const line1 = `You sent <b>${pace}</b> a week over the last 4 weeks${goalW ? ` (goal ${goalW})` : ''}. At that pace: about <b>${next}</b> more in the next 4 weeks${s.early ? `, plus ${s.early} still too early to tell` : ''}.`;
  const line2 = !s.dec ? 'Your first results arrive about a month after you start applying.'
    : s.dec < RATE_MIN_N ? `${plural(s.dec, 'application has', 'applications have')} been decided so far (${s.adv} reached an assessment or interview). A projection appears from ${RATE_MIN_N}, when one reply no longer swings the rate.`
    : s.adv ? `At your season rate (${pct0(s.advR)}, likely ${ciText(s.ci)}), those ${next + s.early} would bring roughly <b>${expect(next + s.early, lo)}–${expect(next + s.early, hi)}</b> assessments or interviews.`
    : `Across the season, none of ${s.dec} decided applications has reached an assessment yet, so the true rate is likely under ${Math.max(1, Math.round(hi * 100))}%. Sending more of the same alone is unlikely to change that; look at what differs in the applications that do progress (What is linked to progress, below) before adding volume.`;
  const need = s.dec >= RATE_MIN_N && s.adv && s.advR ? Math.ceil(3 / s.advR) : null;
  return `<section class="panel ins-plan"><h2>Plan <small>next 4 weeks · pace from the last 4 weeks, rate from the whole season (${plural(s.dec, 'decided application')})</small></h2>
    <p>${line1}</p><p>${line2}</p>${need ? `<p class="hint">For 3 interviews at your current rate you would need about ${need} decided applications in total.</p>` : ''}</section>`;
}
/* Data check: the gaps that make the numbers above less accurate, each with a way to fix it. */
function dataQualityPanel(appliedA) {
  const rows = [
    [appliedA.filter(estReply).length, 'reply dates were estimated on import', 'They are left out of reply timing. Set the real date in the application’s history if you know it.'],
    [appliedA.filter((a) => !a.posted).length, 'have no posting date', 'Without it the “When you applied” comparison cannot use them.'],
    [appliedA.filter((a) => !a.track).length, 'have no track', 'Set a track so they count in the track comparison.'],
    [Store.mode === 'file' ? appliedA.filter((a) => tailoredOf(a) === null).length : 0, 'have no resume recorded in the tracker', 'The tailored vs. not comparison only counts resumes made or attached here.'],
  ].filter(([n]) => n);
  if (!rows.length) return '';
  return `<section class="panel ins-dq"><h2>Data quality <small>${plural(appliedA.length, 'sent application')} · gaps that make these numbers less accurate</small></h2>
    <ul class="dq-l">${rows.map(([n, l, t]) => `<li><b class="mono">${n}</b><span>${esc(l)}<span class="sub">${esc(t)}</span></span></li>`).join('')}</ul></section>`;
}
/* ---------- listings left out for degree level: a spot check ----------
   The degree tags come from the feed (Simplify) and can be wrong ("Bachelor's" on a posting that says "Bachelor's or
   higher"), so every hidden listing can be opened, shown in New listings, or saved anyway. */
function degreeHiddenAll() {
  const seen = new Set(), out = [];
  for (const l of [...(UI.degreeHiddenList || []), ...(F.degreeHidden || [])]) {
    const k = listingKey(l); if (seen.has(k) || findDup(l.company, l.role, l.url)) continue; seen.add(k);
    out.push(Object.assign({ inFeed: (UI.degreeHiddenList || []).includes(l) }, l));
  }
  return out.sort((a, b) => (b.posted || '').localeCompare(a.posted || ''));
}
function showDegreeHidden() {
  const L = degreeHiddenAll(), deg = HOOKS.degreePursuing ? HOOKS.degreePursuing() : '';
  const row = (l, i) => `<li class="dh-row"><div class="dh-main"><b>${esc(l.company)}</b> <span>${esc(l.role)}</span>
      <div class="sub">${(C.degreesOf(l) || []).map((d) => `<span class="chip tag">${esc(d)}</span>`).join(' ')}${[l.location || (l.locations || [])[0] || '', l.posted ? ago(l.posted) : ''].filter(Boolean).map((x) => ' · ' + esc(x)).join('')}</div></div>
    <div class="dh-acts">${l.url ? `<a class="btn sm ghost" href="${esc(l.url)}" target="_blank" rel="noopener">Posting ↗</a>` : ''}${l.inFeed ? `<button class="btn sm" type="button" data-dh-show="${i}">Show in listings</button>` : `<button class="btn sm" type="button" data-dh-save="${i}">Save anyway</button>`}</div></li>`;
  openDialog(`<div class="mbody"><h2 id="dlgTitle">Hidden for degree level <small class="sub">${L.length}</small></h2>
    <p class="sub">These name only degree levels other than ${deg ? `the ${esc(deg)}'s you are pursuing` : 'yours'} (for example Bachelor's only), so they are left out of New listings. The tags come from the job feed and can be wrong: open a few postings, and if one also accepts ${deg ? esc(deg) + "'s" : 'your degree'} students, show or save it.</p>
    ${L.length ? `<ul class="dh-list">${L.map(row).join('')}</ul>` : '<p class="empty">Nothing is hidden right now.</p>'}
    <div class="mfoot"><button class="btn primary" type="button" data-close>Done</button></div></div>`, 'tbd');
  UI.dhList = L;
  const first = $('#dlg [data-close]'); if (first) first.focus();
}
document.addEventListener('click', (e) => {
  const sh = e.target.closest('#dlg [data-dh-show]'), sv = e.target.closest('#dlg [data-dh-save]');
  if (!sh && !sv) return;
  const l = (UI.dhList || [])[+(sh || sv).dataset[sh ? 'dhShow' : 'dhSave']]; if (!l) return;
  checkpoint(true);
  if (sh) { S.settings.degreeAllow = [...new Set([...(S.settings.degreeAllow || []), listingKey(l)])]; UI.scoredRev++; save(); $('#dlg').close(); render(); return toast(`${l.company} is back in New listings`, true); }
  const a = blankApp({ company: l.company, role: l.role, track: inferTrack(l.role), location: l.location || '', url: safeUrl(l.url), posted: l.posted || '', source: 'simplify',
    notes: `Saved although the feed lists it for ${(C.degreesOf(l) || []).join(' / ')} students; check that the posting accepts your degree.`, history: [{ s: 'saved', d: iso(TODAY) }] });
  S.apps.push(a); UI.scoredRev++; save(); $('#dlg').close(); render(); toast(`${l.company} saved to Applications`, true);
});
/* ---------- data cleanup: keep the counts honest ----------
   1) Applied with no reply for 30+ days (and not snoozed): close as "No response" in one step, with Undo.
   2) Open applications without any score: no posting text was saved, so they cannot be scored; link to their job page. */
/* "Quiet" means the same everywhere: no reply for staleDays (Settings › Goals and reminders, default 45). */
const quietLimit = () => Math.max(14, +S.settings.staleDays || 45);
function cleanupLists() {
  const REPLY = ['oa', 'interview', 'offer', 'rejected'];
  /* Counted from the day you applied (a follow-up is your move, not a reply), as on the Insights page. */
  const since = (a) => { const h = a.history.find((x) => x.s === 'applied'); const d = h ? h.d : a.applied; return d ? -daysFrom(d) : 0; };
  const quiet = S.apps.filter((a) => a.status === 'applied' && !REPLY.some((r) => reached(a, r)) && since(a) >= quietLimit()).sort((a, b) => since(b) - since(a));
  const unscored = S.apps.filter((a) => !CLOSED.includes(a.status) && !appScore(a));
  return { quiet, unscored, since };
}
function showCleanup() {
  const { quiet, unscored, since } = cleanupLists();
  const q = quiet.map((a) => `<li class="dh-row"><label class="dh-main cl-pick"><input type="checkbox" data-cl="${esc(a.id)}" ${snoozed(a) ? '' : 'checked'}> <span><b>${esc(a.company)}</b> <span>${esc(a.role)}</span><span class="sub"> · applied ${since(a)} days ago${(a.followLog || []).length ? ` · followed up ${esc(fmt(a.followedUp))}` : ''}${snoozed(a) ? ` · you chose to keep it until ${esc(fmt(a.snoozeUntil))}` : ''}</span></span></label></li>`).join('');
  const u = unscored.map((a) => `<li class="dh-row"><div class="dh-main"><b>${esc(a.company)}</b> <span>${esc(a.role)}</span><div class="sub">${esc(LABEL[a.status])}${a.source === 'notion' ? ' · imported from Notion' : ''}</div></div>
      <div class="dh-acts"><a class="btn sm" href="${jobHref(a.id)}" data-close-dlg>Add the description</a></div></li>`).join('');
  openDialog(`<div class="mbody"><h2 id="dlgTitle">Clean up your data</h2>
    <p class="sub">Rates on the Insights page count every open application. Long-quiet ones and ones with no posting saved make them less reliable. Nothing changes until you press a button, and Undo works.</p>
    ${(() => { const st = staleSaved(); return st.length ? `<section><h3>Saved, never sent, posted ${maxPostAge()}+ days ago <small class="sub">${st.length}</small></h3>
      <p class="sub">Close them as “Missed deadline”. They stay in Closed; reopen one from its ⋯ menu if you still want it.</p>
      <ul class="dh-list">${st.map(({ a, n }) => `<li class="dh-row"><label class="dh-main cl-pick"><input type="checkbox" data-co="${esc(a.id)}" checked> <span><b>${esc(a.company)}</b> <span>${esc(a.role)}</span><span class="sub"> · posted ${n} days ago</span></span></label></li>`).join('')}</ul>
      <div class="row"><button class="btn primary sm" type="button" data-co-close>Close ${st.length === 1 ? 'it' : 'selected'}</button></div></section>` : ''; })()}
    <section><h3>No reply for ${quietLimit()}+ days <small class="sub">${quiet.length}</small></h3>
      ${quiet.length ? `<p class="sub">Close them as “No response”. Most employers that have not answered in a month will not. They stay in Closed and still count in your rates; reopen one any time from its ⋯ menu.</p>
      <ul class="dh-list">${q}</ul><div class="row"><button class="btn sm" type="button" data-cl-all>Select all</button><button class="btn sm" type="button" data-cl-none>Select none</button><button class="btn primary sm" type="button" data-cl-close>Close selected as No response</button></div>` : '<p class="empty">None.</p>'}</section>
    <section><h3>Open, with no score <small class="sub">${unscored.length}</small></h3>
      ${unscored.length ? `<p class="sub">No posting text is saved for these, so neither a priority nor a Fit can be computed. Open each and paste the description (or analyze it if the link still works).</p><ul class="dh-list">${u}</ul>` : '<p class="empty">None: every open application has a score.</p>'}</section>
    <div class="mfoot"><button class="btn" type="button" data-close>Done</button></div></div>`, 'tbd');
  const f = $('#dlg [data-close]'); if (f) f.focus();
}
document.addEventListener('click', (e) => {
  const t = e.target; if (!t.closest || !t.closest('#dlg')) return;
  if (t.closest('[data-close-dlg]')) { $('#dlg').close(); return; }
  if (t.closest('[data-cl-all]') || t.closest('[data-cl-none]')) { const on = !!t.closest('[data-cl-all]'); $$('#dlg [data-cl]').forEach((c) => { c.checked = on; }); return; }
  if (t.closest('[data-co-close]')) {
    const ids = $$('#dlg [data-co]').filter((c) => c.checked).map((c) => c.dataset.co); if (!ids.length) return toast('Nothing selected');
    checkpoint(); let n = 0;
    for (const a of S.apps) if (ids.includes(a.id) && a.status === 'saved') { setStatus(a, 'missed'); n++; }
    save(); $('#dlg').close(); render(); return toast(`${plural(n, 'saved job')} closed as Missed deadline`, true);
  }
  if (t.closest('[data-cl-close]')) {
    const ids = $$('#dlg [data-cl]').filter((c) => c.checked).map((c) => c.dataset.cl); if (!ids.length) return toast('Nothing selected');
    checkpoint(); let n = 0;
    for (const a of S.apps) if (ids.includes(a.id) && a.status === 'applied') { setStatus(a, 'ghosted'); n++; }
    save(); $('#dlg').close(); render(); toast(`${plural(n, 'application')} closed as No response`, true);
  }
});
/* ---------- what is working (descriptive, from your own applications) ---------- */
/* true / false only when the tracker holds a resume for the job; unknown otherwise (many early resumes were made outside it). */
/* The studio index stores the resume kind as text: 'ai' (tailored by Claude for this posting) or 'base' (master). */
const tailoredOf = (a) => { if (Store.mode !== 'file') return null; const k = kitOf(a); return k && k.resume ? k.resume === 'ai' : null; };
function insightTips(I0) {
  const T = I0.total, tips = [], lev = (k) => I0.levers.find((x) => x.key === k) || { groups: [] }, grp = (k, g) => lev(k).groups.find((x) => x.k === g);
  /* What the advice can point at depends on what you already do: tailoring you do every time is not the gap. */
  const tl0 = grp('resume', 'tailored'), ms0 = grp('resume', 'master'), tN = tl0 ? tl0.n : 0, rN = tN + (ms0 ? ms0.n : 0);
  const mostlyTailored = rN >= 5 && tN / rN >= 0.8;
  const applied = S.apps.filter((a) => (a.history || []).some((h) => h.s === 'applied')).map((a) => eligOf(a)).filter((v) => v && v.total !== null);
  const weak = applied.filter((v) => v.verdict === 'blocked' || v.total < 60).length;
  const levers = [!grp('referral', 'ref') ? 'referrals (none logged yet)' : '', applied.length >= 5 && weak ? `aiming at stronger fits (${weak} of your ${applied.length} analyzed applications have Fit under 60 or fail a requirement)` : '', 'applying in the first days after posting'].filter(Boolean);
  if (T.n >= 20 && T.adv === 0) tips.push(['bad', mostlyTailored
    ? `No assessment or interview yet from ${T.n} decided applications${T.rep ? ` (${T.rep} replies, all rejections)` : ''}, though ${tN} of ${rN} resumes in the tracker were tailored to the posting, so tailoring alone is not the gap. Levers left: ${levers.join('; ')}.`
    : `No assessment or interview yet from ${T.n} decided applications${T.rep ? ` (${T.rep} replies, all rejections)` : ''}. At this volume the resume screen is the likely bottleneck: tailor each resume to the posting’s required skills, and work on ${levers.join('; ')}.`]);
  else if (T.n >= 20 && T.adv / T.n < 0.05) tips.push(['warn', `${T.adv} of ${T.n} decided applications reached an assessment or interview. Fewer, better-targeted applications usually beat volume: ${levers.join('; ')}.`]);
  if (T.n >= 10 && !grp('referral', 'ref')) tips.push(['warn', 'None of your applications has a referral logged. Add the people you reach out to under Contacts on an application, and tick “Referred me” when they refer you, to see whether referrals change your results.']);
  const tl = grp('resume', 'tailored'), ms = grp('resume', 'master');
  if (T.n >= 10 && (!tl || tl.n < 5) && ms && ms.n >= 5) tips.push(['warn', `Of the ${(tl ? tl.n : 0) + ms.n} applications with a resume in the tracker, ${tl ? tl.n : 0} used one tailored to the posting. Tailor the next few so this panel can compare.`]);
  for (const L of I0.levers) if (L.lead) tips.push(['ok', `${L.label}: “${L.lead.label}” reaches an assessment ${L.lead.gap} points more often, more than chance would explain.`]);
  /* Differences in reply rate are reported with their test: "not distinguishable yet" is a finding, not silence. */
  /* Compared on progress, like every rate on the page; a gap is only a finding when the test says so. */
  const e = grp('speed', 'early'), l = grp('speed', 'late');
  if (e && l && e.advRate !== null && l.advRate !== null && !lev('speed').lead && (e.adv || l.adv)) tips.push(['info',
    `Within a week of posting, ${Math.round(e.advRate * 100)}% reached an assessment, against ${Math.round(l.advRate * 100)}% later. With ${e.n} and ${l.n} applications that gap could still be chance.`]);
  return tips;
}
function insightsPanel() {
  /* Decided applications only: a group full of last week's applications would look worse than it is. */
  const D = S.apps.filter((a) => reached(a, 'applied') && outcomeOf(a) !== 'early');
  const fitOf = (a) => { const v = eligOf(a); return v && typeof v.total === 'number' ? v.total : null; };
  const I0 = C.outcomeInsights(D, { tailoredOf, fitOf, fitCut: { top: +S.settings.topScore || 75, low: +S.settings.minScore || 55 }, today: iso(TODAY) }), T = I0.total;
  /* Shown only with enough to say something; until then, say how much more is needed. */
  if (T.n < 10) return `<section class="panel a-ins"><h2>What is linked to progress <small>season</small></h2><p class="empty">Comparisons appear at 10 decided applications (sent ${MATURE}+ days ago or already answered). You have ${T.n}${T.n ? ', so ' + (10 - T.n) + ' more to go' : ''}.</p></section>`;
  const tips = insightTips(I0);
  /* Until one application advances, every group reads 0% with a wide range: a table of zeros says nothing a sentence cannot.
     Show the evidence in one line and what will unlock the comparison; the tracked factors are named so you know what is coming. */
  if (!T.adv) {
    const hi = C.wilson(0, T.n)[1];
    return `<section class="panel a-ins"><h2>What is linked to progress <small>season · ${plural(T.n, 'decided application')}</small></h2>
    ${tips.length ? `<ul class="ins-cards">${tips.map(([c, t]) => `<li class="ins-card ${c}"><span class="ins-k">${({ bad: 'Biggest gap', warn: 'Worth trying', ok: 'Working', info: 'Note' })[c] || 'Note'}</span><p>${esc(t)}</p></li>`).join('')}</ul>` : ''}
    <p class="ins-wait"><b>No comparison yet.</b> 0 of ${T.n} decided applications reached an assessment or interview (likely under ${Math.max(1, Math.round(hi * 100))}% for now), so every group would read 0%. Once one advances, this compares ${I0.levers.filter((L) => L.groups.length).map((L) => esc(L.label.toLowerCase())).join(', ')}, each with its 95% range.</p></section>`;
  }
  /* Rate and its 95% range drawn on one 0–100% scale (a forest plot), so overlapping ranges read as "no clear difference". */
  const range = (g) => {
    if (g.advRate === null) return `<span class="na-s">Needs ${I0.minGroup - g.n} more</span>`;
    const [lo, hi] = g.advCI, r = g.advRate;
    return `<span class="fplot" role="img" aria-label="${pct0(r)}, likely ${ciText(g.advCI)}"><span class="fpl-t"><i class="fpl-r" style="left:${lo * 100}%;width:${Math.max(1, (hi - lo) * 100)}%"></i><i class="fpl-d" style="left:${r * 100}%"></i></span><span class="fpl-v mono">${pct0(r)}<span class="ci"> ${ciText(g.advCI)}</span></span></span>`;
  };
  /* A comparison needs two groups with enough applications; the rest wait in one line below the table. */
  const ready = (L) => L.groups.filter((g) => g.n >= I0.minGroup).length >= 2;
  const waiting = I0.levers.filter((L) => L.groups.length && !ready(L));
  const rows = I0.levers.filter((L) => L.groups.length && ready(L)).map((L) => L.groups.map((g, i) => `<tr${L.lead && L.lead.k === g.k ? ' class="lead"' : ''}>${i ? '<td></td>' : `<th scope="row">${esc(L.label)}</th>`}<td class="gl">${esc(g.label)}</td><td class="n">${g.n}<span class="ph"> decided</span></td><td class="fpc">${range(g)}</td></tr>`).join('')).join('');
  return `<section class="panel a-ins"><h2>What is linked to progress <small>season · ${plural(T.n, 'decided application')}</small></h2>
    ${tips.length ? `<ul class="ins-cards">${tips.map(([c, t, act]) => `<li class="ins-card ${c}"><span class="ins-k">${({ bad: 'Biggest gap', warn: 'Worth trying', ok: 'Working', info: 'Note' })[c] || 'Note'}</span><p>${esc(t)}</p>${act === 'cleanup' ? '<button type="button" class="btn sm" data-action="cleanup">Clean up…</button>' : ''}</li>`).join('')}</ul>` : ''}
    ${rows ? `<div class="tscroll"><table class="calib ins-t ins-fp" tabindex="0"><thead><tr><th scope="col">Compared by</th><th scope="col">Group</th><th scope="col" class="n">Decided</th><th scope="col">Reached an assessment or interview <span class="sub">· 95% range</span></th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
    ${waiting.length ? `<p class="ins-wait"><b>Not enough data yet:</b> ${waiting.map((L) => `${esc(L.label)} (${L.groups.map((g) => `${esc(g.label)}: ${g.n}`).join(', ')})`).join('; ')}. Each needs ${I0.minGroup} decided applications in at least two groups.</p>` : ''}
    <p class="hint">Applications sent ${MATURE}+ days ago or already answered. Rates show from ${I0.minGroup} per group. Where two ranges overlap, the difference could be chance; a group is highlighted only when Fisher’s exact test gives p &lt; 0.05. These are associations, not causes: older applications, for example, also differ in when they were sent.</p></section>`;
}
/* ---------- does the listing priority point at the right jobs? ----------
   Checked on the jobs that have both numbers: the priority (from the feed or the clipped page) and the Fit (from the
   full posting and your Profile). Facts for analyzed jobs that never got a priority are read once per visit, kept in
   memory only, and never change the job. */
let agreeFacts = null, agreeLoading = false, agreeWait = 0, agreeTries = 0, agreeRev = -1;
/* Every analyzed job, once: the saved application, else today's listing, else the analyzed posting on its own. */
function agreementItems() {
  const apps = new Map(S.apps.map((a) => [listingKey(a), a])), lists = new Map(scored().map((l) => [listingKey(l), l]));
  return Object.keys(KIT).filter((k) => KIT[k].fitIn).map((key) => ({ key, a: apps.get(key), l: lists.get(key) }));
}
async function loadAgreementFacts() {
  if (agreeFacts && agreeRev === KIT_REV) return;
  if (agreeLoading || Store.mode !== 'file' || !S) return;
  /* Wait for the Profile and the list of analyzed jobs; read again whenever that list changes (a new analysis). */
  if (!(HOOKS.profileSkills && HOOKS.profileSkills()) || !KIT_REV) {          // Profile not loaded yet: try again shortly
    if (!agreeWait && agreeTries++ < 25) agreeWait = setTimeout(() => { agreeWait = 0; if (route() === 'insights') render(); }, 400); // at most ~10 s
    return;
  }
  const todo = agreementItems().filter((x) => !(x.a && x.a.facts) && !x.l);
  if (!todo.length) { agreeFacts = {}; agreeRev = KIT_REV; return; }
  agreeLoading = true; agreeRev = KIT_REV;
  try {
    const r = await fetch('api/facts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ withJob: true, items: todo.map((x) => ({ key: x.key, company: x.a ? x.a.company : '' })) }) });
    const got = r.ok ? (await r.json()).facts || {} : {};
    /* A server from before this check sends no company or role: read them from the saved job (local, once). */
    await Promise.all(Object.keys(got).filter((k) => !got[k].role).map(async (k) => {
      try { const j = (await (await fetch('api/job?key=' + encodeURIComponent(k))).json()).job || {}; got[k].company = j.company || ''; got[k].role = j.role || ''; } catch (_) { /* left out */ }
    }));
    agreeFacts = got;
  } catch (_) { agreeFacts = {}; }
  agreeLoading = false;
  if (route() === 'insights') render();
}
function agreementPairs() {
  const pairs = [];
  for (const { key, a, l } of agreementItems()) {
    const f = a && a.facts || (agreeFacts || {})[key];
    const x = a || l || (f && f.role ? { url: /^https?:/.test(key) ? key : '', company: f.company, role: f.role, track: inferTrack(f.role) } : null);
    if (!x) continue;
    const v = eligOf(x); if (!v || v.total === null) continue;
    const sc = a || !l ? (f ? factScore(x, f) : null) : l;
    const pr = C.priorityNoTime(sc); if (pr === null) continue;
    pairs.push({ priority: pr, fit: v.total, blocked: v.verdict === 'blocked' });
  }
  return pairs;
}
function agreementPanel() {
  if (!agreeFacts || agreeRev !== KIT_REV) loadAgreementFacts();
  const pairs = agreementPairs(), g = C.agreement(pairs);
  /* A check on the scoring itself, not a decision for today: folded away so it does not compete with the results above. */
  const head = `<summary><h2>Scoring check <small>does listing priority agree with Fit? · for tuning your settings</small></h2></summary>`;
  if (!g.ci) return `<details class="panel a-agree">${head}<p class="sub">${!agreeFacts ? 'Reading your analyzed jobs…' : `Needs 10 analyzed jobs that also have a listing priority (now ${g.n}). Analyze a few more and this check appears.`}</p></details>`;
  const blk = pairs.filter((p) => p.blocked).length;
  const r2 = (x) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(2), chance = (g.top.q * g.top.q / g.n).toFixed(1);
  const word = { strong: 'Strong agreement', moderate: 'Moderate agreement', weak: 'Weak agreement', unclear: 'No clear agreement' }[g.strength];
  const use = g.strength === 'strong' ? 'Priority is a good first sort; Fit still decides.'
    : g.strength === 'moderate' ? 'Priority is a reasonable first sort, but check the Fit before you tailor.'
    : 'Treat priority as “worth analyzing”, not “worth applying”: analyze a posting before you spend time on it.';
  return `<details class="panel a-agree">${head}
    <p class="ins-sum"><b>${word}</b> · Spearman ρ <b class="mono">${r2(g.rho)}</b> <span class="ci">(95% range ${r2(g.ci[0])} to ${r2(g.ci[1])})</span> · n = <b class="mono">${g.n}</b></p>
    <p>Of the <b class="mono">${g.top.q}</b> jobs priority ranks highest, <b class="mono">${g.top.hit}</b> are also in the top ${g.top.q} by Fit (chance alone: about ${chance}).${blk ? ` <b class="mono">${blk}</b> of all ${g.n} turned out not eligible once the full posting was read (sponsorship, citizenship or degree), which a listing cannot show.` : ''}</p>
    <p class="hint">${use} Priority sees only the listing (title, skills named, date, place, sponsor signals); Fit reads the whole posting against your Profile, so it is the better number when you have it.</p></details>`;
}

function attentionItems() {
  const items = [];
  for (const a of S.apps) {
    if (CLOSED.includes(a.status)) continue;
    if (a.status === 'saved' && a.deadline) { const n = daysFrom(a.deadline); if (n !== null && n <= 7) items.push({ a, kind: n < 0 ? 'Missed?' : 'Deadline', n, text: (n < 0 ? 'Deadline passed ' : 'Apply by ') + fmt(a.deadline), missed: n < 0 }); }
    if (a.nextText && a.nextDate) { const n = daysFrom(a.nextDate); if (n !== null && n <= 7) items.push({ a, kind: 'Next step', n, text: a.nextText }); }
    for (const c of a.contacts || []) { const n = c.followUp ? daysFrom(c.followUp) : null; if (n !== null && n <= 3) items.push({ a, kind: 'Contact', n, text: `Follow up with ${c.name || 'your contact'}${c.title ? ' (' + c.title + ')' : ''}` }); }
    for (const r of upcomingRounds(a)) { const n = daysFrom(r.date); if (n <= 7) items.push({ a, kind: 'Interview', n, text: `${r.kind}${r.time ? ' at ' + r.time : ''}${r.with ? ' with ' + r.with : ''}` }); }
    for (const r of a.rounds || []) { const n = daysFrom(r.date); if (n !== null && n < 0 && n >= -3 && !String(r.notes || '').trim()) items.push({ a, kind: 'Debrief', n: 0.4, text: `How did the ${r.kind || 'interview'} go? Note the questions while you remember them`, debrief: true }); }
  }
  const ssd = +S.settings.savedStaleDays || 7;
  for (const a of savedApps()) {
    if (snoozed(a)) continue; const d = savedDays(a);
    if (d >= ssd && !items.some((i) => i.a === a)) items.push({ a, kind: 'Saved', n: 0.6, text: `Saved ${d} days ago, not applied yet`, saved: true });
  }
  for (const p of S.people || []) { const n = p.followUp ? daysFrom(p.followUp) : null; if (n !== null && n <= 3) items.push({ p, a: null, kind: 'Contact', n, text: `Follow up with ${p.name || 'your contact'}${p.title ? ' (' + p.title + ')' : ''}` }); }
  fuGroups().forEach((G, i) => items.push({ a: G.g[0], G, kind: G.close ? 'Close' : 'Follow up', n: -0.5 + i / 1000, fu: true, fuRank: i,
    text: `No reply for ${G.q} days${G.followed ? ' after your follow-up' : ''}${G.g.length > 1 ? ` · ${G.g.length} roles` : ''}${G.c && G.c.name ? ' · ' + G.c.name : ''}` }));
  for (const a of staleApps()) items.push({ a, kind: 'No reply', n: 0.5, text: `Silent for ${quietDays(a)} days`, stale: true });
  return items.sort((x, y) => x.n - y.n);
}

function urgency(a) {
  if (CLOSED.includes(a.status)) return '';
  let n = null;
  if (a.status === 'saved' && a.deadline) n = daysFrom(a.deadline);
  for (const d of [a.nextText ? a.nextDate : '', ...upcomingRounds(a).map((r) => r.date)]) { const m = daysFrom(d); if (m !== null && (n === null || m < n)) n = m; }
  if (n !== null && n < 0) return 'u-hot';
  if (n !== null && n <= 3) return 'u-soon';
  if (followUps().includes(a) || staleApps().includes(a)) return 'u-soon';
  return '';
}
function card(a) {
  let meta = '';
  if (a.status === 'saved') { const old = savedDays(a) >= (+S.settings.savedStaleDays || 7); meta = (a.deadline ? `<span class="due ${dueCls(daysFrom(a.deadline))}">Deadline ${fmt(a.deadline)}</span>` : '') + `<span class="${old ? 'due soon' : ''}">Saved ${savedAgo(a)}</span>`; }
  else if (a.applied) meta = `<span>Applied ${ago(a.applied)}</span>`;
  if (a.status === 'applied' && quietDays(a) >= (+S.settings.followUpDays || 14)) meta += `<span class="due soon">No reply for ${quietDays(a)} days</span>`;
  if (followText(a) && !CLOSED.includes(a.status)) meta += `<span class="fu-done">✓ ${followText(a)}</span>`;
  const r = !CLOSED.includes(a.status) && upcomingRounds(a)[0];
  if (r) meta += `<span class="rd">◆ ${esc(r.kind)} · ${fmt(r.date)}${r.time ? ' ' + esc(r.time) : ''}</span>`;
  if (a.nextText) meta += `<span class="next">→ ${esc(a.nextText)}${a.nextDate ? ' · ' + fmt(a.nextDate) : ''}</span>`;
  if (payOf(a) && ['interview', 'offer'].includes(a.status)) meta = `<span class="pay" title="${a.pay ? 'Pay you entered' : 'Pay as the posting states it'}">${esc(payOf(a))}</span>` + meta;
  return `<li class="card ${urgency(a)}${peekCls('a:' + a.id)}" draggable="true" data-id="${a.id}" data-open="${a.id}" data-ref="a:${a.id}" tabindex="0" aria-label="${esc(a.company + ', ' + a.role + ', ' + LABEL[a.status])}">
    <div class="card-top"><strong title="${esc(a.company)}">${esc(a.company)}</strong>${(() => { const sc = appScore(a); return sc ? ring(sc.n, sc.kind) : ''; })()}</div>
    <div class="role" title="${esc(a.role)}">${esc(a.role)}</div>
    <div class="chips">${a.track ? `<span class="chip tag">${a.track}</span>` : ''}${+a.priority === 3 ? '<span class="chip tag hi" title="You marked this high priority">High priority</span>' : ''}${a.sponsor !== 'unknown' ? spChip(a.sponsor) : ''}${CLOSED.includes(a.status) ? stChip(a.status) : ''}</div>
    <div class="meta">${meta}</div>
    ${a.status === 'saved' ? `<div class="qacts">${primaryFor('a:' + a.id, 'btn sm').replace('btn sm tint', 'btn sm plain')}${moreBtn('a:' + a.id, a.company)}</div>` : ''}
    <select class="move" data-status-for="${a.id}" aria-label="Move ${esc(a.company)} to stage">${opts(STAGES, a.status)}</select></li>`;
}
const COL_LIMIT = 6;
function colSort(s) {
  if (s === 'saved') return (x, y) => (x.deadline || '9').localeCompare(y.deadline || '9') || y.priority - x.priority;
  if (s === 'applied') return (x, y) => (y.applied || lastDate(y) || '').localeCompare(x.applied || lastDate(x) || '') || y.priority - x.priority; // newest first; follow-ups are flagged on the card and in Needs attention
  if (s === 'closed') return (x, y) => (lastDate(y) || '').localeCompare(lastDate(x) || '');
  const nxt = (a) => [a.nextDate, ...upcomingRounds(a).map((r) => r.date)].filter(Boolean).sort()[0] || '9';
  return (x, y) => nxt(x).localeCompare(nxt(y)) || (lastDate(y) || '').localeCompare(lastDate(x) || '') || y.priority - x.priority;
}
const appsView = () => (S.ui.layout === 'board' ? 'board' : 'table');
const layoutCtl = (v) => `<div class="segctl" role="group" aria-label="Layout"><a href="#board" data-layout="board" ${v === 'board' ? 'aria-current="true"' : ''}>Board</a><a href="#table" data-layout="table" ${v === 'table' ? 'aria-current="true"' : ''}>List</a></div>`;
R.board = () => {
  const A = filtered(); const cols = ['saved', 'applied', 'oa', 'interview', 'offer', 'closed'];
  if (!S.apps.length) return emptyState();
  const nA = A.filter((a) => !CLOSED.includes(a.status)).length;
  return `<div class="toolbar" style="margin-bottom:10px"><span class="grow">${plural(nA, 'open application')}</span>${layoutCtl('board')}</div><div class="board">${cols.map((s) => {
    const items = A.filter((a) => s === 'closed' ? CLOSED.includes(a.status) : a.status === s).sort(colSort(s));
    const name = s === 'closed' ? 'Closed' : LABEL[s];
    if (s === 'closed' && !S.ui.closedOpen) return `<section class="col collapsed s-closed" data-drop="closed" aria-label="Closed, ${items.length} applications, collapsed"><h2><span class="dot"></span>Closed<span class="count">${items.length}</span></h2><button class="colbtn" type="button" data-action="closed-toggle">Show</button></section>`;
    const lim = UI.limits['col-' + s] || COL_LIMIT, vis = items.slice(0, lim);
    return `<section class="col s-${s}${items.length ? '' : ' is-empty'}" data-drop="${s}" aria-label="${name}, ${items.length} applications"><h2><span class="dot"></span>${name}<span class="count">${items.length}</span></h2>${items.length ? `<ul class="cards">${vis.map(card).join('')}</ul>` : '<p class="empty">None</p>'}${items.length > lim ? `<button class="colbtn" type="button" data-more="col-${s}">Show ${items.length - lim} more</button>` : ''}${s === 'closed' ? '<button class="colbtn" type="button" data-action="closed-toggle">Hide closed</button>' : ''}</section>`;
  }).join('')}</div>`;
};
function emptyState() {
  return `<div class="panel" style="align-items:flex-start"><h2>No applications yet</h2><p class="empty">Add one with <span class="kbd">N</span>, save a listing from New listings, or import a file in Settings.</p>
    <div class="row"><a class="btn tint" href="#inbox">Browse new listings</a><button class="btn" type="button" data-action="add">Add one by hand</button><a class="btn ghost" href="#settings/data">Import</a></div></div>`;
}

/* One computed "what happens next" per application. rank: lower = sooner. */
function nextAction(a) {
  const fu = +S.settings.followUpDays || 14, sd = +S.settings.staleDays || 45;
  if (CLOSED.includes(a.status)) return { t: LABEL[a.status], s: fmt(lastDate(a)), c: 'mut', r: 1e5 };
  const r = upcomingRounds(a)[0], rn = r ? daysFrom(r.date) : null;
  const step = a.nextText && a.nextDate ? daysFrom(a.nextDate) : null;
  if (r && (step === null || rn <= step)) return { t: `Interview: ${r.kind}`, s: `${fmt(r.date)}${r.time ? ' ' + r.time : ''} · ${dueText(rn)}`, c: rn <= 3 ? 'soon' : '', r: rn };
  if (step !== null) return { t: a.nextText, s: `${fmt(a.nextDate)} · ${dueText(step)}`, c: step < 0 ? 'hot' : step <= 3 ? 'soon' : '', r: step };
  if (a.status === 'saved') {
    if (a.deadline) { const n = daysFrom(a.deadline); return n < 0 ? { t: 'Deadline passed', s: `${fmt(a.deadline)} · mark missed?`, c: 'hot', r: n } : { t: 'Apply by ' + fmt(a.deadline), s: dueText(n), c: n <= 3 ? 'hot' : n <= 7 ? 'soon' : '', r: n }; }
    return { t: 'Apply', s: 'no deadline listed', c: '', r: 30 };
  }
  if (a.status === 'applied') {
    const q = quietDays(a), snz = snoozed(a);
    if (!snz && q >= sd) return { t: 'No reply · close?', s: `silent ${q} days`, c: 'soon', r: 0.5 };
    if (!snz && q >= fu) return { t: 'Follow up', s: `quiet ${q} days`, c: 'soon', r: -0.5 };
    const base = snz ? a.snoozeUntil : (() => { const d = parse(maxDate(lastDate(a), a.followedUp)) || new Date(TODAY); d.setDate(d.getDate() + fu); return iso(d); })();
    return { t: a.followedUp ? `Followed up ${fmt(a.followedUp)}` : 'Waiting for reply', s: `follow up ${fmt(base)}`, c: '', r: 60 + (daysFrom(base) || 0) };
  }
  if (a.status === 'offer') return { t: 'Respond to offer', s: 'add the reply deadline as next step', c: 'soon', r: 2 };
  return { t: 'Add the next step', s: `${LABEL[a.status]} · ${ago(lastDate(a))}`, c: 'soon', r: 5 };
}
/* Applications › List: separate sections, because Saved and Applied rows need different columns. */
const TSEC = {
  todo: { title: 'To apply', hint: 'saved, not submitted yet', filter: (a) => a.status === 'saved', def: { key: 'deadline', dir: 1 },
    cols: [['company', 'Company · Role'], ['score', 'Score'], ['deadline', 'Deadline'], ['saved', 'Saved'], ['resume', 'Resume'], ['', ' ']],
    empty: 'Nothing saved. Press Save on a listing in New listings or the dashboard queue.' },
  active: { title: 'In progress', hint: 'applied, waiting or interviewing', filter: (a) => ['applied', 'oa', 'interview', 'offer'].includes(a.status), def: { key: 'action', dir: 1 },
    cols: [['company', 'Company · Role'], ['status', 'Status'], ['applied', 'Applied'], ['action', 'Next action'], ['resume', 'Resume'], ['sponsor', 'Visa']],
    empty: 'No applications in progress yet.' },
  closed: { title: 'Closed', hint: 'rejected, withdrawn, no response, posting closed', filter: (a) => CLOSED.includes(a.status), def: { key: 'closed', dir: -1 },
    cols: [['company', 'Company · Role'], ['status', 'Status'], ['applied', 'Applied'], ['closed', 'Closed on'], ['resume', 'Resume']],
    empty: 'Nothing closed.' } };
const STAGE_SECS = { open: ['todo', 'active'], todo: ['todo'], active: ['active'], closed: ['closed'], all: ['todo', 'active', 'closed'] };
function sortVal(a, key) {
  switch (key) {
    case 'status': return ORDER[a.status]; case 'action': return nextAction(a).r * 10 - a.priority; case 'sponsor': return ({ yes: 0, no: 1, unknown: 2 })[a.sponsor];
    case 'score': return appScore(a) ? -appScore(a).n : ''; case 'deadline': return a.deadline || ''; case 'saved': return savedOn(a);
    case 'closed': return lastDate(a) || ''; case 'applied': return sentOn(a) || ''; case 'resume': return (a.resume || resumeFor(a)).toLowerCase(); default: return String(a[key] || '').toLowerCase();
  }
}
function sortRows(rows, { key, dir }) {
  return rows.sort((x, y) => {
    const a = sortVal(x, key), b = sortVal(y, key); if (a === '' && b !== '') return 1; if (b === '' && a !== '') return -1;
    const c = (a > b ? 1 : a < b ? -1 : 0) * dir; return c || ((typeof y.score === 'number' ? y.score : -1) - (typeof x.score === 'number' ? x.score : -1)) || savedOn(x).localeCompare(savedOn(y));
  });
}
const appliedCell = (a) => { const d = sentOn(a); if (!d) return '<span class="na-s">—</span>'; const n = -daysFrom(d); return `${fmt(d)}<span class="na-s">${n <= 0 ? 'today' : n + 'd ago'}</span>`; };
/* What resume this application has, from the job page (not a file name you once typed). */
const resumeCell = (a) => {
  const k = kitOf(a), st = k && k.resume ? (k.resumeSubmitted ? 'Submitted' : k.resume === 'ai' ? 'Tailored' : 'Master draft') + (k.resumeEditedSinceSubmit ? ' · edited since' : !k.resumeSubmitted && k.resumeExported ? ' · exported' : '') : '';
  return `<td class="rs" title="${esc(a.resume || resumeFor(a) + ' base resume')}">${st ? `<span class="${k.resumeEditedSinceSubmit ? 'warn-t' : ''}">${esc(st)}</span>` : `<span class="rs-base">${esc(resumeFor(a))} base</span>`}</td>`;
};
const coCell = (a) => `<td class="co ${urgency(a)}"><button type="button" data-peek="a:${a.id}" aria-controls="peek" aria-expanded="${UI.peek === 'a:' + a.id}" title="${esc(a.company + ', ' + a.role)}">${esc(a.company)}</button><span class="sub2">${a.track ? `<span class="chip tag">${a.track}</span>` : ''}${esc(a.role)}${payOf(a) ? `<span class="pay"> · ${esc(payOf(a))}</span>` : ''}</span>${empTags(a.company).length ? `<span class="emp-tags">${empTagsHtml(a.company)}</span>` : ''}</td>`;
const stCell = (a) => `<td><span class="stwrap s-${a.status}"><span class="dot" aria-hidden="true"></span><select class="stsel" data-status-for="${a.id}" aria-label="Status for ${esc(a.company)}">${opts(STAGES, a.status)}</select></span></td>`;
/* Each cell carries its column name, so a phone can show a row as a card ("Deadline  Dec 23") instead of a clipped table.
   The first cell (company and role) and the actions cell need no label. */
function cellLabels(tr, cols) {
  let i = -1;
  return tr.replace(/<td(?=[\s>])/g, (m) => { i++; const c = cols[i]; return i && c && c[0] ? `<td data-label="${c[1]}"` : m; });
}
function rowFor(k, a) {
  if (k === 'todo') {
    const n = daysFrom(a.deadline), d = savedDays(a), old = d >= (+S.settings.savedStaleDays || 7);
    return `<tr data-open="${a.id}" data-ref="a:${a.id}" class="${peekCls('a:' + a.id).trim()}">${coCell(a)}
      <td class="sc-c">${appScore(a) ? ring(appScore(a).n, appScore(a).kind) : '<span class="na-s">—</span>'}</td>
      <td class="dt">${n === null ? '<span class="na-s no-dl" title="The posting lists no deadline">—</span>' : `<span class="${n <= 0 ? 'due hot' : n <= 7 ? 'due soon' : ''}">${fmt(a.deadline)}</span><span class="na-s">${n < 0 ? 'passed' : dueText(n).toLowerCase()}</span>`}</td>
      <td class="dt">${fmt(savedOn(a))}<span class="na-s ${old ? 'due soon' : ''}">${d === 0 ? 'today' : d + 'd ago'}</span></td>
      ${resumeCell(a)}
      <td class="acts-c"><div class="lacts">${primaryFor('a:' + a.id)}${moreBtn('a:' + a.id, a.company)}</div></td></tr>`;
  }
  if (k === 'active') {
    const na = nextAction(a);
    return `<tr data-open="${a.id}" data-ref="a:${a.id}" class="${peekCls('a:' + a.id).trim()}">${coCell(a)}${stCell(a)}<td class="dt">${appliedCell(a)}</td>
      <td class="na"><span class="na-t ${na.c}">${esc(na.t)}</span><span class="na-s">${esc(na.s)}</span></td>${resumeCell(a)}<td class="vi">${visIcon(a.sponsor)}</td></tr>`;
  }
  return `<tr data-open="${a.id}" data-ref="a:${a.id}" class="closed${peekCls('a:' + a.id)}">${coCell(a)}${stCell(a)}<td class="dt">${appliedCell(a)}</td><td class="dt">${fmt(lastDate(a))}</td>${resumeCell(a)}</tr>`;
}
R.table = () => {
  if (!S.apps.length) return emptyState();
  const all = filtered(), stage = STAGE_F[S.ui.stage] ? S.ui.stage : 'open';
  const bar = `<div class="toolbar" style="margin-bottom:12px"><div class="stagef" role="group" aria-label="Show stage">${Object.entries(STAGE_F).map(([k, [l, f, tip]]) => `<button type="button" data-stage="${k}" aria-pressed="${k === stage}" title="${tip}">${l}<span class="c">${all.filter(f).length}</span></button>`).join('')}</div>
    <span class="grow"></span><button class="btn sm ghost" type="button" data-action="export-csv">Export CSV</button>${layoutCtl('table')}</div>`;
  const secs = STAGE_SECS[stage], single = secs.length === 1;
  return bar + `<div class="tsecs">${secs.map((k) => {
    const T = TSEC[k], sort = (S.ui.sorts || {})[k] || T.def, rows = sortRows(all.filter(T.filter), sort);
    const open = single || ((S.ui.tsec || {})[k] !== undefined ? S.ui.tsec[k] : k !== 'closed'), lim = UI.limits['tsec-' + k] || 25, shown = rows.slice(0, lim);
    /* One standard for list sections (DESIGN.md §25): a card whose top row holds the title, count, explanation, the
       section's action and the fold arrow, exactly like New listings. With one section shown there is nothing to fold. */
    const ab = k === 'todo' && open ? analyzeAppsBtn(rows) : '';
    const inner = `${T.title} <span class="cnt">${rows.length}</span><span class="hint">${T.hint}</span>`;
    const head = single ? `<div class="lsec-h">${inner}</div>` : `<button class="lsec-h" type="button" data-tsec="${k}" aria-expanded="${open}">${inner}<span class="car" aria-hidden="true">›</span></button>`;
    const hrow = `<div class="lsec-hrow${ab ? ' has-ab' : ''}${single ? ' single' : ''}">${head}${ab}</div>${k === 'todo' && open ? needsYou(rows) : ''}`;
    if (!open) return `<section class="tsec lsec s-${k}" aria-label="${T.title}">${hrow}</section>`;
    const table = rows.length ? `<div class="tablewrap"><table class="t-${k}"><thead><tr>${T.cols.map(([c, l]) => c ? `<th scope="col" aria-sort="${sort.key === c ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${k}:${c}">${l} ${sort.key === c ? `<span class="arr" aria-hidden="true">${sort.dir > 0 ? '↑' : '↓'}</span>` : ''}</button></th>` : `<th scope="col"><span class="sr">Actions</span></th>`).join('')}</tr></thead>
      <tbody>${shown.map((a) => cellLabels(rowFor(k, a), T.cols)).join('')}</tbody></table>${rows.length > lim ? `<button class="more" type="button" data-more="tsec-${k}" style="display:block;width:100%;box-sizing:border-box">Show ${Math.min(25, rows.length - lim)} more of ${rows.length - lim}</button>` : ''}</div>`
      : `<p class="empty tsec-empty">${filtersOn() ? 'Nothing here with these filters.' : T.empty}</p>`;
    return `<section class="tsec lsec s-${k}" aria-label="${T.title}">${hrow}${table}</section>`;
  }).join('')}</div>`;
};

const h1bLabel = () => (F.fetch && F.fetch.h1b) || 'FY2023';
/* Employer sponsorship records, newest first: DOL filings in the last 12 months, then USCIS approvals. */
function sponsorRecords(l) {
  const out = [], has = (v) => typeof v === 'number';
  if (has(l.lca)) out.push(`${Number(l.lca).toLocaleString('en-US')} tech H-1B filing${l.lca === 1 ? '' : 's'}${has(l.lcaAll) && l.lcaAll !== l.lca ? ` (${Number(l.lcaAll).toLocaleString('en-US')} in all jobs)` : ''} · DOL ${(F.fetch && F.fetch.lca) || 'last 12 months'}${l.lcaApprox ? ' · approximate name match' : ''}`);
  if (has(l.h1b)) out.push(`${Number(l.h1b).toLocaleString('en-US')} H-1B approvals · USCIS ${h1bLabel()}${l.h1bApprox ? ' · approximate name match' : ''}`);
  const lv = C.wageLevelSummary(l.lcaLevels);
  if (lv) out.push(lv.text);
  if (out.length && l.legalName) out.push(`as ${l.legalName}`);
  return out;
}
function evidence(l) {
  const rec = sponsorRecords(l);
  const h = rec.length ? rec.join(' · ') : (l.source === 'simplify' ? 'No H-1B record found for this employer' : '');
  const NOF = ['No sponsorship', 'CPT/OPT not accepted', 'No future sponsorship'];
  const fl = (l.flags || []).map((f) => `<span class="chip ${f === 'CPT/OPT friendly' ? 'v-yes' : NOF.includes(f) ? 'v-no' : / open at /.test(f) ? 'v-unknown' : 'tag'}"${/ open at /.test(f) ? ' title="You already have open applications at this company. Many employers consider only 2-3 per candidate at a time; apply to the best fit."' : f === 'No future sponsorship' ? ' title="Workable on CPT; a screening and return-offer risk"' : ''}>${esc(f)}${NOF.includes(f) && l.pen ? ` −${l.pen}` : ''}</span>`).join('');
  const stale = typeof l.h1b === 'number' && typeof l.lca !== 'number' ? ' title="USCIS stopped publishing yearly employer files after FY2023. Settings › Data check imports the Department of Labor’s newer H-1B filings."' : '';
  return h || fl ? `<div class="ev"><span${stale}>${esc(h)}</span>${fl}</div>` : '';
}
function skillLine(l) {
  const m = l.matched || [], x = l.missing || [];
  if (!m.length && !x.length) return l.source === 'simplify' ? `<div class="sk empty">${l.textRead ? 'No specific tools named in the posting' : 'Posting text could not be read; skill match counted as neutral'}</div>` : '';
  return `${x.length ? `<p class="add-if">Could add if true: <b>${x.slice(0, 6).map(esc).join(', ')}</b>. Add them to your resume only if you really have them.</p>` : ''}<div class="sk"><span class="sk-l">Skills ${m.length}/${m.length + x.length}</span>${m.map((s) => `<span class="chip v-yes">${esc(s)}</span>`).join('')}${x.map((s) => `<span class="chip miss" title="Not in your skills (Settings)">${esc(s)}</span>`).join('')}</div>`;
}
function refreshMessage(f) {
  if (!f) return '';
  if (f.error) return 'Refresh failed: ' + f.error;
  return `Refreshed: ${f.matched} listings, ${f.new || 0} new${f.removed ? `, ${f.removed} closed removed` : ''}`;
}
function fetchSummary() {
  const P = UI.fetchProg, f = F.fetch;
  if (refreshing && P && P.running) return `<span class="fetch-now">Refreshing… ${esc((P.step || '').toLowerCase())}${P.total ? ` ${P.done}/${P.total}` : ''}</span>`;
  if (F.notice) return `<span class="due hot">${esc(F.notice)}</span>`;
  if (!f) return Store.mode === 'file' ? 'Not refreshed yet' : 'Example listings only (the local server refreshes from SimplifyJobs)';
  return fetchSummaryDone(f) + (f.usingCache && !f.error ? ' · <span class="feedwarn" title="SimplifyJobs could not be reached after 3 tries, so the last downloaded feed is shown. Refresh to try again.">Feed offline, showing the last copy</span>' : '');
}
function fetchSummaryDone(f) {
  const at = new Date(f.at), hrs = +S.settings.fetchHours || 2, next = new Date(at.getTime() + hrs * 3600e3);
  const t = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  /* Short on the page; the details (removed listings, the next refresh) in the tooltip. */
  return `<span title="${esc(`Refreshed ${t(at)}${f.removed ? ` · ${f.removed} closed or expired removed` : ''} · next refresh about ${t(next)}`)}">Updated ${t(at)}${at.toDateString() !== new Date().toDateString() ? ' ' + fmt(iso(at)) : ''}</span>${f.new ? ` · ${f.new} new` : ''}${f.error ? ` · <span class="due hot">last refresh failed: ${esc(f.error)}</span>` : ''}`;
}
let refreshing = false;
/* Open applications matching the listing filters. Saved jobs leave New listings, so without this a filter such as
   "Sponsors visa" would look empty while matching jobs sit in Applications. */
function appsMatchingFilters() {
  if (!filtersOn()) return [];
  const toks = qTokens((S.ui.q || '').toLowerCase().trim());
  return S.apps.filter((a) => !CLOSED.includes(a.status)
    && (!S.ui.sponsor || (a.sponsor || 'unknown') === S.ui.sponsor)
    && (!S.ui.track || a.track === S.ui.track)
    && (!toks.length || qMatch(sNorm([a.company, a.role, a.location, a.track, TRACK_NAME[a.track], a.notes, a.sponsor === 'yes' ? 'sponsors visa sponsorship' : a.sponsor === 'no' ? 'no sponsorship' : ''].join(' ')), toks)))
    .sort((x, y) => FLOW.indexOf(x.status) - FLOW.indexOf(y.status) || (x.company || '').localeCompare(y.company || ''));
}
R.inbox = () => {
  UI.abarShown = false;
  const t = (S.ui.q || '').toLowerCase().trim();
  let L = scored();
  const hidden = S.settings.hideNoSponsor ? L.filter((l) => l.sponsor === 'no').length : 0;
  if (S.settings.hideNoSponsor) L = L.filter((l) => l.sponsor !== 'no');
  if (S.ui.sponsor) L = L.filter((l) => l.sponsor === S.ui.sponsor);
  if (S.ui.track) L = L.filter((l) => l.t === S.ui.track);
  if (t) {
    const toks = qTokens(t), ph = sNorm(t), rel = (l) => { const cr = sNorm(l.company + ' ' + l.role); return cr.includes(ph) ? 3 : qMatch(cr, toks) ? 2 : qMatch(sNorm(l.company + ' ' + l.role + ' ' + l.location), toks) ? 1 : 0; };
    L = L.filter((l) => qMatch(listingHay(l), toks)); L.forEach((l) => { l._rel = rel(l); });
  }
  /* A listing you just saved stays in place (now marked Saved, with its next step) until you leave the page,
     so it does not vanish from under the pointer. */
  const gone = (l) => !!l.dup && !UI.justSaved.has(l.id);
  const relCmp = (a, b) => t ? (b._rel || 0) - (a._rel || 0) : 0;
  L = L.slice().sort((a, b) => (gone(a) - gone(b)) || relCmp(a, b) || byPriority(a, b));
  if (S.ui.lsort === 'newest') L.sort((a, b) => (gone(a) - gone(b)) || relCmp(a, b) || (b.posted || '').localeCompare(a.posted || '') || byPriority(a, b));
  if (S.ui.lsort === 'deadline') L.sort((a, b) => (gone(a) - gone(b)) || relCmp(a, b) || dlCmp(a, b) || byPriority(a, b));
  const ex = F.fetch && F.fetch.excluded ? Object.entries(F.fetch.excluded).sort((a, b) => b[1] - a[1]) : [];
  const exN = ex.reduce((s, e) => s + e[1], 0);
  /* One status line: count · refresh state · a quiet refresh button, and a single View menu for sort, filters and selection. */
  const head = `<div class="inbox-head" role="group" aria-label="Listings">
    <div class="ih-l"><span class="g g1"><b>${L.length}</b> listing${L.length === 1 ? '' : 's'}</span><span class="g g2">${hidden ? `<span class="sg">${hidden} without sponsorship hidden</span>` : ''}${degreeHiddenAll().length ? `<span class="sg"><button type="button" class="linkbtn" data-action="degree-hidden" title="Listings that name degree levels other than the one you are pursuing (e.g. Bachelor's only) are left out. Check them here.">${degreeHiddenAll().length} hidden for degree level</button></span>` : ''}${exN ? `<span class="sg"><details class="why exl"><summary>${exN.toLocaleString('en-US')} filtered out</summary><div class="parts">${ex.map(([k, n]) => `<span>${esc(k)} <b>${n.toLocaleString('en-US')}</b></span>`).join('')}<p class="sub">Search them with ${MOD} K, then “Search hidden listings”.</p></div></details></span>` : ''}</span><span class="g g3"><span class="sub fetch-line">${fetchSummary()}</span>
      <button class="btn icon sm plain" type="button" data-action="refresh" ${refreshing ? 'disabled' : ''} aria-label="${refreshing ? 'Refreshing' : 'Refresh listings now'}" title="${refreshing ? 'Refreshing…' : 'Refresh now'}"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" class="${refreshing ? 'spin' : ''}"><path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M13 2.5V5h-2.5"/></svg></button></span></div>
    ${UI.select ? '' : `<button class="btn sm" type="button" data-action="view-menu" aria-haspopup="menu">View: ${S.ui.lsort === 'newest' ? 'Newest' : S.ui.lsort === 'deadline' ? 'Deadline' : 'Priority'}${S.settings.hideNoSponsor ? ' · sponsorship only' : ''}${CHEV_DOWN}</button>`}</div>`;
  const A = appsMatchingFilters();
  const appsSec = A.length ? `<section class="lsec" aria-label="Matching applications"><div class="lsec-h"><span>In your Applications</span> <span class="cnt">${A.length}</span><span class="hint">saved or in progress · they no longer appear as new listings</span><a class="btn sm ghost" href="#table" style="margin-left:auto">Open Applications ›</a></div>${A.slice(0, 10).map(srow).join('')}${A.length > 10 ? `<a class="more" href="#table">See all ${A.length} in Applications</a>` : ''}</section>` : '';
  if (!L.length && A.length) return head + `<div style="margin-top:12px">${appsSec}<p class="empty" style="margin:12px 4px">No new listings match. Only the applications above do.</p></div>`;
  if (!L.length) return head + `<div class="panel" style="margin-top:12px"><p class="empty">${filtersOn() ? `Nothing matches${S.ui.q ? ` “${esc(S.ui.q.trim())}”` : ''}. Search looks at company, role, location, track, skills and sponsorship; every word has to match.` : 'No listings yet. Refresh now, or widen the window in Settings › Job search.'}</p>${filtersOn() ? '<div class="row"><button class="btn sm" type="button" data-action="clear-filters">Clear search and filters</button></div>' : '<div class="row"><button class="btn sm tint" type="button" data-action="refresh">Refresh now</button><a class="btn sm" href="#settings/search">Job search settings</a></div>'}</div>`;
  const topS = +S.settings.topScore || 75, minS = +S.settings.minScore || 55, open = S.ui.sec || {};
  const rest = L;
  const fOn = filtersOn();
  const groups = fOn ? [['results', 'Results', [S.ui.q ? `“${S.ui.q.trim()}”` : '', S.ui.track ? TRACK_NAME[S.ui.track] || S.ui.track : '', S.ui.sponsor ? SPONSOR[S.ui.sponsor] : ''].filter(Boolean).join(' · '), L, true]] : [
    ['new', 'New since the last refresh', '', rest.filter((l) => !gone(l) && l.isNew && !['low', 'blocked'].includes(action(l)[0])), true],
    ['top', 'Top priority', UI.cut ? `top ${+S.settings.topShare || 15}% today, or a strong fit` : `priority ${topS}+`, rest.filter((l) => !gone(l) && !l.isNew && action(l)[0] === 'now' && (!stayOnly() || staysOk(l))), true],
    ['more', 'Worth a look', '', rest.filter((l) => !gone(l) && !l.isNew && action(l)[0] === 'tailor'), false],
    ['low', 'Lower priority', UI.cut ? `bottom ${+S.settings.lowShare || 25}% today, not eligible, or a weak fit` : `below ${minS}`, rest.filter((l) => !gone(l) && ['low', 'blocked'].includes(action(l)[0])), false],
  ].filter((g) => g[3].length);
  const vis = [];
  const ws = fOn ? '' : watchSection();
  const body = `<div style="margin-top:12px">${ws}${ws ? '<div style="height:12px"></div>' : ''}${appsSec}${A.length ? '<div style="height:12px"></div>' : ''}${groups.map(([k, title, hint, items, def]) => {
    const isOpen = k === 'results' || (open[k] !== undefined ? open[k] : def), lim = UI.limits['sec-' + k] || (k === 'results' ? 50 : 25);
    if (isOpen) vis.push(...items.slice(0, lim).filter((l) => !gone(l)));
    if (k === 'results') return `<section class="lsec" aria-label="Search results"><div class="lsec-h"><span>${plural(items.length, 'result')}</span><span class="hint">${esc(hint)}${items.some((l) => l.dup) ? ' · already-tracked jobs last' : ''}</span><button class="btn sm ghost" type="button" data-action="clear-filters" style="margin-left:auto">Clear search</button></div>
      ${items.slice(0, lim).map(lrow).join('')}${items.length > lim ? `<button class="more" type="button" data-more="sec-${k}">Show ${Math.min(50, items.length - lim)} more of ${items.length - lim}</button>` : ''}</section>`;
    const ab = ['new', 'top', 'more', 'results'].includes(k) ? analyzeBar(items) : '';
    return `<section class="lsec" aria-label="${esc(title)}"><div class="lsec-hrow${ab ? ' has-ab' : ''}"><button class="lsec-h" type="button" data-sec="${k}" aria-expanded="${isOpen}">${esc(title)} <span class="cnt">${items.length}</span>${hint ? `<span class="hint">${esc(hint)}</span>` : ''}<span class="car" aria-hidden="true">›</span></button>${ab}</div>
      ${isOpen ? items.slice(0, lim).map(lrow).join('') + (items.length > lim ? `<button class="more" type="button" data-more="sec-${k}">Show ${Math.min(25, items.length - lim)} more of ${items.length - lim}</button>` : '') : ''}</section>`;
  }).join('')}</div>`;
  UI.visibleIds = vis.map((l) => l.id);
  const n = UI.selected.size;
  const nv = (UI.visibleIds || []).length;
  const selbar = UI.select ? `<div class="selbar" role="region" aria-label="Bulk actions"><span class="grow"><b>${n ? plural(n, 'listing') + ' selected' : 'Select listings'}</b><span class="hint">${n ? 'Shift+click selects a range' : 'Click rows or checkboxes · Shift+click for a range · Esc to finish'}</span></span>
    <button class="btn sm ghost" type="button" data-action="sel-all" ${nv && n < nv ? '' : 'disabled'}>Select all ${nv} shown</button><button class="btn sm ghost" type="button" data-action="sel-none" ${n ? '' : 'disabled'}>Clear</button>
    <span class="selsep" aria-hidden="true"></span>
    <button class="btn sm tint" type="button" data-action="sel-track" ${n ? '' : 'disabled'}>Save${n ? ' ' + n : ''}</button><button class="btn sm" type="button" data-action="sel-dismiss" ${n ? '' : 'disabled'}>Not interested…</button><button class="btn sm ghost" type="button" data-action="select-mode">Done</button></div>` : '';
  const nTracked = fOn ? 0 : rest.filter((l) => gone(l)).length;
  const trackedNote = nTracked ? `<p class="tracked-note">${plural(nTracked, 'listing is', 'listings are')} already in your Applications and not shown here. <a href="#${appsView()}">Open Applications ›</a></p>` : '';
  return head + body + trackedNote + selbar;
};
/* Rows share one shape: title / next step / facts on the left; on the right exactly one primary action
   and a "More" menu with everything else. Clicking the row opens the preview panel (no hover-only buttons). */
const jobHref = (id, step) => `#job/${esc(encodeURIComponent(id))}${step && step !== 'overview' ? '/' + step : ''}`;
const moreBtn = (ref, name) => `<button class="btn sm ghost icon more-btn" type="button" data-rowmenu="${esc(ref)}" aria-haspopup="menu" aria-label="More actions for ${esc(name)}" title="More actions"><svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="12.5" cy="8" r="1.4"/></svg></button>`;
/* Copy to the clipboard. The async Clipboard API can be refused (no permission, an embedded browser, a page without
   focus); then a hidden textarea and the older copy command do it. Resolves on success, rejects if both fail. */
function copyText(text) {
  const legacy = () => new Promise((ok, no) => {
    const t = document.createElement('textarea'); t.value = String(text); t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    const back = document.activeElement; document.body.appendChild(t); t.select();
    let done = false; try { done = document.execCommand('copy'); } catch (_) { done = false; }
    t.remove(); if (back && back.focus) back.focus({ preventScroll: true });
    if (done) ok(); else no(new Error('copy refused'));
  });
  return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(String(text)).catch(legacy) : legacy();
}
const acts = (primary, ref, name) => `<span class="lacts"><span class="s-main">${primary}</span>${moreBtn(ref, name)}</span>`;
/* The one main action for a row or the preview panel. */
function primaryFor(ref, cls = 'btn sm') {
  const [k, id] = ref.split(':');
  if (k === 'l') return `<button class="${cls}" type="button" data-trackl="${esc(id)}" title="Save to your applications. Undo is available.">Save</button>`;
  const a = S.apps.find((x) => x.id === id); if (!a) return '';
  if (a.status === 'saved') { const [nl, step, tip] = nextStep(a); return `<a class="${cls}" href="${jobHref(a.id, step)}" title="${esc(tip)}">${nl}</a>`; }
  return `<a class="${cls}" href="${jobHref(a.id)}" title="Job page: analysis, resume and cover letter">Open</a>`;
}
const peekCls = (ref) => UI.peek === ref ? ' peeking' : '';
/* List rows (DESIGN.md §6): company · role, then at most two facts that change what you do.
   Everything else (resume version, skills, H-1B, kit progress, "add if true") lives in the preview pane. */
const firstLoc = (s) => { const locs = (s || '').split('; ').filter(Boolean); return locs.length ? locs[0] + (locs.length > 1 ? ` +${locs.length - 1}` : '') : ''; };
/* U.S. or not, with the same rules as fetcher.is_us (display only; the refresh filter is unchanged). */
const US_STATE = /,\s*(A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/;
const NON_US = /\b(Canada|Ontario|Toronto|Vancouver|Montreal|Quebec|UK|United Kingdom|London|England|Ireland|Dublin|Germany|Berlin|Munich|France|Paris|India|Bangalore|Bengaluru|Hyderabad|China|Shanghai|Beijing|Japan|Tokyo|Singapore|Taiwan|Taipei|Israel|Tel Aviv|Mexico|Brazil|Australia|Sydney|Netherlands|Amsterdam|Spain|Poland|Switzerland|Zurich|Korea|Seoul|Hong Kong)\b/;
const isUSLoc = (x) => US_STATE.test(x) || !NON_US.test(x);
const locsOf = (l) => (Array.isArray(l.locations) && l.locations.length ? l.locations : (l.location || '').split('; ')).filter(Boolean);
const usFirst = (l) => { const ls = locsOf(l); return ls.slice().sort((a, b) => isUSLoc(b) - isUSLoc(a)).join('; '); };
/* Every place is in another country (C.foreignOnly, the rule the priority and Fit use): the countries, else null. */
const outsideUS = (l) => l.abroad !== undefined ? l.abroad : C.foreignOnly(locsOf(l));
/* A saved or in-progress application shown among listings (search results). */
function srow(a) {
  const ref = 'a:' + a.id;
  const facts = [a.status === 'saved' ? `Saved ${savedAgo(a)}` : esc(LABEL[a.status]), a.deadline && daysFrom(a.deadline) !== null && daysFrom(a.deadline) <= 7 ? dlTag(a.deadline) : esc(firstLoc(a.location))].filter(Boolean);
  return `<article class="lrow qsaved${UI.select ? ' sel' : ''}${peekCls(ref)}" data-ref="${ref}" aria-label="${esc(a.company + ', ' + a.role + ', ' + LABEL[a.status])}">
    ${UI.select ? '<span></span>' : ''}${savedBadge(a)}
    <button class="lmain" type="button" data-peek="${ref}" aria-controls="peek" aria-expanded="${UI.peek === ref}">
      <span class="l1"><b>${esc(a.company)}</b><span class="role">${esc(a.role)}</span></span>
      <span class="l2">${facts.join('<span class="dot" aria-hidden="true">·</span>')}</span>
    </button>
    ${acts(primaryFor(ref), ref, a.company)}
  </article>`;
}
/* Decision columns (New listings): fit and work authorization, the two things that decide "apply or skip" for a
   student who needs CPT now and sponsorship later. Display only: the listing score and filters are unchanged. */
function fitCol(l) {
  const m = (l.matched || []).length, n = m + (l.missing || []).length, tr = l.t || l.track || 'Other';
  /* Not read: the refresh retries a failed read up to 3 times a day; after that, the job page takes a pasted description. */
  const unread = l.source === 'simplify' && !l.textRead;
  const sk = unread ? 'posting not read' : n ? `${m} of ${n} skills` : 'no tools named';
  const d = Array.isArray(l.degrees) ? l.degrees : [];
  /* Second line: what decides it. A degree warning when there is one (listings for other degrees are hidden, so
     "Master's listed" said nothing); otherwise the skills you lack, or the ones you have. */
  const deg = !d.length || d.includes("Master's") ? null : d.includes("Bachelor's") ? ['warn', "Bachelor's only"] : ['warn', d.join(', ') + ' only'];
  const miss = l.missing || [], has = l.matched || [];
  const line2 = deg || (miss.length ? ['', 'Missing: ' + miss.slice(0, 3).join(', ') + (miss.length > 3 ? ` +${miss.length - 3}` : '')] : has.length ? ['', 'Has: ' + has.slice(0, 3).join(', ') + (has.length > 3 ? ` +${has.length - 3}` : '')] : null);
  if (unread) return `<span class="lc lc-fit"><span class="lc1"><b>${esc(tr)}</b><span class="dot" aria-hidden="true">·</span>${esc(sk)}</span>${(l.textTries || 0) < 3
    ? '<span class="lc2" title="The site did not answer this time; the next refresh tries again (up to 3 times a day)">Retrying at the next refresh</span>'
    : `<a class="lc2 lc-paste" href="${jobHref(l.id, 'analyze')}" title="The site blocks automatic reading: paste the description on the job page and it is analyzed from that">Paste the description ›</a>`}</span>`;
  return `<span class="lc lc-fit"><span class="lc1"><b>${esc(tr)}</b><span class="dot" aria-hidden="true">·</span>${esc(sk)}</span>${line2 ? `<span class="lc2${line2[0] ? ' ' + line2[0] : ''}" title="${esc(line2[1])}">${esc(line2[1])}</span>` : ''}</span>`;
}
function visaCol(l) {
  const n = typeof l.h1b === 'number' ? l.h1b : null, lca = typeof l.lca === 'number' ? l.lca : null;
  const ab = outsideUS(l), where = ab ? ab.join(' / ') : '';
  const say = ab ? (l.permit === false ? ['pos', `Can work in ${where}`, 'Profile lists this country as one where you can already work']
      : ['warn', `Needs a ${where} work permit`, 'Outside the U.S.: CPT and OPT do not apply. If you can already work there, add the country in Profile › Work authorization'])
    : l.sponsor === 'no' && l.optExcluded ? ['neg', 'CPT/OPT not accepted', 'The posting turns away CPT/OPT candidates']
      : l.sponsor === 'no' && l.hardBlock === false ? ['warn', 'No future sponsorship', 'Workable on CPT for the internship; a screening and return-offer risk']
      : l.sponsor === 'no' ? ['neg', 'No sponsorship', 'The posting says it does not sponsor']
      : l.sponsor === 'yes' ? ['pos', 'CPT/OPT friendly', 'The posting welcomes CPT/OPT or offers sponsorship']
        : null; // the posting says nothing about sponsorship: no line (it was the same on almost every row)
  const rec = lca !== null ? [`${lca.toLocaleString('en-US')} H-1B filings`, `U.S. Department of Labor, ${(F.fetch && F.fetch.lca) || 'last 12 months'}`]
    : n !== null ? [`${n.toLocaleString('en-US')} H-1B approvals`, `USCIS H-1B Employer Data Hub, ${h1bLabel()}, the latest year USCIS published. Settings › Data check imports newer DOL filings.`] : l.source === 'simplify' ? ['No H-1B record', 'This employer is not in the USCIS or DOL files'] : null;
  const approx = l.h1bApprox || l.lcaApprox ? ' (approximate name match)' : '';
  const pth = pathFor(l), et = [...(pth && pth.level === 'strong' ? [['pos', 'Path to stay', pth.reasons.join(' · ')]] : []), ...empTags(l.company).filter((x) => !(pth && pth.level === 'strong' && /cap-exempt/i.test(x[1])))], etx = et.map(([c, t]) => `<span class="${c}">${t}</span>`).join('<span class="dot">·</span>');
  /* Two short lines: the posting's own wording (or the record count) first, then the rest; tags wrap instead of being cut. */
  const tip = esc([rec ? rec[1] + approx : '', ...et.map((x) => x[2])].filter(Boolean).join(' · '));
  const recT = rec ? esc(rec[0]) + (approx ? ' ≈' : '') : '';
  const dot = '<span class="dot">·</span>';
  if (say) return `<span class="lc lc-visa"><span class="lc1 ${say[0]}" title="${esc(say[2])}">${say[1]}</span>${rec || et.length ? `<span class="lc2" title="${tip}">${recT}${rec && et.length ? dot : ''}${etx}</span>` : ''}</span>`;
  if (!rec && !et.length) return '<span class="lc lc-visa"></span>';
  return `<span class="lc lc-visa">${rec ? `<span class="lc1 quiet" title="${tip}">${recT}</span>` : ''}${et.length ? `<span class="${rec ? 'lc2' : 'lc1'} tags" title="${tip}">${etx}</span>` : ''}</span>`;
}
/* The one fact that most changes the decision for a listing, if any. */
function decisive(l) {
  const [ak] = action(l);
  if (l.dup) return UI.justSaved.has(l.id) ? `<span class="saved-t">✓ ${esc(LABEL[l.dup.status])} · in Applications</span>` : `<span>Tracking · ${esc(LABEL[l.dup.status])}</span>`;
  if (ak === 'blocked') return `<span class="neg" title="${esc(((eligOf(l) || {}).blockers || []).join('; '))}">Not eligible</span>`;
  const n = daysFrom(l.deadline);
  if (n !== null && n <= 7) return dlTag(l.deadline);
  return '';
}
/* Listing priority sees only the listing and agrees only loosely with Fit (Insights), so the top of a group is worth
   reading in full. One click analyzes the unanalyzed ones (about $0.002 each through the API). */
const canAnalyze = (l) => !l.dup && l.kind !== 'fit' && l.url && l.textRead !== false && !l.permit && !(kitOf(l) || {}).analyzed;
/* Applications › To apply: the same one-click analysis for saved jobs not read yet (DESIGN.md §24). */
const canAnalyzeApp = (a) => a.status === 'saved' && !!a.url && !(kitOf(a) || {}).analyzed;
function analyzeAppsBtn(rows) {
  if (!HOOKS.analyzeListings || !(HOOKS.aiReady && HOOKS.aiReady())) return '';
  const todo = rows.filter((a) => canAnalyzeApp(a) && !UI.anFailed.has(a.id)).slice(0, 8); if (!todo.length) return '';
  return `<button class="btn sm lsec-ab" type="button" data-analyze-apps="${esc(todo.map((a) => a.id).join(','))}" ${UI.analyzing ? 'disabled' : ''} title="Read the full posting${todo.length === 1 ? '' : 's'} against your Profile for a Fit score (blue ring), eligibility and gaps.">${UI.analyzing ? 'Analyzing…' : `Analyze ${todo.length}`}<span class="cost">$${(todo.length * 0.002).toFixed(3)}</span></button>`;
}
/* Analyses that could not run need something from you: say which job, why, and the one thing that fixes it. Stays until
   the job is analyzed or closed, instead of a toast that is gone before it is read. */
function needsYou(rows) {
  const xs = rows.filter((a) => UI.anFailed.has(a.id) && !(kitOf(a) || {}).analyzed); if (!xs.length) return '';
  return `<div class="an-need" role="status"><span class="an-need-i" aria-hidden="true"><svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/></svg></span>
    <div class="an-need-b"><b>${xs.length === 1 ? 'One job needs' : xs.length + ' jobs need'} the description pasted before it can be analyzed</b>
    <ul>${xs.map((a) => `<li><span><span class="an-need-t"><b>${esc(a.company)}</b> · ${esc(a.role)}</span><span class="sub">${esc(UI.anWhy[a.id] || 'The posting page could not be read.')}</span></span><a class="btn sm" href="#job/${esc(encodeURIComponent(a.id))}/paste">Paste the description</a></li>`).join('')}</ul></div></div>`;
}
function runAnalyzeApps(ids) { return analyzeRun(ids.map((id) => S.apps.find((a) => a.id === id)).filter(Boolean)); }
const ANALYZE_ALL_MAX = 60; // one click spends at most about $0.12
function analyzeBar(items) {
  if (!HOOKS.analyzeListings || !(HOOKS.aiReady && HOOKS.aiReady())) return '';
  if (UI.analyzing && UI.anProg && items.some((l) => UI.anIds && UI.anIds.has(l.id))) return `<button class="btn sm lsec-ab busy" type="button" disabled aria-live="polite"><span class="an-spin" aria-hidden="true"></span>Analyzing ${UI.anProg.done} of ${UI.anProg.total}…</button>`;
  const all = items.filter((l) => canAnalyze(l) && !UI.anFailed.has(l.id)).slice(0, ANALYZE_ALL_MAX), todo = all.slice(0, 8); if (!todo.length) return '';
  /* The top 8 by default (about 30 s, under two cents); "All N" for clearing a section in one go. Same progress either way. */
  const cost = (n) => `$${(n * 0.002).toFixed(3)}`, ids = (xs) => esc(xs.map((l) => l.id).join(','));
  const tip = 'Read the full postings against your Profile for a measured Fit (solid ring). A dashed ring is an estimate from the listing alone.';
  return all.length > todo.length
    ? `<span class="lsec-abs"><button class="btn sm lsec-ab" type="button" data-analyze-many="${ids(todo)}" title="${tip}">Analyze top 8 of ${all.length}<span class="cost">${cost(8)}</span></button><button class="btn sm ghost lsec-all" type="button" data-analyze-many="${ids(all)}" title="Analyze all ${all.length} in this section, three at a time">All ${all.length}<span class="cost">${cost(all.length)}</span></button></span>`
    : `<button class="btn sm lsec-ab" type="button" data-analyze-many="${ids(todo)}" title="${tip}">Analyze ${todo.length}<span class="cost">${cost(todo.length)}</span></button>`;
}
function lrow(l) {
  const sel = UI.select && !l.dup, picked = sel && UI.selected.has(l.id), ref = l.dup ? 'a:' + l.dup.id : 'l:' + l.id;
  const facts = [l.isNew && !l.dup ? '<span class="new-t">New</span>' : '', decisive(l), `<span>${esc(firstLoc(usFirst(l)))}</span>`, (kitOf(l) || {}).pay ? `<span class="pay" title="Pay as the posting states it">${esc(kitOf(l).pay)}</span>` : '', l.posted ? `<span>${ago(l.posted)}</span>` : '', (() => { const n = dlKey(l); return n === Infinity ? '' : `<span class="${n <= 7 ? 'due soon' : 'due'}">due ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : esc(new Date(l.deadline + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}</span>`; })()].filter(Boolean).slice(0, 5);
  return `<article class="lrow${UI.select ? ' sel' : ''}${picked ? ' picked' : ''}${peekCls(ref)}" data-ref="${esc(ref)}" aria-label="${esc(l.company + ', ' + l.role + ', priority ' + l.total)}">
    ${UI.select ? (sel ? `<input type="checkbox" data-pick="${esc(l.id)}" ${picked ? 'checked' : ''} aria-label="Select ${esc(l.company)}">` : '<span></span>') : ''}
    ${ring(l.total, l.kind)}
    <button class="lmain" type="button" ${sel ? `data-picktoggle="${esc(l.id)}" aria-pressed="${picked}"` : `data-peek="${esc(ref)}" aria-controls="peek" aria-expanded="${UI.peek === ref}"`}>
      <span class="lc lc-job"><span class="l1" title="${esc(l.company + ' · ' + l.role)}"><b>${esc(l.company)}</b><span class="role">${esc(l.role)}</span></span>
      <span class="l2">${facts.join('<span class="dot" aria-hidden="true">·</span>')}</span></span>${fitCol(l)}${visaCol(l)}
    </button>
    ${acts((!l.dup && canAnalyze(l) && HOOKS.aiReady && HOOKS.aiReady() ? `${UI.anIds && UI.anIds.has(l.id) ? `<button class="btn sm ghost an-btn busy" type="button" disabled><span class="an-spin" aria-hidden="true"></span>Analyzing</button>` : `<button class="btn sm ghost an-btn" type="button" data-analyze-many="${esc(l.id)}" title="Read the full posting and compute the Fit (about $0.002)">Analyze</button>`}` : '') + (l.dup ? primaryFor(ref) : primaryFor('l:' + l.id)), l.dup ? ref : 'l:' + l.id, l.company)}
  </article>`;
}
/* "More" menus: the same choices for a row and for the preview panel. */
/* Row menus (macOS style): the decision first, then ways to look at the job, then edits, then the way out.
   Groups are split by a divider; short hints only where the label alone is ambiguous. */
function menuFor(ref) {
  const [k, id] = ref.split(':');
  if (k === 'l') {
    const l = scored().find((x) => x.id === id) || {};
    return [
      { value: 'save', label: 'Save to Applications' },
      { value: 'applied', label: 'Mark as applied today' },
      ...(canAnalyze(l) && HOOKS.aiReady && HOOKS.aiReady() ? [{ value: 'analyze', label: 'Analyze the posting', hint: 'about $0.002' }] : []),
      { value: 'peek', label: 'Quick view', sep: true },
      { value: 'job', label: 'Open job page', hint: 'fit · resume · letter' },
      ...(safeUrl(l.url) ? [{ value: 'posting', label: 'Open original posting', ext: true }, { value: 'copy', label: 'Copy link' }] : []),
      { value: 'watch', label: watched(l.company) ? `Edit ${l.company} on the Watchlist…` : `Watch ${l.company}…`, hint: 'tell me when it posts', sep: true },
      { value: 'dismiss', label: 'Not interested', more: true, sep: true, quiet: true }];
  }
  const a = S.apps.find((x) => x.id === id); if (!a) return [];
  const closed = CLOSED.includes(a.status), url = safeUrl(a.url);
  const it = [];
  if (a.status === 'saved') { const [nl] = nextStep(a); it.push({ value: 'next', label: nl }, { value: 'applied-app', label: 'Mark as applied today' }); }
  else if (!closed) { it.push({ value: 'stage', label: 'Move to stage', more: true }); it.push({ value: 'followup', label: 'Log a follow-up today', hint: (a.followLog || []).length ? `${a.followLog.length} so far` : '' }); if (a.status === 'applied') it.push({ value: 'fu-email', label: 'Copy follow-up email', hint: 'from your Profile' }); }
  else it.push({ value: 'reopen', label: 'Reopen', hint: 'back to ' + (reached(a, 'applied') ? 'Applied' : 'Saved') });
  it.push({ value: 'peek', label: 'Quick view', sep: true }, { value: 'job', label: 'Open job page', hint: 'fit · resume · letter' });
  if (url) it.push({ value: 'posting', label: 'Open original posting', ext: true }, { value: 'copy', label: 'Copy link' });
  it.push({ value: 'edit', label: 'Edit details…', hint: 'dates, notes, contacts', sep: true });
  const fromListing = a.listingId || scored().some((l) => l.dup && l.dup.id === a.id);
  if (a.status === 'saved' && fromListing) it.push({ value: 'unsave', label: 'Unsave', hint: 'back to New listings', sep: true, quiet: true });
  if (a.status === 'saved') it.push({ value: 'skip', label: 'Not applying', hint: 'moves to Closed', sep: !fromListing, quiet: true });
  else if (!closed) it.push({ value: 'close', label: 'Close', more: true, sep: true, quiet: true });
  return it;
}
function runMenu(ref, v, anchor) {
  const [k, id] = ref.split(':'), a = k === 'a' ? S.apps.find((x) => x.id === id) : null, l = k === 'l' ? scored().find((x) => x.id === id) : null;
  const url = safeUrl(a ? a.url : l ? l.url : '');
  if (v === 'peek') return openPeek(ref);
  if (v === 'job') { location.hash = jobHref(a ? a.id : id).slice(1); return; }
  if (v === 'posting') { if (url) window.open(url, '_blank', 'noopener'); return; }
  if (v === 'applied') return trackListings([id], 'applied');
  if (v === 'save') return trackListings([id], 'saved');
  if (v === 'analyze') return runAnalyze([id]);
  if (v === 'watch') return watchDialog((l || a || {}).company);
  if (v === 'copy') { if (url) copyText(url).then(() => toast('Link copied'), () => toast('Could not copy the link')); return; }
  if (v === 'dismiss') return menuAt(anchor, 'Why not interested?', dismissItems(), (r) => dismissListings([id], r), { align: 'right' });
  if (!a) return;
  if (v === 'fu-email') return copyFollowUp(a);
  if (v === 'applied-app') { checkpoint(); setStatus(a, 'applied'); a.snoozeUntil = ''; save(); render(); const n = appliedOn(iso(TODAY)), g = +S.settings.dailyGoal || 3; return toast(`${a.company} marked Applied · ${n}/${g} today`, true); }
  if (v === 'edit') return openDrawer(a.id);
  if (v === 'next') { const [, step] = nextStep(a); location.hash = jobHref(a.id, step).slice(1); return; }
  if (v === 'followup') { checkpoint(); logFollowUp(a, iso(TODAY)); save(); render(); return toast(`${a.company}: follow-up logged`, true); }
  if (v === 'stage') return menuAt(anchor, 'Move to', FLOW.filter((s2) => s2 !== a.status && s2 !== 'saved').map((s2) => ({ value: s2, label: LABEL[s2] })), (s2) => { checkpoint(); moveTo(a, s2); save(); render(); toast(`${a.company} → ${LABEL[s2]}`, true); }, { align: 'right' });
  if (v === 'close') return menuAt(anchor, 'Close as', CLOSE_REASONS.filter(([c]) => c !== 'missed').map(([c, l, h]) => ({ value: c, label: l, hint: h })), (c) => { checkpoint(); setStatus(a, c); save(); render(); toast(`${a.company} closed · ${LABEL[c]}`, true); }, { align: 'right' });
  if (v === 'reopen') { checkpoint(); setStatus(a, reached(a, 'applied') ? 'applied' : 'saved'); save(); render(); return toast(`${a.company} reopened`, true); }
  if (v === 'unsave') return unsave(a);
  if (v === 'skip') { checkpoint(); setStatus(a, 'withdrawn'); a.notes = ((a.notes || '') + ` Decided not to apply on ${fmt(iso(TODAY))}.`).trim(); save(); render(); return toast(`${a.company}: not applying · moved to Closed`, true); }
}
/* Saved by mistake: remove the application so the listing shows again in New listings. */
function unsave(a) {
  const src = scored().find((l) => (a.listingId && l.id === a.listingId) || (l.dup && l.dup.id === a.id));
  checkpoint(); S.apps = S.apps.filter((x) => x.id !== a.id); if (UI.peek === 'a:' + a.id) UI.peek = src ? 'l:' + src.id : null;
  UI.scoredRev++; save(true); render(); toast(`${a.company} unsaved · back in New listings`, true);
}

/* ---------- preview panel: decide from the list without losing your place ---------- */
const PK = { cache: new Map() };
const APPS_PEEK = () => ['table', 'board'].includes(route());
/* Board cards have no [data-peek] button, so stepping with J and K also walks the cards in board order. */
const peekRefs = () => (route() === 'board' ? $$('.card[data-ref]').map((c) => c.dataset.ref) : $$('[data-peek]').map((b) => b.dataset.peek)).filter((r, i, arr) => arr.indexOf(r) === i);
function openPeek(ref) { const was = UI.peek; UI.peek = ref; render(); const h = $('#pkTitle'); if (h && was !== ref) h.focus(); }
function closePeek(restore = true) {
  if (!UI.peek) return; const ref = UI.peek; UI.peek = null; renderPeek(); $$('.peeking').forEach((r) => r.classList.remove('peeking'));
  $$('[data-peek][aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  if (restore) { const b = $(`[data-peek="${CSS.escape(ref)}"]`); if (b) b.focus(); }
}
/* Click outside the preview closes it (as with a macOS popover). Clicks that open or switch the preview, and clicks in
   menus, dialogs, the edit drawer or a toast, leave it to their own handlers. */
document.addEventListener('pointerdown', (e) => {
  if (!UI.peek || e.button !== 0) return;
  const t = e.target;
  if (!(t instanceof Element) || !document.contains(t)) return;
  if (t.closest('#peek, .lrow, [data-peek], [data-open], dialog, #drawer, #scrim, .toast, .menu, [role="menu"], .selbar')) return;
  closePeek(false);
}, true);
function peekStep(dir) {
  const refs = peekRefs(); if (!refs.length) return;
  const i = refs.indexOf(UI.peek), n = refs[i < 0 ? 0 : Math.max(0, Math.min(refs.length - 1, i + dir))];
  if (n === UI.peek) return; openPeek(n); const row = $(`[data-ref="${CSS.escape(n)}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
}
function peekItem() {
  if (!UI.peek) return null; const [k, id] = UI.peek.split(':');
  if (k === 'l') { const l = scored().find((x) => x.id === id); if (!l) return null; if (l.dup) { UI.peek = 'a:' + l.dup.id; return peekItem(); } return { l }; }
  const a = S.apps.find((x) => x.id === id); if (!a) return null;
  const l = scored().find((x) => (a.listingId && x.id === a.listingId) || (x.dup && x.dup.id === a.id)) || null;
  return { a, l };
}
function peekAnalysis(key) {
  if (Store.mode !== 'file') return null;
  const c = PK.cache.get(key); if (c) return c;
  PK.cache.set(key, { loading: true });
  fetch('api/job?key=' + encodeURIComponent(key), { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((d) => { PK.cache.set(key, { job: d && d.job }); if (UI.peek) renderPeek(); }).catch(() => PK.cache.set(key, {}));
  return PK.cache.get(key);
}
/* On New listings with a wide window the preview is a docked pane (like Mail): always there, empty until you pick a row. */
const DOCK_MIN = 1100;
const docked = () => route() === 'inbox' && window.innerWidth >= DOCK_MIN && !UI.select;
/* What changes often, edited in place and saved as you go (Undo with ⌘Z); company, role, link and the rest stay in
   Edit details. Each field saves on change, the way Reminders and Contacts do. */
function pkEdit(a) {
  const f = (id, label, html, wide) => `<label class="field${wide ? ' wide' : ''}" for="pkf-${id}"><span>${label}</span>${html}</label>`;
  const d = (k) => `<input type="date" id="pkf-${k}" data-pkf="${k}" value="${esc(a[k] || '')}">`;
  return `<section class="pk-sec pk-edit" aria-label="Edit ${esc(a.company)}"><h3>Status and next step <span class="sub">saved as you go</span></h3>
    <div class="pk-grid">
      ${f('status', 'Status', `<select id="pkf-status" data-pkf="status">${opts(STAGES, a.status)}</select>`)}
      ${f('deadline', 'Deadline', d('deadline'))}
      ${f('nextText', 'Next step', `<input type="text" id="pkf-nextText" data-pkf="nextText" placeholder="e.g. Send thank-you note" value="${esc(a.nextText || '')}">`)}
      ${f('nextDate', 'Next step date', d('nextDate'))}
      ${a.status !== 'saved' ? f('applied', 'Date applied', d('applied')) : ''}
      ${f('notes', 'Notes', `<textarea id="pkf-notes" data-pkf="notes" rows="3" class="auto" placeholder="Anything to remember about this application">${esc(a.notes || '')}</textarea>`, true)}
    </div></section>`;
}
function renderPeek() {
  const el = $('#peek'), it = peekItem(), dock = docked();
  document.body.classList.toggle('peek-open', !!it && !dock);
  document.body.classList.toggle('dock', dock && !!it); // the pane docks only while a listing is selected
  if (!it) {
    if (UI.peek) UI.peek = null;
    document.body.classList.remove('dock'); el.hidden = true; el.innerHTML = ''; return;
  }
  const { a, l } = it, x = a || l, ref = UI.peek, key = listingKey({ url: x.url, company: x.company, role: x.role }), k = KIT[key] || {};
  const dl = x.deadline, sp = (a ? a.sponsor : l.sponsor), id = a ? a.id : l.id;
  const meta = [x.track || (l && l.t) ? `<span class="chip tag">${esc(x.track || l.t)}</span>` : '', x.location ? `<span>${esc(x.location.split('; ').slice(0, 2).join('; '))}${x.location.split('; ').length > 2 ? ' +' + (x.location.split('; ').length - 2) : ''}</span>` : '',
    x.posted ? `<span>Posted ${ago(x.posted)}</span>` : '', dl ? dlTag(dl) : '', a ? stChip(a.status) : ''].filter(Boolean).join('');
  const secondary = a ? (a.status === 'saved' ? `<button class="btn sm" type="button" data-applied-app="${a.id}">Mark applied</button>` : `<button class="btn sm" type="button" data-pkm="edit">Edit details</button>`)
    : `<button class="btn sm" type="button" data-appliedl="${esc(l.id)}" title="Adds it as Applied today">I already applied</button>`;
  const steps = [['Analyze', k.analyzed ? 'done' : ''], ['Resume', k.resume === 'ai' || k.resumeExported ? 'done' : k.resume ? 'part' : ''], ['Cover letter', k.letter === 'ai' || k.letterExported ? 'done' : k.letter ? 'part' : ''], ['Applied', a && reached(a, 'applied') ? 'done' : '']];
  /* Display only (the score itself is unchanged): round the parts with largest remainders so the shown points add up to
     the shown total, hide zero-weight parts (degree level is a filter, not points), and name a cap when one applies. */
  const shownPts = (ps) => { const fl = ps.map((v) => Math.floor(v)); let left = Math.round(ps.reduce((t, v) => t + v, 0)) - fl.reduce((t, v) => t + v, 0);
    ps.map((v, i) => [v - fl[i], i]).sort((u, w) => w[0] - u[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } }); return fl; };
  const partsOf = (x) => { const tot = typeof x.priority === 'number' ? x.priority : x.total; /* an analyzed listing's total is its Fit; the breakdown explains the priority */
    const pts = shownPts(x.parts.map((p) => p.pts)), sum = pts.reduce((t, v) => t + v, 0), capped = typeof tot === 'number' && sum - (x.pen || 0) > tot;
    return `<div class="pk-parts">${x.parts.map((p, i) => { if (!p.max) return ''; const v = p.pts / p.max; return `<div class="fp"><span class="fp-l">${WEIGHT_LABEL[p.k]}</span><span class="fbar"><span style="width:${Math.round(v * 100)}%"></span></span><span class="num fp-n">${pts[i]}/${Math.round(p.max)}</span></div>`; }).join('')}${x.pen ? `<div class="fp"><span class="fp-l">No-sponsorship penalty</span><span></span><span class="num fp-n neg">−${x.pen}</span></div>` : ''}${capped ? `<div class="fp"><span class="fp-l" title="${x.sponsor === 'no' || x.permit ? 'Listings that will not sponsor have a maximum score (Settings › Scoring)' : 'The total has a maximum for this listing'}">${x.sponsor === 'no' || x.permit ? 'No-sponsor cap' : 'Cap'}</span><span></span><span class="num fp-n neg">max ${tot}</span></div>` : ''}</div>`; };
  const parts = l ? partsOf(l) : '';
  const an = k.analyzed ? peekAnalysis(key) : null, A = an && an.job && an.job.analysis;
  const ai = !k.analyzed ? `<p class="sub">Not analyzed yet. The job page reads the posting with Claude: who it is for, sponsorship, keywords and a fit score.</p>`
    : !A ? `<p class="sub">${an && an.loading ? 'Loading…' : 'Analysis not available.'}</p>`
      : `<p>${esc(A.summary || '')}</p><dl class="pk-dl">${(A.audience && (A.audience.degreeLevels || []).length) ? `<dt>Who it is for</dt><dd>${esc(A.audience.degreeLevels.join(', '))}${A.audience.gradText ? ' · ' + esc(A.audience.gradText) : ''}</dd>` : ''}
        <dt>Sponsorship</dt><dd>${esc({ yes: 'Sponsors', no: 'No sponsorship', not_stated: 'Not stated', unknown: 'Not stated' }[A.sponsorship && A.sponsorship.status] || 'Not stated')}</dd>
        ${A.timing && (A.timing.term || A.timing.deadline) ? `<dt>Timing</dt><dd>${esc([A.timing.term, A.timing.deadline ? 'apply by ' + fmt(A.timing.deadline) : ''].filter(Boolean).join(' · '))}</dd>` : ''}
        ${(A.requiredSkills || []).length ? `<dt>Required</dt><dd>${esc(A.requiredSkills.slice(0, 8).join(', '))}</dd>` : ''}</dl>`;
  el.innerHTML = `<div class="pk-head"><div class="pk-t"><h2 id="pkTitle" tabindex="-1">${esc(x.company)}</h2><p>${esc(x.role)}</p></div>
      <button class="btn icon ghost" type="button" data-pkclose aria-label="Close preview" title="Close (Esc)"><svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 3l6 6M9 3L3 9"/></svg></button></div>
    <div class="pk-meta">${meta}</div>
    <div class="pk-acts">${primaryFor(ref, 'btn')}${secondary}${safeUrl(x.url) ? link(x.url, 'Posting ↗', 'btn ghost') : ''}${moreBtn(ref, x.company).replace('btn sm ghost icon', 'btn ghost icon')}</div>
    <a class="pk-open" href="${jobHref(id)}"><span><b>Open the job page</b><span class="sub">Analyze the posting, tailor the resume, write the cover letter, apply</span></span><span aria-hidden="true">→</span></a>
    ${a ? pkEdit(a) : ''}
    <section class="pk-sec"><h3>Progress</h3><ol class="pk-steps">${steps.map(([t, st], i) => `<li class="${st}"><span class="sn" aria-hidden="true">${st === 'done' ? '<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.3l2.3 2.3 4.7-5"/></svg>' : i + 1}</span>${t}<span class="sr">${st === 'done' ? ' done' : st === 'part' ? ' in progress' : ' not started'}</span></li>`).join('')}</ol></section>
    <section class="pk-sec"><h3>${l ? `Listing priority ${typeof l.priority === 'number' ? l.priority : l.total}` : typeof a.score === 'number' ? `Listing priority ${a.score} when saved` : 'Priority'}</h3>${l ? `${parts}${evidence(l)}${skillLine(l)}` : a && a.facts ? (() => { const fl = Object.assign({ source: 'extension' }, a.facts); const sc = factScore(a, a.facts); return `${partsOf(sc)}${evidence(Object.assign(fl, { flags: sc.flags }))}${skillLine(Object.assign(fl, { matched: sc.matched, missing: sc.missing }))}<p class="sub">Scored like a feed listing from the posting you saved${a.source ? ' from ' + esc(a.source) : ''}.</p>`; })() : `<p class="sub">No posting text saved yet, so there is no listing score. Analyze the job (it reads the posting) or paste the description on its job page.</p>`}</section>${employerChecks((l || a || {}).company, l || a)}
    <section class="pk-sec"><h3>Claude’s analysis</h3>${ai}</section>
    <p class="pk-keys"><span class="kbd">J</span> <span class="kbd">K</span> next / previous${l && route() === 'inbox' ? ' · <span class="kbd">S</span> save · <span class="kbd">X</span> not interested' : ''} · <span class="kbd">Esc</span> close</p>`;
  el.hidden = false;
}

/* ---------- settings ---------- */
/* Grouped the way macOS System Settings groups its sidebar: what you look for, how it is ranked, your routine, the app. */
/* Settings is how the app works for you; facts about you (preferences, work authorization, resume versions) live in
   Profile (DESIGN.md §21). Grouped like System Settings: the feed, ranking, your routine, the app. */
const SECTIONS = [['search', 'Listings feed'], ['scoring', 'Scoring', 1], ['outcomes', 'Score vs. outcomes'], ['goals', 'Goals and reminders', 1], ['calendar', 'Calendar'], ['claude', 'Claude'], ['health', 'Data check', 1], ['data', 'Your data'], ['appearance', 'Appearance']];
const MOVED_TO_PROFILE = { workauth: 'auth', resumes: 'rules' };
const numField = (id, label, key, min, max, hint, step) => `<label class="field"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" step="${step || 1}" data-setting="${key}" data-min="${min}" data-max="${max}" value="${esc(S.settings[key])}">${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
R.settings = () => {
  const st = S.settings;
  let tot = 0; for (const k of C.WEIGHT_KEYS) tot += Math.max(0, +st.weights[k] || 0);
  const mine = new Set(st.mySkills);
  const where = Store.mode === 'file' ? 'Saved to <b>data/tracker.json</b> on your computer. A backup is made at most every 30 minutes and before every delete, import or restore.' : 'Saved in <b>this browser only</b>. Clearing site data erases it, so export a backup regularly, or run the local server to save to a file.';
  const calUrl = location.origin + '/calendar.ics';
  const notifState = !('Notification' in window) ? 'This browser does not support notifications.' : Notification.permission === 'denied' ? 'Blocked in the browser’s site settings. Allow notifications for this page there, then switch this on.' : st.notify && Notification.permission === 'granted' ? 'On. Reminders appear while a tracker tab is open (it can be in the background).' : 'Off.';
  const pane = settingsPaneNow();
  return `<div class="settings" data-pane="${pane}">
  <nav class="stoc" aria-label="Settings sections">${SECTIONS.map(([k, l, gap]) => `${gap ? '<span class="stoc-gap" aria-hidden="true"></span>' : ''}<a href="#settings/${k}" data-stoc="${k}"${k === pane ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  <div class="sbody">
  <section class="panel" id="s-search"><h2>Listings feed <small>which new listings come in, and how often</small></h2>
    <div class="notice"><span><b>What you are looking for lives in your Profile:</b> ${st.targets.length ? st.targets.join(', ') : 'no target tracks'} · ${st.places.length ? esc(st.places.join(', ')) : 'any place'} · ${(() => { const ps = profileSkills(); return ps ? `${plural(ps.length, 'skill')} from your Profile for scoring` : `${plural(mine.size, 'skill')} ticked for scoring`; })()}.</span><a class="btn sm" href="#profile/prefs">Edit in Profile</a></div>
    <label class="switch"><input type="checkbox" id="p-hide" ${st.hideNoSponsor ? 'checked' : ''}> Hide listings that say they do not sponsor visas ${eff(true)}</label>
    <label class="switch"><input type="checkbox" id="p-notify" ${st.notifyNew !== false ? 'checked' : ''}> Notify me on this Mac when a refresh finds new strong matches <span class="hint">at or above your Top score, from the listing alone</span></label>
    <div class="grid2">${numField('p-window', `Show listings posted in the last (days) ${eff(false)}`, 'windowDays', 1, 60)}
      ${numField('p-hours', 'Refresh listings every (hours) <span class="eff later">applies within 5 min</span>', 'fetchHours', 1, 24)}</div>
    <div class="row"><span class="empty fetch-line">${fetchSummary()}</span><button class="btn sm" type="button" data-action="refresh" ${refreshing ? 'disabled' : ''}>${refreshing ? 'Refreshing…' : 'Refresh now'}</button></div>
    <p class="empty">The refresh runs on your Mac with no AI calls. The Mac must be awake; a missed run happens within 5 minutes of waking.</p></section>

  <section class="panel" id="s-scoring"><h2>Scoring ${eff(true)}</h2>
    <div class="field"><span>Weights <span class="hint">relative, any scale; the share column shows each one’s part of 100 points</span></span>
    <div class="weights">${C.WEIGHT_KEYS.map((k) => { const sh = tot ? (Math.max(0, +st.weights[k] || 0) / tot * 100) : 0; return `<label for="w-${k}">${WEIGHT_LABEL[k]} <span class="hint">· ${WEIGHT_HINT[k]}</span></label><input id="w-${k}" type="number" min="0" max="100" step="5" data-weight="${k}" value="${st.weights[k]}"><span class="share" aria-label="${Math.round(sh)} percent"><span class="prog"><span style="width:${sh}%"></span></span>${Math.round(sh)}%</span>`; }).join('')}</div></div>
    <div class="grid2">
      ${numField('p-tshare', '“Apply now”: top share of listings (%)', 'topShare', 1, 50, 'Relative to today’s eligible listings, because listing priorities bunch together. With fewer than 10 listings the Fit bands below are used.')}
      ${numField('p-lshare', '“Low priority”: bottom share (%)', 'lowShare', 0, 50, 'These go to the collapsed “Lower priority” group. Nothing is hidden.')}
      ${numField('p-top', 'Strong fit from (analyzed jobs)', 'topScore', 1, 100, 'An analyzed job’s Fit at or above this, with nothing to confirm, is “Apply now”.')}
      ${numField('p-min', 'Weak fit below (analyzed jobs)', 'minScore', 0, 99, 'An analyzed job’s Fit below this is “Low priority”.')}
      ${numField('p-pen', 'No-sponsorship penalty (points)', 'noSponsorPenalty', 0, 100, 'Subtracted when a posting says it will not sponsor.')}
      ${numField('p-hl', 'Recency half-life (days)', 'recencyHalfLife', 1, 30, 'The recency points halve every this many days.')}
    </div>
    <div class="row"><button class="btn sm plain" type="button" data-action="scoring-reset" title="Undo is available">Reset scoring to defaults</button></div>
    <div class="field"><span>Preview: top listings now <span class="hint">· arrows show the change since you opened this page</span></span>${previewList()}</div></section>

  <section class="panel" id="s-outcomes"><h2>Score vs. outcomes <small>use this to calibrate the weights</small></h2>${calibration()}</section>

  <section class="panel" id="s-goals"><h2>Goals and reminders ${eff(true)}</h2>
    <div class="grid2">${numField('p-dgoal', 'Daily goal (applications)', 'dailyGoal', 1, 20)}${numField('p-wgoal', 'Weekly goal (applications)', 'weeklyGoal', 1, 60)}
      ${(() => { const d = +S.settings.dailyGoal || 3, w = +S.settings.weeklyGoal || 10; return d * 5 !== w ? `<p class="sub goal-sync" style="grid-column:1/-1">At ${d} a day, five weekdays make ${d * 5}; your weekly goal is ${w}, so the two tiles on the Dashboard disagree. <button type="button" class="linkbtn" data-action="sync-goals">Set the weekly goal to ${d * 5}</button></p>` : ''; })()}
      ${numField('p-fu', 'Suggest a follow-up after (quiet days)', 'followUpDays', 3, 60)}${numField('p-stale', 'Offer to close as “No response” after (days)', 'staleDays', 15, 120)}
      ${numField('p-maxage', 'Close saved jobs not sent once the posting is older than (days)', 'maxPostAge', 7, 120, 'Interview chances fall as a posting ages. Closed as “Missed deadline”, never deleted; a future deadline keeps a job open.')}
      <label class="switch"><input type="checkbox" id="p-autoclose" ${st.autoCloseOld !== false ? 'checked' : ''}> Close them automatically once a day, with Undo (off: the Dashboard asks first)</label>
      ${numField('p-sstale', 'Remind me about a saved application after (days)', 'savedStaleDays', 2, 30)}${numField('p-slimit', 'Saved list limit', 'savedLimit', 3, 60, 'Saved applications lead today’s queue. Past the limit, the dashboard asks you to apply or drop a few first.')}</div>
    <div class="field"><span>Desktop notifications</span><label class="switch"><input type="checkbox" id="p-notify" ${st.notify && 'Notification' in window && Notification.permission === 'granted' ? 'checked' : ''} ${'Notification' in window ? '' : 'disabled'}> Remind me about deadlines, interviews, follow-ups and new “Apply now” matches</label>
      <span class="hint">${notifState}</span>${st.notify && 'Notification' in window && Notification.permission === 'granted' ? '<div class="row"><button class="btn sm" type="button" data-action="notify-test">Send a test notification</button></div>' : ''}</div></section>

  ${HOOKS.settings ? HOOKS.settings() : ''}
  ${HOOKS.dataCheck ? HOOKS.dataCheck() : ''}


  <section class="panel" id="s-calendar"><h2>Calendar</h2>
    ${Store.mode === 'file' ? `<p class="empty">Deadlines of saved applications, next steps and interview rounds, as a calendar your calendar app can subscribe to. It updates on its own while the tracker is running.</p>
    <div class="field"><span>Subscription address</span><div class="copy"><input id="calUrl" type="text" readonly value="${esc(calUrl)}" aria-label="Calendar subscription address"><button class="btn" type="button" data-action="copy-cal">Copy</button></div>
    <span class="hint">Apple Calendar: File › New Calendar Subscription, paste the address. Google Calendar cannot reach your Mac, so download the file and import it instead.</span></div>
    <div class="row"><a class="btn" href="calendar.ics?download=1" download="internship-tracker.ics">Download .ics file</a></div>`
      : '<p class="empty">The calendar is served by the local server. Start it with <span class="kbd">python3 server.py</span> to subscribe or download.</p>'}</section>

  <section class="panel" id="s-data"><h2>Your data <small>${plural(S.apps.length, 'application')} · ${plural(F.listings.length + S.manualListings.length, 'listing')}</small></h2>
    <p class="empty">${where}</p>
    <div class="row"><button class="btn" type="button" data-action="export">Download backup</button><button class="btn" type="button" data-action="pick-import">Import file…</button><button class="btn" type="button" data-action="pick-restore">Restore from file…</button><button class="btn ghost" type="button" data-action="export-csv">Export CSV</button></div>
    <p class="empty">Download saves everything as a .json file. Import adds rows from a .json backup or a .csv (columns like Company, Role, Status, Location, Link, Deadline) and skips duplicates. Restore replaces everything with a .json backup; you can undo it.</p>
    <input type="file" id="fileImport" accept=".json,.csv,application/json,text/csv" hidden><input type="file" id="fileRestore" accept=".json,application/json" hidden>
    <details class="why"><summary>Paste text instead</summary><div class="field" style="margin-top:8px"><textarea id="io" rows="5" aria-label="Paste JSON or CSV" placeholder="Paste a JSON backup, or CSV with a header row"></textarea>
      <div class="row"><button class="btn sm" type="button" data-action="import">Import pasted</button><button class="btn sm" type="button" data-action="restore">Restore pasted</button><button class="btn sm ghost" type="button" data-action="copy-data">Copy current data</button></div></div></details>
    <div class="row" style="border-top:1px solid var(--line);padding-top:12px">${S.apps.some((a) => !a.sample) ? '' : '<button class="btn ghost" type="button" data-action="load-samples">Load example data</button>'}<span style="margin-left:auto"></span><button class="btn ghost danger" type="button" data-action="clear-all">Clear all data</button></div>
    ${S.dismissed.length ? `<div class="row"><span class="empty">${plural(S.dismissed.length, 'dismissed listing')} stay hidden.</span><button class="btn sm ghost" type="button" data-action="undismiss">Show them again</button></div>` : ''}
    ${Store.mode === 'file' ? `<div class="field"><span>Backups on your computer</span><ul class="snaps" id="bkList"><li class="empty">Loading…</li></ul></div>`
      : snapshots().length ? `<div class="field"><span>Daily snapshots in this browser</span><ul class="snaps">${snapshots().map((k) => `<li><span class="mono">${k.slice(-10)}</span><button class="btn sm ghost" type="button" data-snap="${esc(k)}">Restore</button></li>`).join('')}</ul></div>` : ''}
  </section>

  <section class="panel" id="s-appearance"><h2>Appearance</h2>
    <label class="field" style="max-width:240px"><span>Theme</span><select id="p-theme">${opts([['system', 'Match the system'], ['light', 'Light'], ['dark', 'Dark']], themeNow())}</select></label>
    <div class="row"><button class="btn sm" type="button" data-action="tour">Take the tour</button><button class="btn sm ghost" type="button" data-action="onboarding">Run the setup guide again</button></div></section>
  </div></div>`;
};
function rankMap() { const m = new Map(); visibleListings().filter((l) => !l.dup).sort((a, b) => b.total - a.total).forEach((l, i) => m.set(l.id, i)); return m; }
function previewList() {
  const L = visibleListings().filter((l) => !l.dup).sort((a, b) => b.total - a.total).slice(0, 8);
  if (!L.length) return '<p class="empty">No listings yet.</p>';
  if (!UI.baseline) UI.baseline = rankMap();
  return `<ol class="prev">${L.map((l, i) => {
    const was = UI.baseline.get(l.id); const d = was === undefined ? null : was - i;
    const mv = d === null ? '<span class="mv up">new</span>' : d > 0 ? `<span class="mv up">↑${d}</span>` : d < 0 ? `<span class="mv down">↓${-d}</span>` : '<span class="mv same">–</span>';
    return `<li><span class="rk">${i + 1}</span>${ring(l.total, l.kind)}<span><b>${esc(l.company)}</b> <span class="sub" style="display:inline">${esc(l.role)}</span></span>${mv}</li>`;
  }).join('')}</ol>`;
}
function calibration() {
  const top = +S.settings.topScore || 75, min = +S.settings.minScore || 55;
  const bands = [[`${top}+`, (s) => s >= top], [`${min}–${top - 1}`, (s) => s >= min && s < top], [`below ${min}`, (s) => s < min], ['added by hand', null]];
  const rows = bands.map(([label, test]) => {
    const A = S.apps.filter((a) => reached(a, 'applied') && (test ? (typeof a.score === 'number' && test(a.score)) : typeof a.score !== 'number'));
    const rep = A.filter((a) => ['oa', 'interview', 'offer', 'rejected'].some((s) => reached(a, s))).length, iv = A.filter((a) => reached(a, 'interview')).length;
    const rate = (n) => A.length >= 5 ? Math.round(n / A.length * 100) + '%' : '—';
    return `<tr><td>${label}</td><td class="n">${A.length}</td><td class="n">${rate(rep)}</td><td class="n">${rate(iv)}</td></tr>`;
  }).join('');
  const reasons = {}; for (const d of S.dismissLog) { const r = d.reason || 'none'; (reasons[r] = reasons[r] || []).push(d.score); }
  const rlist = Object.entries(reasons).sort((a, b) => b[1].length - a[1].length);
  return `<p class="empty">Applications are grouped by the listing priority they had when you tracked them (descriptive only: it does not predict interviews or offers). Rates show once a group has 5 or more applications; calibrate when each group has about 10.</p>
    <table class="calib" tabindex="0"><thead><tr><th scope="col">Score when tracked</th><th scope="col">Applied</th><th scope="col">Reply rate</th><th scope="col">Interview rate</th></tr></thead><tbody>${rows}</tbody></table>
    ${rlist.length ? `<div class="field"><span>Why you dismissed listings</span><div class="ev">${rlist.map(([r, sc]) => { const nums = sc.filter((x) => typeof x === 'number'); return `<span class="chip tag">${esc(DISMISS_LABEL[r] || 'No reason given')} · ${sc.length}${nums.length ? ` · avg score ${Math.round(nums.reduce((a, b) => a + b, 0) / nums.length)}` : ''}</span>`; }).join('')}</div>
    <span class="hint">Many high-scoring dismissals for one reason suggest a weight to lower or a preference to change (for example locations).</span></div>` : '<p class="empty">Dismiss reasons will appear here once you dismiss listings.</p>'}`;
}
async function loadBackups() {
  const el = $('#bkList'); if (!el) return;
  try {
    const r = await fetch('api/backups', { cache: 'no-store' }); const list = await r.json();
    el.innerHTML = list.length ? list.slice(0, 12).map((b) => `<li><span class="mono">${esc(b.label)}</span><button class="btn sm ghost" type="button" data-bk="${esc(b.name)}">Restore</button></li>`).join('') + (list.length > 12 ? `<li class="empty">${list.length - 12} older backups in data/backups</li>` : '') : '<li class="empty">No backups yet. One is made after your first change.</li>';
  } catch (e) { el.innerHTML = '<li class="empty">Could not list backups.</li>'; }
}

/* ---------- render ---------- */
function route() { const h = location.hash.slice(1).split('/')[0]; return h === 'prefs' ? 'settings' : VIEWS[h] ? h : 'dashboard'; }
let lastView = null;
let lastHash = null;
function render() {
  const v = route();
  if (!['settings', 'profile', 'docs'].includes(v)) { UI.backTo = location.hash || '#dashboard'; try { UI.backName = VIEWS[v][0]; } catch (_) { UI.backName = ''; } }
  const navKey = (v === 'board' || v === 'table') ? 'apps' : v === 'job' ? (HOOKS.jobNav ? HOOKS.jobNav() : 'inbox') : v;
  /* Applications opens the List by default; the Board/List switch (not every visit) sets your preference. */
  $$('[data-nav]').forEach((a) => a.dataset.nav === navKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#navApps').setAttribute('href', '#' + appsView());
  $('#viewTitle').textContent = VIEWS[v][0];
  const crumb = VIEWS[v][2] ? VIEWS[v][2]() : null, ce = $('#viewCrumb');
  if (ce) { ce.hidden = !crumb; if (crumb) { ce.href = crumb[0]; ce.textContent = '‹ ' + crumb[1]; } }
  document.title = VIEWS[v][0] + ' · Internship Tracker';
  $('#viewSub').textContent = (filtersOn() && (v === 'board' || v === 'table')) ? `Showing ${filtered().length} of ${S.apps.length} applications · filters on` : VIEWS[v][1]();
  $('#tools').hidden = !['board', 'table', 'inbox'].includes(v);
  $('#clearF').hidden = !filtersOn();
  /* Badges count only what needs you: items due soon, open applications (To apply + In progress), and top-priority listings. */
  const nAtt = attentionItems().filter((i) => i.n <= 3).length, nAct = S.apps.filter((a) => !CLOSED.includes(a.status)).length, nNow = listingPicks().length;
  const badge = (id, n, tip) => { const el = $(id); el.textContent = n || ''; el.title = n ? tip : ''; el.classList.remove('hot'); };
  { const nCt = contactList().filter((x) => x.due).length; badge('#nContacts', nCt, `${plural(nCt, 'contact')} to follow up with`); }
  badge('#nDash', nAtt, `${plural(nAtt, 'item')} due within 3 days or waiting for a follow-up`); badge('#nApps', nAct, `${plural(nAct, 'open application')}: to apply + in progress`); badge('#nInbox', nNow, `${nNow} top-priority listing${nNow === 1 ? '' : 's'}`);
  $('#banner').hidden = !(S.apps.some((a) => a.sample) || S.manualListings.some((l) => l.sample));
  const y = window.scrollY, h = location.hash;
  $('#view').innerHTML = R[v]();
  /* Same page re-rendered: keep the scroll. A new address (another job, step or pane): start at the top,
     before the after-render hooks so a jump to a field (GOTO) can still scroll to it. */
  if (v === lastView && h === lastHash) window.scrollTo(0, y);
  else if (lastHash !== null) window.scrollTo(0, 0);
  lastHash = h;
  if (v === 'settings' && Store.mode === 'file') loadBackups();
  if (v === 'insights') fitChart();
  for (const f of HOOKS.afterRender) f(v);
  if (!['inbox', 'dashboard', 'table', 'board'].includes(v)) UI.peek = null;
  if (v !== 'inbox') UI.justSaved.clear();
  renderPeek();
  spyToc();
  $('#q').placeholder = v === 'inbox' ? 'Search listings' : 'Search applications';
  if (v !== 'settings') UI.baseline = null;
  if (v !== lastView && lastView !== null) window.scrollTo(0, 0);
  if (v !== lastView && document.activeElement && document.activeElement.closest && document.activeElement.closest('.rail')) $('#view').focus({ preventScroll: true });
  lastView = v;
}
/* Settings are panes, one per category (like System Settings): the sidebar list picks the pane. */
/* ---------- work authorization (F-1): your dates in, the windows and limits out ---------- */
const waOf = () => Object.assign({ status: 'F-1', programEnd: '', stem: false, optStart: '', cpt: [] }, S.settings.workAuth || {});
const waPlan = () => C.workAuthPlan(waOf(), iso(TODAY));
/* Shown in Profile › Work authorization (moved from Settings, DESIGN.md §21). */
function strategyField() { const st = S.settings; return `<label class="field"><span>What you are after ${eff(true)}</span><select id="p-strategy"><option value="experience"${st.strategy !== 'stay' ? ' selected' : ''}>Experience first: any internship I can do on CPT</option><option value="stay"${st.strategy === 'stay' ? ' selected' : ''}>A path to stay: OPT, STEM OPT and H-1B after graduation</option></select><span class="hint">With a path to stay, listings you could not stay after (no future sponsorship, not in E-Verify) leave today's queue and Top priority. They stay in New listings.</span></label>`; }
function resumeVersionsField() {
  const st = S.settings;
  return `<div class="field"><span>Base resume per track ${eff(true)} <span class="hint">shown on each listing as “Resume: …”; keep one base resume per track and tailor it per posting</span></span>
    <div class="weights" style="grid-template-columns:minmax(0,1fr) minmax(0,1.3fr)">${['DS', 'DA', 'BIE', 'DE', 'SWE'].map((k) => `<label for="rv-${k}">${k} · ${TRACK_NAME[k]}</label><input id="rv-${k}" type="text" data-resume="${k}" value="${esc((st.resumes || DEFAULTS.resumes)[k] || '')}">`).join('')}</div></div>`;
}
function workAuthPane() {
  const wa = waOf(), pl = waPlan(), f1 = wa.status === 'F-1';
  const row = (c, i) => `<li class="cpt-row" data-cpt="${i}"><label><span>From</span><input type="date" data-cpt-f="start" value="${esc(c.start || '')}"></label><label><span>To</span><input type="date" data-cpt-f="end" value="${esc(c.end || '')}"></label>
    <label><span>Employer</span><input type="text" data-cpt-f="employer" value="${esc(c.employer || '')}" placeholder="e.g. Acme"></label><label class="switch"><input type="checkbox" data-cpt-f="full" ${c.full ? 'checked' : ''}> Full-time</label>
    <button class="btn xs plain danger" type="button" data-cpt-del="${i}" aria-label="Remove this CPT period">Remove</button></li>`;
  const st = { past: 'Done', now: 'Now', soon: 'Soon', later: '' };
  const tl = pl.items.length ? `<ol class="wa-tl">${pl.items.map((it) => `<li class="wa-${it.state}"><div class="wa-when">${esc(fmt(it.from))}${it.to && it.key !== 'h1b' ? ' – ' + esc(fmt(it.to)) : ''}${it.est ? ' <span class="wa-est" title="Estimated from your program end date. Enter your OPT start date when you have it.">est.</span>' : ''}</div><div class="wa-what"><b>${esc(it.title)}</b>${st[it.state] ? ` <span class="wa-st">${st[it.state]}</span>` : ''}<span class="sub">${esc(it.detail)}</span></div></li>`).join('')}</ol>`
    : '<p class="empty">Enter your program end date (on your I-20) to see your OPT window, STEM OPT and H-1B seasons.</p>';
  return `<div class="wa-body"><h3 class="sub-h">F-1 timeline <small>dates from your I-20 and EAD</small></h3>
    <div class="dgrid"><label class="field"><span>Status</span><select data-wa="status"><option value="F-1"${f1 ? ' selected' : ''}>F-1 student</option><option value="Other"${f1 ? '' : ' selected'}>Not on F-1 (no timeline)</option></select></label>
      <label class="field"><span>Program end date <span class="hint">on your I-20</span></span><input type="date" data-wa="programEnd" value="${esc(wa.programEnd)}"></label>
      <label class="field"><span>OPT start date <span class="hint">once approved</span></span><input type="date" data-wa="optStart" value="${esc(wa.optStart)}"></label>
      <label class="switch wa-stem"><input type="checkbox" data-wa="stem" ${wa.stem ? 'checked' : ''}> My degree is on the STEM list (24-month extension)</label></div>
    ${f1 ? `<h3 class="sub-h">CPT used <small>${pl.cptFullMonths} months full-time · ${pl.cptPartMonths} part-time</small></h3>
    <ul class="cpt-l">${(wa.cpt || []).map(row).join('')}</ul><button class="btn sm" type="button" data-cpt-add>Add a CPT period</button>
    ${pl.alerts.map(([c, t]) => `<div class="notice ${c === 'bad' ? 'bad' : 'warn'}"><span>${esc(t)}</span></div>`).join('')}
    <h3 class="sub-h">Your timeline</h3>${tl}` : ''}
    <p class="hint">From the F-1 rules (8 CFR 214.2(f)). Your school's DSO has the final word on CPT and OPT, and USCIS announces each H-1B registration period. Dashboard reminders appear 45 days ahead.</p></div>`;
}
function setWa(patch) { checkpoint(true); S.settings.workAuth = Object.assign(waOf(), patch); save(); render(); }
function settingsPaneNow() { const sub = (location.hash.split('/')[1] || '').trim(); if (MOVED_TO_PROFILE[sub]) { setTimeout(() => go('#profile/' + MOVED_TO_PROFILE[sub]), 0); return 'search'; } return SECTIONS.some(([k]) => k === sub) ? sub : (UI.setPane && SECTIONS.some(([k]) => k === UI.setPane) ? UI.setPane : 'search'); }
function applySettingsPane(k) {
  k = k || settingsPaneNow(); UI.setPane = k;
  const box = $('.settings'); if (!box) return; box.dataset.pane = k;
  $$('.sbody > section[id^="s-"]').forEach((sec) => { sec.hidden = sec.id !== 's-' + k; });
  $$('.stoc a').forEach((a) => (a.dataset.stoc === k ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
}
let tocObs = null;
/* Settings: panes. Profile (a long form): the section list follows the scroll position. */
function spyToc() {
  if (tocObs) { tocObs.disconnect(); tocObs = null; }
  if (route() === 'settings') return applySettingsPane();
  const links = $$('.stoc a'); if (!links.length || !('IntersectionObserver' in window)) return;
  const mark = (id) => links.forEach((a) => { const on = a.getAttribute('href').endsWith('/' + id.replace(/^s-/, '')); on ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'); });
  const seen = new Map();
  tocObs = new IntersectionObserver((es) => { es.forEach((e) => seen.set(e.target.id, e.isIntersecting ? e.boundingClientRect.top : null)); const vis = [...seen].filter(([, t]) => t !== null).sort((a, b) => a[1] - b[1]); if (vis.length) mark(vis[0][0]); }, { rootMargin: '-80px 0px -55% 0px' });
  $$('.sbody > section[id^="s-"]').forEach((sec) => tocObs.observe(sec));
}
function focusCard(id) { const el = $(`.card[data-id="${CSS.escape(id)}"]`); if (el) el.focus(); }
/* Every change you can take back shows Undo for 10 seconds (the timer pauses while the pointer or focus is on it); ⌘Z / Ctrl+Z works any time. */
function toast(msg, undoable, link) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${link ? `<a class="tbtn" href="${esc(link[0])}">${esc(link[1])}</a>` : ''}${undoable ? `<button type="button" class="tbtn" data-action="undo">Undo</button><span class="tkey">${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘Z' : 'Ctrl+Z'}</span>` : ''}`;
  t.hidden = false; toast.ms = undoable ? 10000 : 3500; toastTimer();
}
function toastTimer() { clearTimeout(toast.t); toast.t = setTimeout(() => { $('#toast').hidden = true; }, toast.ms); }
$('#toast').addEventListener('pointerenter', () => clearTimeout(toast.t)); $('#toast').addEventListener('pointerleave', toastTimer);
$('#toast').addEventListener('focusin', () => clearTimeout(toast.t)); $('#toast').addEventListener('focusout', toastTimer);

/* ---------- menus and dialogs ---------- */
let menuPick = null;
function showMenu(x, y, title, items, onPick) {
  const m = $('#menu');
  const head = title && typeof title === 'object' ? `<div class="mt"><b>${esc(title.title)}</b>${title.sub ? `<span>${esc(title.sub)}</span>` : ''}</div>` : title ? `<div class="mt">${esc(title)}</div>` : '';
  m.innerHTML = head + items.map((it, i) => `${it.sep && i ? '<div class="mdiv" role="separator"></div>' : ''}<button type="button" role="menuitem" data-mi="${i}" class="${it.quiet ? 'quiet' : ''}"${it.more ? ' aria-haspopup="menu"' : ''}><span class="ml">${esc(it.label)}${it.ext ? ' <span aria-hidden="true">↗</span>' : ''}</span>${it.hint ? `<span class="mh">${esc(it.hint)}</span>` : ''}${it.more ? '<span class="mc" aria-hidden="true">›</span>' : ''}</button>`).join('');
  menuPick = (i) => { m.close(); onPick(items[i].value); };
  m.style.left = '0px'; m.style.top = '0px';
  m.showModal();
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  const first = m.querySelector('button'); if (first) first.focus();
}
function menuAt(el, title, items, onPick, opt) {
  const r = el.getBoundingClientRect(); showMenu(r.left, r.bottom + 4, title, items, onPick);
  if (opt && opt.align === 'right') { const m = $('#menu'), w = m.getBoundingClientRect().width; m.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px'; }
}
$('#menu').addEventListener('click', (e) => { const b = e.target.closest('[data-mi]'); if (b) return menuPick(+b.dataset.mi); if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#menu').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault(); const bs = $$('#menu button'); const i = bs.indexOf(document.activeElement);
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs[n].focus();
});
const dlg = $('#dlg');
let dlgClose = null;
function openDialog(html, cls, onClose) {
  dlgClose = null; if (dlg.open) dlg.close();
  dlg.className = 'modal ' + (cls || ''); dlg.innerHTML = html; dlgClose = onClose || null; dlg.showModal();
}
/* "close" fires asynchronously; ignore it when another dialog has already opened in its place. */
dlg.addEventListener('close', () => { if (dlg.open) return; const f = dlgClose; dlgClose = null; if (f) f(); });
dlg.addEventListener('click', (e) => { if (e.target === dlg && !dlg.classList.contains('locked')) dlg.close(); });

function showHelp() {
  const k = (...ks) => ks.map((x) => `<span class="kbd">${esc(x)}</span>`).join('');
  openDialog(`<div class="mbody"><h2 id="dlgTitle">Keyboard shortcuts</h2><dl class="keys">
    <dt>${k(MOD, 'K')}</dt><dd>Search applications, listings, settings and actions · ${k('>')} actions only · ${k('Tab')} change scope · ${k(MOD, 'Enter')} open the posting</dd>
    <dt>${k('N')}</dt><dd>New application</dd><dt>${k('/')}</dt><dd>Search (same as ${MOD} K)</dd><dt>${k(MOD, 'F')}</dt><dd>Filter the current list</dd>
    <dt>${k('G', 'D')}</dt><dd>Go to Dashboard (also G I insights, G A applications, G B board, G T list, G L listings, G C contacts, G O documents, G P profile, G S settings)</dd>
    <dt>${k('J')} ${k('K')}</dt><dd>Next / previous job while the preview panel is open</dd>
    <dt>${k('S')} ${k('X')}</dt><dd>In New listings with a preview open: save it, or mark it not interested, and open the next one</dd>
    <dt>${k('Shift', '←', '→')}</dt><dd>Move the focused card to the previous or next stage</dd>
    <dt>${k('Enter')}</dt><dd>Open the focused card</dd><dt>${k(MOD, 'Z')}</dt><dd>Undo (up to 30 steps)</dd>
    <dt>${k('Esc')}</dt><dd>Close a dialog, the edit panel or the preview; leave Select mode</dd><dt>${k('?')}</dt><dd>Show this list</dd></dl>
    <div class="mfoot"><button class="btn ghost" type="button" data-action="tour">Take the tour</button><span class="spacer"></span><button class="btn primary" type="button" data-close>Done</button></div></div>`);
  $('[data-close]', dlg).focus();
}

/* Search palette (⌘K / Ctrl K, /): palette.js */
function go(v) { if (route() === v) render(); else location.hash = v; }
function showPalette() { if (window.IATPalette) window.IATPalette.open(); }

/* First-run setup */
function showOnboarding(step) {
  step = step || 1; const st = S.settings;
  const steps = `<div class="steps" aria-hidden="true">${[1, 2, 3].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
  let body = '';
  if (step === 1) body = `<h2 id="dlgTitle">Welcome to your internship tracker</h2><p class="empty">Three quick choices so new listings are ranked for you. You can change all of them later in Settings.</p>
    <div class="field"><span>Which roles are you targeting?</span><div class="checks">${TRACKS.map((t) => `<label><input type="checkbox" data-ob-target="${t}" ${st.targets.includes(t) ? 'checked' : ''}> ${t} <span class="sub">${TRACK_NAME[t]}</span></label>`).join('')}</div></div>
    <label class="field"><span>Preferred locations</span><input id="ob-places" type="text" value="${esc(st.places.join(', '))}"><span class="hint">Comma separated, e.g. TX, Remote</span></label>`;
  if (step === 2) body = `<h2 id="dlgTitle">Which of these can you truly claim?</h2><p class="empty">Listings that ask for these skills rank higher. Only tick what you could explain in an interview.</p>
    <div class="checks sm">${C.SKILL_NAMES.map((k) => `<label><input type="checkbox" data-ob-skill="${esc(k)}" ${st.mySkills.includes(k) ? 'checked' : ''}> ${esc(k)}</label>`).join('')}</div>`;
  if (step === 3) body = `<h2 id="dlgTitle">Set a pace you can keep</h2><div class="grid2">
    <label class="field"><span>Applications per day</span><input id="ob-d" type="number" min="1" max="20" value="${st.dailyGoal}"></label>
    <label class="field"><span>Applications per week</span><input id="ob-w" type="number" min="1" max="60" value="${st.weeklyGoal}"></label></div>
    <p class="empty">Start empty, or look around with fictional example data first (you can remove it with one click).</p>`;
  openDialog(`<form class="mbody" id="obForm" method="dialog">${steps}${body}<div class="mfoot">${step > 1 ? '<button class="btn ghost" type="button" data-ob="back">Back</button>' : '<button class="btn ghost" type="button" data-ob="skip">Skip</button>'}<span class="spacer"></span>
    ${step < 3 ? '<button class="btn primary" type="button" data-ob="next">Next</button>' : '<button class="btn" type="button" data-ob="examples">Explore with examples</button><button class="btn primary" type="button" data-ob="finish">Start tracking</button>'}</div></form>`, 'locked', () => { if (!S.settings.onboarded) { S.settings.onboarded = true; save(); render(); } });
  const keep = () => {
    if (step === 1) { S.settings.targets = $$('[data-ob-target]', dlg).filter((x) => x.checked).map((x) => x.dataset.obTarget); S.settings.places = $('#ob-places').value.split(',').map((x) => x.trim()).filter(Boolean); }
    if (step === 2) S.settings.mySkills = $$('[data-ob-skill]', dlg).filter((x) => x.checked).map((x) => x.dataset.obSkill);
    if (step === 3) { S.settings.dailyGoal = clampInt($('#ob-d').value, 1, 20, 3); S.settings.weeklyGoal = clampInt($('#ob-w').value, 1, 60, 10); }
  };
  dlg.querySelector('#obForm').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ob]'); if (!b) return; const k = b.dataset.ob;
    if (k !== 'skip') keep();
    if (k === 'next') return showOnboarding(step + 1);
    if (k === 'back') return showOnboarding(step - 1);
    S.settings.onboarded = true;
    if (k === 'examples') addSamples();
    save(); dlg.close(); render();
    if (k === 'skip') return toast('You can change these choices any time in Settings. Search “tour” for a one-minute guide.');
    setTimeout(() => { if (window.IATTour) window.IATTour.start(); }, 250); // first run: show the daily routine
  });
  const f = dlg.querySelector('input,button.primary'); if (f) f.focus();
}
const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v || d)));

/* ---------- application panel ---------- */
let editing = null, confirmDel = false, force = false, forceDates = false, returnTo = null, origStatus = 'saved', origApplied = '';
function roundRow(r) {
  return `<li data-round="${esc(r.id)}"><label class="field"><span>Date</span><input type="date" data-k="date" value="${esc(r.date)}"></label><label class="field"><span>Time</span><input type="time" data-k="time" value="${esc(r.time)}"></label>
    <label class="field"><span>Type</span><select data-k="kind">${opts(ROUND_KINDS.map((x) => [x, x]), ROUND_KINDS.includes(r.kind) ? r.kind : 'Other')}</select></label><label class="field"><span>With</span><input type="text" data-k="with" value="${esc(r.with)}" placeholder="Interviewer or team"></label>
    <label class="field full"><span>Notes</span><textarea data-k="notes" rows="2" placeholder="Questions asked, how it went, what to prepare">${esc(r.notes)}</textarea></label><button class="btn sm ghost danger rm" type="button" data-rm>Remove round</button></li>`;
}
function contactRow(c) {
  return `<li data-contact="${esc(c.id)}"><label class="field"><span>Name</span><input type="text" data-k="name" value="${esc(c.name)}"></label><label class="field"><span>Role</span><input type="text" data-k="title" value="${esc(c.title)}" placeholder="Recruiter, referral, alum…"></label>
    <label class="field"><span>Email</span><input type="email" data-k="email" value="${esc(c.email)}"></label><label class="field"><span>Profile link</span><input type="url" data-k="link" value="${esc(c.link)}" placeholder="https://"></label>
    <label class="field"><span>Last contacted</span><input type="date" data-k="contacted" value="${esc(c.contacted || '')}"></label><label class="field"><span>Follow up on</span><input type="date" data-k="followUp" value="${esc(c.followUp || '')}"></label>
    <label class="field full"><span>Note</span><input type="text" data-k="note" value="${esc(c.note)}"></label>
    <div class="c-acts"><label class="switch"><input type="checkbox" data-k="referred" ${c.referred ? 'checked' : ''}> Referred me</label><span class="grow"></span><button class="btn sm" type="button" data-intro>Copy intro message</button><button class="btn sm ghost danger rm" type="button" data-rm>Remove contact</button></div></li>`;
}
function openDrawer(id, prefill) {
  const a = id ? S.apps.find((x) => x.id === id) : blankApp(prefill || {}); if (!a) return;
  if (dlg.open) dlg.close();
  if ($('#drawer').hidden) { const ae = document.activeElement; const host = ae && ae.closest ? ae.closest('[data-open]') : null; returnTo = host ? host.dataset.open : (ae && ae.id) || null; }
  editing = id || null; confirmDel = false; force = false; forceDates = false; origStatus = a.status; origApplied = a.applied || '';
  const f = (k, l, type = 'text', cls = '', extra = '') => WRAP_F.includes(k)
    ? `<label class="field ${cls}"><span>${l}</span><textarea class="one" id="f-${k}" rows="1" ${extra}>${esc(a[k])}</textarea></label>`
    : `<label class="field ${cls}"><span>${l}</span><input id="f-${k}" type="${type}" value="${esc(a[k])}" ${extra}></label>`;
  const nR = (a.rounds || []).length, nC = (a.contacts || []).length, fuOn = !!(a.followedUp || a.snoozeUntil);
  $('#drawer').innerHTML = `<form id="appForm" style="display:contents" novalidate>
    <div class="dhead"><div><h2 id="dTitle">${id ? esc(a.company) : 'New application'}</h2>${id ? `<div class="sub">${esc(a.role)}</div>` : ''}</div></div>
    <div id="formErr" class="err" hidden role="alert"></div>
    <div class="dgrid">
      ${f('company', 'Company *', 'text', '', 'required autocomplete="off"')}${f('role', 'Role *', 'text', '', 'required autocomplete="off"')}
      <label class="field"><span>Status</span><select id="f-status">${opts(STAGES, a.status)}</select></label>
      <label class="field" id="stdateWrap" hidden><span>Date of this change</span><input id="f-stdate" type="date" value="${iso(TODAY)}"></label>
      <label class="field"><span>Track</span><select id="f-track">${opts([['', '—'], ...TRACKS.map((t) => [t, t + ' · ' + TRACK_NAME[t]])], a.track)}</select></label>
      <label class="field"><span>Priority</span><select id="f-priority">${opts([['3', 'High'], ['2', 'Medium'], ['1', 'Low']], String(a.priority))}</select></label>
      <label class="field"><span>Visa sponsorship</span><select id="f-sponsor">${opts([['unknown', 'Unknown'], ['yes', 'Sponsors'], ['no', 'Does not sponsor']], a.sponsor)}</select></label>
      ${f('location', 'Location')}${f('pay', 'Pay', 'text', '', `placeholder="${esc((kitOf(a) || {}).pay || 'e.g. $40/hr')}" autocomplete="off"`)}
      ${f('expectedPay', 'Expected pay you gave', 'text', '', `placeholder="${esc(expectedHint(a))}" autocomplete="off" aria-describedby="epHint"`)}<p class="field-hint" id="epHint">What you wrote in the form’s expected salary box. ${a.id && S.apps.includes(a) ? `<a class="linkbtn" href="#job/${esc(encodeURIComponent(a.id))}/apply">Salary guide ›</a>` : ''}</p>
      ${f('url', 'Posting link', 'url', 'full', 'placeholder="https://"')}
      ${f('resume', 'Resume version', 'text', 'full', `placeholder="${esc(resumeFor(a))} (base)"`)}
    </div>
    <div class="sechead">Dates and next step</div>
    <div class="dgrid">${f('deadline', 'Application deadline', 'date')}${f('applied', 'Date applied', 'date')}${f('nextText', 'Next step', 'text', '', 'placeholder="e.g. Send thank-you note"')}${f('nextDate', 'Next step date', 'date')}</div>
    <details class="dsec" ${nR ? 'open' : ''}><summary>Interview rounds <span class="cnt">${nR || ''}</span></summary><div class="inner"><ul class="sublist" id="rounds">${(a.rounds || []).map(roundRow).join('')}</ul><button class="btn sm" type="button" data-add="round">+ Add round</button></div></details>
    <details class="dsec" ${nC ? 'open' : ''}><summary>Contacts <span class="cnt">${nC || ''}</span></summary><div class="inner"><ul class="sublist" id="contacts">${(a.contacts || []).map(contactRow).join('')}</ul><button class="btn sm" type="button" data-add="contact">+ Add contact</button></div></details>
    <details class="dsec" ${fuOn ? 'open' : ''}><summary>Follow-up</summary><div class="inner"><div class="dgrid">${f('followedUp', 'Last followed up', 'date')}${f('snoozeUntil', 'Snooze reminders until', 'date')}</div></div></details>
    <label class="field"><span>Notes</span><textarea id="f-notes" rows="3">${esc(a.notes)}</textarea></label>
    ${id ? `<details class="dsec"><summary>History <span class="cnt">${a.history.length + (a.followLog || []).length}</span></summary><div class="inner"><span class="hint" style="font-size:12px;color:var(--faint)">Edit a date to backfill when something happened.</span><ul class="timeline" id="hist">${[...a.history.map((h, i) => ({ k: 's', v: h.s, d: h.d, i })), ...(a.followLog || []).map((d, i) => ({ k: 'f', d, i: 100 + i }))].sort((x, y) => x.d.localeCompare(y.d) || x.i - y.i).map((e) => e.k === 's'
      ? `<li data-s="${e.v}"><input type="date" value="${e.d}" aria-label="Date for ${LABEL[e.v]}">${stChip(e.v)}<button class="btn ghost sm" type="button" data-hdel aria-label="Remove ${LABEL[e.v]} entry">Remove</button></li>`
      : `<li data-flog><input type="date" value="${e.d}" aria-label="Follow-up date"><span class="chip fu">✓ Followed up</span><button class="btn ghost sm" type="button" data-hdel aria-label="Remove follow-up entry">Remove</button></li>`).join('')}</ul></div></details>` : ''}
    <div class="dfoot">${id ? `<button class="btn ghost danger" type="button" data-action="delete">Delete</button><a class="btn ghost" href="#job/${esc(encodeURIComponent(a.id))}">Details &amp; resume</a>` : ''}${link(a.url, 'Open posting ↗', 'btn ghost')}<span class="spacer"></span>
      <button class="btn" type="button" data-action="close">Cancel</button><button class="btn primary" type="submit">${id ? 'Save changes' : 'Add application'}</button></div>
  </form>`;
  $('#drawer').hidden = false; $('#scrim').hidden = false; $('#app').inert = true;
  FIT.watch($('#drawer')); drawerSnap = drawerState();
  setTimeout(() => (prefill && prefill.company ? $('#f-role') : $('#f-company')).focus(), 0);
}
/* Fields in the application sheet that often hold long text wrap instead of scrolling sideways. */
const WRAP_F = ['role', 'nextText', 'resume'];
/* Leaving the sheet with edits asks first (Esc, Cancel, a click outside, another page): Save, Discard or Keep editing. */
let drawerSnap = '';
const drawerState = () => { const f = $('#appForm'); return f ? JSON.stringify([...f.querySelectorAll('input,select,textarea')].map((x) => x.type === 'checkbox' ? x.checked : x.value)) + '|' + f.querySelectorAll('li').length : ''; };
function drawerDirty() { return !$('#drawer').hidden && !!drawerSnap && drawerState() !== drawerSnap; }
function askDiscard() {
  let bar = $('#discardBar');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'discardBar'; bar.className = 'discard'; bar.setAttribute('role', 'alertdialog'); bar.setAttribute('aria-labelledby', 'discardT');
    bar.innerHTML = `<span id="discardT"><b>Save your changes?</b> They are lost if you leave without saving.</span><span class="grow"></span><button class="btn ghost" type="button" data-discard="keep">Keep editing</button><button class="btn ghost danger" type="button" data-discard="drop">Discard</button><button class="btn primary" type="button" data-discard="save">Save</button>`;
    ($('#drawer .dfoot') || $('#drawer')).before(bar);
  }
  bar.hidden = false; bar.querySelector('[data-discard="save"]').focus();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-discard]'); if (!b) return;
  const k = b.dataset.discard, bar = $('#discardBar');
  if (k === 'keep') { if (bar) bar.hidden = true; const f = $('#appForm input, #appForm textarea'); if (f) f.focus(); }
  else if (k === 'drop') closeDrawer(true);
  else if (k === 'save') { if (bar) bar.hidden = true; $('#appForm').requestSubmit(); }
});
function closeDrawer(force) {
  if ($('#drawer').hidden) return;
  if (force !== true && drawerDirty()) { askDiscard(); return false; }
  drawerSnap = ''; $('#drawer').hidden = true; $('#scrim').hidden = true; $('#app').inert = false; editing = null;
  if (pendingExt) { const p = pendingExt; pendingExt = null; applyExternal(p.d, p.msg); } else render();
  const id = returnTo; returnTo = null; if (!id) return;
  const el = $(`.card[data-open="${CSS.escape(id)}"],td button[data-open="${CSS.escape(id)}"],[data-open="${CSS.escape(id)}"]`) || document.getElementById(id); if (el) el.focus();
}
function dateIssues(hist) {
  const first = {}, out = []; for (const h of hist) if (!first[h.s] || h.d < first[h.s]) first[h.s] = h.d;
  const seq = ['applied', 'oa', 'interview', 'offer'];
  for (let i = 0; i < seq.length; i++) for (let j = i + 1; j < seq.length; j++) { const x = seq[i], y = seq[j]; if (first[x] && first[y] && first[y] < first[x]) out.push(`${LABEL[y]} (${fmt(first[y])}) is earlier than ${LABEL[x]} (${fmt(first[x])}).`); }
  for (const c of CLOSED) if (first[c] && first.applied && first[c] < first.applied) out.push(`${LABEL[c]} (${fmt(first[c])}) is earlier than Applied (${fmt(first.applied)}).`);
  if (hist.some((h) => daysFrom(h.d) > 0)) out.push('A status date is in the future.');
  return out;
}
/* A form error names the fields it is about: they get aria-invalid and a red outline, and focus moves to the first one. */
function formError(html, fields) {
  const e = $('#formErr'); e.innerHTML = html; e.hidden = false; e.setAttribute('role', 'alert');
  $$('#drawer [aria-invalid]').forEach((x) => { x.removeAttribute('aria-invalid'); if (x.getAttribute('aria-describedby') === 'formErr') x.removeAttribute('aria-describedby'); });
  const els = (fields || []).map((k) => $('#f-' + k)).filter(Boolean);
  els.forEach((x) => { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'formErr'); x.addEventListener('input', () => x.removeAttribute('aria-invalid'), { once: true }); });
  if (els[0]) els[0].focus(); else e.scrollIntoView({ block: 'nearest' });
}
const subRows = (sel, keys) => $$(sel).map((li) => { const o = { id: li.dataset.round || li.dataset.contact }; for (const k of keys) { const el = li.querySelector(`[data-k="${k}"]`); o[k] = !el ? '' : el.type === 'checkbox' ? el.checked : (el.value || '').trim(); } return o; });
function submitForm(e) {
  e.preventDefault();
  const g = (k) => ($('#f-' + k).value || '').trim();
  if (!g('company') || !g('role')) return formError(!g('company') && !g('role') ? 'Add a company and a role to save.' : !g('company') ? 'Add a company to save.' : 'Add a role to save.', ['company', 'role'].filter((k) => !g(k)));
  const rawUrl = g('url'), url = safeUrl(rawUrl);
  if (rawUrl && !url) return formError('The posting link must start with http:// or https://.', ['url']);
  for (const k of ['deadline', 'applied', 'nextDate', 'followedUp', 'snoozeUntil']) if (g(k) && !parse(g(k))) return formError('Use a valid date.', [k]);
  const rounds = subRows('#rounds li', ['date', 'time', 'kind', 'with', 'notes']).filter((r) => r.date || r.with || r.notes);
  const contacts = subRows('#contacts li', ['name', 'title', 'email', 'link', 'note', 'contacted', 'followUp', 'referred']).filter((c) => c.name || c.email || c.link || c.note).map((c) => Object.assign(c, { link: safeUrl(c.link) }));
  if (rounds.some((r) => r.date && !parse(r.date))) return formError('Use a valid date for each interview round.');
  const dup = findDup(g('company'), g('role'), url, editing);
  if (dup && !force) return formError(`You already track <b>${esc(dup.company)}</b> · ${esc(dup.role)} (${LABEL[dup.status]}). <button class="btn sm" type="button" data-open="${dup.id}">Open it</button><button class="btn sm ghost" type="button" data-action="force-save">Save anyway</button>`);
  if (pendingExt) { const p = pendingExt; pendingExt = null; adoptUser(p.d, { keepUi: true }); Store.rev = +p.d.rev || Store.rev; Store.base = p.d; undoStack.length = 0; }
  const st = g('status'), sd = parse(g('stdate')) ? g('stdate') : iso(TODAY), appliedIn = g('applied');
  let hist;
  if (!editing) { const t = iso(TODAY); hist = [{ s: 'saved', d: st === 'saved' ? sd : (sd < t ? sd : t) }]; if (st !== 'saved') hist.push({ s: st, d: sd }); }
  else {
    hist = $$('#hist li[data-s]').filter((li) => !li.hidden).map((li) => { const v = li.querySelector('input').value; return { s: li.dataset.s, d: parse(v) ? v : iso(TODAY) }; });
    if (st !== origStatus || !hist.length) hist.push({ s: st, d: sd });
  }
  if (appliedIn && appliedIn !== origApplied) { const ha = hist.find((h) => h.s === 'applied'); if (ha) ha.d = appliedIn; }
  hist = hist.map((h, i) => Object.assign({ i }, h)).sort((x, y) => x.d.localeCompare(y.d) || x.i - y.i).map(({ s, d }) => ({ s, d }));
  if (!forceDates) { const issues = dateIssues(hist); if (issues.length) return formError(`<span>${issues.map(esc).join('<br>')}</span><button class="btn sm" type="button" data-action="force-dates">Save anyway</button>`); }
  checkpoint();
  let a = editing ? S.apps.find((x) => x.id === editing) : null; const isNew = !a;
  if (isNew) { a = blankApp(Object.assign({}, UI.prefill || {})); S.apps.push(a); }
  UI.prefill = null;
  if (CLOSED.includes(origStatus) && !CLOSED.includes(st)) a.keepOpen = true;
  const trackBefore = a.track;
  for (const k of ['company', 'role', 'track', 'sponsor', 'location', 'pay', 'expectedPay', 'deadline', 'applied', 'nextText', 'nextDate', 'followedUp', 'snoozeUntil', 'resume', 'notes']) a[k] = g(k);
  if (a.track !== trackBefore) a.trackAuto = false; // you chose it: it no longer follows the automatic rules
  a.rounds = rounds.map((r) => Object.assign(r, { id: r.id || uid() })); a.contacts = contacts.map((c) => Object.assign(c, { id: c.id || uid() }));
  if (editing) a.followLog = $$('#hist li[data-flog]').filter((li) => !li.hidden).map((li) => li.querySelector('input').value).filter((x) => parse(x));
  const fuField = g('followedUp'); if (fuField && fuField !== (a.followLog || []).slice(-1)[0]) logFollowUp(a, fuField); else { a.followLog = [...new Set(a.followLog || [])].sort(); a.followedUp = a.followLog[a.followLog.length - 1] || ''; }
  a.url = url; a.priority = +g('priority') || 2; a.history = hist; a.status = st;
  if (!hist.some((h) => h.s === 'applied') && appliedIn && st !== 'saved') a.applied = appliedIn; else syncApplied(a);
  save(); returnTo = a.id; closeDrawer(true);
  const back = $(`.card[data-open="${CSS.escape(a.id)}"],td button[data-open="${CSS.escape(a.id)}"]`); if (back) back.focus();
  toast(isNew ? `${a.company} added` : 'Changes saved', true);
}

/* ---------- import / export ---------- */
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); } return rows.filter((r) => r.some((x) => x.trim()));
}
function normStatus(s) { s = (s || '').toLowerCase(); if (/offer/.test(s)) return 'offer'; if (/reject|declin/.test(s)) return 'rejected'; if (/ghost|no response/.test(s)) return 'ghosted'; if (/withdr/.test(s)) return 'withdrawn'; if (/interview/.test(s)) return 'interview'; if (/assess|\boa\b|test/.test(s)) return 'oa'; if (/appl|submit/.test(s)) return 'applied'; return 'saved'; }
function normDate(s) { if (!s) return ''; if (parse(s)) return s; const d = new Date(s); return isNaN(d) ? '' : iso(d); }
function addIfNew(a) { if (S.apps.some((x) => x.id === a.id) || findDup(a.company, a.role, a.url)) return false; S.apps.push(a); return true; }
function importText(txt) {
  txt = txt.trim(); if (!txt) return toast('Paste JSON or CSV first.');
  let added = 0, skipped = 0;
  if (/^[[{]/.test(txt)) {
    const raw = JSON.parse(txt); checkpoint(); const d = migrate(Array.isArray(raw) ? { apps: raw } : raw);
    for (const a of d.apps) { a.sample = false; addIfNew(a) ? added++ : skipped++; }
    for (const l of d.manualListings) if (!S.dismissed.includes(listingKey(l)) && !S.manualListings.some((x) => x.id === l.id || listingKey(x) === listingKey(l))) S.manualListings.push(l);
  } else {
    const rows = parseCSV(txt); if (rows.length < 2) return toast('The CSV needs a header row and at least one row.');
    const h = rows.shift().map((x) => x.trim().toLowerCase().replace(/^﻿/, '')); const col = (...n) => h.findIndex((x) => n.includes(x));
    const ix = { company: col('company', 'company name', 'name', 'organization'), role: col('role', 'position', 'title', 'job title', 'job'), status: col('status', 'stage'), location: col('location', 'city'), pay: col('pay', 'salary', 'compensation', 'wage', 'hourly rate'), expectedPay: col('expected pay', 'expected salary', 'desired salary', 'salary expectation'), url: col('url', 'link', 'apply link', 'job link', 'posting'), deadline: col('deadline', 'due', 'due date'), applied: col('applied', 'date applied', 'applied date', 'applied on'), notes: col('notes', 'note'), track: col('track', 'category', 'type'), sponsor: col('sponsor', 'sponsorship', 'visa', 'visa sponsorship'), nextText: col('next step'), nextDate: col('next step date'), resume: col('resume', 'resume version') };
    if (ix.company < 0) return toast('The CSV needs a Company column.');
    checkpoint();
    for (const r of rows) {
      const v = (k) => ix[k] >= 0 ? (r[ix[k]] || '').trim() : ''; if (!v('company')) continue;
      const st = normStatus(v('status')), role = v('role'), sp = v('sponsor').toLowerCase(), applied = normDate(v('applied'));
      const a = blankApp({ company: v('company'), role, location: v('location'), pay: v('pay'), expectedPay: v('expectedPay'), url: safeUrl(v('url')), deadline: normDate(v('deadline')), applied, notes: v('notes'), nextText: v('nextText'), nextDate: normDate(v('nextDate')), resume: v('resume'),
        track: TRACKS.includes(v('track').toUpperCase()) ? v('track').toUpperCase() : inferTrack(role), sponsor: /^(y|yes|true|sponsors)/.test(sp) ? 'yes' : /^(n|no|false|does not)/.test(sp) ? 'no' : 'unknown',
        status: st, history: [{ s: 'saved', d: applied || iso(TODAY) }] });
      if (st !== 'saved') a.history.push({ s: st, d: applied || iso(TODAY) });
      addIfNew(a) ? added++ : skipped++;
    }
  }
  UI.scoredRev++; save(true); render(); toast(`Imported ${added}${skipped ? ` · skipped ${plural(skipped, 'duplicate')}` : ''}`, true);
}
function restoreFrom(d, label) {
  checkpoint(true); const m = migrate(d); S.apps = m.apps; S.people = m.people; S.manualListings = m.manualListings; S.dismissed = m.dismissed; S.dismissLog = m.dismissLog; S.settings = m.settings; S.settings.onboarded = true;
  UI.scoredRev++; save(true); render(); toast(label, true);
}
function download(name, text, type) {
  const b = new Blob([text], { type }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function doExport() {
  const j = JSON.stringify(Object.assign(userData(), { exportedAt: new Date().toISOString() }), null, 2);
  download(`internship-tracker-${iso(TODAY)}.json`, j, 'application/json');
  const io = $('#io'); if (io) io.value = j;
  toast('Exported. The file is in your Downloads folder.');
}
/* Analysis dataset (Insights › About these numbers): tidy, one row per sent application, every field the charts use.
   Outcome codes match the charts: advanced | rejected | no_reply | too_early. Unknown values are empty, never guessed. */
function insCsv() {
  const A = S.apps.filter((a) => reached(a, 'applied'));
  const OUT = { adv: 'advanced', rej: 'rejected', none: 'no_reply', early: 'too_early' };
  const furthest = (a) => ['offer', 'interview', 'oa', 'rejected', 'applied'].find((st) => reached(a, st)) || 'applied';
  const days = (x, y) => { const d0 = parse(x), d1 = parse(y); return d0 && d1 ? Math.round((d1 - d0) / 864e5) : ''; };
  const fit = (a) => { const v = eligOf(a); return v && typeof v.total === 'number' ? v.total : ''; };
  const cols = [['company', (a) => a.company], ['role', (a) => a.role], ['track', (a) => a.track || ''], ['sent_date', sentOn], ['sent_week', (a) => { const d = parse(sentOn(a)); if (!d) return ''; const w = new Date(d); w.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(w); }],
    ['posted_date', (a) => a.posted || ''], ['days_posted_to_sent', (a) => days(a.posted, sentOn(a))], ['outcome', (a) => OUT[outcomeOf(a)]], ['furthest_stage', furthest], ['status_now', (a) => a.status],
    ['first_reply_date', firstReply], ['days_to_first_reply', (a) => firstReply(a) ? days(sentOn(a), firstReply(a)) : ''], ['reply_date_estimated', (a) => firstReply(a) ? (estReply(a) ? 'yes' : 'no') : ''],
    ['source', (a) => a.source === 'notion' ? 'import' : a.source && !['simplify', 'example'].includes(a.source) ? 'careers_site' : 'app'],
    ['referral', (a) => (a.contacts || []).some((c) => c && c.referred) || a.referral ? 'yes' : 'no'], ['contacts', (a) => (a.contacts || []).length],
    ['resume', (a) => { const t = tailoredOf(a); return t === true ? 'tailored' : t === false ? 'master' : ''; }], ['fit', fit], ['priority_score', (a) => typeof a.score === 'number' ? a.score : ''],
    ['followed_up', (a) => (a.followLog || []).length ? 'yes' : 'no'], ['location', (a) => a.location || ''], ['url', (a) => a.url || '']];
  const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const lines = [cols.map((c) => c[0]).join(','), ...A.map((a) => cols.map(([, f]) => cell(f(a))).join(','))];
  download(`internship-outcomes-${iso(TODAY)}.csv`, '﻿' + lines.join('\r\n'), 'text/csv');
  toast(`Downloaded ${plural(A.length, 'sent application')} as CSV`);
}
function csvExport() {
  const cols = [['Company', 'company'], ['Role', 'role'], ['Track', 'track'], ['Status', (a) => LABEL[a.status]], ['Priority', (a) => ['', 'Low', 'Medium', 'High'][a.priority]], ['Location', 'location'], ['Pay', (a) => payOf(a)], ['Expected pay', 'expectedPay'], ['Link', 'url'], ['Deadline', 'deadline'], ['Applied', 'applied'], ['Next step', 'nextText'], ['Next step date', 'nextDate'], ['Followed up', 'followedUp'], ['Visa', (a) => SPONSOR[a.sponsor]], ['Resume', 'resume'], ['Match score', (a) => a.score ?? ''], ['Interview rounds', (a) => (a.rounds || []).length], ['Notes', 'notes']];
  const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const lines = [cols.map((c) => c[0]).join(','), ...S.apps.map((a) => cols.map(([, k]) => cell(typeof k === 'function' ? k(a) : a[k])).join(','))];
  download(`internship-applications-${iso(TODAY)}.csv`, '﻿' + lines.join('\r\n'), 'text/csv');
  toast(`Exported ${plural(S.apps.length, 'application')} as CSV`);
}
function addSamples() {
  let n = 0; for (const a of sampleApps()) if (addIfNew(a)) n++;
  for (const l of sampleListings()) if (!S.manualListings.some((x) => listingKey(x) === listingKey(l))) { S.manualListings.push(l); n++; }
  UI.scoredRev++; return n;
}

/* ---------- listings actions ---------- */
function trackListings(ids, status) {
  const L = scored(); const added = [];
  checkpoint();
  for (const id of ids) {
    const l = L.find((x) => x.id === id); if (!l || l.dup) continue;
    const tr = TRACKS.includes(l.t) ? l.t : inferTrack(l.role);
    const note = [`Listing priority ${l.total} when tracked.`, sponsorRecords(l).length ? `${sponsorRecords(l).join('; ')}.` : '', (l.flags || []).length ? `Flags: ${l.flags.join(', ')}.` : '',
      l.matched.length ? `Skills to highlight: ${l.matched.join(', ')}.` : '', l.missing.length ? `Not on resume: ${l.missing.join(', ')}.` : ''].filter(Boolean).join(' ');
    const a = blankApp({ company: l.company, role: l.role, track: tr, location: l.location, url: safeUrl(l.url), posted: l.posted, deadline: l.deadline || '', sponsor: l.sponsor, sample: l.sample, priority: l.total >= 80 ? 3 : l.total >= 65 ? 2 : 1, notes: note, score: l.total, listingId: l.id, history: [{ s: 'saved', d: iso(TODAY) }] });
    if (status === 'applied') setStatus(a, 'applied');
    S.apps.push(a); added.push(l.company); UI.expanded.delete(id); UI.selected.delete(id); UI.justSaved.add(id);
  }
  if (!added.length) { undoStack.pop(); return; }
  UI.scoredRev++; save(); render();
  const nS = savedApps().length, lim = +S.settings.savedLimit || 15, over = nS > lim ? ` · ${nS} saved, over your limit of ${lim}` : '';
  toast(added.length > 1 ? `${added.length} listings saved to Applications${over}` : status === 'applied' ? `${added[0]} added to Applications as Applied today · ${appliedOn(iso(TODAY))}/${+S.settings.dailyGoal || 3} today` : `${added[0]} saved to Applications › Saved${over}`, true, ['#board', 'Show']);
  notifyCheck();
}
/* One analysis run at a time. Every click gets an answer: progress on the button and row while it runs, a toast when it
   cannot start. Postings the server could not read stay out of the header's "Analyze N" for the session so the same
   button does not keep retrying them; their own row still offers Analyze. */
async function analyzeRun(xs) {
  if (!HOOKS.analyzeListings) return;
  if (UI.analyzing) { toast(`Already analyzing ${UI.anProg ? `${UI.anProg.done} of ${UI.anProg.total}` : ''}… the rest waits until it finishes`); return; }
  if (!xs.length) { toast('Nothing to analyze here any more · the list changed, so it was refreshed'); render(); return; }
  UI.analyzing = true; UI.anIds = new Set(xs.map((x) => x.id)); UI.anProg = { done: 0, total: xs.length }; render();
  const prog = (done, failedIds, why) => { UI.anProg = { done, total: xs.length }; for (const id of failedIds || []) UI.anFailed.add(id); for (const [id, m] of Object.entries(why || {})) UI.anWhy[id] = m; render(); };
  try { await HOOKS.analyzeListings(xs, prog); } finally { UI.analyzing = false; UI.anIds = null; UI.anProg = null; render(); }
}
function runAnalyze(ids) { const L = scored(); return analyzeRun(ids.map((id) => L.find((x) => x.id === id)).filter(Boolean)); }
/* Analyses whose posting text changed: the job is a saved application or a listing; either carries what the call needs. */
async function reanalyzeKeys(keys) {
  if (UI.analyzing || !HOOKS.analyzeListings) return;
  const L = scored(), jobs = keys.map((k) => S.apps.find((a) => listingKey(a) === k) || L.find((l) => listingKey(l) === k)).filter(Boolean);
  if (!jobs.length) return;
  UI.analyzing = true; render();
  try { await HOOKS.analyzeListings(jobs); } finally { UI.analyzing = false; render(); }
}
function dismissListings(ids, reason) {
  const L = scored(); let n = 0, name = '';
  checkpoint();
  for (const id of ids) {
    const l = L.find((x) => x.id === id); if (!l) continue; const k = listingKey(l);
    for (const kk of [k, ...(l.twins || [])]) if (!S.dismissed.includes(kk)) S.dismissed.push(kk);
    S.dismissLog.push({ id: uid(), key: k, company: l.company, role: l.role, track: l.t, score: l.total, reason: reason || '', d: iso(TODAY) });
    UI.selected.delete(id); UI.expanded.delete(id); n++; name = l.company;
  }
  if (!n) { undoStack.pop(); return; }
  UI.scoredRev++; save(); render(); toast(n > 1 ? `${n} listings dismissed` : `${name} dismissed`, true);
}
const dismissItems = () => [...DISMISS_REASONS.map(([value, label]) => ({ value, label })), { value: '', label: 'No particular reason', sep: true }];
function startRefresh() {
  if (Store.mode !== 'file') return toast('The local server refreshes from SimplifyJobs. This page is using example listings.');
  if (refreshing) return; refreshing = true; UI.fetchProg = { running: true, step: 'Starting' }; render();
  fetch('api/fetch', { method: 'POST' }).then((r) => { if (!r.ok && r.status !== 202) throw new Error(r.status); pollFetch(); })
    .catch(() => { refreshing = false; UI.fetchProg = null; render(); toast('Could not start a refresh. Is the local server running?'); });
}
/* While a refresh runs (started here or by the schedule), show its progress in place, then load the new listings. */
let pollT = null;
async function pollFetch() {
  clearTimeout(pollT);
  let st = null; try { const r = await fetch('api/fetch/status', { cache: 'no-store' }); if (r.ok) st = await r.json(); } catch (_) { st = null; }
  if (st && st.running) {
    const was = refreshing; refreshing = true; UI.fetchProg = st;
    if (!was && route() === 'inbox' && $('#drawer').hidden) render(); else $$('.fetch-line').forEach((el) => { el.innerHTML = fetchSummary(); });
    $$('[data-action="refresh"]').forEach((b) => { b.disabled = true; });
    pollT = setTimeout(pollFetch, 2000); return;
  }
  if (refreshing) {
    refreshing = false; UI.fetchProg = null;
    const l = await Store.latestFeed();
    if (l && (+l.lrev || 0) > F.lrev) { if (bc) bc.postMessage({ lrev: +l.lrev || 0 }); applyFeed(l, refreshMessage(l.fetch) + ((l.fetch.savedClosed || []).length ? `; posting closed: ${l.fetch.savedClosed.join(', ')}` : '')); }
    else { if (l) F = normFeed(l); render(); if (l && l.fetch && l.fetch.error) toast('Refresh failed: ' + l.fetch.error); }
  }
}

/* ---------- notifications ---------- */
function notifyCheck() {
  if (!S || !S.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  let sent; try { sent = JSON.parse(localStorage.getItem('iat-notified') || '{}'); } catch (e) { sent = {}; }
  const today = iso(TODAY), out = [];
  const once = (key, title, body, hash, id) => { if (sent[key]) return; sent[key] = today; out.push({ title, body, hash, id }); };
  for (const a of S.apps) {
    if (CLOSED.includes(a.status)) continue;
    if (a.status === 'saved' && a.deadline) { const n = daysFrom(a.deadline); if (n === 0 || n === 1) once(`dl:${a.id}:${a.deadline}:${n}`, `Deadline ${n ? 'tomorrow' : 'today'}: ${a.company}`, a.role, 'board', a.id); }
    if (a.nextText && a.nextDate && daysFrom(a.nextDate) === 0) once(`ns:${a.id}:${a.nextDate}`, `Today: ${a.company}`, a.nextText, 'board', a.id);
    for (const r of upcomingRounds(a)) { const n = daysFrom(r.date); if (n === 0 || n === 1) once(`rd:${a.id}:${r.id}:${n}`, `Interview ${n ? 'tomorrow' : 'today'}${r.time ? ' at ' + r.time : ''}: ${a.company}`, `${r.kind}${r.with ? ' with ' + r.with : ''}`, 'board', a.id); }
  }
  const fu = followUps(); if (fu.length) once(`fu:${today}`, `${plural(fu.length, 'application')} to follow up`, fu.slice(0, 3).map((a) => a.company).join(', '), 'dashboard');
  const fresh = visibleListings().filter((l) => l.isNew && !l.dup && action(l)[0] === 'now' && !sent['nl:' + l.id]);
  if (fresh.length) { for (const l of fresh) sent['nl:' + l.id] = today; out.push({ title: `${plural(fresh.length, 'new “Apply now” match', 'new “Apply now” matches')}`, body: fresh.slice(0, 3).map((l) => `${l.company} (${l.total})`).join(', '), hash: 'inbox' }); }
  for (const k in sent) if (C.daysBetween(sent[k], today) > 21) delete sent[k];
  try { localStorage.setItem('iat-notified', JSON.stringify(sent)); } catch (e) { /* ignore */ }
  for (const m of out.slice(0, 4)) {
    try { const n = new Notification(m.title, { body: m.body, tag: m.title, icon: $('link[rel=icon]').href }); n.onclick = () => { window.focus(); location.hash = m.hash; if (m.id) setTimeout(() => openDrawer(m.id), 50); n.close(); }; } catch (e) { /* ignore */ }
  }
}

/* ---------- theme ---------- */
function themeNow() { try { return localStorage.getItem('iat-theme') || 'system'; } catch (_) { return 'system'; } }
function applyTheme(m) {
  const r = document.documentElement; if (m === 'light' || m === 'dark') r.setAttribute('data-theme', m); else r.removeAttribute('data-theme');
  const b = $('#themeBtn'); if (b) b.textContent = 'Theme: ' + (m === 'light' ? 'Light' : m === 'dark' ? 'Dark' : 'System');
}
function setTheme(m) { try { localStorage.setItem('iat-theme', m); } catch (_) { /* ignore */ } applyTheme(m); }
function cycleTheme() { const order = ['system', 'light', 'dark']; const next = order[(order.indexOf(themeNow()) + 1) % 3]; setTheme(next); toast('Theme: ' + next); }

/* ---------- events ---------- */
document.addEventListener('click', (e) => {
  const t = e.target;
  $$('details.info[open]').forEach((d) => { if (!d.contains(t)) d.open = false; }); // close the labels popover on an outside click
  if (t.closest('#dlg') && t.closest('[data-close]')) return dlg.close();
  const go1 = t.closest('[data-goto]'); if (go1) { UI.expanded.add(go1.dataset.goto); return; }
  const pkx = t.closest('[data-pkclose]'); if (pkx) return closePeek();
  const pk = t.closest('[data-peek]'); if (pk) return UI.peek === pk.dataset.peek ? closePeek(false) : openPeek(pk.dataset.peek);
  const ssrc = t.closest('[data-skillsrc]'); if (ssrc) { checkpoint(true); S.settings.skillsSource = ssrc.dataset.skillsrc === 'manual' ? 'manual' : 'profile'; UI.scoredRev++; save(); render(); return toast(S.settings.skillsSource === 'manual' ? 'Listing scores use the skills you tick' : 'Listing scores read your Profile skills', true); }
  const rm2 = t.closest('[data-rowmenu]'); if (rm2) { const ref = rm2.dataset.rowmenu, it = menuFor(ref); const x = (ref[0] === 'l' ? (scored().find((y) => y.id === ref.slice(2)) || {}) : (S.apps.find((y) => y.id === ref.slice(2)) || {})); let items = UI.peek === ref || !['inbox', 'dashboard'].includes(route()) ? it.filter((m) => m.value !== 'peek') : it; if (items[0] && items[0].sep) items = [Object.assign({}, items[0], { sep: false }), ...items.slice(1)]; return menuAt(rm2, { title: x.company || '', sub: x.role || '' }, items, (v) => runMenu(ref, v, rm2), { align: 'right' }); }
  const pkm = t.closest('[data-pkm]'); if (pkm && UI.peek) return runMenu(UI.peek, pkm.dataset.pkm, pkm);
  const ptg = t.closest('[data-picktoggle]'); if (ptg) { pickToggle(ptg.dataset.picktoggle, !UI.selected.has(ptg.dataset.picktoggle), e.shiftKey); return; }
  /* The logo goes to the Dashboard. Already there: back to the top instead (a same-hash link would do nothing).
     Cmd/Ctrl/Shift/middle clicks keep the browser's own behavior (new tab or window). */
  const brand = t.closest('[data-brand]');
  if (brand && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0 && route() === 'dashboard') {
    e.preventDefault(); if (UI.peek) closePeek(false);
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('#view').focus({ preventScroll: true }); return;
  }
  const lay = t.closest('[data-layout]'); if (lay) { S.ui.layout = lay.dataset.layout; save(); }
  const stoc = t.closest('[data-stoc]'); if (stoc && route() === 'settings') { e.preventDefault(); history.replaceState(null, '', '#settings/' + stoc.dataset.stoc); applySettingsPane(stoc.dataset.stoc); window.scrollTo(0, 0); return; }
  const add = t.closest('[data-add]');
  if (add) { const ul = add.dataset.add === 'round' ? $('#rounds') : $('#contacts'); ul.insertAdjacentHTML('beforeend', add.dataset.add === 'round' ? roundRow({ id: uid(), date: '', time: '', kind: 'Technical', with: '', notes: '' }) : contactRow({ id: uid(), name: '', title: '', email: '', link: '', note: '' })); ul.lastElementChild.querySelector('input').focus(); return; }
  const rm = t.closest('[data-rm]'); if (rm) { const li = rm.closest('li'); const ul = li.parentElement; li.remove(); const nb = ul.parentElement.querySelector('[data-add]'); if (nb) nb.focus(); return; }
  if (t.closest('select,input,textarea,summary,a[href]') && !t.closest('[data-action]')) return;
  const ex = t.closest('[data-expand]');
  if (ex) { const id = ex.dataset.expand; UI.expanded.has(id) ? UI.expanded.delete(id) : UI.expanded.add(id); render(); const b = $(`[data-expand="${CSS.escape(id)}"]`); if (b) b.focus(); return; }
  const sec = t.closest('[data-sec]');
  if (sec) { const k = sec.dataset.sec; S.ui.sec = Object.assign({}, S.ui.sec, { [k]: sec.getAttribute('aria-expanded') !== 'true' }); save(); render(); const b = $(`[data-sec="${k}"]`); if (b) b.focus(); return; }
  const mo = t.closest('[data-more]');
  if (mo) { const k = mo.dataset.more; UI.limits[k] = k.startsWith('col-') ? 1e9 : (UI.limits[k] || 25) + 25; render(); return; }
  const gh = t.closest('[data-ghost]');
  if (gh) { const a = S.apps.find((x) => x.id === gh.dataset.ghost); if (!a) return; checkpoint(); setStatus(a, 'ghosted'); save(); render(); return toast(`${a.company} closed as no response`, true); }
  const ap = t.closest('[data-appliedl]'); if (ap) return trackListings([ap.dataset.appliedl], 'applied');
  const aa = t.closest('[data-applied-app]');
  if (aa) {
    const a = S.apps.find((x) => x.id === aa.dataset.appliedApp); if (!a) return; checkpoint(); setStatus(a, 'applied'); a.snoozeUntil = ''; save(); render();
    const n = appliedOn(iso(TODAY)), g = +S.settings.dailyGoal || 3; return toast(`${a.company} marked Applied · ${n}/${g} today${n === g ? ' · daily goal met' : ''}`, true);
  }
  const sk = t.closest('[data-skip-app]');
  if (sk) { const a = S.apps.find((x) => x.id === sk.dataset.skipApp); if (!a) return; checkpoint(); setStatus(a, 'withdrawn'); a.notes = ((a.notes || '') + ` Decided not to apply on ${fmt(iso(TODAY))}.`).trim(); save(); render(); return toast(`${a.company}: not applying · moved to Closed`, true); }
  const sf = t.closest('[data-stage]'); if (sf) { S.ui.stage = sf.dataset.stage; save(); render(); const b = $(`[data-stage="${sf.dataset.stage}"]`); if (b) b.focus(); return; }
  const ts = t.closest('[data-tsec]'); if (ts) { const k = ts.dataset.tsec; S.ui.tsec = Object.assign({}, S.ui.tsec, { [k]: ts.getAttribute('aria-expanded') !== 'true' }); save(); render(); const b = $(`[data-tsec="${k}"]`); if (b) b.focus(); return; }
  const tr = t.closest('[data-trackl]'); if (tr) return trackListings([tr.dataset.trackl], 'saved');
  const am = t.closest('[data-analyze-many]'); if (am) return runAnalyze(am.dataset.analyzeMany.split(','));
  const anA = t.closest('[data-analyze-apps]'); if (anA) return runAnalyzeApps(anA.dataset.analyzeApps.split(','));
  const ra = t.closest('[data-reanalyze]'); if (ra) return reanalyzeKeys(ra.dataset.reanalyze.split('\n'));
  const dl = t.closest('[data-dismissl]'); if (dl) { const lid = dl.dataset.dismissl; return menuAt(dl, 'Why not interested?', dismissItems(), (r) => { dismissListings([lid], r); location.hash = '#inbox'; }); }
  const dm = t.closest('[data-dismiss]'); if (dm) { const id = dm.dataset.dismiss; return menuAt(dm, 'Why dismiss it?', dismissItems(), (r) => dismissListings([id], r)); }
  const gl = t.closest('[data-goal]'); if (gl) { UI.editGoal = gl.dataset.goal; render(); const i = $('#g-' + gl.dataset.goal); if (i) { i.focus(); i.select(); } return; }
  const act = t.closest('[data-action]');
  if (act) {
    const k = act.dataset.action;
    if (k === 'close') return closeDrawer();
    if (k === 'add-contact') { const id = ($('#c-app') || {}).value; if (!id) return; openDrawer(id); const d = $('#drawer details.dsec:has(#contacts)'); if (d) d.open = true; const b = $('#drawer [data-add="contact"]'); if (b) b.click(); return; }
    if (k === 'new-app') { openDrawer(null); return; }
    if (k === 'show-saved') { S.ui.stage = 'todo'; S.ui.q = ''; S.ui.track = ''; S.ui.sponsor = ''; $('#q').value = ''; $('#fTrack').value = ''; $('#fSponsor').value = ''; save(); return go('table'); }
    if (k === 'pick-import') { $('#fileImport').value = ''; return $('#fileImport').click(); }
    if (k === 'pick-restore') { $('#fileRestore').value = ''; return $('#fileRestore').click(); }
    if (k === 'copy-data') { const j = JSON.stringify(userData(), null, 2); const io = $('#io'); io.value = j; io.select(); try { copyText(j).then(() => toast('Copied to clipboard'), () => toast('The data is in the box. Copy it and keep it somewhere safe.')); } catch (_) { toast('The data is in the box. Copy it and keep it somewhere safe.'); } return; }
    if (k === 'add') return openDrawer(null);
    if (k === 'palette') return showPalette();
    if (k === 'help') return showHelp();
    if (k === 'onboarding') return showOnboarding(1);
    if (k === 'goal-cancel') { UI.editGoal = null; return render(); }
    if (k === 'save-retry') { Store.blocked = null; Store.fails = 0; clearTimeout(Store.rt); if (!Store.queued) Store.queued = userData(); setSaved('Saving…'); return Store.flush(); }
    if (k === 'save-download') return downloadUnsaved();
    if (k === 'attn-focus') { const el = $('#attn'); if (el) { el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); const f = el.querySelector('button.what'); if (f) f.focus({ preventScroll: true }); } return; }
    if (k === 'notice-ok') { UI.closedNotice = null; return render(); }
    if (k === 'attn-all') { UI.attnAll = !UI.attnAll; return render(); }
    if (k === 'fu-close-all') { const A = fuGroups().filter((x) => x.close).flatMap((x) => x.g); if (!A.length) return; checkpoint(); for (const a of A) moveTo(a, 'ghosted'); save(); render(); return toast(`Closed ${plural(A.length, 'application')} as No response`, true); }
    if (k === 'fu-all') { const A = fuGroups().filter((x) => !x.close).flatMap((x) => x.g); if (!A.length) return; checkpoint(); for (const a of A) { logFollowUp(a, iso(TODAY)); a.snoozeUntil = ''; } save(); render(); return toast(`Follow-up logged for ${plural(A.length, 'application')}`, true); }
    if (k === 'ins-csv') return insCsv();
    if (k === 'sync-goals') { S.settings.weeklyGoal = Math.min(60, (+S.settings.dailyGoal || 3) * 5); save(); render(); return toast(`Weekly goal: ${S.settings.weeklyGoal} applications`); }
    if (k === 'closed-toggle') { S.ui.closedOpen = !S.ui.closedOpen; save(); return render(); }
    if (k === 'table-more') { UI.tableLimit += 25; return render(); }
    if (k === 'undo') return undo();
    if (k === 'force-save') { force = true; return $('#appForm').requestSubmit(); }
    if (k === 'force-dates') { forceDates = true; return $('#appForm').requestSubmit(); }
    if (k === 'watch-add') return watchDialog('');
    if (k === 'stale-saved') return showCleanup();
    if (k === 'ins-print') { UI.insWeek = ''; render(); return setTimeout(() => window.print(), 50); }
    if (k === 'sent-ack') { S.settings.sentAck = act.dataset.sig; save(); render(); return toast('Hidden until another sent resume differs from your Profile', true); }
    if (k === 'profile-ok') { checkpoint(true); S.settings.profileReviewed = iso(TODAY); save(); render(); return toast('Profile marked as reviewed. Next reminder in 30 days.', true); }
    if (k === 'clear-filters') { S.ui.q = ''; S.ui.track = ''; S.ui.sponsor = ''; $('#q').value = ''; $('#fTrack').value = ''; $('#fSponsor').value = ''; save(); render(); return; }
    if (k === 'theme') return cycleTheme();
    if (k === 'view-menu') {
      const on = (b) => (b ? '✓ ' : '\u2003 ');
      return menuAt(t.closest('[data-action]'), 'View', [
        { value: 'score', label: on(!['newest', 'deadline'].includes(S.ui.lsort)) + 'Highest priority first', hint: 'Fit, then estimates' }, { value: 'deadline', label: on(S.ui.lsort === 'deadline') + 'Deadline soonest', hint: 'nearest first' }, { value: 'newest', label: on(S.ui.lsort === 'newest') + 'Newest first' },
        { value: 'hide', label: on(S.settings.hideNoSponsor) + 'Hide listings without sponsorship', sep: true },
        { value: 'select', label: '\u2003 Select several…', hint: 'save or dismiss many at once', sep: true },
        { value: 'watch', label: '\u2003 Watch a company…', hint: 'know when it opens' }], (v) => {
        if (v === 'watch') return watchDialog('');
        if (v === 'score' || v === 'newest' || v === 'deadline') { S.ui.lsort = v; save(); return render(); }
        if (v === 'hide') { S.settings.hideNoSponsor = !S.settings.hideNoSponsor; save(); render(); return toast(S.settings.hideNoSponsor ? 'Listings without sponsorship are hidden' : 'Showing all listings'); }
        if (v === 'select') { UI.select = true; UI.lastPick = null; UI.peek = null; return render(); }
      });
    }
    if (k === 'select-mode') { UI.select = !UI.select; UI.lastPick = null; if (!UI.select) UI.selected.clear(); else UI.peek = null; return render(); }
    if (k === 'sel-all') { for (const id of UI.visibleIds || []) UI.selected.add(id); return render(); }
    if (k === 'sel-none') { UI.selected.clear(); return render(); }
    if (k === 'sel-track') return trackListings([...UI.selected], 'saved');
    if (k === 'sel-dismiss') { const ids = [...UI.selected]; return menuAt(act, `Not interested in ${plural(ids.length, 'listing')} because…`, dismissItems(), (r) => dismissListings(ids, r)); }
    if (k === 'clear-samples') { checkpoint(); S.apps = S.apps.filter((a) => !a.sample); S.manualListings = S.manualListings.filter((l) => !l.sample); UI.scoredRev++; save(true); render(); return toast('Examples removed', true); }
    if (k === 'load-samples') { checkpoint(); const n = addSamples(); save(); render(); return toast(n ? `Added ${n} example items` : 'Example data is already loaded', !!n); }
    if (k === 'undismiss') { checkpoint(); S.dismissed = []; UI.scoredRev++; save(); render(); return toast('Dismissed listings are shown again', true); }
    if (k === 'skills-reset') { checkpoint(true); S.settings.mySkills = DEFAULTS.mySkills.slice(); save(); render(); return toast('Skills reset to the starting list', true); }
    if (k === 'scoring-reset') { checkpoint(true); Object.assign(S.settings, { weights: clone(DEFAULTS.weights), topScore: DEFAULTS.topScore, minScore: DEFAULTS.minScore, topShare: DEFAULTS.topShare, lowShare: DEFAULTS.lowShare, noSponsorPenalty: DEFAULTS.noSponsorPenalty, recencyHalfLife: DEFAULTS.recencyHalfLife }); save(); render(); return toast('Scoring reset to defaults', true); }
    if (k === 'clear-all') {
      if (act.dataset.armed) { checkpoint(true); S.apps = []; S.manualListings = []; S.dismissed = []; S.dismissLog = []; UI.scoredRev++; save(true); render(); return toast('All applications cleared. A backup was saved first.', true); }
      act.dataset.armed = '1'; act.textContent = 'Click again to clear all'; setTimeout(() => { if (act.isConnected) { delete act.dataset.armed; act.textContent = 'Clear all data'; } }, 3000); return;
    }
    if (k === 'refresh') return startRefresh();
    if (k === 'degree-hidden') return showDegreeHidden();
    if (k === 'cleanup') return showCleanup();
    if (k === 'export') return doExport();
    if (k === 'export-csv') return csvExport();
    if (k === 'copy-cal') { const i = $('#calUrl'); i.select(); try { copyText(i.value).then(() => toast('Address copied'), () => toast('Select the address and copy it')); } catch (_) { toast('Select the address and copy it'); } return; }
    if (k === 'notify-test') { try { new Notification('Internship Tracker', { body: 'Notifications are working.', icon: $('link[rel=icon]').href }); } catch (_) { toast('The browser did not show the notification.'); } return; }
    if (k === 'import') { try { importText($('#io').value); } catch (err) { toast('Could not read that. Check it is valid JSON or CSV.'); } return; }
    if (k === 'restore') { try { const d = JSON.parse($('#io').value); if (!d || !Array.isArray(d.apps)) throw new Error('no apps'); restoreFrom(d, 'Restored from export'); } catch (err) { toast('Restore needs a JSON export from this tracker.'); } return; }
    if (k === 'delete') {
      if (!confirmDel) { confirmDel = true; act.textContent = 'Click again to delete'; return; }
      checkpoint(); const a = S.apps.find((x) => x.id === editing); S.apps = S.apps.filter((x) => x.id !== editing); returnTo = null;
      /* Deleting means "gone": also hide the listing it came from, or it would come straight back into Today's queue as a new pick. */
      const src = a && scored().find((l) => (a.listingId && l.id === a.listingId) || (l.dup && l.dup.id === a.id)), hid = src && !S.dismissed.includes(listingKey(src));
      if (hid) { S.dismissed.push(listingKey(src)); S.dismissLog.push({ id: uid(), key: listingKey(src), company: src.company, role: src.role, track: src.t, score: src.total, reason: 'deleted', d: iso(TODAY) }); }
      if (UI.peek === 'a:' + editing) UI.peek = null;
      UI.scoredRev++; save(true); closeDrawer(true); return toast(`${a ? a.company : 'Application'} deleted${hid ? ' · its listing is hidden too' : ''}`, true);
    }
  }
  const fu = t.closest('[data-fu]');
  if (fu) {
    const a = S.apps.find((x) => x.id === fu.dataset.id); if (!a) return;
    const G = fuGroups().find((x) => x.g.some((y) => y.id === a.id));
    if (fu.dataset.fu === 'email') return copyFollowUp(a);
    if (fu.dataset.fu === 'preview' && G) return fuPreview(G);
    if (fu.dataset.fu === 'close' && G) return fuClose(G.g);
    if (fu.dataset.fu === 'more' && G) return menuAt(fu, a.company, [{ value: 'preview', label: 'Preview and copy the message', hint: 'email and LinkedIn note' }, { value: 'done', label: 'Followed up today', hint: 'logs it and clears the reminder' },
      { value: 'snooze', label: 'Snooze 7 days' }, ...(G.close ? [] : [{ value: 'close', label: 'Close as no response' }]), { value: 'contact', label: 'Add a contact here' }, { value: 'open', label: 'Open application' }], (v) => {
      if (v === 'preview') return fuPreview(G);
      if (v === 'open') return openDrawer(a.id);
      if (v === 'contact') return personDialog('', { company: a.company });
      if (v === 'close') return fuClose(G.g);
      if (v === 'done') return fuLog(G.g);
      checkpoint(); for (const x of G.g) x.snoozeUntil = rel(7); save(); render(); toast(`${a.company}: snoozed until ${fmt(rel(7))}`, true);
    }, { align: 'right' });
    if (fu.dataset.fu === 'more') return menuAt(fu, a.company, [{ value: 'done', label: 'Followed up today', hint: 'logs it and clears the reminder' }, { value: 'snooze', label: 'Snooze 7 days' }, { value: 'open', label: 'Open application' }], (v) => {
      if (v === 'open') return openDrawer(a.id);
      checkpoint(); if (v === 'done') { logFollowUp(a, iso(TODAY)); a.snoozeUntil = ''; } else a.snoozeUntil = rel(7);
      save(); render(); toast(v === 'done' ? `${a.company}: follow-up logged` : `${a.company}: snoozed until ${fmt(a.snoozeUntil)}`, true);
    }, { align: 'right' });
    checkpoint();
    if (fu.dataset.fu === 'done') { logFollowUp(a, iso(TODAY)); a.snoozeUntil = ''; } else a.snoozeUntil = rel(7);
    save(); render(); return toast(fu.dataset.fu === 'done' ? `${a.company}: follow-up logged` : `${a.company}: snoozed until ${fmt(a.snoozeUntil)}`, true);
  }
  const ms = t.closest('[data-missed]');
  if (ms) { const a = S.apps.find((x) => x.id === ms.dataset.missed); if (!a) return; checkpoint(); setStatus(a, 'missed'); save(); render(); return toast(`${a.company} moved to Closed (missed deadline)`, true); }
  const bk = t.closest('[data-bk]');
  if (bk) {
    fetch('api/backups/' + encodeURIComponent(bk.dataset.bk), { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((d) => restoreFrom(d, 'Restored backup ' + bk.closest('li').querySelector('.mono').textContent)).catch(() => toast('That backup could not be read.')); return;
  }
  const hd = t.closest('[data-hdel]');
  if (hd) {
    const li = hd.closest('li'); if (li.hasAttribute('data-s')) { const rest = $$('#hist li[data-s]').filter((x) => !x.hidden); if (rest.length <= 1) return toast('Keep at least one stage in the history.'); }
    li.hidden = true; if (li.hasAttribute('data-flog')) { const left = $$('#hist li[data-flog]').filter((x) => !x.hidden).map((x) => x.querySelector('input').value).sort(); $('#f-followedUp').value = left[left.length - 1] || ''; } return;
  }
  const sn = t.closest('[data-snap]'); if (sn) { try { restoreFrom(JSON.parse(localStorage.getItem(sn.dataset.snap)), 'Restored snapshot ' + sn.dataset.snap.slice(-10)); } catch (_) { toast('That snapshot could not be read.'); } return; }
  const th = t.closest('[data-sort]');
  if (th) {
    const [sec, k] = th.dataset.sort.split(':'), cur = (S.ui.sorts || {})[sec] || TSEC[sec].def;
    S.ui.sorts = Object.assign({}, S.ui.sorts, { [sec]: cur.key === k ? { key: k, dir: -cur.dir } : { key: k, dir: k === 'closed' ? -1 : 1 } }); save(); render();
    const b = $(`[data-sort="${th.dataset.sort}"]`); if (b) b.focus(); return;
  }
  /* Applications (list and board): a row opens the preview beside the list, like New listings; the full form is
     “Edit details” there (DESIGN.md §26). Elsewhere a row still opens the form. */
  const op = t.closest('[data-open]');
  if (op && !t.closest('.lrow input')) { if (APPS_PEEK()) { const ref = 'a:' + op.dataset.open; return UI.peek === ref ? closePeek(false) : openPeek(ref); } return openDrawer(op.dataset.open); }
  if (t.id === 'scrim') return closeDrawer();
});
document.addEventListener('submit', (e) => {
  if (e.target.id === 'appForm') return submitForm(e);
  const gf = e.target.closest('[data-goalform]');
  if (gf) { e.preventDefault(); const k = gf.dataset.goalform, v = $('#g-' + k).value; if (k === 'daily') S.settings.dailyGoal = clampInt(v, 1, 20, 3); else S.settings.weeklyGoal = clampInt(v, 1, 60, 10); UI.editGoal = null; save(); render(); toast(`${k === 'daily' ? 'Daily' : 'Weekly'} goal: ${k === 'daily' ? S.settings.dailyGoal : S.settings.weeklyGoal} applications`); }
});
function settingChanged(msg, rerender) { save(); if (rerender !== false && route() === 'settings') render(); if (msg) toast(msg); }
document.addEventListener('change', (e) => {
  const t = e.target;
  if ((t.id === 'fileImport' || t.id === 'fileRestore') && t.files && t.files[0]) {
    const f = t.files[0];
    if (f.size > 20 * 1024 * 1024) return toast('That file is larger than 20 MB.');
    f.text().then((txt) => {
      if (t.id === 'fileImport') { try { importText(txt); } catch (_) { toast('Could not read that file. Use a .json backup or a .csv with a header row.'); } }
      else { try { const d = JSON.parse(txt); if (!d || !Array.isArray(d.apps)) throw new Error('no apps'); restoreFrom(d, `Restored from ${f.name}`); } catch (_) { toast('Restore needs a .json backup from this tracker.'); } }
    }).catch(() => toast('Could not open that file.'));
    return;
  }
  if (t.closest('#drawer') && t.id !== 'f-status') return;
  if (t.id === 'f-status') { $('#stdateWrap').hidden = t.value === origStatus; return; }
  if (t.dataset.pick) return pickToggle(t.dataset.pick, t.checked, UI.shiftDown);
  if (t.dataset.pkf && UI.peek && UI.peek.startsWith('a:')) {
    const a = S.apps.find((x) => 'a:' + x.id === UI.peek), k = t.dataset.pkf, v = t.value.trim(); if (!a) return;
    if ((a[k] || '') === v && k !== 'status') return;
    checkpoint();
    if (k === 'status') moveTo(a, v);
    else if (k === 'applied') { const h = a.history.find((x) => x.s === 'applied'); if (h && v) h.d = v; else if (v) a.history.push({ s: 'applied', d: v }); a.applied = v; }
    else a[k] = v;
    save();
    /* Redraw after focus has moved (Tab to the next field keeps working), then put it back where it went. */
    setTimeout(() => { const fid = document.activeElement && document.activeElement.id; render(); const back = fid && document.getElementById(fid); if (back && back !== document.activeElement) back.focus(); }, 0);
    return;
  }
  if (t.dataset.statusFor) {
    const a = S.apps.find((x) => x.id === t.dataset.statusFor); if (!a) return; checkpoint(); moveTo(a, t.value); save(); render();
    if (t.classList.contains('move')) focusCard(a.id); return toast(`${a.company} → ${LABEL[a.status]}`, true);
  }
  if (t.dataset.wa) { const k = t.dataset.wa; return setWa({ [k]: t.type === 'checkbox' ? t.checked : t.value }); }
  if (t.dataset.cptF) { const i = +t.closest('[data-cpt]').dataset.cpt, cpt = (waOf().cpt || []).map((c) => Object.assign({}, c)); cpt[i] = Object.assign(cpt[i] || {}, { [t.dataset.cptF]: t.type === 'checkbox' ? t.checked : t.value }); return setWa({ cpt }); }
  if (t.id === 'p-strategy') { S.settings.strategy = t.value; save(); render(); return toast(t.value === 'stay' ? 'Today’s queue now favours employers you could stay with' : 'Today’s queue shows any internship you can do'); }
  if (t.id === 'p-autoclose') { checkpoint(true); S.settings.autoCloseOld = t.checked; S.settings.tidyRan = ''; save(); if (t.checked) autoTidy(); return toast(t.checked ? 'Old saved jobs will be closed once a day' : 'The Dashboard will ask before closing old saved jobs', true); }
  if (t.id === 'p-notify') { S.settings.notifyNew = t.checked; save(); return toast(t.checked ? 'Mac notifications on for new strong matches' : 'Mac notifications off'); }
  if (t.id === 'hideNo' || t.id === 'p-hide') { S.settings.hideNoSponsor = t.checked; save(); render(); return toast(t.checked ? 'Listings without sponsorship are hidden' : 'Showing all listings'); }
  if (t.id === 'lsort') { S.ui.lsort = t.value; save(); return render(); }
  if (t.id === 'showClosed') { S.ui.showClosed = t.checked; UI.tableLimit = 25; save(); return render(); }
  if (t.dataset.setting) {
    const k = t.dataset.setting, lo = +t.dataset.min, hi = +t.dataset.max;
    const v = k === 'recencyHalfLife' ? Math.min(hi, Math.max(lo, +t.value || DEFAULTS[k])) : clampInt(t.value, lo, hi, DEFAULTS[k]);
    S.settings[k] = v;
    if (k === 'topScore' && S.settings.minScore >= v) S.settings.minScore = v - 1;
    if (k === 'minScore' && v >= S.settings.topScore) S.settings.minScore = S.settings.topScore - 1;
    return settingChanged(k === 'windowDays' ? 'Saved. Applies from the next refresh.' : k === 'fetchHours' ? `Listings will refresh every ${plural(v, 'hour')}` : 'Saved');
  }
  if (t.dataset.resume) { S.settings.resumes = Object.assign({}, DEFAULTS.resumes, S.settings.resumes, { [t.dataset.resume]: t.value.trim() || DEFAULTS.resumes[t.dataset.resume] }); return settingChanged('Resume version saved', false); }
  if (t.dataset.target) { const s = new Set(S.settings.targets); t.checked ? s.add(t.dataset.target) : s.delete(t.dataset.target); S.settings.targets = TRACKS.filter((x) => s.has(x)); return settingChanged('Target tracks saved · listings re-ranked'); }
  if (t.dataset.skill) { const s = new Set(S.settings.mySkills); t.checked ? s.add(t.dataset.skill) : s.delete(t.dataset.skill); S.settings.mySkills = C.SKILL_NAMES.filter((x) => s.has(x)); return settingChanged('Skills saved · listings re-ranked'); }
  if (t.dataset.weight) { S.settings.weights = Object.assign({}, S.settings.weights, { [t.dataset.weight]: Math.max(0, Math.min(100, +t.value || 0)) }); return settingChanged('Weights saved · listings re-ranked'); }
  if (t.id === 'p-places') { S.settings.places = t.value.split(',').map((x) => x.trim()).filter(Boolean); return settingChanged('Locations saved · listings re-ranked'); }
  if (t.id === 'p-theme') return setTheme(t.value);
  if (t.id === 'p-notify') {
    if (!t.checked) { S.settings.notify = false; return settingChanged('Notifications off'); }
    Notification.requestPermission().then((p) => { S.settings.notify = p === 'granted'; settingChanged(p === 'granted' ? 'Notifications on' : 'The browser did not allow notifications'); notifyCheck(); });
    return;
  }
  if (t.id === 'fTrack') { S.ui.track = t.value; save(); return render(); }
  if (t.id === 'fSponsor') { S.ui.sponsor = t.value; save(); return render(); }
});
let qT; $('#q').addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => { S.ui.q = e.target.value; save(); render(); }, 150); });
let gPrefix = 0;
document.addEventListener('keydown', (e) => {
  if (!(e.target instanceof Element)) return; // events sent to the document itself carry no element to act on
  if (dlg.open || $('#menu').open || (window.IATPalette && window.IATPalette.isOpen)) return; // native dialogs handle Esc and focus
  const open = !$('#drawer').hidden;
  if (open) {
    if (e.key === 'Escape') { e.preventDefault(); return closeDrawer(); }
    if (e.key === 'Tab') {
      const f = $$('#drawer button, #drawer input, #drawer select, #drawer textarea, #drawer a[href], #drawer summary').filter((x) => !x.disabled && x.offsetParent !== null); if (!f.length) return;
      const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); $('#appForm').requestSubmit(); }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return showPalette(); }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') { const f = !$('#tools').hidden ? $('#q') : $('#docQ'); if (f) { e.preventDefault(); f.focus(); f.select(); return; } } // filter this page; elsewhere the browser's Find
  const inText = e.target.closest('textarea,select,input:not([type=checkbox]):not([type=radio])');
  if (e.key === 'Escape' && UI.peek && !inText) { e.preventDefault(); return closePeek(); }
  if (e.key === 'Escape' && UI.select && !inText) { e.preventDefault(); UI.select = false; UI.selected.clear(); return render(); }
  if (e.target.closest('input,textarea,select')) return;
  if ((UI.peek || docked()) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'j' || e.key === 'k')) { e.preventDefault(); return peekStep(e.key === 'j' ? 1 : -1); }
  /* Triage in the preview: S saves, X marks not interested; either way the next listing opens. */
  if (UI.peek && UI.peek.startsWith('l:') && route() === 'inbox' && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 's' || e.key === 'x')) {
    e.preventDefault(); const id = UI.peek.slice(2);
    const refs = $$('[data-peek]').map((b) => b.dataset.peek).filter((r, i, arr) => arr.indexOf(r) === i), i = refs.indexOf(UI.peek), next = refs[i + 1] || refs[i - 1];
    if (e.key === 's') trackListings([id], 'saved'); else dismissListings([id], '');
    if (next && next !== UI.peek) { openPeek(next); const row = $(`.lrow[data-ref="${CSS.escape(next)}"]`); if (row) row.scrollIntoView({ block: 'nearest' }); } else closePeek();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const c = e.target.closest('.card');
  if (c && e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    e.preventDefault(); const a = S.apps.find((x) => x.id === c.dataset.id); const i = FLOW.indexOf(a.status);
    if (i < 0) return toast('Open the card to reopen a closed application.');
    const ni = i + (e.key === 'ArrowRight' ? 1 : -1); if (ni < 0 || ni >= FLOW.length) return;
    checkpoint(); moveTo(a, FLOW[ni]); save(); render(); focusCard(a.id); return toast(`${a.company} → ${LABEL[a.status]}`, true);
  }
  if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button,a,select,input')) { const o = e.target.closest('li[data-open]'); if (o) { e.preventDefault(); return APPS_PEEK() ? openPeek('a:' + o.dataset.open) : openDrawer(o.dataset.open); } }
  if (gPrefix && Date.now() - gPrefix < 1200) {
    const dest = { d: 'dashboard', i: 'insights', a: appsView(), b: 'board', t: 'table', l: 'inbox', c: 'contacts', o: 'docs', p: 'profile', s: 'settings' }[e.key.toLowerCase()]; gPrefix = 0;
    if (dest) { e.preventDefault(); return go(dest); }
  }
  if (e.key === 'g' || e.key === 'G') { gPrefix = Date.now(); return; }
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); return openDrawer(null); }
  if (e.key === '?') { e.preventDefault(); return showHelp(); }
  if (e.key === '/') { e.preventDefault(); return showPalette(); }
});
/* Select: click, or Shift+click to select the whole range since the last one you clicked. */
document.addEventListener('pointerdown', (e) => { UI.shiftDown = e.shiftKey; }, true);
function pickToggle(id, on, range) {
  const ids = UI.visibleIds || [], a = ids.indexOf(UI.lastPick), b = ids.indexOf(id);
  const span = range && a >= 0 && b >= 0 ? ids.slice(Math.min(a, b), Math.max(a, b) + 1) : [id];
  for (const x of span) on ? UI.selected.add(x) : UI.selected.delete(x);
  UI.lastPick = id; render(); const el = $(`[data-pick="${CSS.escape(id)}"]`); if (el) el.focus();
}
/* drag and drop (pointer); keyboard and touch use Shift+arrows or the stage menu */
document.addEventListener('dragstart', (e) => { const c = e.target.closest && e.target.closest('.card'); if (!c) return; e.dataTransfer.setData('text/plain', c.dataset.id); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
document.addEventListener('dragend', (e) => { const c = e.target.closest && e.target.closest('.card'); if (c) c.classList.remove('dragging'); $$('.col.over').forEach((x) => x.classList.remove('over')); });
document.addEventListener('dragover', (e) => { const col = e.target.closest && e.target.closest('[data-drop]'); if (!col) return; e.preventDefault(); $$('.col.over').forEach((x) => x !== col && x.classList.remove('over')); col.classList.add('over'); });
document.addEventListener('drop', (e) => {
  const col = e.target.closest && e.target.closest('[data-drop]'); if (!col) return; e.preventDefault();
  const a = S.apps.find((x) => x.id === e.dataTransfer.getData('text/plain')); if (!a) return;
  const move = (st) => { if (st === a.status) return render(); checkpoint(); moveTo(a, st); save(); render(); toast(`${a.company} → ${LABEL[a.status]}`, true); };
  if (col.dataset.drop !== 'closed') return move(col.dataset.drop);
  if (CLOSED.includes(a.status)) return render();
  render();
  showMenu(e.clientX, e.clientY, `Close ${a.company} as…`, CLOSE_REASONS.map(([value, label, hint]) => ({ value, label, hint })), move);
});
window.addEventListener('hashchange', (e) => {
  /* A page change with unsaved edits in the sheet goes back and asks first */
  if (drawerDirty()) { history.replaceState(null, '', e.oldURL); askDiscard(); return; }
  closeDrawer(true); render();
});
let rzT, wasDock = null; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (route() === 'insights') fitChart(); const d = docked(); if (d !== wasDock) { wasDock = d; renderPeek(); } }, 120); });
function tick() { const n = new Date(); n.setHours(0, 0, 0, 0); if (+n !== +TODAY) { TODAY = n; takeDailySnapshot(); UI.cache = null; if ($('#drawer').hidden) render(); } notifyCheck(); }
setInterval(tick, 60000);
setInterval(() => { if (!document.hidden) checkRemote(); }, 90000);
setInterval(() => { if (!document.hidden) ingestClips(); }, 15000);
window.addEventListener('focus', () => ingestClips());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); checkRemote(); } });
window.addEventListener('beforeunload', (e) => { if (Store.queued || Store.busy) Store.flush(); if (Store.queued || Store.busy || drawerDirty()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- internals for studio.js ---------- */
document.addEventListener('click', (e) => {
  const cf = e.target.closest && e.target.closest('[data-cf]');
  if (cf) { S.ui.cf = cf.dataset.cf; save(); render(); const nb = $(`[data-cf="${cf.dataset.cf}"]`); if (nb) nb.focus(); return; }
  const pn = e.target.closest && e.target.closest('[data-person-new],[data-person-edit]');
  if (pn) { e.preventDefault(); return pn.hasAttribute('data-person-edit') ? personDialog(pn.dataset.personEdit) : personDialog('', { company: pn.dataset.personNew || '' }); }
  const cl = e.target.closest && e.target.closest('[data-ct-log]');
  if (cl) {
    const [aid, cid] = cl.dataset.ctLog.split('|'), a = S.apps.find((x) => x.id === aid), c = aid === 'p' ? (S.people || []).find((x) => x.id === cid) : a && (a.contacts || []).find((x) => x.id === cid); if (!c) return;
    checkpoint(); c.contacted = iso(TODAY); const cleared = c.followUp && daysFrom(c.followUp) <= 3; if (cleared) c.followUp = '';
    save(); render(); return toast(`${c.name || 'Contact'}: contacted today${cleared ? ' · follow-up cleared' : ''}`, true);
  }
});
document.addEventListener('click', (e) => {
  const ws = e.target.closest && e.target.closest('[data-watch-show]'), we = e.target.closest && e.target.closest('[data-watch-edit]');
  if (we) { e.preventDefault(); return watchDialog(we.dataset.watchEdit); }
  if (!ws) return;
  e.preventDefault(); const n = ws.dataset.watchShow;
  S.ui.q = n; S.ui.track = ''; S.ui.sponsor = ''; $('#q').value = n; $('#fTrack').value = ''; $('#fSponsor').value = ''; save(); go('inbox');
});
document.addEventListener('click', (e) => {
  const wkb = e.target.closest && e.target.closest('[data-wk],[data-wk-close]');
  if (wkb) { const k = wkb.dataset.wk || '', prev = UI.insWeek; UI.insWeek = k && UI.insWeek !== k ? k : ''; UI.wkFocus = k || prev; render(); const f = UI.insWeek ? $(`[data-wk="${UI.insWeek}"]`) : null; if (f) { f.focus(); const d = $('#wkDetail'); if (d) d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } return; }
  const b = e.target.closest && e.target.closest('[data-insp]'); if (!b) return;
  S.ui.insP = b.dataset.insp; save(); render();
  const nb = $(`[data-insp="${b.dataset.insp}"]`); if (nb) nb.focus();
});
window.IAT = {
  ringH, ringSvg,
  $, $$, esc, clone, uid, iso, parse, fmt, ago, daysFrom, plural, safeUrl, urlKey, norm, listingKey, inferTrack,
  R, VIEWS, HOOKS, UI, copyText, render, route, go, toast, save, scored, visibleListings, resumeFor, ring, band, link, eff, stChip, opts,
  trackListings, openDrawer, workAuthPane, strategyField, resumeVersionsField, loadKit, cleanupLists, sponsorRecords, empTagsHtml, employerChecks, withLegal, kitOf, kitAll: () => KIT, kitRev: () => KIT_REV, backCrumb, jobIdForKey: (key) => { const a = S.apps.find((x) => listingKey(x) === key); if (a) return a.id; const l = scored().find((x) => listingKey(x) === key); return l ? (l.dup ? l.dup.id : l.id) : null; }, appForKey: (key) => S.apps.find((x) => listingKey(x) === key) || null, checkpoint, setStatus, menuAt, openDialog, dlg, settingChanged, appliedOn, refreshFeed: () => checkRemote(),
  LABEL, STAGES, TRACKS, TRACK_NAME, CLOSED, DEFAULTS,
  get S() { return S; }, get F() { return F; }, Store,
  palette: {
    startRefresh: () => startRefresh(), doExport: () => doExport(), showHelp: () => showHelp(), cycleTheme: () => cycleTheme(), undo: () => undo(), queue: () => queueList(),
    watch: () => watchDialog(''),
    openListing: (id) => { UI.peek = 'l:' + id; if (route() === 'inbox') render(); else location.hash = 'inbox'; setTimeout(() => { const h = $('#pkTitle'); if (h) h.focus(); }, 60); },
    showSettingsPane: (el) => { const sec = el.closest('section[id^="s-"]'); if (sec && route() === 'settings') { const k = sec.id.slice(2); history.replaceState(null, '', '#settings/' + k); applySettingsPane(k); } },
  },
};

document.addEventListener('click', (e) => {
  const ck = e.target.closest('[data-evcheck]');
  if (ck) {
    const name = ck.dataset.evcheck;
    copyText(name).catch(() => {});
    window.open(EV_SEARCH, '_blank', 'noopener');
    return toast(`“${name}” copied. In the USCIS search: paste it into Business name first, then set Date Enrolled to Last 40 years. Try the legal name too (Lucid Motors is “Lucid USA, Inc.”).`);
  }
  const intro = e.target.closest('[data-intro]');
  if (intro) {
    const li = intro.closest('li'), who = (li.querySelector('[data-k="name"]').value || '').trim().split(/\s+/)[0] || 'there';
    const company = ($('#f-company') || {}).value || '', role = ($('#f-role') || {}).value || '';
    const me = HOOKS.profileIntro ? HOOKS.profileIntro() : null, name = me && me.name ? me.name : '[your name]';
    const msg = `Hi ${who},\n\nI'm ${name}${me && me.school ? `, a ${me.degree || 'graduate'} student at ${me.school}` : ''}. I'm applying for the ${role || '[role]'} role at ${company || '[company]'} and would be grateful for 10 minutes of your perspective on the team${li.querySelector('[data-k="referred"]').checked ? '' : ', or a referral if you think I would be a good fit'}.\n\nThank you for your time,\n${name}`;
    copyText(msg).then(() => toast('Intro message copied. Edit it before you send it.')).catch(() => toast('Could not copy. Select the text and copy it yourself.'));
    return;
  }
  if (e.target.closest('[data-cpt-add]')) { setWa({ cpt: [...(waOf().cpt || []), { id: uid(), start: '', end: '', full: false, employer: '' }] }); const r = $$('.cpt-row'); if (r.length) r[r.length - 1].querySelector('input').focus(); return; }
  const cd = e.target.closest('[data-cpt-del]'); if (cd) { const cpt = (waOf().cpt || []).filter((_, i) => i !== +cd.dataset.cptDel); setWa({ cpt }); return toast('CPT period removed', true); }
  const le = e.target.closest('[data-legal-edit]');
  if (le) { const fm = le.parentElement.querySelector('.emp-legal'); fm.hidden = false; le.hidden = true; fm.querySelector('input').focus(); return; }
  const lc = e.target.closest('[data-legal-cancel]');
  if (lc) { const fm = lc.closest('.emp-legal'); fm.hidden = true; fm.parentElement.querySelector('[data-legal-edit]').hidden = false; return; }
  const b = e.target.closest('[data-emp-set]'); if (!b) return;
  const [f, v] = b.dataset.empSet.split(':'), company = b.dataset.emp;
  if (f === 'legal') { setEmployer(company, { legal: '', sp: '' }); return toast(`${company}: records use the listed name again`, true); }
  setEmployer(company, f === 'everify' ? { everify: v, everifyAt: v ? iso(TODAY) : '' } : { cap: v });
  const what = f === 'everify' ? (v === 'yes' ? 'enrolled in E-Verify' : v === 'no' ? 'not found in E-Verify' : 'E-Verify not checked') : (v === 'exempt' ? 'cap-exempt' : v === 'subject' ? 'in the H-1B lottery' : 'H-1B cap from the name');
  toast(`${company}: ${what}`, true);
});

document.addEventListener('submit', async (e) => {
  const fm = e.target.closest('.emp-legal'); if (!fm) return;
  e.preventDefault();
  const company = fm.dataset.legalFor, legal = fm.querySelector('input').value.trim();
  if (!legal) return fm.querySelector('input').focus();
  const btn = fm.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Looking up…';
  let sp = null;
  try { const r = await fetch('api/sponsor?name=' + encodeURIComponent(legal)); if (r.ok) sp = await r.json(); } catch (err) { /* offline or file mode: keep the name, no records */ }
  setEmployer(company, { legal, sp: sp ? { h1b: sp.h1b, h1bApprox: sp.h1bApprox, lca: sp.lca, lcaAll: sp.lcaAll, lcaApprox: sp.lcaApprox, lcaLevels: sp.lcaLevels, at: iso(TODAY) } : '' });
  toast(sp ? `${company} → ${legal}: ${legalRecords(sp)}` : `${company} → ${legal} saved. Records will be looked up when the local server is running.`, true);
});

/* ---------- boot ---------- */
(async () => {
  $('#kHint').textContent = MOD === '⌘' ? '⌘K' : 'Ctrl K';
  applyTheme(themeNow());
  const { user, feed } = await Store.init();
  S = user ? migrate(user) : fresh();
  if (!S.ui.layoutV2) { S.ui.layout = 'table'; S.ui.layoutV2 = true; } // List is the default; Board stays one click away and is remembered if you pick it
  F = normFeed(feed);
  applyClosures();
  takeDailySnapshot();
  $('#fTrack').insertAdjacentHTML('beforeend', TRACKS.map((t) => `<option value="${t}">${t} · ${TRACK_NAME[t]}</option>`).join(''));
  S.ui.q = ''; $('#fTrack').value = S.ui.track || ''; $('#fSponsor').value = S.ui.sponsor || ''; $('#q').value = '';
  await Promise.all([window.IATStudio ? window.IATStudio.boot() : null, loadKit()]);
  render();
  setSaved(Store.mode === 'file' ? 'Saved to data/tracker.json' : 'Saved in this browser only', Store.mode !== 'file');
  if (Store.mode === 'file' && (!user || user.v !== SCHEMA)) save();
  if (!S.settings.onboarded && !S.apps.length) showOnboarding(1);
  else setTimeout(autoTidy, 1200); // the daily tidy-up runs after the first paint, so its toast is seen
  notifyCheck();
  ingestClips();
  backfillFacts();
  window.__iat = { get S() { return S; }, get F() { return F; }, Store }; // for debugging in the console
})();
/* A week's bar is a button: Enter or Space opens its applications, like a click. */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && UI.insWeek && e.target.closest && e.target.closest('#weekChart,#wkDetail')) { e.preventDefault(); UI.wkFocus = UI.insWeek; UI.insWeek = ''; render(); return; }
  const g = e.target.closest && e.target.closest('[data-wk]'); if (!g || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
})();
