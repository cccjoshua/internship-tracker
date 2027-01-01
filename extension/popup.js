/* The popup shows one thing: the job on this page, what the open email means, or that there is nothing to do here.
   Details and settings stay one press away. */
import { extractJob } from './extract.js';
import { MAIL_HOST, readEmail } from './email.js';
import { readForm } from './form.js';
import { DEF_BASE, JOB_SITES, MAIL_SITES, MAIL_STAGES, STAGE, call, clipBody, day, deciding, isList, isOffline, payText } from './clip.js';

const $ = (s) => document.querySelector(s);
const val = (id) => $('#' + id).value.trim();
const text = (id, t) => { $('#' + id).textContent = t; };
const show = (id, on = true) => { $('#' + id).hidden = !on; };
const el = (tag, cls, t) => { const e = document.createElement(tag); if (cls) e.className = cls; if (t) e.textContent = t; return e; };
const S = { base: DEF_BASE, job: { from: {} }, online: false, claude: false, match: null, check: {}, url: '', edited: new Set(), status: 'saved', analyze: true, autoRead: false, view: '' };
const store = {
  get: (k, d) => new Promise((r) => { try { chrome.storage.sync.get({ [k]: d }, (v) => r(v[k])); } catch (_) { r(d); } }),
  set: (k, v) => { try { chrome.storage.sync.set({ [k]: v }); } catch (_) { /* ignore */ } },
};
const api = (path, body) => call(S.base, path, body);
const NET = 'The tracker did not answer. Is it running?';
const FIELDS = ['company', 'role', 'location', 'posted', 'deadline', 'pay', 'jobId', 'description'];

function view(v) { S.view = v; for (const x of ['none', 'mail', 'f']) show(x, x === v); }
function nothing(title, why, byHand = true) { text('noneT', title); text('pageNote', why); show('byHand', byHand); view('none'); }

/* ---------- connection ---------- */
async function connect() {
  const c = $('#conn');
  const conn = (cls, t) => { c.className = 'conn ' + cls; c.firstElementChild.textContent = t; };
  try {
    const r = await api('/api/clip/ping');
    S.online = !!r.ok; S.claude = !!r.claude;
    if (r.look) { document.documentElement.dataset.look = r.look; try { localStorage.setItem('look', r.look); } catch (_) { /* private */ } }
    /* The tracker answers only extensions you allowed once. */
    let ask = false; try { await api('/api/clip/hello', { hello: 1 }); } catch (e) { ask = e.status === 403; }
    if (ask) S.online = false;
    conn(ask ? 'off' : 'on', ask ? 'Not allowed yet' : 'Connected'); show('offline', false); show('askOk', ask);
  } catch (_) { S.online = false; conn('off', 'Not running'); show('offline'); show('askOk', false); }
  $('#analyze').disabled = $('#autoRead').disabled = S.online && !S.claude;
  if (S.online && !S.claude) text('anHint', 'Add your Claude API key in the tracker’s Settings first');
  buttons();
}

/* ---------- a job ---------- */
function fill(job) {
  for (const k of FIELDS) $('#' + k).value = job[k] || '';
  $('#pay').value = payText(job.pay); $('#url').value = S.url || job.url || '';
  if (['Remote', 'Hybrid', 'On-site'].includes(job.workMode)) $('#workMode').value = job.workMode;
  job.from = job.from || {};
}
/* Everything above "Edit details" is drawn from the form, so what you see is what is sent. */
function draw() {
  const g = S.job.signals || {}, need = !val('company') || !val('role');
  /* A job you track goes by its name there: on a confirmation page the biggest words are "Thank you for applying". */
  const m = S.match && S.check && !S.check.guess && !S.edited.size ? S.match : null;
  text('sRole', (m && m.role) || val('role') || 'What is the role?');
  text('sMeta', [(m && m.company) || val('company') || 'Company not found', val('location').split(';')[0], $('#workMode').value === 'Remote' && /remote/i.test(val('location')) ? '' : $('#workMode').value].filter(Boolean).join(' · '));
  for (const k of ['company', 'role']) $('#' + k).closest('.row').classList.toggle('miss', !val(k));
  const n = val('description').length, soft = LOW.has(S.job.from.deadline) && !S.edited.has('deadline');
  const rows = [...(n || g.auth ? deciding(g, S.check, { deadline: val('deadline') && ['Deadline', soft ? 'warn' : '', day(val('deadline')) + (soft ? ' (listing expires)' : '')], pay: payText(val('pay')) }) : []), !n && !S.fromLink && ['Description', 'warn', 'Not found']].filter(Boolean);
  $('#facts').replaceChildren(...rows.map(([k, tone, t, tip]) => { const d = el('div'), dd = el('dd', tone === 'warn' ? 'warn-t' : tone, t); if (tip) dd.title = tip; d.append(el('dt', '', k), dd); return d; }));
  show('facts', rows.length > 0 && !need);
  if (!S.allFields) document.querySelectorAll('#edit .group .row').forEach((r) => { const i = r.querySelector('input,select'); if (!['company', 'role', 'url', 'location'].includes(i.id) && i !== document.activeElement) r.hidden = !i.value; });
  show('moreF', !!document.querySelector('#edit .group .row[hidden]'));
  text('descSum', n ? `Job description (${n.toLocaleString('en-US')} characters)` : 'Job description: paste it, or select it on the page and open this again');
  buttons();
}
function buttons() {
  const m = S.match, open = !!m, saved = m && m.status === 'saved' && !m.pending;
  $('#save').disabled = !S.online || S.busy;
  text('save', open ? 'Open in tracker' : S.status === 'applied' ? 'Add as Applied' : 'Add to tracker');
  text('applied', saved ? 'Mark as Applied' : 'Already applied');
  show('applied', !open ? S.status !== 'applied' : !!saved); $('#applied').disabled = !S.online || S.busy;
  /* A row of New listings whose site cannot be read: what it needs is this page's description, so that press comes first. */
  const rd = !open && S.listing && !S.listing.analyzed && !S.listing.read && S.status !== 'applied';
  show('readIt', !!rd); $('#save').classList.toggle('primary', !rd); $('#readIt').disabled = !S.online || S.busy; if (!S.busy) text('readIt', S.claude ? 'Analyze this posting' : 'Save the description');
  show('edit', !open); show('aiRow', !open && S.claude && (needsClaude() || S.aiSaid));
}
async function check() {
  if (!S.online) return;
  const company = val('company'), role = val('role'); if (!company && !S.url) return;
  const turn = S.turn = (S.turn || 0) + 1;
  try {
    const r = await api('/api/clip/check', { url: S.url, company, role, location: val('location') }); if (turn !== S.turn) return; // a newer question is on its way
    S.check = r; const m = S.match = r.match; S.listing = r.listing || null;
    if (r.track && !S.trackTouched) $('#track').value = r.track;
    text('dup', m ? (r.guess ? `This looks like ${m.company} · ${m.role}, in your tracker: ${STAGE[m.status]}` : m.pending ? 'Waiting for the tracker page to add it.' : `In your tracker: ${STAGE[m.status] || 'To apply'}${m.applied ? `, ${day(m.applied)}` : ''}`) : S.listing ? (S.listing.analyzed ? 'In New listings, analyzed' : S.listing.read ? 'In New listings' : 'In New listings. Its site shows the posting only in a browser, so the tracker needs this page.') : ''); show('dup', !!m || !!S.listing);
    draw();
  } catch (_) { /* saving reports problems */ }
}
async function submit(status) {
  show('err', false);
  if (S.match) {
    if (status !== 'applied') { chrome.tabs.create({ url: `${S.base}/#job/${encodeURIComponent(S.match.id)}` }); window.close(); return; }
    /* By the application itself, not by its name: two similar roles at one company cannot be mixed up. */
    return send(async () => { const m = S.match, r = await api('/api/clip/stage', { appId: m.id, stage: 'applied' }); S.undo = { id: r.clip.id, appId: m.id, stage: 'applied', date: r.clip.date }; show('undo'); return ['Marked as Applied', m, `${S.base}/#job/${encodeURIComponent(m.id)}`]; }, 'applied');
  }
  if (!val('company') || !val('role')) { $('#edit').open = true; fail('Add the company and the role first.'); (val('company') ? $('#role') : $('#company')).focus(); return undefined; }
  return send(async () => {
    S.url = val('url') || S.url;
    const v = { url: S.url, workMode: $('#workMode').value, track: $('#track').value, notes: val('notes'), status }; for (const k of FIELDS) v[k] = val(k);
    const r = await api('/api/clip', clipBody(S.job, v, { analyze: S.analyze && S.claude && v.description.length >= 200, embedUrl: S.embedUrl, deadlineEdited: S.edited.has('deadline') }));
    if (r.status === 409) { await check(); return null; }
    return [status === 'applied' ? 'Added as Applied' : 'Added to your tracker', v, r.open];
  }, status);
}
/* Pass the description on this page to its row in New listings. Nothing is added to your applications. */
async function readIt() {
  show('err', false); const desc = val('description').length >= 200 ? val('description') : S.job.pageText || '';
  return send(async () => {
    const r = await api('/api/clip/read', { url: S.url, company: val('company'), role: val('role'), description: desc.slice(0, 60000), analyze: S.claude });
    return [r.analyzing ? 'Claude is reading it' : 'Description saved', r, r.open, r.analyzing ? 'The match appears on its row in New listings in about 15 seconds.' : 'It is on its row in New listings.'];
  }, 'read');
}
async function send(run, status) {
  const b = status === 'read' ? $('#readIt') : status === 'applied' && !$('#applied').hidden ? $('#applied') : $('#save'); S.busy = true; buttons(); b.textContent = status === 'read' ? 'Sending…' : S.match ? 'Updating…' : 'Adding…'; b.classList.add('busy');
  try { const r = await run(); if (r) done(r[0], `${r[1].company} · ${r[1].role}${r[3] ? `. ${r[3]}` : ''}`, r[2]); }
  catch (e) { fail(isOffline(e) ? NET : e.message); }
  finally { S.busy = false; b.classList.remove('busy'); buttons(); }
}
const fail = (t) => { text('err', t); show('err'); };
function done(title, sub, open) {
  if (S.tab && !S.mail) chrome.runtime.sendMessage({ type: 'iat-saved', tab: S.tab.id }).catch(() => {}); // the card on the page has nothing left to ask
  for (const x of ['main', 'set', 'toSet']) show(x, false);
  show('done'); text('doneTitle', title); text('doneSub', sub); $('#openJob').href = open; $('#openJob').focus();
}

/* ---------- read this page ---------- */
async function currentTab() {
  try {
    const pick = +new URLSearchParams(location.search).get('tab'); // opened as a page by the tests
    return pick ? await chrome.tabs.get(pick) : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  } catch (_) { return null; }
}
async function readPage() {
  /* From the right-click menu, or an application whose page did not say which job it was. */
  let pre = null;
  try { pre = (await chrome.storage.session.get('prefill')).prefill || null; if (pre) await chrome.storage.session.remove('prefill'); } catch (_) { /* none */ }
  if (pre && Date.now() - (pre.at || 0) < 10 * 60e3) {
    S.job = Object.assign({ signals: {} }, pre, { from: {}, pageText: pre.cardText || '' }); S.url = pre.url || ''; S.fromLink = true; if (pre.status === 'applied') S.status = 'applied';
    fill(S.job); view('f'); return;
  }
  const tab = S.tab = await currentTab(), u = (tab && tab.url) || '';
  if (!/^https?:/.test(u)) { nothing('Open a job posting or an email', /\.pdf/i.test(u) ? 'Chrome does not let extensions read a PDF.' : /^file:/.test(u) ? 'Chrome does not let this extension read files on your Mac.' : 'Then press this button again.'); return; }
  if (/chromewebstore\.google\.com|chrome\.google\.com\/webstore/.test(u)) { nothing('Open a job posting or an email', 'Chrome does not let extensions read the Web Store.'); return; }
  if (u.startsWith(S.base)) { nothing('This is your tracker', 'Open a job posting or an email, then press this button.', false); return; }
  if (MAIL_HOST.test(new URL(u).hostname)) {
    S.mail = true;
    try { const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readEmail }); S.email = r.result; } catch (_) { S.email = null; }
    return;
  }
  try { const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractJob }); S.job = r.result || S.job; }
  catch (_) { nothing('This page cannot be read', 'Chrome blocks it. Paste its link and the tracker reads the posting.'); return; }
  S.url = S.job.url || u; fill(S.job); embed();
  /* Shown as a job when the title was read from the page itself, or when a guessed title comes with a real description. */
  const { role, company, from, description = '' } = S.job, read = role && !LOW.has(from.role), job = read ? (company || description.length >= 200) && (['page', 'page data', 'page label'].includes(from.role) || description.length >= 200) : role && from.role === 'title' && description.length >= 200;
  if ((!job || isList(u)) && !S.embedOffer) nothing('No job posting found here', 'Open the posting itself, or add it by hand.');
  else view('f');
}
function byHand() { view('f'); $('#edit').open = true; draw(); (S.url ? $('#company') : $('#url')).focus(); }

/* ---------- Claude reads the page when the rules are unsure ----------
   Structured page data and anything you typed stay; Claude fills what is missing or was only a guess. */
const LOW = new Set(['title', 'weak heading', 'site name', 'address', 'largest text block', 'listing expiry']);
const shaky = (k) => !S.edited.has(k) && (!val(k) || LOW.has(S.job.from[k]));
const needsClaude = () => (S.job.pageText || '').length >= 200 && (['company', 'role', 'description'].some(shaky));
async function readWithClaude() {
  const j = S.job, st = $('#aiState'), b = $('#readAi');
  S.aiSaid = true; st.className = 'busy'; st.textContent = 'Claude is reading the page…'; b.hidden = true; buttons();
  try {
    const r = await api('/api/clip/extract', { url: S.url || j.url || '', text: j.pageText }), f = r.fields || {};
    st.className = '';
    if (f.isJobPosting === false) { st.textContent = 'Claude does not see a single job posting on this page.'; return; }
    const did = [], NAME = { company: 'the company', role: 'the role', location: 'the location', pay: 'the pay', jobId: 'the job ID', posted: 'the posting date', deadline: 'the deadline' }; const put = (k, v) => { v = (v || '').trim(); if (!v || !shaky(k)) return; if (val(k) !== v) { $('#' + k).value = v; did.push(NAME[k]); } j.from[k] = 'claude'; };
    for (const k of ['company', 'role', 'location', 'pay', 'jobId']) put(k, k === 'pay' ? payText(f[k]) : f[k]);
    for (const k of ['posted', 'deadline']) if (/^\d{4}-\d{2}-\d{2}$/.test(f[k] || '')) put(k, f[k]);
    const wm = { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' }[f.workMode]; if (wm && !$('#workMode').value) $('#workMode').value = wm;
    /* The description is cut from the page between the first and last words Claude copied, and never trades one that has the qualifications for one that lost them. */
    const desc = cutDescription(j.pageText, f.descriptionStart, f.descriptionEnd), QUAL = /qualifications?|requirements?|what you.ll need|who you are|minimum|preferred/i;
    if (desc && shaky('description') && (!QUAL.test(val('description')) || QUAL.test(desc))) { $('#description').value = desc; j.from.description = 'claude'; did.push('the description'); }
    const g = j.signals = j.signals || {}; if (f.term && !g.term) g.term = f.term;
    const WA = { sponsors: ['yes', 'Visa sponsorship offered'], cpt_opt_ok: ['yes', 'CPT/OPT or international students welcome'], auth_required: ['yes', 'Asks for U.S. work authorization · CPT/OPT counts'],
      no_sponsorship: ['warn', 'No future sponsorship · workable on CPT, return-offer risk'], cpt_opt_excluded: ['no', 'CPT/OPT not accepted'], citizens_only: ['no', 'U.S. citizens, permanent residents or U.S. persons only'], clearance_required: ['no', 'Security clearance required'] };
    if (WA[f.workAuth] && !(g.auth && g.auth[0])) g.auth = WA[f.workAuth];
    if (/full[- ]?time/i.test(f.employmentType || '') && !/intern|co-?op/i.test(val('role'))) g.notIntern = true;
    st.textContent = did.length ? `Claude filled in ${did.length > 1 ? did.slice(0, -1).join(', ') + ' and ' + did[did.length - 1] : did[0]}. Please check.` : 'Claude read the page and agrees with these details.';
    view('f'); draw(); await check();
  } catch (e) { st.className = 'err'; st.textContent = 'Claude could not read the page: ' + (isOffline(e) ? NET : e.message); b.hidden = false; }
}
function cutDescription(page, a, b) {
  const norm = (x) => (x || '').replace(/\s+/g, ' ').trim(), t = norm(page), A = norm(a), B = norm(b), i = A ? t.indexOf(A) : -1;
  if (i < 0) return '';
  const k = B ? t.indexOf(B, i) : -1, out = k > i ? t.slice(i, k + B.length) : t.slice(i, i + 12000);
  return out.length >= 200 ? out : '';
}
/* A career page that shows a job board in a frame: Chrome lets the extension read it only after you allow that one site. */
function embed() {
  const e = S.job.embeds || [], weak = !S.job.role || !S.job.company || ['', undefined, 'largest text block'].includes(S.job.from.description);
  S.embedOffer = e.length > 0 && weak; show('embed', S.embedOffer); if (!S.embedOffer) return;
  text('embedTxt', `It comes from ${new URL(e[0]).hostname.replace(/^www\./, '')}. Chrome asks you once to allow that site.`);
}
async function readEmbed() {
  const src = S.job.embeds[0], u = new URL(src);
  try {
    if (!await chrome.permissions.request({ origins: [`${u.protocol}//${u.hostname}/*`] })) { fail('Not allowed. You can open the posting in its own tab instead.'); return; }
    const rs = await chrome.scripting.executeScript({ target: { tabId: S.tab.id, allFrames: true }, func: extractJob });
    const f = rs.map((r) => r.result).filter((j) => j && j.role && j.url !== S.tab.url).sort((a, b) => (b.description || '').length - (a.description || '').length)[0];
    if (!f) { fail('The frame could not be read. Open the posting in its own tab.'); return; }
    const page = S.job; S.embedUrl = f.url || src; S.job = Object.assign({}, f, { company: f.company || page.company, from: Object.assign({}, f.from) });
    if (!f.company) S.job.from.company = page.from.company;
    S.embedOffer = false; show('embed', false); fill(S.job); draw(); await check(); await formCheck();
    if (S.autoRead && S.claude && needsClaude()) readWithClaude();
  } catch (e) { fail('Chrome blocked the frame: ' + e.message); }
}

/* ---------- an application form ----------
   Finds the questions about work authorization, shows the answer your Profile gives and why, and says when the form has
   another one. It reads the form and changes nothing on it. The questions stay in the browser. */
async function formCheck() {
  if (S.mail || !S.tab || !S.online || !/^https?:/.test(S.tab.url || '') || S.tab.url.startsWith(S.base)) return;
  let found = [];
  for (const target of [{ tabId: S.tab.id, allFrames: true }, { tabId: S.tab.id }]) { // a frame Chrome does not let us read: then the page alone
    try { await chrome.scripting.executeScript({ target, files: ['authq.js'] }); found = (await chrome.scripting.executeScript({ target, func: readForm })).flatMap((r) => (r.result && r.result.questions) || []); break; } catch (_) { /* next */ }
  }
  if (!found.length) { show('wa', false); return; }
  let A; try { const r = await api('/api/clip/answers', { form: 1 }); if (!r.prefs) return; A = self.IATAuthQ.answers(r.prefs, r.workAuth); } catch (_) { return; }
  let bad = 0;
  $('#waList').replaceChildren(...found.map((q) => {
    const a = A[q.kind], v = a.value || '', is = self.IATAuthQ.compare(q.now, a), li = el('li'); if (is === 'differs') bad++;
    li.append(el('span', 'q', q.question), el('b', v.length > 30 ? 'long' : '', v || (q.kind === 'unclear' ? 'Your call' : 'Not in Profile')));
    if (is) li.append(el('small', is === 'differs' ? 'warn-t' : 'yes', is === 'differs' ? `The form says “${q.now}”` : 'The form says the same'));
    li.append(el('small', '', a.why));
    if (q.type === 'text' && v) { const b = el('button', 'btn', 'Copy'); b.type = 'button'; b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(v); b.textContent = 'Copied'; } catch (_) { b.textContent = 'Not copied'; } }); li.append(b); }
    return li;
  }));
  text('waT', `${found.length} work-authorization question${found.length === 1 ? '' : 's'} on this page`);
  text('waBad', bad === 1 ? 'One answer on the form is not what your Profile says. Check it before you submit.' : `${bad} answers on the form are not what your Profile says. Check them before you submit.`); show('waBad', bad > 0);
  text('waNote', 'From your Profile. You choose the answers on the form yourself.'); show('wa'); if (S.view === 'none') show('none', false);
}

/* ---------- an open email ----------
   Read on this computer by fixed rules. An application is chosen for you only when it clearly fits. */
const M = { r: null, apps: new Map() };
const RANK = ['saved', 'applied', 'oa', 'interview', 'offer'];
const moves = (o, st) => !!o && !!st && o.status !== st && !(RANK.includes(st) && RANK.includes(o.status) && RANK.indexOf(st) < RANK.indexOf(o.status)) && !(st === 'applied' && !RANK.includes(o.status));
async function showMail() {
  const m = S.email;
  if (!m || !m.open) { nothing('Open one email', 'It reads only the message on screen.', false); return; }
  if (!S.online) return;
  let r; try { r = M.r = await api('/api/clip/email', { subject: m.subject, from: m.from, fromName: m.fromName, date: m.date, text: m.text }); }
  catch (e) { nothing('The email could not be read', isOffline(e) ? NET : e.message, false); return; }
  if (!r.stage && !r.options.length) { nothing('Nothing to update here', 'This email does not match an application you track.'); return; }
  text('mFrom', [m.fromName || m.from, m.subject].filter(Boolean).join(' · ')); text('mBecause', r.because ? `“${r.because}”` : ''); show('mBecause', !!r.because);
  const st = $('#mStage'); st.replaceChildren(new Option('Choose…', ''), ...MAIL_STAGES.map((k) => new Option(STAGE[k], k))); st.value = r.stage || '';
  const ap = $('#mApp'), opt = (o) => { M.apps.set(o.id, o); return new Option(`${o.company} · ${o.role}`, o.id); };
  ap.replaceChildren(new Option('Choose…', '')); if (r.options.length) { const g = document.createElement('optgroup'); g.label = 'Likely'; g.append(...r.options.map(opt)); ap.append(g); }
  if (r.others.length) { const g = document.createElement('optgroup'); g.label = 'Other applications'; g.append(...r.others.map(opt)); ap.append(g); }
  ap.value = r.pick || ''; $('#mDate').value = r.date; $('#mDue').value = r.due || '';
  const why = { 'other-role': `The email is about “${r.role}”, not a role you track at this company.`, several: 'More than one of your applications fits.', 'no-role': 'The email does not name the role, and you track more than one here.',
    passing: 'The company is only mentioned in the text.', 'not-tracked': 'No application you track matches this sender.' }[r.why];
  text('mWhy', why || ''); show('mWhy', !!why && (r.options.length > 0 || !r.stage)); show('mNew', !r.pick); view('mail'); syncMail();
  if ($('#mSave').disabled) (st.value ? ap : st).focus();
}
function syncMail() {
  const st = $('#mStage').value, o = M.apps.get($('#mApp').value), go = moves(o, st);
  text('mT', o && st ? (go ? `${o.company}: ${STAGE[o.status]} to ${STAGE[st]}` : `${o.company} is already ${STAGE[o.status]}`) : st ? (M.r && !M.r.options.length ? `${STAGE[st]}, but not in your tracker yet` : `${STAGE[st]}: which application?`) : 'What does it say?');
  show('mDueF', st === 'oa'); $('#mSave').disabled = !go; text('mSave', go ? `Mark as ${STAGE[st]}` : o && st ? 'Nothing to change' : 'Choose above');
}
async function saveMail(e) {
  e.preventDefault(); const b = $('#mSave'); if (b.disabled) return;
  show('mErr', false); b.disabled = true; text('mSave', 'Updating…');
  try {
    const st = $('#mStage').value, id = $('#mApp').value, r = await api('/api/clip/stage', { appId: id, stage: st, date: $('#mDate').value, due: $('#mDue').value });
    S.undo = { id: r.clip.id, appId: id, stage: st, date: r.clip.date }; show('undo');
    done(`Marked as ${STAGE[st]}`, `${r.clip.company} · ${r.clip.role}`, r.open);
  } catch (x) { text('mErr', isOffline(x) ? NET : x.message); show('mErr'); syncMail(); }
}
async function undo() {
  const b = $('#undo'); b.disabled = true;
  try { await api('/api/clip/unstage', S.undo); text('doneTitle', 'Undone'); b.hidden = true; } catch (e) { text('doneTitle', isOffline(e) ? NET : e.message); b.disabled = false; }
}

/* ---------- settings ---------- */
function settings(on) {
  show('set', on); show('main', !on); show('back', on); show('logo', !on); show('toSet', !on); show('openTracker', !on);
  text('ttl', on ? 'Settings' : 'Internship Tracker'); (on ? $('#back') : $('#toSet')).focus();
}
/* The permission question must come from this press. The switch is stored first because Chrome may close the popup while
   it asks; the background worker finishes when the answer arrives. */
async function flip(box, pref, sites) {
  let on = box.checked; store.set(pref, on);
  if (on) on = await chrome.permissions.request({ origins: sites }).catch(() => false) || (pref === 'jobs' && !!S.jobs);
  store.set(pref, on); box.checked = on; S[pref] = on;
  await chrome.runtime.sendMessage({ type: 'iat-sync' }).catch(() => {});
  if (!on) await chrome.permissions.remove({ origins: sites }).catch(() => {});
  tip();
}
async function switches() {
  await chrome.runtime.sendMessage({ type: 'iat-sync' }).then((v) => { S.jobs = !!(v && v.jobs); S.mailOn = !!(v && v.mail); S.left = (v && v.jobsLeft) || 0; }).catch(() => {});
  $('#jobs').checked = !!S.jobs; $('#mailOn').checked = !!S.mailOn; show('more', S.jobs && S.left > 0); text('moreT', `${S.left} more job site${S.left === 1 ? '' : 's'} can be covered`); tip();
}
function tip() {
  const mail = S.mail && !S.mailOn, job = !S.mail && S.view === 'f' && !S.jobs;
  show('tip', S.online && (mail || job)); text('tipT', mail ? 'Do this when I open an email' : 'Recognize job postings for me');
}

/* ---------- start ---------- */
async function answer() {
  if (S.mail) { await showMail(); return; }
  if (S.view !== 'f') { await formCheck(); return; }
  draw(); if (!val('company') || !val('role')) $('#edit').open = true;
  await Promise.all([check(), formCheck()]); if (S.autoRead && S.claude && needsClaude()) readWithClaude();
  if (!val('company') || !val('role')) (val('company') ? $('#role') : $('#company')).focus();
}
/* Not running, or not allowed yet: keep looking, so the popup is ready the moment you fix it. */
setInterval(async () => { if (S.online || !document.body.dataset.ready || S.trying) return; S.trying = true; await connect(); if (S.online) { await answer(); tip(); } S.trying = false; }, 2500);
(async () => {
  S.base = String(await store.get('base', S.base)).replace(/\/+$/, ''); $('#base').value = S.base;
  try { chrome.commands.getAll((cs) => { const c = (cs || []).find((x) => x.name === '_execute_action'); if (c && c.shortcut) text('kbd', c.shortcut); }); } catch (_) { /* ignore */ }
  S.analyze = await store.get('analyze', true); S.autoRead = await store.get('autoRead', false); $('#analyze').checked = S.analyze; $('#autoRead').checked = S.autoRead;
  await Promise.all([connect(), readPage()]); await answer();
  document.body.dataset.ready = '1';
  await switches();
})();

$('#f').addEventListener('submit', (e) => { e.preventDefault(); submit(S.status); });
$('#readIt').addEventListener('click', readIt);
$('#applied').addEventListener('click', () => submit('applied'));
$('#f').addEventListener('input', (e) => { if (e.target.id) S.edited.add(e.target.id); draw(); });
$('#track').addEventListener('change', () => { S.trackTouched = true; });
for (const id of ['company', 'role', 'location']) $('#' + id).addEventListener('change', check);
$('#url').addEventListener('change', () => { S.url = val('url'); check(); });
$('#byHand').addEventListener('click', byHand);
$('#moreF').addEventListener('click', () => { S.allFields = true; const first = document.querySelector('#edit .group .row[hidden] input, #edit .group .row[hidden] select'); document.querySelectorAll('#edit .group .row').forEach((r) => { r.hidden = false; }); show('moreF', false); if (first) first.focus(); });
$('#readEmbed').addEventListener('click', readEmbed);
$('#readAi').addEventListener('click', readWithClaude);
$('#mail').addEventListener('submit', saveMail);
$('#mail').addEventListener('change', syncMail);
$('#mNew').addEventListener('click', () => {
  const r = M.r || {}; view('f'); $('#edit').open = true;
  $('#company').value = (r.options && r.options[0] && r.options[0].company) || ''; $('#role').value = r.role || ''; if (r.stage === 'applied') S.status = 'applied';
  S.url = ''; S.edited.add('company').add('role'); draw(); check(); ($('#company').value ? $('#role') : $('#company')).focus();
});
$('#undo').addEventListener('click', undo);
$('#toSet').addEventListener('click', () => settings(true));
$('#back').addEventListener('click', () => settings(false));
$('#jobs').addEventListener('change', () => flip($('#jobs'), 'jobs', JOB_SITES));
$('#mailOn').addEventListener('change', () => flip($('#mailOn'), 'mail', MAIL_SITES).then(() => { S.mailOn = $('#mailOn').checked; tip(); }));
$('#moreOn').addEventListener('click', () => { $('#jobs').checked = true; flip($('#jobs'), 'jobs', JOB_SITES).then(switches); });
$('#tipOn').addEventListener('click', () => $(S.mail ? '#mailOn' : '#jobs').click());
$('#analyze').addEventListener('change', () => { S.analyze = $('#analyze').checked; store.set('analyze', S.analyze); });
$('#autoRead').addEventListener('change', () => { S.autoRead = $('#autoRead').checked; store.set('autoRead', S.autoRead); });
$('#saveBase').addEventListener('click', async () => { S.base = (val('base') || DEF_BASE).replace(/\/+$/, ''); store.set('base', S.base); const b = $('#saveBase'); b.textContent = 'Checking…'; await connect(); b.textContent = S.online ? 'Saved ✓' : 'Not found'; setTimeout(() => { b.textContent = 'Save'; }, 1800); if (S.online) answer(); });
/* Return presses the main button: from anywhere with ⌘, or when nothing is focused. */
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !S.busy && $('#done').hidden && $('#set').hidden && (e.metaKey || e.ctrlKey || e.target === document.body)) { e.preventDefault(); if (S.view === 'f') submit(S.status); else if (S.view === 'mail') $('#mail').requestSubmit(); } });
const openTracker = (e) => { e.preventDefault(); chrome.tabs.create({ url: S.base }); window.close(); };
for (const id of ['openTracker', 'openTracker2', 'openTracker3']) $('#' + id).addEventListener('click', openTracker);
text('extId', chrome.runtime.id.slice(-6));
$('#close').addEventListener('click', () => window.close());
