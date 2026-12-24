import { extractJob } from './extract.js';
import { MAIL_HOST, readEmail } from './email.js';

const $ = (s) => document.querySelector(s);
const FROM = { 'page data': 'from page data', page: 'from page', title: 'from title', heading: 'from heading', 'site name': 'from site name', address: 'from address',
  'posting text': 'from posting text', 'job card': 'from the job card', 'claude': 'read by Claude', 'page label': 'from page', 'weak heading': 'best guess', 'embedded board': 'from the embedded board', 'page address': 'from address', 'listing expiry': 'listing expiry · check it', 'largest text block': 'best guess', 'your selection': 'your selection' };
const S = { base: 'http://127.0.0.1:8765', job: null, online: false, claude: false, match: null, url: '', trackTouched: false, edited: new Set(), autoRead: false };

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
    /* The tracker answers only extensions you allowed once. An older tracker has no such question (404). */
    const h = await fetch(S.base + '/api/clip/hello', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-IAT-Client': 'extension' }, body: '{"hello":1}' });
    S.ask = h.status === 403; if (S.ask) S.online = false;
    setConn(S.ask ? 'off' : 'on', S.ask ? 'Needs your OK' : 'Connected'); $('#offline').hidden = true; $('#askOk').hidden = !S.ask;
  } catch (_) {
    S.online = false; S.ask = false; setConn('off', 'Not running'); $('#offline').hidden = false; $('#askOk').hidden = true;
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
    if (pre.status === 'applied') { const r = document.querySelector('input[name="status"][value="applied"]'); if (r) r.checked = true;
      $('#pageNote').textContent = 'You just submitted an application. Fill in the company and role, then save it as Applied.'; $('#pageNote').hidden = false; return; }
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
  if (MAIL_HOST.test(new URL(tab.url).hostname)) {
    S.mail = true;
    try { const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readEmail }); S.email = res.result; } catch (_) { S.email = null; }
    S.job = { from: {} }; fill(S.job); $('#url').value = S.url = ''; return;
  }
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
/* ---------- Update from this email ----------
   The tracker reads the open message with fixed rules and answers with a suggestion and the sentence it came from.
   An application is ticked for you only when it clearly fits; you confirm, and the tracker page can undo it. */
const MSTAGE = [['applied', 'Received'], ['oa', 'Assessment'], ['interview', 'Interview'], ['offer', 'Offer'], ['rejected', 'Rejected']];
const NAMES = { saved: 'To apply', applied: 'Applied', oa: 'Assessment', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', withdrawn: 'Withdrawn', missed: 'Missed deadline', ghosted: 'No response', expired: 'Expired' };
const M = { r: null, apps: new Map() };
function formView() { $('#mail').hidden = true; $('#f').hidden = false; document.querySelector('.top h1').textContent = 'Add to Internship Tracker'; ($('#company').value ? $('#role') : $('#company')).focus(); }
async function showMail() {
  document.querySelector('.top h1').textContent = 'Update from this email';
  $('#f').hidden = true;
  const m = S.email, stop = (t) => { $('#pageNote').textContent = t; $('#pageNote').hidden = false; };
  if (!m || !m.open) { stop('Open one email first, then press the button again. It reads only the message on screen.'); return; }
  if (!S.online) return;
  try { M.r = await api('/api/clip/email', { subject: m.subject, from: m.from, fromName: m.fromName, date: m.date, text: m.text }); }
  catch (e) { stop(/404|Not found/i.test(e.message) ? 'The tracker on this Mac is older than the extension. Update it, then restart it.' : 'The email could not be read: ' + e.message); return; }
  const r = M.r;
  $('#mSubj').textContent = m.subject || 'No subject'; $('#mFrom').textContent = [m.fromName, m.from].filter(Boolean).join(' · ');
  $('#mStage').innerHTML = MSTAGE.map(([k, t]) => `<label><input type="radio" name="mstage" value="${k}" ${r.stage === k ? 'checked' : ''}><span>${t}</span></label>`).join('');
  $('#mBecause').textContent = r.because ? `“${r.because}”` : 'The rules could not tell. Choose what it says.';
  $('#mDate').value = r.date; $('#mDue').value = r.due || '';
  for (const o of [...r.options, ...r.others]) M.apps.set(o.id, o);
  const line = (o) => `<label class="app"><input type="radio" name="mapp" value="${esc(o.id)}" ${r.pick === o.id ? 'checked' : ''}><span><b>${esc(o.company)}</b><span>${esc(o.role)}</span><span class="hint">${esc(NAMES[o.status] || o.status)}${o.applied ? (o.status === 'applied' ? ' ' : ' · applied ') + esc(fmt(o.applied)) : ''}</span></span></label>`;
  $('#mApps').innerHTML = r.options.map(line).join('');
  const why = { 'other-role': `The email is about “${r.role}”. You track a different role at this company, so check before you update it, or add this one.`, several: 'More than one of your applications fits this title.', 'no-role': 'The email does not name the role, and you track more than one at this company.',
    passing: 'The company is only mentioned in the text, not the sender.', 'not-tracked': 'No application in your tracker matches this sender.' }[r.why];
  $('#mWhy').textContent = why || ''; $('#mWhy').hidden = !why;
  $('#mOther').insertAdjacentHTML('beforeend', r.others.map((o) => `<option value="${esc(o.id)}">${esc(o.company)} · ${esc(o.role)}</option>`).join(''));
  $('#mOtherF').hidden = !r.others.length || !!r.pick;
  $('#mail').hidden = false; syncMail();
  ($('#mSave').disabled ? document.querySelector(r.stage ? 'input[name="mapp"], #mOther' : 'input[name="mstage"]') || $('#mNew') : $('#mSave')).focus();
}
const picked = (n) => (document.querySelector(`input[name="${n}"]:checked`) || {}).value || '';
const RANK = ['saved', 'applied', 'oa', 'interview', 'offer'];
function moves(o, st) { return !!o && !!st && o.status !== st && !(RANK.includes(st) && RANK.includes(o.status) && RANK.indexOf(st) < RANK.indexOf(o.status)) && !(st === 'applied' && !RANK.includes(o.status)); }
function syncMail() {
  const st = picked('mstage'), id = $('#mOther').value || picked('mapp'), o = M.apps.get(id), b = $('#mSave');
  $('#mDueF').hidden = st !== 'oa';
  b.disabled = !moves(o, st);
  b.textContent = o && st && !moves(o, st) ? `Already ${NAMES[o.status]}` : o && st ? `Mark as ${NAMES[st]}` : 'Update tracker';
}
async function saveMail(e) {
  e.preventDefault(); const b = $('#mSave'), err = $('#mErr'); if (b.disabled) return;
  err.hidden = true; b.disabled = true; b.textContent = 'Updating…';
  try {
    const st = picked('mstage'), r = await api('/api/clip/stage', { appId: $('#mOther').value || picked('mapp'), stage: st, date: $('#mDate').value, due: $('#mDue').value });
    $('#main').hidden = true; $('#done').hidden = false; $('#doneTitle').textContent = `Marked as ${NAMES[st]}`;
    $('#doneSub').textContent = `${r.clip.company} · ${r.clip.role}. The tracker page shows it with Undo.`; $('#openJob').href = r.open; $('#openJob').focus();
  } catch (x) { err.textContent = /fetch|network|Failed/i.test(x.message) ? 'Could not reach the tracker. Is it running?' : x.message; err.hidden = false; syncMail(); }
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
  S.autoRead = await store.get('autoRead', false); $('#autoRead').checked = S.autoRead;
  await Promise.all([connect(), readPage()]);
  if (S.mail) { await showMail(); return; }
  $('#analyze').checked = pref && !$('#analyze').disabled;
  $('#readAi').hidden = !S.claude || !(S.job && S.job.pageText);
  await checkDup();
  if (S.autoRead && needsClaude()) readWithClaude(true);
  (val('company') && val('role') ? $('#save') : (val('company') ? $('#role') : $('#company'))).focus();
})();

$('#f').addEventListener('submit', submit);
$('#description').addEventListener('input', descSummary);
$('#analyze').addEventListener('change', () => { S.anTouched = true; });
/* Record applications when I submit them: the permission request must happen in this click, so it lives here; the
   background worker then registers submitted.js on those sites (or removes it when turned off). */
const SUBMIT_SITES = ['https://*.greenhouse.io/*', 'https://*.lever.co/*', 'https://*.ashbyhq.com/*', 'https://*.myworkdayjobs.com/*', 'https://*.myworkdaysite.com/*',
  'https://*.icims.com/*', 'https://*.smartrecruiters.com/*', 'https://*.jobvite.com/*', 'https://*.workable.com/*', 'https://*.joinhandshake.com/*', 'https://www.linkedin.com/*'];
(async () => {
  const box = $('#detectSubmit'); if (!box) return;
  const granted = await chrome.permissions.contains({ origins: SUBMIT_SITES }).catch(() => false);
  box.checked = (await store.get('detectSubmit', false)) && granted;
  box.addEventListener('change', async () => {
    let on = box.checked;
    if (on) on = await chrome.permissions.request({ origins: SUBMIT_SITES }).catch(() => false);
    else await chrome.permissions.remove({ origins: SUBMIT_SITES }).catch(() => {});
    store.set('detectSubmit', on); box.checked = on;
    chrome.runtime.sendMessage({ type: 'iat-sync-submit' }).catch(() => {});
  });
})();
$('#track').addEventListener('change', () => { S.trackTouched = true; });
for (const id of ['company', 'role']) $('#' + id).addEventListener('change', checkDup);
$('#url').addEventListener('change', () => { S.url = val('url'); checkDup(); });
$('#readEmbed').addEventListener('click', readEmbed);
$('#readAi').addEventListener('click', () => readWithClaude(false));
$('#autoRead').addEventListener('change', () => { S.autoRead = $('#autoRead').checked; store.set('autoRead', S.autoRead); });
for (const id of ['company', 'role', 'location', 'posted', 'deadline', 'pay', 'jobId', 'description']) $('#' + id).addEventListener('input', () => S.edited.add(id));
document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); $('#f').requestSubmit(); } });
const openTracker = (e) => { e.preventDefault(); chrome.tabs.create({ url: S.base + '/#inbox' }); window.close(); };
$('#openTracker').addEventListener('click', openTracker); $('#openTracker2').addEventListener('click', openTracker); $('#openTracker3').addEventListener('click', openTracker);
$('#extId').textContent = chrome.runtime.id.slice(-6);
$('#close').addEventListener('click', () => window.close());
$('#saveBase').addEventListener('click', async () => { S.base = (val('base') || 'http://127.0.0.1:8765').replace(/\/+$/, ''); store.set('base', S.base); await connect(); await checkDup(); });
$('#mail').addEventListener('submit', saveMail);
$('#mail').addEventListener('change', (e) => { if (e.target.name === 'mapp') $('#mOther').value = ''; if (e.target.id === 'mOther' && e.target.value) document.querySelectorAll('input[name="mapp"]').forEach((x) => { x.checked = false; }); syncMail(); });
$('#mNew').addEventListener('click', () => {
  const r = M.r || {}; formView();
  $('#company').value = (r.options && r.options[0] && r.options[0].company) || ''; $('#role').value = r.role || '';
  if (r.stage === 'applied') document.querySelector('input[name="status"][value="applied"]').checked = true;
  S.edited.add('company').add('role'); relabel(); descSummary(); checkDup();
});
