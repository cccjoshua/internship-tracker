import { extractJob } from './extract.js';
import { scanAuthQuestions, fillAuthAnswers } from './formfill.js';

const $ = (s) => document.querySelector(s);
const FROM = { 'page data': 'from page data', page: 'from page', title: 'from title', heading: 'from heading', 'site name': 'from site name', address: 'from address',
  'posting text': 'from posting text', 'job card': 'from the job card', 'claude': 'read by Claude', 'page label': 'from page', 'weak heading': 'best guess', 'embedded board': 'from the embedded board', 'page address': 'from address', 'listing expiry': 'listing expiry · check it', 'largest text block': 'best guess', 'your selection': 'your selection' };
const S = { base: 'http://127.0.0.1:8765', job: null, online: false, claude: false, match: null, url: '', trackTouched: false, edited: new Set(), autoRead: true };

const store = {
  get: (k, d) => new Promise((r) => { try { chrome.storage.sync.get({ [k]: d }, (v) => r(v[k])); } catch (_) { r(d); } }),
  set: (k, v) => { try { chrome.storage.sync.set({ [k]: v }); } catch (_) { /* ignore */ } },
};
async function api(path, body) {
  const r = await fetch(S.base + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-IAT-Client': 'extension' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  let j = null; try { j = await r.json(); } catch (_) { /* not JSON */ }
  if (!r.ok && r.status !== 409) throw new Error((j && j.error) || `Tracker answered ${r.status}`);
  return Object.assign({ status: r.status }, j);
}
function setConn(state, text) { const c = $('#conn'); c.className = 'conn ' + state; c.querySelector('span').textContent = text; }
function showErr(t) { const e = $('#err'); e.textContent = t || ''; e.hidden = !t; }
const val = (id) => $('#' + id).value.trim();
const fmt = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };

function fill(job) {
  for (const k of ['company', 'role', 'location', 'posted', 'deadline', 'pay', 'description', 'jobId']) $('#' + k).value = job[k] || '';
  $('#url').value = S.url || job.url || '';
  signals(job);
  if (['Remote', 'Hybrid', 'On-site'].includes(job.workMode)) $('#workMode').value = job.workMode;
  job.from = job.from || {};
  relabel();
  $('#descBox').open = !job.description; // nothing found: show the box so it can be pasted
  descSummary();
}
/* Chips for what decides "apply or skip" before saving. Mirrors the tracker: CPT/OPT counts as U.S. work authorization. */
function signals(job) {
  const g = (job && job.signals) || {}, box = $('#signals'), chips = [];
  if (g.auth) chips.push(g.auth[1] === 'Not stated' ? ['', 'Work authorization not stated'] : [g.auth[0], g.auth[1]]);
  if (g.term) chips.push(['', g.term]);
  if (g.degree) chips.push(['', g.degree]);
  if (g.notIntern) chips.push(['warn', 'Looks full-time, not an internship']);
  box.innerHTML = chips.map(([c, t]) => `<span class="sig ${c}">${esc(t)}</span>`).join('');
  box.hidden = !chips.length;
}
function descSummary() {
  const n = val('description').length;
  $('#descSum').textContent = n ? `Job description · ${n.toLocaleString('en-US')} characters${S.job && S.job.from.description ? ' · ' + (FROM[S.job.from.description] || S.job.from.description) : ''}` : 'Job description · not found (paste or select it on the page)';
  const an = $('#analyze'), was = an.disabled; an.disabled = !S.claude || n < 200;
  if (was && !an.disabled && !S.anTouched) an.checked = S.anPref; // enabled once a description is there: use your last choice
  $('#anHint').textContent = !S.claude ? '(add your Claude API key in the tracker’s Settings first)' : n < 200 ? '(needs the job description)' : '(≈ $0.001, about 10 seconds)';
}

async function checkDup() {
  if (!S.online) return;
  const company = val('company'), role = val('role');
  if (!company && !S.url) return;
  try {
    const r = await api('/api/clip/check', { url: S.url, company, role });
    S.match = r.match;
    if (r.track && !S.trackTouched) $('#track').value = r.track;
    const box = $('#dup');
    if (r.match) {
      const m = r.match, st = m.pending ? 'waiting for the tracker page to add it' : m.status === 'applied' ? `Applied${m.applied ? ' ' + fmt(m.applied) : ''}` : m.status ? m.status[0].toUpperCase() + m.status.slice(1) : 'Saved';
      box.innerHTML = `<b>Already in your tracker</b><span>${esc(m.company)} · ${esc(m.role)} — ${esc(st)}</span><a href="${esc(S.base)}/#job/${encodeURIComponent(m.id)}" target="_blank">Open it in the tracker →</a>`;
      box.hidden = false; $('#save').disabled = true; $('#save').textContent = 'Already saved';
    } else { box.hidden = true; $('#save').disabled = false; $('#save').textContent = 'Save to tracker'; }
  } catch (_) { /* ignore: saving reports problems */ }
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function connect() {
  try {
    const r = await api('/api/clip/ping');
    S.online = !!r.ok; S.claude = !!r.claude;
    setConn('on', 'Connected'); $('#offline').hidden = true;
  } catch (_) {
    S.online = false; setConn('off', 'Not running'); $('#offline').hidden = false;
  }
  $('#save').disabled = !S.online;
  descSummary();
}

async function readPage() {
  /* Opened from the right-click menu with what the job card showed: fill that in instead of reading a tab. */
  let pre = null;
  try { pre = (await chrome.storage.session.get('prefill')).prefill || null; if (pre) await chrome.storage.session.remove('prefill'); } catch (_) { /* no session storage */ }
  if (pre && Date.now() - (pre.at || 0) < 10 * 60e3) {
    const from = {}; for (const k of ['company', 'role', 'location', 'posted']) if (pre[k]) from[k] = 'job card';
    S.job = Object.assign({ signals: {} }, pre, { from, pageText: pre.cardText || '' }); S.url = pre.url || ''; S.fromLink = true;
    fill(S.job);
    $('#pageNote').textContent = `From a job link${pre.from ? ' on ' + pre.from : ''}. The tracker reads the full posting from the link after you save.`;
    $('#pageNote').hidden = false; return;
  }
  let tab = null;
  try {
    const pick = +new URLSearchParams(location.search).get('tab'); // opened as a page (tests, or "pop out"): read that tab
    [tab] = pick ? [await chrome.tabs.get(pick)] : await chrome.tabs.query({ active: true, currentWindow: true });
  } catch (_) { /* no tabs API */ }
  S.tab = tab;
  if (!tab || !/^https?:/.test(tab.url || '')) {
    const u = (tab && tab.url) || '';
    const why = /^chrome(-extension)?:|^edge:|^about:/.test(u) ? (/\.pdf/i.test(u) ? 'This is a PDF in Chrome’s viewer, which extensions cannot read.' : 'Chrome does not let extensions read its own pages (new tab, settings, other extensions).')
      : /^file:/.test(u) ? 'Files on your Mac cannot be read unless “Allow access to file URLs” is on for this extension.' : 'This page cannot be read.';
    $('#pageNote').textContent = `${why} Paste the posting’s link below and the tracker reads it when Claude analyzes the job, or fill in the fields yourself.`; $('#pageNote').hidden = false;
    S.job = { from: {} }; fill(S.job); return;
  }
  if (/chromewebstore\.google\.com|chrome\.google\.com\/webstore/.test(tab.url)) { $('#pageNote').textContent = 'Chrome does not let extensions read the Web Store. Open a job posting.'; $('#pageNote').hidden = false; S.job = { from: {} }; fill(S.job); return; }
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJob });
    S.job = res.result || { from: {} };
  } catch (e) {
    S.job = { url: tab.url, role: tab.title || '', from: { role: 'title' } };
    $('#pageNote').textContent = 'Could not read this page (the browser blocks it). Check the fields below.'; $('#pageNote').hidden = false;
  }
  S.url = S.job.url || tab.url;
  fill(S.job);
  showEmbed();
  if (!S.job.company || !S.job.role) { $('#pageNote').textContent = `Some details were not found on this ${S.job.source || 'page'}. Fill in the highlighted fields.`; $('#pageNote').hidden = false; }
}

/* ---------- work-authorization questions on an application form ----------
   The page is scanned for the questions (formfill.js, with the shared rules in authq.js); answers come from your
   Profile through the tracker. Questions whose wording varies (IATAuthQ.CONFIRM) are offered, not filled with the rest;
   custom dropdowns get a Copy button. Nothing is ever submitted. */
const AQ = { found: [], answers: null, tab: null };
async function scanForm(tab) {
  if (!tab || !/^https?:/.test(tab.url || '')) return;
  let res = [];
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['authq.js'] });
    res = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: scanAuthQuestions });
  } catch (_) {
    try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['authq.js'] }); res = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scanAuthQuestions }); } catch (__) { return; }
  }
  AQ.tab = tab;
  AQ.found = res.flatMap((r) => ((r.result && r.result.questions) || []).map((q) => Object.assign({ frameId: r.frameId }, q)));
  if (!AQ.found.length) return;
  if (S.online) { try { const r = await api('/api/clip/answers'); AQ.answers = self.IATAuthQ.answers(r.prefs || {}, r.workAuth || {}); } catch (_) { AQ.answers = null; } }
  renderAq();
}
function renderAq(results) {
  const box = $('#aq'), list = $('#aqList'), Q = self.IATAuthQ, done = new Map((results || []).map((r) => [r.frameId + ':' + r.id, r]));
  box.hidden = false;
  $('#aqN').textContent = `${AQ.found.length} on this page`;
  if (!AQ.answers) {
    list.innerHTML = AQ.found.map((q) => `<li><span class="aq-q">${esc(q.question)}</span></li>`).join('');
    $('#aqNote').textContent = S.online ? 'Your answers could not be loaded from the tracker.' : 'Start the tracker to fill these from your Profile.';
    $('#aqFill').disabled = true; return;
  }
  list.innerHTML = AQ.found.map((q, i) => {
    const a = AQ.answers[q.kind] || {}, shown = a.value || '', confirm = Q.CONFIRM.includes(q.kind), r = done.get(q.frameId + ':' + q.id);
    const state = r ? (r.ok ? `<span class="aq-ok">Filled${r.chose && r.chose !== 'typed' ? ': ' + esc(r.chose) : ''}</span>` : `<span class="aq-no">${esc(r.why)}</span>`) : '';
    const ctl = !shown ? '' : q.type === 'custom' ? `<button class="btn sm" type="button" data-aq-copy="${i}">Copy</button>`
      : confirm ? `<label class="check aq-c"><input type="checkbox" data-aq-on="${i}"${q.on ? ' checked' : ''}> <span>Fill this one too</span></label>` : '';
    const long = shown && !a.short && shown.length > 14;
    return `<li class="${[shown ? '' : 'none', long ? 'long' : ''].join(' ').trim()}"><span class="aq-q">${esc(q.question)}</span>
      <span class="aq-a"><b>${shown ? esc(a.short || shown) : 'Not in your Profile'}</b>${ctl}</span>
      <span class="aq-why">${esc(a.why || '')}</span>${state}</li>`;
  }).join('');
  const fillable = AQ.found.filter((q) => (AQ.answers[q.kind] || {}).value && q.type !== 'custom' && (!Q.CONFIRM.includes(q.kind) || q.on));
  $('#aqFill').disabled = !fillable.length;
  $('#aqFill').textContent = fillable.length ? `Fill ${fillable.length} answer${fillable.length > 1 ? 's' : ''}` : 'Nothing to fill automatically';
  $('#aqNote').textContent = 'Answers from your Profile, as international student offices advise. Check each one before you submit; nothing is submitted for you.';
}
async function fillAq() {
  const Q = self.IATAuthQ, todo = AQ.found.filter((q) => (AQ.answers[q.kind] || {}).value && q.type !== 'custom' && (!Q.CONFIRM.includes(q.kind) || q.on));
  const byFrame = new Map();
  for (const q of todo) { const a = AQ.answers[q.kind]; if (!byFrame.has(q.frameId)) byFrame.set(q.frameId, []); byFrame.get(q.frameId).push({ id: q.id, kind: q.kind, type: q.type, short: a.short, value: a.value }); }
  const results = [];
  for (const [frameId, items] of byFrame) {
    try {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: AQ.tab.id, frameIds: [frameId] }, func: fillAuthAnswers, args: [items] });
      results.push(...(r.result || []).map((x) => Object.assign({ frameId }, x)));
    } catch (e) { results.push(...items.map((x) => ({ frameId, id: x.id, ok: false, why: 'The page blocked it: ' + e.message }))); }
  }
  renderAq(results);
  const ok = results.filter((r) => r.ok).length;
  $('#aqFill').textContent = ok ? `Filled ${ok} · check them on the page` : 'Nothing could be filled';
  $('#aqFill').disabled = true;
}

/* ---------- Claude reads the page when the rules are unsure ----------
   Fields from structured page data stay; Claude fills what is missing or was only guessed (a site name as company,
   a banner heading as role, the largest text block as description). Nothing you typed is replaced. */
const LOW = new Set(['title', 'weak heading', 'site name', 'address', 'largest text block', 'listing expiry', 'job card']);
const shaky = (k) => !val(k) || LOW.has((S.job.from || {})[k]);
function needsClaude() {
  const j = S.job || {};
  if (!S.claude || !j.pageText || j.pageText.length < 200) return false;
  return ['company', 'role'].some((k) => shaky(k) && !S.edited.has(k)) || !val('description') || (j.from || {}).description === 'largest text block';
}
async function readWithClaude(auto) {
  const j = S.job || {}, st = $('#aiState');
  if (!j.pageText) { st.textContent = 'Nothing on this page for Claude to read.'; st.hidden = false; return; }
  st.className = 'ai-state busy'; st.textContent = 'Claude is reading the page…'; st.hidden = false; $('#readAi').disabled = true;
  try {
    const r = await api('/api/clip/extract', { url: S.url || j.url || '', text: j.pageText });
    const f = r.fields || {};
    if (f.isJobPosting === false && auto) { st.className = 'ai-state'; st.textContent = 'Claude: this page does not look like a single job posting. Open the posting itself.'; return; }
    const changed = [];
    const put = (k, v) => { v = (v || '').trim(); if (!v || S.edited.has(k) || !shaky(k)) return; if (val(k) !== v) { $('#' + k).value = v; changed.push(k); } S.job.from[k] = 'claude'; };
    for (const k of ['company', 'role', 'location', 'pay', 'jobId']) put(k, f[k]);
    for (const k of ['posted', 'deadline']) if (/^\d{4}-\d{2}-\d{2}$/.test(f[k] || '')) put(k, f[k]);
    const wm = { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' }[f.workMode]; if (wm && !$('#workMode').value) $('#workMode').value = wm;
    // the description: cut from the page text between the first and last words Claude copied
    const desc = cutDescription(j.pageText, f.descriptionStart, f.descriptionEnd);
    /* Never trade a description that has the qualifications for one that lost them. */
    const QUAL = /qualifications?|requirements?|what you.ll need|who you are|minimum|preferred/i;
    const keepsQual = desc && (!QUAL.test(val('description')) || QUAL.test(desc));
    if (desc && keepsQual && !S.edited.has('description') && (!val('description') || (j.from || {}).description === 'largest text block')) { $('#description').value = desc; S.job.from.description = 'claude'; changed.push('description'); }
    S.job.signals = S.job.signals || {};
    if (f.term && !S.job.signals.term) S.job.signals.term = f.term;
    /* The rules found no work-authorization sentence: use what Claude read on the page. */
    const WA = { sponsors: ['yes', 'Visa sponsorship offered'], cpt_opt_ok: ['yes', 'CPT/OPT or international students welcome'], auth_required: ['yes', 'Asks for U.S. work authorization · CPT/OPT counts'],
      no_sponsorship: ['warn', 'No future sponsorship · workable on CPT, return-offer risk'], cpt_opt_excluded: ['no', 'CPT/OPT not accepted'], citizens_only: ['no', 'U.S. citizens, permanent residents or U.S. persons only'], clearance_required: ['no', 'Security clearance required'] };
    const au = S.job.signals.auth;
    if (WA[f.workAuth] && (!au || !au[0])) S.job.signals.auth = WA[f.workAuth];
    if (/full[- ]?time/i.test(f.employmentType || '') && !/intern|co-?op/i.test(val('role'))) S.job.signals.notIntern = true;
    signals(S.job); relabel(); descSummary();
    st.className = 'ai-state ok'; st.textContent = changed.length ? `Claude filled ${changed.length} field${changed.length > 1 ? 's' : ''} · check them${r.cost ? ` · $${r.cost.toFixed(3)}` : ''}` : 'Claude found nothing to change.';
    await checkDup();
  } catch (e) { st.className = 'ai-state err'; st.textContent = 'Claude could not read the page: ' + e.message; }
  finally { $('#readAi').disabled = false; }
}
function cutDescription(text, a, b) {
  const norm = (x) => (x || '').replace(/\s+/g, ' ').trim();
  const t = norm(text), A = norm(a), B = norm(b);
  if (!A) return '';
  const i = t.indexOf(A); if (i < 0) return '';
  const k = B ? t.indexOf(B, i) : -1;
  const out = k > i ? t.slice(i, k + B.length) : t.slice(i, i + 12000);
  return out.length >= 200 ? out : '';
}
function relabel() {
  document.querySelectorAll('[data-from]').forEach((i) => {
    const k = i.dataset.from, how = S.job.from && S.job.from[k];
    i.textContent = how ? FROM[how] || how : (['company', 'role'].includes(k) && !val(k) ? 'not found · type it' : '');
    i.classList.toggle('miss', (!how && ['company', 'role'].includes(k) && !val(k)) || LOW.has(how));
  });
}
/* A career page that embeds a job board (Greenhouse, Lever, Workday, iCIMS...) in an iframe on another site:
   Chrome only lets the extension read that frame after you allow its site, once (optional host permission). */
function showEmbed() {
  const e = (S.job && S.job.embeds) || [], weak = !S.job.description || S.job.from.description === 'largest text block' || !S.job.role || !S.job.company;
  if (!e.length || !weak) { $('#embed').hidden = true; return; }
  const host = new URL(e[0]).hostname.replace(/^www\./, '');
  $('#embedTxt').textContent = `The posting is shown from ${host}. Allow the extension to read ${host} to fill in the fields from it (asked once per site).`;
  $('#embed').hidden = false;
}
async function readEmbed() {
  const src = S.job.embeds[0], origin = new URL(src).origin;
  let granted = false;
  try { granted = await chrome.permissions.request({ origins: [origin + '/*'] }); } catch (_) { /* not allowed */ }
  if (!granted) { showErr('Not allowed, so the embedded posting was not read. You can still save it with the fields as they are.'); return; }
  try {
    const res = await chrome.scripting.executeScript({ target: { tabId: S.tab.id, allFrames: true }, func: extractJob });
    const frame = res.map((r) => r.result).filter((r) => r && r.url && new URL(r.url).origin === origin).sort((a, b) => (b.description || '').length - (a.description || '').length)[0];
    if (!frame) { showErr('The embedded posting could not be read. Open it on its own page (the link is in the frame) and try again.'); return; }
    const keep = S.job, merged = Object.assign({}, frame, { from: Object.assign({}, frame.from) });
    for (const k of ['company', 'role', 'location', 'posted', 'deadline', 'pay', 'workMode', 'jobId']) if (!frame[k] && keep[k]) { merged[k] = keep[k]; merged.from[k] = keep.from[k]; }
    for (const k of Object.keys(frame.from || {})) merged.from[k] = 'embedded board';
    if (!merged.company && keep.source) { merged.company = keep.company; }
    merged.url = keep.url || frame.url; // the company page is the one you found; the board link goes in the notes
    merged.embeds = [];
    S.job = merged; S.embedUrl = frame.url; S.url = merged.url;
    fill(S.job); $('#embed').hidden = true; showErr(''); await checkDup();
    if (S.autoRead && needsClaude()) readWithClaude(true);
  } catch (err) { showErr('Chrome blocked reading the embedded posting: ' + err.message); }
}
async function submit(e) {
  e.preventDefault(); showErr('');
  for (const id of ['company', 'role']) $('#' + id).classList.add('touched');
  if (!val('company') || !val('role')) { showErr('Company and role are required.'); (val('company') ? $('#role') : $('#company')).focus(); return; }
  const btn = $('#save'); btn.disabled = true; btn.textContent = 'Saving…';
  const analyze = $('#analyze').checked && !$('#analyze').disabled;
  store.set('analyze', $('#analyze').checked);
  try {
    S.url = val('url') || S.url;
    const extra = [val('jobId') && !val('notes').includes(val('jobId')) ? `Job ID: ${val('jobId')}` : '', S.embedUrl && S.embedUrl !== S.url ? `Job board link: ${S.embedUrl}` : '',
      S.job && S.job.signals && S.job.signals.term ? `Term: ${S.job.signals.term}` : '',
      S.job && S.job.signals && S.job.signals.auth && S.job.signals.auth[0] ? `Work authorization (from the posting): ${S.job.signals.auth[1]}` : '',
      S.job && S.job.signals && S.job.signals.degree ? `Degree levels named: ${S.job.signals.degree}` : '',
      val('deadline') && ((S.job || {}).from || {}).deadline === 'listing expiry' && !S.edited.has('deadline') ? 'Deadline is the listing expiry date; the posting states none.' : ''].filter(Boolean);
    const notes = [val('notes'), ...extra].filter(Boolean).join('\n');
    const body = { company: val('company'), role: val('role'), location: val('location'), url: S.url, posted: val('posted'), deadline: val('deadline'), pay: val('pay'), workMode: val('workMode'),
      track: val('track'), status: document.querySelector('input[name=status]:checked').value, notes, description: $('#description').value, source: (S.job && S.job.source) || '', analyze };
    const r = await api('/api/clip', body);
    if (r.status === 409) { S.match = r.match; await checkDup(); return; }
    $('#main').hidden = true; $('#done').hidden = false;
    $('#doneTitle').textContent = body.status === 'applied' ? 'Added as Applied' : 'Saved to your tracker';
    const au = (S.job && S.job.signals && S.job.signals.auth) || [];
    const sp = au[0] === 'no' ? ` Heads-up: ${au[1]}.` : au[0] === 'warn' ? ' Heads-up: no future sponsorship (workable on CPT; a return-offer risk).' : r.clip.sponsor === 'yes' ? ' The posting mentions sponsorship or CPT/OPT.' : '';
    $('#doneSub').textContent = `${body.company} · ${body.role}.${analyze ? ' Claude is analyzing it now.' : ''}${sp}`;
    $('#openJob').href = r.open; $('#openJob').focus();
  } catch (err) {
    showErr(/fetch|network|Failed/i.test(err.message) ? 'Could not reach the tracker. Is it running?' : err.message);
    btn.disabled = false; btn.textContent = 'Save to tracker';
  }
}

(async () => {
  S.base = (await store.get('base', S.base)).replace(/\/+$/, '');
  $('#base').value = S.base;
  try { chrome.commands.getAll((cs) => { const c = (cs || []).find((x) => x.name === '_execute_action'); if (c && c.shortcut) $('#kbd').textContent = c.shortcut; }); } catch (_) { /* ignore */ }
  const pref = await store.get('analyze', true); S.anPref = pref;
  S.autoRead = await store.get('autoRead', true); $('#autoRead').checked = S.autoRead;
  await Promise.all([connect(), readPage()]);
  scanForm(S.tab);
  $('#analyze').checked = pref && !$('#analyze').disabled;
  $('#readAi').hidden = !S.claude || !(S.job && S.job.pageText);
  await checkDup();
  if (S.autoRead && needsClaude()) readWithClaude(true);
  (val('company') && val('role') ? $('#save') : (val('company') ? $('#role') : $('#company'))).focus();
})();

$('#f').addEventListener('submit', submit);
$('#description').addEventListener('input', descSummary);
$('#analyze').addEventListener('change', () => { S.anTouched = true; });
$('#track').addEventListener('change', () => { S.trackTouched = true; });
for (const id of ['company', 'role']) $('#' + id).addEventListener('change', checkDup);
$('#url').addEventListener('change', () => { S.url = val('url'); checkDup(); });
$('#readEmbed').addEventListener('click', readEmbed);
$('#aqFill').addEventListener('click', fillAq);
$('#aqList').addEventListener('change', (e) => { const i = e.target.dataset.aqOn; if (i !== undefined) { AQ.found[+i].on = e.target.checked; renderAq(); } });
$('#aqList').addEventListener('click', async (e) => { const i = e.target.dataset.aqCopy; if (i === undefined) return; const a = AQ.answers[AQ.found[+i].kind] || {}; try { await navigator.clipboard.writeText(a.short || a.value || ''); e.target.textContent = 'Copied'; } catch (_) { e.target.textContent = 'Copy failed'; } });
$('#readAi').addEventListener('click', () => readWithClaude(false));
$('#autoRead').addEventListener('change', () => { S.autoRead = $('#autoRead').checked; store.set('autoRead', S.autoRead); });
for (const id of ['company', 'role', 'location', 'posted', 'deadline', 'pay', 'jobId', 'description']) $('#' + id).addEventListener('input', () => S.edited.add(id));
document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); $('#f').requestSubmit(); } });
const openTracker = (e) => { e.preventDefault(); chrome.tabs.create({ url: S.base + '/#inbox' }); window.close(); };
$('#openTracker').addEventListener('click', openTracker); $('#openTracker2').addEventListener('click', openTracker);
$('#close').addEventListener('click', () => window.close());
$('#saveBase').addEventListener('click', async () => { S.base = (val('base') || 'http://127.0.0.1:8765').replace(/\/+$/, ''); store.set('base', S.base); await connect(); await checkDup(); });
