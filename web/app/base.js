/* Internship Tracker page · State, storage, scoring helpers and small renderers shared by every page.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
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
  const ro = 'ResizeObserver' in window ? new ResizeObserver((es) => requestAnimationFrame(() => { for (const e of es) { const t = e.target, w = Math.round(e.contentRect.width); if (t._fitW !== w) { t._fitW = w; if (w) fit(t); } } })) : null;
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

/* ---------- working… ----------
   One place at a time says that something is running (DESIGN.md "Working"): the button that started it, or the card on the
   page it belongs to. When neither is in sight, because you moved to another page, a small capsule in the corner names the
   work and the time so far, and takes you back to the job. Autosave and status checks are left out (the sidebar already
   says Saving…), and so is analyzing a list, which counts in place. */
const Net = (() => {
  const real = window.fetch.bind(window), QUIET = /api\/(ai\/analyze|state|listings|fetch\/status|kit|clips|backups$)/;
  const SAY = [[/api\/ai\/tailor/, 'Writing the resume', 2], [/api\/ai\/base/, 'Writing your starting resume', 2], [/api\/ai\/cover/, 'Writing the letter', 2], [/api\/ai\/rewrite/, 'Rewriting', 1], [/api\/ai\//, 'Claude is working', 1],
    [/api\/(lca|h1b)\b/, 'Reading the file', 1], [/api\/export/, 'Making the file', 1]];
  const jobs = new Set(); let btn = null, at = 0, pill = null, timer = null;
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button,a.btn'); btn = b; at = b ? performance.now() : 0; }, true);
  const inSight = () => [...document.querySelectorAll('[data-busy-id],.net-busy,.an-run')].some((e) => e.getClientRects().length);
  function draw() {
    const now = performance.now(), L = [...jobs].filter((x) => now - x.t > 700).sort((a, b) => b.w - a.w || a.t - b.t), x = L[0], on = !!x && !inSight();
    if (!pill && on) {
      pill = document.createElement('button'); pill.type = 'button'; pill.id = 'working'; pill.innerHTML = '<span class="spin-r" aria-hidden="true"></span><span class="wk-l" role="status"></span><span class="wk-s" aria-hidden="true"></span>';
      pill.addEventListener('click', () => { const id = pill.dataset.key && window.IAT && window.IAT.jobIdForKey(pill.dataset.key); if (id) location.hash = 'job/' + id; }); document.body.appendChild(pill);
    }
    if (pill) {
      document.body.classList.toggle('working', on); pill.hidden = !on;
      if (on) {
        const t = x.say + (x.co ? ` · ${x.co}` : '') + (L.length > 1 ? ` +${L.length - 1}` : ''), l = pill.children[1], sec = Math.round((now - x.t) / 1000);
        if (l.textContent !== t) l.textContent = t;
        pill.children[2].textContent = sec >= 5 ? `${sec} s` : ''; pill.dataset.key = x.key || ''; pill.title = x.key ? 'Open this job' : ''; pill.classList.toggle('go', !!x.key);
      }
    }
    if (!jobs.size) { clearInterval(timer); timer = null; }
  }
  window.fetch = (url, opt) => {
    const u = String((url && url.url) || url); if (QUIET.test(u) || !/^(\.?\/)?api\//.test(u.replace(location.origin, ''))) return real(url, opt);
    const b = btn && performance.now() - at < 120 ? btn : null, k = SAY.find(([re]) => re.test(u)) || [0, 'Working', 0], x = { t: performance.now(), say: k[1], w: k[2], co: '', key: '' };
    if (k[2] && opt && typeof opt.body === 'string') { try { const d = JSON.parse(opt.body); x.co = String(d.company || '').slice(0, 40); x.key = String(d.key || ''); } catch (_) { /* a file, not JSON */ } }
    jobs.add(x); if (!timer) timer = setInterval(draw, 350);
    const bt = b && setTimeout(() => { if (b.isConnected && !b.disabled && !b.querySelector('.an-spin')) { b.classList.add('net-busy'); b.setAttribute('aria-busy', 'true'); } }, 200);
    return real(url, opt).finally(() => { jobs.delete(x); if (b) { clearTimeout(bt); b.classList.remove('net-busy'); b.removeAttribute('aria-busy'); } draw(); });
  };
  return { get busy() { return jobs.size; } };
})();

/* ---------- dates ---------- */
let TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const rel = (n) => { const d = new Date(TODAY); d.setDate(d.getDate() + n); return iso(d); };
const parse = (s) => { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const daysFrom = (s) => { const p = parse(s); return p ? Math.round((p - TODAY) / 864e5) : null; };
/* Building a formatter is the slow part of printing a date (0.4 s of a 1,000-row list), so each shape is built once. */
const DF = { md: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }), mdy: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), full: new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) };
const fmt = (s) => { const p = parse(s); return p ? (p.getFullYear() === TODAY.getFullYear() ? DF.md : DF.mdy).format(p) : '—'; };
/* The whole date for a tooltip ("Friday, January 31, 2027"), where a cell shows the short form or "3d ago". */
const fullDate = (s) => { const p = parse(s); return p ? DF.full.format(p) : ''; };
const maxDate = (x, y) => (!y || (x && x > y)) ? x : y;
const ago = (s) => { const n = -daysFrom(s); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago'; };
/* Disclosure glyphs (DESIGN.md §12): a pull-down ends in a chevron, never a ▾ character. */
const CHEV_DOWN = '<svg class="chev" aria-hidden="true" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.75 5 6.25l2.5-2.5"/></svg>';
const dueText = (n) => n < 0 ? `${-n}d overdue` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
const dueCls = (n) => n <= 0 ? 'hot' : n <= 3 ? 'soon' : ''; // red = due today or overdue; orange = within 3 days (DESIGN.md §4)
const plural = (n, w, p) => `${typeof n === 'number' ? n.toLocaleString('en-US') : n} ${n === 1 ? w : (p || w + 's')}`;

/* ---------- links ---------- */
function normUrl(u) { u = (u || '').trim(); if (!u) return ''; if (!/^[a-z][a-z0-9+.-]*:/i.test(u) && /^[\w-]+(\.[\w-]+)+(\/|$)/.test(u)) u = 'https://' + u; return u; }
const safeUrl = (u) => { u = normUrl(u); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
const urlKey = (u) => safeUrl(u).toLowerCase().replace(/#.*$/, '').replace(/\/+$/, '');

/* ---------- model ---------- */
const STAGES = [['saved', 'To apply'], ['applied', 'Applied'], ['oa', 'Assessment'], ['interview', 'Interview'], ['offer', 'Offer'], ['rejected', 'Rejected'], ['withdrawn', 'Withdrawn'], ['missed', 'Missed deadline'], ['ghosted', 'No response'], ['expired', 'Posting closed']];
const LABEL = Object.fromEntries(STAGES);
const ORDER = { saved: 0, applied: 1, oa: 2, interview: 3, offer: 4, rejected: 5, withdrawn: 6, missed: 7, ghosted: 8, expired: 9 };
const CLOSED = ['rejected', 'withdrawn', 'missed', 'ghosted', 'expired'];
const FLOW = ['saved', 'applied', 'oa', 'interview', 'offer'];
const TRACKS = ['SWE', 'DE', 'DA', 'DS', 'BIE'];
const TRACK_NAME = Object.assign({}, C.ROLE_NAME, { Quant: 'Quant', Other: 'Other' });
const SPONSOR = { yes: 'Sponsorship: yes', no: 'Sponsorship: no', unknown: 'Sponsorship: not stated' };
const DEFAULTS = C.DEFAULTS;
const ROUND_KINDS = ['Recruiter call', 'Technical', 'Behavioral', 'Case / take-home', 'Hiring manager', 'Final round', 'Other'];
const DISMISS_REASONS = [['location', 'Location doesn’t work'], ['skills', 'Skills gap too big'], ['role', 'Role isn’t a fit'], ['company', 'Not interested in the company'], ['sponsor', 'Sponsorship concern'], ['timing', 'Dates or term don’t work'], ['other', 'Other']];
const DISMISS_LABEL = Object.fromEntries(DISMISS_REASONS);
const CLOSE_REASONS = [['rejected', 'Rejected', 'They said no'], ['withdrawn', 'Withdrawn', 'You stepped back'], ['ghosted', 'No response', 'Silent for weeks'], ['missed', 'Missed deadline', 'Saved but not submitted'], ['expired', 'Posting closed', 'The job was taken down']];

/* Pay: what you entered, else the posting's pay as Claude read it (display only, never written back). */
function payOf(a) { return (a && a.pay) || ((typeof kitOf === 'function' && kitOf(a)) || {}).pay || ''; }
/* Pay as one figure per hour everywhere (DESIGN.md › Pay), with how the posting wrote it on hover. Text with no amount
   ("Competitive") is shown as written. */
function payHtml(text, src) {
  const t = String(text || '').trim(); if (!t) return '';
  const L = C.payLabel(t);
  if (!L) return `<span class="pay" title="${esc(src || 'Pay as the posting states it')}">${esc(t.length > 40 ? t.slice(0, 39) + '…' : t)}</span>`;
  const floor = +S.settings.minHourly || 0, low = floor > 0 && L.currency === 'USD' && !L.jobCode && L.hi < floor;
  const tip = [`${src || 'From the posting'}: “${t}”`, L.note, low ? `Below the lowest you’d take ($${floor}/hr, Settings › Listings feed)` : ''].filter(Boolean).join(' · ');
  return `<span class="pay${L.jobCode ? ' pay-jc' : ''}${low ? ' pay-low' : ''}" title="${esc(tip)}">${esc(L.short)}${low ? '<span class="vh"> (below your lowest)</span>' : ''}</span>`;
}
/* The salary guide's suggestion, shown as the Expected pay field's placeholder (the field itself stays yours). */
function expectedHint(a) { try { const g = window.IATPay && window.IATPay.adviceFor(a); return g && g.basis === 'posting' ? `Posted: ${g.askText}` : 'e.g. $45/hr'; } catch (_) { return 'e.g. $45/hr'; } }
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
    const close = q >= 30 || followed, fit = Math.max(...g.map((a) => { const m = appScore(a); return m ? m.n : 50; }));
    return { g, c, q, close, followed, rank: fit + (c && c.email ? 15 : c ? 8 : 0) - (close ? 60 : 0) - Math.max(0, q - 21) };
  }).sort((x, y) => y.rank - x.rank);
}
function fuMessage(g, c) {
  const req = [...new Set(g.flatMap((a) => (((kitOf(a) || {}).fitIn || {}).requiredSkills) || []))];
  const proof = HOOKS.proofFor ? HOOKS.proofFor(req, g[0].track) : '';
  const apps = g.map((a) => ({ company: a.company, role: a.role, url: a.url, appliedOn: ((a.history || []).filter((h) => h.s === 'applied').map((h) => h.d).sort()[0]) || a.applied }));
  return C.followUpMessage(apps, HOOKS.me ? HOOKS.me() : null, c, proof);
}
function fuLog(g, how) { checkpoint(); for (const a of g) { logFollowUp(a, iso(TODAY)); a.snoozeUntil = ''; } save(); render(); toast(`${g[0].company}: follow-up logged${how ? ' · ' + how : ''}`, true); }
function fuClose(g) { checkpoint(); for (const a of g) moveToStage(a, 'ghosted'); save(); render(); toast(`${g[0].company}: closed as No response`, true); }
function fuPreview(G) {
  const { g, c } = G, m = fuMessage(g, c), co = g[0].company;
  openDialog(`<div class="mbody fu-dlg"><h2 id="dlgTitle">Follow up with ${esc(co)}</h2>
    <p class="sub">${c ? `To ${esc(c.name || c.email)}${c.title ? ' · ' + esc(c.title) : ''}${c.email ? ' · ' + esc(c.email) : ''}` : 'No contact yet: find a recruiter or an alum on LinkedIn and send the short note there.'}</p>
    <label class="field"><span>Subject</span><input id="fuS" type="text" value="${esc(m.subject)}"></label>
    <label class="field"><span>Email <span class="hint" id="fuW">${m.words} words</span></span><textarea id="fuB" rows="9">${esc(m.body)}</textarea></label>
    <label class="field"><span>LinkedIn note <span class="hint" id="fuN">${m.note.length} characters · a free account sends ${C.NOTE_MAX}</span></span><textarea id="fuL" rows="4" maxlength="300">${esc(m.note)}</textarea></label>
    <p class="hint">The middle sentence comes from your confirmed Profile bullets${m.jobId ? `; ${esc(m.jobId)} is the posting's job ID` : ''}. Edit anything before you send it.</p>
    <div class="mfoot"><button class="btn ghost" type="button" data-close-dlg>Close</button><span class="spacer"></span>
      <button class="btn" type="button" id="fuCopyL">Copy LinkedIn note</button><button class="btn" type="button" id="fuCopyE">Copy email</button>${c && c.email ? '<button class="btn primary" type="button" id="fuMail">Open in Mail</button>' : ''}</div>
    <div class="fu-after" id="fuAfter" hidden><span>Sent it?</span><button class="btn sm primary" type="button" id="fuDone">Mark followed up</button></div></div>`);
  const after = () => { $('#fuAfter').hidden = false; };
  $('#fuB').addEventListener('input', (e) => { $('#fuW').textContent = `${e.target.value.trim().split(/\s+/).filter(Boolean).length} words`; });
  $('#fuL').addEventListener('input', (e) => { $('#fuN').textContent = `${e.target.value.length} characters · a free account sends ${C.NOTE_MAX}${e.target.value.length > C.NOTE_MAX ? ', Premium 300' : ''}`; });
  $('#fuCopyE').addEventListener('click', () => copyText(`Subject: ${$('#fuS').value}\n\n${$('#fuB').value}`).then(() => { toast('Email copied'); after(); }));
  $('#fuCopyL').addEventListener('click', () => copyText($('#fuL').value).then(() => { toast('LinkedIn note copied'); after(); }));
  const mb = $('#fuMail'); if (mb) mb.addEventListener('click', () => { location.href = `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent($('#fuS').value)}&body=${encodeURIComponent($('#fuB').value)}`; after(); });
  $('#fuDone').addEventListener('click', () => { dlg.close(); fuLog(g); });
}
function copyFollowUp(a) { const G = fuGroups().find((x) => x.g.some((y) => y.id === a.id)) || { g: [a], c: fuContact([a]) }, m = fuMessage(G.g, G.c); copyText(`Subject: ${m.subject}\n\n${m.body}`).then(() => toast('Follow-up email copied')).catch(() => toast('Could not copy. Open the application and write it there.')); }
function hist(...p) { return p.map(([s, n]) => ({ s, d: rel(n) })); }
function blankApp(o) {
  return Object.assign({ id: uid(), company: '', role: '', track: '', status: 'saved', priority: 2, sponsor: 'unknown', location: '', pay: '', expectedPay: '', url: '', posted: '', deadline: '', applied: '', resume: '', notes: '',
    nextText: '', nextDate: '', followedUp: '', snoozeUntil: '', contactSkip: '', followLog: [], rounds: [], contacts: [], history: [] }, o);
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
    resumes: Object.assign({}, DEFAULTS.resumes, ds.resumes || {}),
  });
  if (!Array.isArray(settings.mySkills)) settings.mySkills = DEFAULTS.mySkills.slice();
  /* One standard since 1.12: the separate weights for listings are gone; fitWeights (Settings › Scoring) is the only table. */
  for (const k of ['weights', 'recencyHalfLife', 'noSponsorPenalty', 'internNoSponsorPenalty', 'scoringV2']) delete settings[k];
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
    if (typeof b.score !== 'number') { const m = /(?:Match score|Listing priority|Estimated match) (\d{1,3}) when tracked/.exec(b.notes || ''); if (m) b.score = +m[1]; }
    return b;
  });
  if (ds.onboarded === undefined && (s.apps.length || legacy.length)) s.settings.onboarded = true;
  return s;
}
function normFeed(d) { d = d || {}; return { lrev: +d.lrev || 0, listings: (Array.isArray(d.listings) ? d.listings : []).filter((l) => l && l.company).map(upgradeListing).map((l) => Object.assign({}, l, { url: safeUrl(l.url) })), fetch: d.fetch || null, notice: d.notice || '', closures: Array.isArray(d.closures) ? d.closures : [], savedDeadlines: d.savedDeadlines || {}, linkDown: d.linkDown || {},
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
    <div class="si-a">${x.kind === 'corrupt' ? '<a class="btn sm" href="#settings/data">Open Settings › Backup and export</a>' : ''}${stuck ? '<button class="btn sm" type="button" data-action="save-download">Download unsaved changes</button>' : ''}<button class="btn sm tint" type="button" data-action="save-retry">Retry now</button></div>`;
  el.hidden = false;
}
function downloadUnsaved() {
  const d = Store.queued || userData(), n = new Date(), p2 = (x) => String(x).padStart(2, '0'), stamp = `${iso(n)}-${p2(n.getHours())}${p2(n.getMinutes())}`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
  a.download = `tracker-unsaved-${stamp}.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('Downloaded. Restore it later in Settings › Backup and export.');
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
/* ---------- One standard for every match (DESIGN.md "One standard") ----------
   C.fit is the only formula. After an analysis it reads what Claude found in the posting; before one, C.score gives it
   what the listing says. Same parts, weights and limits, so the two numbers can be compared. */
const profileNow = () => (HOOKS.profile ? HOOKS.profile() : null);
/* Your skills, worked out once for all jobs; again when the Profile or the ticked skills change (both raise scoredRev). */
function skillsNow() {
  const p = profileNow(), m = UI.skillsMemo;
  if (!m || m.p !== p || m.rev !== UI.scoredRev || m.mine !== S.settings.mySkills) UI.skillsMemo = { p, rev: UI.scoredRev, mine: S.settings.mySkills, set: C.skillSet(p || {}, scoringSettings()) };
  return UI.skillsMemo.set;
}
const estimateOf = (l, st) => C.score(l, st || scoringSettings(), profileNow(), UI.prior, skillsNow());
const calibrated = (n) => Math.max(0, Math.min(100, n + (UI.calib ? UI.calib.off : 0)));
/* A saved job in the shape of a listing: its saved text read again with today's rules, or the facts it came with. */
function factsListing(a, f) { return Object.assign({ company: a.company, role: a.role, track: a.track || '', location: a.location, posted: a.posted, source: 'extension' }, f); }
const freeFacts = (a) => (kitOf(a) || {}).read || a.facts || null;
/* What estimates are checked against: every job that has both a free reading and an analysis. From these come the usual
   skills value (stands in when a posting cannot be read), the shift that lines estimates up, and how far off they are. */
function checkEstimates(st) {
  UI.prior = undefined; UI.calib = null; UI.measured = []; if (!HOOKS.verdictOf) return;
  const seen = new Set(), J = [];
  for (const x of [...S.apps, ...S.manualListings, ...F.listings]) {
    const key = listingKey(x), k = KIT[key]; if (!k || !k.fitIn || seen.has(key)) continue; seen.add(key);
    const v = HOOKS.verdictOf(x); if (v && v.total !== null) J.push({ x, k, v });
  }
  UI.measured = J;
  const sk = J.map((j) => j.v.parts.find((p) => p.k === 'skills')).filter((p) => p && p.known).map((p) => p.v);
  if (sk.length >= 8) UI.prior = sk.reduce((t, n) => t + n, 0) / sk.length;
  UI.calib = C.calibration(J.filter((j) => j.k.read).map(({ x, k, v }) => ({ est: estimateOf(factsListing({ company: x.company, role: x.role, track: x.t || x.track, location: x.location, posted: x.posted }, Object.assign({}, k.read, Array.isArray(x.locations) ? { locations: x.locations } : {})), st).total, fit: v.total, blocked: v.verdict === 'blocked' })));
}
/* "likely 49–75": where 8 of 10 estimates turned out, from your own analyzed jobs. */
const estRange = (n) => { const e = UI.calib && UI.calib.err; return e ? `likely ${Math.max(0, n - e)}–${Math.min(100, n + e)}` : ''; };
function applyFacts(a, f) {
  const sc = estimateOf(factsListing(a, f));
  a.score = calibrated(sc.total); a.std = 1; a.facts = Object.assign({}, f, { matched: sc.matched, missing: sc.missing, flags: sc.flags });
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
    let n = 0;
    for (let i = 0; i < todo.length; i += 200) { // the server answers up to 300 at a time
      const part = todo.slice(i, i + 200), r = await fetch('api/facts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: part.map((a) => ({ key: listingKey(a), company: a.company })) }) });
      if (!r.ok) break;
      const got = (await r.json()).facts || {};
      for (const a of part) { const f = got[listingKey(a)]; if (f) { applyFacts(a, f); n++; } }
    }
    if (n) { save(); render(); }
  } catch (_) { /* offline: next visit */ }
}
/* Opening a posting from here tells the server which job it was. When a confirmation page later does not name the job,
   the extension can ask "Was it this one?". */
function noteOpened(url) {
  const u = Store.mode === 'file' && urlKey(url), a = u && S.apps.find((x) => x.status === 'saved' && urlKey(x.url) === u);
  if (a) fetch('api/clip/opened', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: a.id }) }).catch(() => {});
}
/* Applications Chrome saw go out without knowing which job they were. Hidden once one of the jobs it could be (or, when the
   page named only the employer, any job there) is marked Applied on that day: you already answered it in the tracker. */
let UNSURE = [];
const sentUnsure = () => UNSURE.filter((x) => { const d = x.at.slice(0, 10), ids = x.options.map((o) => o.id); return !S.apps.some((a) => a.applied === d && (ids.includes(a.id) || (!ids.length && x.company && companyKey(a.company) === companyKey(x.company)))); });
function setUnsure(list) { const was = JSON.stringify(UNSURE); UNSURE = list; if (JSON.stringify(list) !== was) render(); }
async function answerUnsure(id, appId) {
  const r = await fetch('api/clips/sent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, appId: appId || '' }) }).catch(() => null);
  if (!r || !r.ok) { const e = r ? await r.json().catch(() => ({})) : {}; toast(e.error || 'Could not save that answer. Is the tracker running?'); if (!r) return; }
  setUnsure(UNSURE.filter((x) => x.id !== id)); if (r.ok && appId) await ingestClips();
}
/* Jobs it can be: the ones the extension found, then your other saved jobs at that employer or opened lately. */
function unsureMenu(el, x) {
  const ids = x.options.map((o) => o.id), at = (a) => (x.company && companyKey(a.company) === companyKey(x.company) ? 0 : 1);
  const jobs = [...ids.map((i) => S.apps.find((a) => a.id === i)).filter(Boolean), ...S.apps.filter((a) => a.status === 'saved' && !ids.includes(a.id)).sort((a, b) => at(a) - at(b) || (b.history[0] || {}).d.localeCompare((a.history[0] || {}).d))].slice(0, 8);
  menuAt(el, `Sent ${fmt(x.at.slice(0, 10))}. Which job was it?`, [...jobs.map((a) => ({ value: a.id, label: a.company, hint: a.role })), { value: '+', label: 'Another job…', sep: true }, { value: '-', label: 'Not an application', quiet: true }], (v) => {
    if (v === '-') return answerUnsure(x.id);
    if (v === '+') { UI.unsureNew = x.id; return openDrawer(null, { company: x.company, role: x.role, url: x.url, status: 'applied', applied: x.at.slice(0, 10) }); }
    return answerUnsure(x.id, v);
  }, { align: 'right' });
}
/* Jobs sent from the Chrome extension wait on the server until this page adds them (one step, with Undo). */
let clipping = false;
async function ingestClips() {
  if (Store.mode !== 'file' || clipping || !S) return;
  clipping = true;
  try {
    const r = await fetch('api/clips?look=' + (document.documentElement.getAttribute('data-theme') || 'system'), { cache: 'no-store' }); if (!r.ok) return;
    const d = await r.json(), list = d.pending || []; setUnsure(d.unsure || []); if ((d.asking || []).length) askExtension(d.asking[0]);
    if (d.build) { ingestClips.build = ingestClips.build || d.build; if (d.build !== ingestClips.build) { const b = $('#reloadNew'); if (b.hidden) { b.hidden = false; toast('The tracker was updated. Reload this page to use the new version', false); } } }
    if (!list.length) return;
    const added = [], skipped = [], marked = [], mailed = new Map(), undone = new Set();
    for (const c of list) {
      /* "You submitted this one": the extension saw a submit button, then a confirmation page. A saved application
         becomes Applied on that day (with the usual history entry, so ⌘Z undoes it); anything further along is left alone. */
      if (c.kind === 'applied') {
        const a = S.apps.find((x) => x.id === c.appId);
        if (a && !a.history.some((h) => h.s === 'applied') && (a.status === 'saved' || CLOSED.includes(a.status))) { if (!added.length && !marked.length) checkpoint(); setStatus(a, 'applied', (c.at || '').slice(0, 10) || iso(TODAY)); a.submitSeen = c.at || ''; marked.push(a); }
        skipped.push(c.id); continue;
      }
      /* Undo pressed on the extension's note: take that step back, only while it is still the latest one. */
      if (c.kind === 'unstage') {
        const a = S.apps.find((x) => x.id === c.appId), last = a && a.history[a.history.length - 1];
        if (a && a.history.length > 1 && a.status === c.stage && last.s === c.stage && last.d === c.date) {
          if (!added.length && !marked.length) checkpoint();
          a.history.pop(); a.status = a.history[a.history.length - 1].s;
          if (c.stage === 'oa' && a.nextText === 'Complete the assessment') { a.nextText = ''; a.nextDate = ''; }
          syncApplied(a); marked.push(a); undone.add(a.id);
        }
        skipped.push(c.id); continue;
      }
      /* A stage from an email: one you confirmed in the popup, or a clear one applied when you opened it. */
      if (c.kind === 'stage') {
        const a = S.apps.find((x) => x.id === c.appId);
        if (a && a.status !== c.stage) {
          if (!added.length && !marked.length) checkpoint();
          setStatus(a, c.stage, c.date || iso(TODAY)); a.snoozeUntil = '';
          if (c.stage === 'oa') { a.nextText = 'Complete the assessment'; a.nextDate = c.due || ''; }
          mailed.set(a.id, c.auto ? 'from the email you opened' : 'from the email you confirmed'); marked.push(a);
        }
        skipped.push(c.id); continue;
      }
      if (S.apps.some((a) => a.id === c.id)) continue;            // already added: the ack below confirms it once saved
      const twin = findDup(c.company, c.role, c.url);
      if (twin) {
        if (c.status === 'applied' && twin.status === 'saved') { if (!added.length && !marked.length) checkpoint(); setStatus(twin, 'applied', (c.at || '').slice(0, 10) || iso(TODAY)); marked.push(twin); }
        skipped.push(c.id); continue;
      }
      if (!added.length) checkpoint();
      const d = (c.at || '').slice(0, 10) || iso(TODAY);
      const a = blankApp({ id: c.id, company: c.company, role: c.role, track: c.track || inferTrack(c.role), trackAuto: !c.track || c.track === inferTrack(c.role), location: c.location, url: safeUrl(c.url), posted: c.posted, deadline: c.deadline,
        sponsor: c.sponsor || 'unknown', source: c.source || '', pay: String(c.pay || '').slice(0, 80), notes: [c.source ? `Added from ${c.source} with the Chrome extension.` : 'Added with the Chrome extension.', c.pay ? `Pay: ${c.pay}.` : '', c.workMode ? `Work mode: ${c.workMode}.` : '', c.notes].filter(Boolean).join(' '),
        history: [{ s: 'saved', d }] });
      if (c.status === 'applied') setStatus(a, 'applied');
      if (c.facts) applyFacts(a, c.facts);
      S.apps.push(a); added.push(a);
    }
    if (added.length || marked.length) {
      UI.scoredRev++; save(); render();
      const all = added.length + marked.length;
      toast(all > 1 ? `${all} applications updated from Chrome` : marked.length ? (undone.has(marked[0].id) ? `${marked[0].company}: back to ${(STAGES.find(([k]) => k === marked[0].status) || ['', ''])[1]}` : mailed.has(marked[0].id) ? `${marked[0].company}: ${(STAGES.find(([k]) => k === marked[0].status) || ['', ''])[1]} · ${mailed.get(marked[0].id)}` : `${marked[0].company} moved to Applied · you submitted it in Chrome`) : `${added[0].company} added from Chrome · ${added[0].status === 'applied' ? 'Applied' : 'Saved'}`, true);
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
const redoStack = []; // ⌘⇧Z: steps taken back by ⌘Z; any new change clears it
const snapshot = (withSettings) => JSON.stringify({ apps: S.apps, manualListings: S.manualListings, dismissed: S.dismissed, dismissLog: S.dismissLog, people: S.people || [], settings: withSettings ? S.settings : null });
function restore(j) { const d = JSON.parse(j); S.apps = d.apps; S.people = d.people || []; S.manualListings = d.manualListings || []; S.dismissed = d.dismissed || []; S.dismissLog = d.dismissLog || []; if (d.settings) S.settings = d.settings; return d; }
function checkpoint(withSettings) { undoStack.push(snapshot(withSettings)); if (undoStack.length > 30) undoStack.shift(); redoStack.length = 0; }
function undo() {
  const j = undoStack.pop(); if (!j) return toast('Nothing to undo');
  redoStack.push(snapshot(!!JSON.parse(j).settings)); restore(j);
  UI.scoredRev++; save(true); render(); toast(undoStack.length ? `Undone · ${plural(undoStack.length, 'more step')} available` : 'Undone');
}
function redo() {
  const j = redoStack.pop(); if (!j) return toast('Nothing to redo');
  undoStack.push(snapshot(!!JSON.parse(j).settings)); restore(j);
  UI.scoredRev++; save(true); render(); toast('Redone');
}

/* ---------- logic ---------- */
function syncApplied(a) { const h = a.history.find((x) => x.s === 'applied'); if (h) a.applied = h.d; else if (a.status === 'saved') a.applied = ''; }
function setStatus(a, s, d) {
  if (a.status === s) return;
  if (CLOSED.includes(a.status) && !CLOSED.includes(s)) a.keepOpen = true; // reopened by you: the daily check will not close it again
  a.status = s; a.history.push({ s, d: d || iso(TODAY) }); syncApplied(a);
  if (s === 'applied' && HOOKS.onApplied) HOOKS.onApplied(a); // freeze the resume and letter you sent
}
function moveToStage(a, s) {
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
/* A duplicate is the same requisition number or the same link, or the same company and title (season and year included)
   when one side has no link. Two different links with the same title are different requisitions, not duplicates. */
function findDup(company, role, url, exceptId) {
  const k = norm(company) + '|' + normStrict(role), u = urlKey(url);
  return S.apps.find((a) => {
    if (a.id === exceptId) return false;
    const au = urlKey(a.url);
    if (u && au) return u === au || C.sameJob(url, a.url) === true;
    return (norm(a.company) + '|' + normStrict(a.role)) === k;
  });
}
const inferTrack = (role) => { const t = C.inferTrack(role); return TRACKS.includes(t) ? t : ''; };
/* Every listing scored under the current settings (cached until data or settings change). */
const UI = { justSaved: new Set(), anOk: new Set(), anNow: new Set(), anStop: false, expanded: new Set(), limits: {}, attnAll: false, tableLimit: 25, scoredRev: 0, cache: null, select: false, selected: new Set(), closedNotice: null, baseline: null, peek: null, lastPick: null, anFailed: new Set(), anWhy: {}, anIds: null, anProg: null };
/* The weekly goal, as one number or a range ("25–30"). The low end is the goal; the top end is only shown. */
const goalTop = () => { const w = +S.settings.weeklyGoal || 0, m = +S.settings.weeklyMax || 0; return m > w ? m : w; };
const goalText = () => { const w = +S.settings.weeklyGoal || 10, m = goalTop(); return m > w ? `${w}–${m}` : String(w); };
/* The skills the listing priority reads: your Profile's, the same ones the per-job fit uses. The skills ticked at setup
   stand in until the Profile has some. */
function profileSkills() { return HOOKS.profileSkills ? HOOKS.profileSkills() : null; }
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
  checkEstimates(st);
  for (const a of S.apps) { const f = freeFacts(a); if (!f) continue; const t = calibrated(estimateOf(factsListing(a, f), st).total); if (t !== a.score || a.std !== 1) { a.score = t; a.std = 1; } }
  const dis = new Set(S.dismissed), today = iso(TODAY), load = C.companyLoad(S.apps);
  /* Not shown at all: listings that name degree levels other than the one you are pursuing (Bachelor's only, PhD only). */
  UI.degreeHidden = 0; UI.degreeHiddenList = [];
  const allow = new Set(S.settings.degreeAllow || []);
  const list = [...S.manualListings, ...F.listings].filter((l) => !dis.has(listingKey(l)) && (urlKey(l.url) || !dis.has('k:' + norm(l.company) + '|' + norm(l.role))))
    .filter((l) => { const x = C.degreeExcluded(l, deg) && !allow.has(listingKey(l)); if (x) { UI.degreeHidden++; UI.degreeHiddenList.push(l); } return !x; }).map((l0) => {
    /* You sent its description from Chrome (or pasted it): the estimate reads that text, as if the site could be read. */
    const kr = l0.textRead === false && (KIT[listingKey(l0)] || {}).read, l = withLegal(kr ? Object.assign({}, l0, kr) : l0), sc = estimateOf(l, st), dup = findDup(l.company, l.role, l.url), co = load(l.company) - (dup && !CLOSED.includes(dup.status) ? 1 : 0);
    /* Many employers consider only a few applications per candidate at a time: flag it, never hide it. */
    if (co >= 1) sc.flags = [...sc.flags, `${co} open at ${l.company}`];
    const out = Object.assign({}, l, sc, { t: sc.track, sponsor: sc.sponsor, dup, coApps: co, total: calibrated(sc.total), est: calibrated(sc.total), kind: 'est' });
    /* Analyzed: the measured match replaces the estimate everywhere: ring, parts, skills, groups and order. */
    const v = HOOKS.verdictOf ? HOOKS.verdictOf(out) : null;
    if (v && v.total !== null) Object.assign(out, { total: v.total, kind: 'fit', verdict: v.verdict, parts: v.parts, fit: v, matched: [...v.skills.reqHit, ...v.skills.optHit], missing: [...v.skills.reqMiss, ...v.skills.optMiss] });
    return out;
  });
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
  /* Jobs that need a work permit you do not have have their own view in New listings; they stay out of the queue and the
     "top 15%". With nothing else in the feed (you search in one country abroad), they are the list. */
  for (const l of list) l.away = !!outsideUS(l) && l.permit !== false;
  UI.awayN = list.some((l) => !l.away) ? list.filter((l) => l.away && !l.dup).length : 0;
  UI.cut = C.cutoffs(list.filter((l) => l.kind === 'est' && !(l.away && UI.awayN) && !l.dup && !l.hardBlock).map((l) => l.total), S.settings);
  UI.cache = { key, list };
  return list;
}
/* Jobs abroad: UI.awayN counts them; New listings › Abroad shows them (ui.place). The Dashboard's queue never does. */
const awayHidden = (l) => l.away && !!UI.awayN;
const abroadView = () => S.ui.place === 'abroad' && !!UI.awayN;
const visibleListings = () => scored().filter((l) => !(S.settings.hideNoSponsor && l.sponsor === 'no') && !awayHidden(l));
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
/* Once a day (off by default: the Dashboard asks first; Settings › Goals): close those as “Missed deadline”, with Undo. Nothing is deleted:
   they stay in Closed and in your statistics, and reopen from their ⋯ menu. A future deadline keeps a job open. */
function autoTidy() {
  if (S.settings.autoCloseOld !== true || !maxPostAge()) return;
  const today = iso(TODAY); if (S.settings.tidyRan === today) return;
  const L = staleSaved(); S.settings.tidyRan = today;
  if (!L.length) { save(); return; }
  checkpoint(true);
  for (const { a, n } of L) { setStatus(a, 'missed'); a.notes = ((a.notes || '').trim() + `\nClosed automatically on ${today}: saved but not sent, posted ${n} days ago.`).trim(); }
  /* Closed without a click, so it is also written on the Dashboard until you dismiss it, not only in a message that fades. */
  UI.tidied = L.map((x) => x.a.company);
  save(); render();
  toast(`Closed ${plural(L.length, 'saved job')} posted over ${maxPostAge()} days ago`, true);
}
/* Listing priority label (Apply now / Tailor first / Low priority). An analyzed posting that fails an eligibility check
   (studio.js computes it from your Profile) is "Not eligible", whatever its priority score. */
const eligOf = (x) => (HOOKS.verdictOf ? HOOKS.verdictOf(x) : null);
/* Fit (analyzed) is judged on its absolute bands; listing priority relative to today's listings (top / bottom share). */
const action = (l) => {
  const v = eligOf(l); if (v && v.verdict === 'blocked') return ['blocked', 'Not eligible'];
  if (l.kind === 'fit') return l.total >= (+S.settings.topScore || 75) && l.verdict === 'ok' ? ['now', 'Apply now'] : l.total < (+S.settings.minScore || 55) ? ['low', 'Weaker match'] : ['tailor', 'Tailor first'];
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
/* Jobs sent, each counted once: two records of one requisition are one application. */
const sentJobs = (test) => {
  const by = new Map();
  for (const a of S.apps) if (a.history.some((h) => h.s === 'applied' && test(h.d))) { const k = C.jobRef(a.url) || a.id, had = by.get(k); if (!had || (CLOSED.includes(had.status) && !CLOSED.includes(a.status))) by.set(k, a); }
  return [...by.values()];
};
const countSent = (test) => sentJobs(test).length;
const appliedOn = (d) => countSent((x) => x === d);
function weekStart() { const s = new Date(TODAY); s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); return s; }
function appliedThisWeek() { const from = iso(weekStart()); return countSent((d) => d >= from && d <= iso(TODAY)); }
/* Two records of the same requisition, as [keep, drop] pairs. The open one is kept, then the one that came from a listing. */
function doubles() {
  const by = new Map(); for (const a of S.apps) { const r = C.jobRef(a.url); if (r) by.set(r, (by.get(r) || []).concat(a)); }
  const rank = (a) => (CLOSED.includes(a.status) ? 0 : 4) + (a.listingId ? 2 : 0) + (a.resume ? 1 : 0);
  return [...by.values()].filter((g) => g.length > 1).flatMap((g) => { const [keep, ...rest] = g.slice().sort((x, y) => rank(y) - rank(x)); return rest.map((drop) => [keep, drop]); });
}
/* Keeps one record: what only the other one knows (the day it was sent, contacts, rounds, notes, a date) moves over first. */
function mergeDouble(keep, drop) {
  const sent = drop.history.find((h) => h.s === 'applied');
  if (sent && !keep.history.some((h) => h.s === 'applied')) { if (keep.status === 'saved') setStatus(keep, 'applied', sent.d); else { keep.history.push({ s: 'applied', d: sent.d }); keep.history.sort((x, y) => x.d.localeCompare(y.d)); syncApplied(keep); } }
  for (const k of ['contacts', 'rounds', 'answers']) if ((drop[k] || []).length && !(keep[k] || []).length) keep[k] = drop[k];
  for (const k of ['deadline', 'location', 'pay', 'posted', 'nextText', 'nextDate']) if (!keep[k] && drop[k]) keep[k] = drop[k];
  if (drop.submitSeen && !keep.submitSeen) keep.submitSeen = drop.submitSeen;
  S.apps = S.apps.filter((a) => a !== drop);
}
/* Saved applications: you chose to apply. They lead today's queue (the saved workflow). */
const savedOn = (a) => { const h = a.history.find((x) => x.s === 'saved'); return h ? h.d : (a.history[0] || {}).d || iso(TODAY); };
const savedDays = (a) => Math.max(0, -daysFrom(savedOn(a)));
const savedApps = () => S.apps.filter((a) => a.status === 'saved');
/* Anything with a deadline within 7 days goes first. */
function soonDl(x) { const n = daysFrom(x.deadline); return n !== null && n >= 0 && n <= 7 ? 0 : 1; }
/* Saved applications not applied to yet, most urgent first: deadline, then score, then the longest waiting. */
/* A saved job past your age limit is a decision (send it this week or close it), not a pick: it waits under To tidy up, so
   the queue never recommends what the tidy-up is about to close. */
function savedQueue() {
  const n = new Map(), shown = (a) => { if (!n.has(a.id)) { const s = appScore(a); n.set(a.id, s ? s.n : -1); } return n.get(a.id); }; // the number in the ring: measured, else the estimate
  const old = new Set(staleSaved().map((x) => x.a.id));
  return savedApps().filter((a) => !old.has(a.id) && !(a.deadline && daysFrom(a.deadline) < 0) && !snoozed(a))
    .sort((x, y) => soonDl(x) - soonDl(y) || (x.deadline && soonDl(x) === 0 ? x.deadline.localeCompare(y.deadline) : 0) || shown(y) - shown(x) || savedOn(x).localeCompare(savedOn(y)));
}
const byPriority = (a, b) => b.total - a.total || (b.kind === 'fit') - (a.kind === 'fit') || (b.posted || '').localeCompare(a.posted || ''); // one scale, one order; a tie goes to the measured one, then the newer one
/* Deadline order: an open deadline first, the nearest first; no deadline (or one past) after, in priority order. */
const dlKey = (l) => { const n = daysFrom(l.deadline); return n !== null && n >= 0 ? n : Infinity; };
const dlCmp = (a, b) => { const x = dlKey(a), y = dlKey(b); return x === y ? 0 : x - y; };
function listingPicks() { return visibleListings().filter((l) => !l.dup && action(l)[0] === 'now' && (!stayOnly() || staysOk(l))).sort((a, b) => soonDl(a) - soonDl(b) || byPriority(a, b)); }
/* An employer that lists the same internship for three cities is one line in the queue, with the others counted. */
function onePerEmployer(L) {
  const at = new Map();
  for (const l of L) { const k = companyKey(l.company) || l.id, x = at.get(k); if (x) x.alsoAt = (x.alsoAt || 0) + 1; else { l.alsoAt = 0; at.set(k, l); } }
  return [...at.values()];
}
/* Today's queue: saved applications before new picks; anything due within 7 days first of all. */
/* A saved job whose site did not answer at the last check. The job may well be open, so it is never closed for this. */
const siteDown = (a) => (a && a.status === 'saved' && (F.linkDown || {})[a.id]) || null;
function queueList() {
  const lim = Math.max(5, (+S.settings.dailyGoal || 3) + 2);
  const sv = savedQueue().map((a) => ({ kind: 'app', id: a.id, a, soon: soonDl(a) })), at = new Set(sv.map((x) => companyKey(x.a.company))), // a saved job at an employer comes before its other openings
    ls = onePerEmployer(listingPicks()).filter((l) => !at.has(companyKey(l.company))).map((l) => ({ kind: 'listing', id: l.id, l, soon: soonDl(l) }));
  /* Ready to send, but its site is down: nothing to do there now, so it steps back one place and says why. */
  const stuck = (x) => siteDown(x.a) && !!(kitOf(x.a) || {}).resume, up = sv.filter((x) => !stuck(x)), wait = sv.filter(stuck);
  const Q = [...up.filter((x) => !x.soon), ...ls.filter((x) => !x.soon), ...up.filter((x) => x.soon), ...ls.filter((x) => x.soon)].sort((x, y) => x.soon - y.soon);
  return [...Q.slice(0, 1), ...wait, ...Q.slice(1)].slice(0, lim);
}
const qMoreSaved = (Q) => Math.max(0, savedQueue().length - Q.filter((x) => x.kind === 'app').length);
/* Applications › List stage filter. */
/* One vocabulary on every page: Open = To apply + In progress (the sidebar badge); Sent = ever submitted, closed ones included (Results, Insights). */
const STAGE_F = { open: ['Open', (a) => !CLOSED.includes(a.status), 'To apply + In progress'], todo: ['To apply', (a) => a.status === 'saved', 'Saved, not sent yet'], active: ['In progress', (a) => ['applied', 'oa', 'interview', 'offer'].includes(a.status), 'Applied, Assessment, Interview or Offer'], closed: ['Closed', (a) => CLOSED.includes(a.status), 'Rejected, withdrawn, no response or posting closed'], all: ['All', () => true, 'Every application'] };
const filtersOn = () => !!(S.ui.q || S.ui.track || S.ui.sponsor);
const upcomingRounds = (a) => (a.rounds || []).filter((r) => parse(r.date) && daysFrom(r.date) >= 0).sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));

/* ---------- small renderers ---------- */
/* Less-used options behind one line. Open or closed is remembered while the page re-renders (a changed setting redraws it). */
UI.open = {};
const more = (key, title, sub, body) => `<details class="fold" data-keep="${key}"${UI.open[key] ? ' open' : ''}><summary><span>${title}</span>${sub ? ` <span class="hint">${sub}</span>` : ''}</summary><div class="fold-b">${body}</div></details>`;
document.addEventListener('toggle', (e) => { const k = e.target.dataset && e.target.dataset.keep; if (k && e.target.isConnected) UI.open[k] = e.target.open; }, true);
const stChip = (s) => `<span class="chip st s-${s}">${LABEL[s]}</span>`;
const SP_CHIP = { yes: 'Sponsors visas', no: 'No sponsorship', unknown: 'Sponsorship not stated' };
const spChip = (s) => `<span class="chip v-${s}">${SP_CHIP[s] || SP_CHIP.unknown}</span>`;
const opts = (list, val) => list.map(([v, l]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`).join('');
const link = (u, txt, cls = 'btn sm ghost') => { u = safeUrl(u); return u ? `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${txt}</a>` : ''; };
/* Changes apply at once (said once, in the page subtitle); only the exceptions are labelled, quietly. */
const eff = (now) => now ? '' : '<span class="eff later" title="Takes effect from the next listings refresh">applies at the next refresh</span>';
/* A ring means a measured score (DESIGN.md §27): the arc's length is the score, rounded caps from 12 o'clock; a strong score
   (your Top score and up) is blue with a soft blue disc behind the figures. An estimate from the listing alone never wears a ring: it is "~62". */
const ringSvg = (n) => { const v = Math.max(0, Math.min(100, Math.round(+n || 0))); return `<svg class="rg" viewBox="0 0 36 36" aria-hidden="true"><circle class="rg-t" cx="18" cy="18" r="15.5"/>${v ? `<circle class="rg-a" cx="18" cy="18" r="15.5" pathLength="100" stroke-dasharray="${v} 100"/>` : ''}</svg>`; };
const ringH = (n, cls, what) => { const b = band(n), w = what || 'Score'; return `<span class="ring ${cls || ''} ${b}" role="img" aria-label="${w} ${n} of 100, ${BAND_WORD[b]}" title="${w} ${n} of 100 · ${BAND_WORD[b]}">${ringSvg(n)}<span aria-hidden="true">${n}</span></span>`; };
/* While a batch is analyzed the ring itself is the progress: it waits (dashes still), it is being read (dashes turn), it is
   read (a check). Nothing else in the row moves, and the measured rings draw themselves in when the batch is done. */
const anState = (id) => !id || !UI.anIds || !UI.anIds.has(id) ? '' : UI.anOk.has(id) ? 'ok' : UI.anNow.has(id) ? 'now' : 'wait';
const AN_WORD = { ok: 'read', now: 'being analyzed', wait: 'waiting to be analyzed' };
const AN_CHECK = '<svg class="est-ok" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.8 8.4l2.8 2.8 5.6-6"/></svg>';
const ring = (n, kind, id) => kind === 'fit'
  ? ringH(n, 'sm fit', 'Match').replace(/title="Match (\d+) of 100 · (\w+)"/, 'title="Match $1 of 100 · $2: your Profile against Claude’s reading of the posting"')
  : `<span class="est${anState(id) ? ' an-' + anState(id) : ''}"${id ? ` data-an="${esc(id)}"` : ''} role="img" aria-label="Estimated match ${n} of 100, ${AN_WORD[anState(id)] || 'not analyzed yet'}" title="Estimated match ${n} of 100${UI.calib ? `, ${estRange(n)}` : ''} · Analyze to measure it"><svg class="est-r" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.25" pathLength="96"/></svg><span aria-hidden="true">${n}</span>${AN_CHECK}</span>`;
/* A posting nobody has read has no match to show, not even a guess: a page with a line through it, and no number. */
const RING_NO = '<span class="est-no" role="img" aria-label="No match: the posting has not been read" title="Not read: its site shows the posting only in a browser"><svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.2V3a1 1 0 0 1 1-1h4.5l3 3v5.7M12 13.8a1 1 0 0 1-.6.2H5a1 1 0 0 1-1-1V8M2.2 2.4l11.6 11.4"/></svg></span>';
const lring = (l, id) => (unreadable(l) ? RING_NO : ring(l.total, l.kind, id));
/* The match an application shows: measured once analyzed, else today's estimate. A number worked out by the old listing
   formula (before 1.12, no saved text to read again) is not shown: it was on another scale. */
const appScore = (a) => { const v = eligOf(a); return v && v.total !== null ? { n: v.total, kind: 'fit' } : typeof a.score === 'number' && (a.std === 1 || a.sample) ? { n: a.score, kind: 'est' } : null; };
/* The parts of a match, in points: measured or estimated, the same picture everywhere. Points are whole and add up; the
   largest loss comes first. note(p): the words beside a bar. */
function wholePoints(ps, maxes) { // maxes: no row may show more points than it can earn ("14/13")
  const fl = ps.map((v, i) => Math.min(Math.floor(v + 1e-9), maxes ? maxes[i] : Infinity)); let left = Math.round(ps.reduce((t, v) => t + v, 0)) - fl.reduce((t, v) => t + v, 0);
  ps.map((v, i) => [v - fl[i], i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => { if (left > 0 && (!maxes || fl[i] < maxes[i])) { fl[i]++; left--; } });
  return fl;
}
const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function matchBars(f, note) {
  const on = f.parts.filter((p) => p.known && p.max > 0), off = f.parts.filter((p) => !p.known);
  const maxes = wholePoints(on.map((p) => p.max)), pts = wholePoints(on.map((p) => p.pts), maxes);
  const rows = on.map((p, i) => ({ p, n: pts[i], m: maxes[i] })).sort((x, y) => (y.p.max - y.p.pts) - (x.p.max - x.p.pts));
  const html = `<div class="fps wt">${rows.map(({ p, n, m }) => `<div class="fp"><span class="fp-l">${esc(p.label)}</span><span class="fbar" role="img" aria-label="${n} of ${m} points"><span style="width:${Math.round(p.v * 100)}%"></span></span><span class="num fp-n"><b>${n}</b>/${m}</span><span class="fp-note">${esc(cap1((note || ((x) => x.note))(p) || ''))}</span></div>`).join('')}</div>
    ${off.length ? `<p class="sub fp-off">Not counted: ${off.map((p) => `${esc(p.label.toLowerCase())} (${esc(String(p.note || 'not stated').split(' · ')[0].replace(/^No minimum experience stated$/, 'no minimum stated').replace(/^Not stated$/, 'not stated'))})`).join(', ')}.</p>` : ''}`;
  return { html, sum: pts.reduce((t, x) => t + x, 0) };
}
/* The points of an estimate add up to a little more or less than the number shown, by the shift from checkEstimates(). */
const shiftNote = (sum, n) => (sum === n || !UI.calib || !UI.calib.off ? '' : `<p class="sub">${sum} points, ${n < sum ? 'less' : 'plus'} ${Math.abs(n - sum)} because estimates come out ${n < sum ? 'high' : 'low'} on the jobs you analyzed.</p>`);
/* Why a total is lower than its points. */
const capWhy = (f) => f.verdict === 'blocked' ? 'a requirement rules you out' : f.skillGap ? 'most required skills are missing' : 'the visa or export question is open';

/* ---------- views ---------- */
const VIEWS = {
  dashboard: ['Dashboard', () => TODAY.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })],
  board: ['Applications', () => 'Drag a card to change its stage'],
  table: ['Applications', () => 'Everything you saved or sent'],
  insights: ['Insights', () => 'What is working so far'],
  inbox: ['New listings', () => ({ newest: 'Newest first', deadline: 'Closing soonest first' })[S.ui.lsort] || 'Best matches first'],
  contacts: ['Contacts', () => 'People who can help you get in'],
  settings: ['Settings', () => 'Changes save right away. Undo with ' + (IS_MAC ? '⌘Z' : 'Ctrl+Z') + '.'],
};
const R = {};
/* Extension points for studio.js (Profile, Job details, Resume studio). */
const HOOKS = { afterRender: [], settings: null, profile: null, jobNav: null, verdictOf: null, onApplied: null, dataCheck: null, dataCheckCount: null, profileSkills: null, saveSkills: null, degreePursuing: null, workCountries: null, todo: null, aiReady: null, analyzeListings: null, prepare: null };

/* Per-job progress from the server (analysis, resume, cover letter), so rows show how far each application is. */
let KIT = {}, KIT_REV = 0;
async function loadKit() { if (Store.mode !== 'file') return; try { const r = await fetch('api/studio/index', { cache: 'no-store' }); if (r.ok) { const k = await r.json(); if (JSON.stringify(k) !== JSON.stringify(KIT)) { KIT = k; KIT_REV++; } } } catch (_) { /* offline: rows just show no progress */ } }
const kitOf = (x) => KIT[listingKey({ url: x.url, company: x.company, role: x.role })] || null;
/* People you know at an employer: on this application, on another one there, or on the Contacts page. */
function peopleAt(company) {
  const k = companyKey(company); if (!k) return [];
  const out = [];
  for (const a of S.apps) if (companyKey(a.company) === k) for (const c of a.contacts || []) if (c.name || c.email || c.link) out.push({ c, a });
  for (const c of S.people || []) if (companyKey(c.company) === k && (c.name || c.email || c.link)) out.push({ c, a: null });
  return out;
}
/* A saved job with nobody on your list there, unless you chose to go without. */
const needsPerson = (a) => !!a && !a.contactSkip && !peopleAt(a.company).length;
/* You wrote to someone about it, or someone referred you: what Insights compares. */
const reachedOut = (a) => !!a.referral || (a.contacts || []).some((c) => c.referred || c.contacted);
/* The next step for an application you saved, and where it lives on the job page. */
function nextStep(x) {
  const k = kitOf(x);
  if (!k || !k.analyzed) return ['Analyze', 'overview', 'Analyze the posting, then build the resume'];
  if (!k.resume) return ['Write resume', 'resume', 'Build the resume for this job'];
  if (needsPerson(x)) return ['Find a contact', 'apply', 'Resume ready. Write to one person at the company, then apply'];
  return ['Apply', 'apply', 'Resume ready: download it and apply'];
}
const savedBadge = (a) => appScore(a) ? ring(appScore(a).n, appScore(a).kind, a.id) : `<span class="qbadge" title="Saved by you" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 2.5h8v11l-4-3-4 3z"/></svg></span>`;
const savedAgo = (a) => { const d = savedDays(a); return d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };
const dlTag = (d) => { const n = daysFrom(d); return n === null ? '' : `<span class="dl ${n <= 0 ? 'hot' : n <= 7 ? 'soon' : ''}" title="Application deadline">${n < 0 ? 'Deadline passed' : 'Deadline ' + fmt(d)}${n >= 0 && n <= 7 ? ' · ' + dueText(n).toLowerCase() : ''}</span>`; };
const appliedBtn = (a, cls = 'btn sm tint') => `<button class="${cls}" type="button" data-applied-app="${a.id}" title="Mark as applied today">Applied ✓</button>`;
