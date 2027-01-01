/* The background worker. It does four things, each only after you asked for it:
     - right-click a job link: saves that job without opening it;
     - "Job postings" on: reads a posting you open on the allowed job sites, marks the icon (+ new, ✓ tracked), and for
       internships shows a card with Add; records an application when you submit it (submitted.js);
     - "Email" on: reads the message you open in Gmail or Outlook. A clear result is applied, with Undo; an unclear one asks.
   Everything goes to your own tracker on this computer and nowhere else. */
import { extractJob } from './extract.js';
import { readEmail } from './email.js';
import { APPLY_SITES, DEF_BASE, JOB_SITES, MAIL_SITES, STAGE, call, clipBody, day, deciding, isIntern, isOffline, isPosting, payText } from './clip.js';

const MENU_LINK = 'iat-add-link', MENU_PAGE = 'iat-add-page';
const getSync = (k, d) => new Promise((r) => { try { chrome.storage.sync.get({ [k]: d }, (v) => r(v[k])); } catch (_) { r(d); } });
const session = { get: async (k) => (await chrome.storage.session.get(k))[k], set: (k, v) => chrome.storage.session.set({ [k]: v }) };
const base = async () => String(await getSync('base', DEF_BASE)).replace(/\/+$/, '');
const post = async (path, body) => call(await base(), path, body);
const jobUrl = async (id) => `${await base()}/#job/${encodeURIComponent(id)}`;

/* ---------- the note and the card, drawn in the page ---------- */
async function look() {
  try { const r = await call(await base(), '/api/clip/ping'); return r.look || 'system'; } catch (_) { return 'system'; }
}
/* A confirmation page that moves on by itself takes the note with it: then the next page shows it again, once. */
const LAST = new Map();
chrome.tabs.onUpdated.addListener((tabId, info) => {
  const l = LAST.get(tabId); if (!l || info.status !== 'complete') return;
  LAST.delete(tabId); const gone = Date.now() - l.at; if (gone > 400 && gone < 4000) show(tabId, Object.assign({}, l.card, { again: true })).then(() => LAST.delete(tabId));
});
chrome.tabs.onRemoved.addListener((tabId) => LAST.delete(tabId));
async function show(tabId, card, frameId = 0) {
  const args = [Object.assign({ look: await look() }, card)];
  if (card.mini) LAST.set(tabId, { card, at: Date.now() });
  return chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, func: drawCard, args }).catch(() => {});
}
/* Tabs whose page just recorded an application. The same page is also read as a possible posting; finding none there must
   not wipe the check mark. Another page in the tab starts clean. */
const DONE = new Set();
chrome.tabs.onUpdated.addListener((tabId, info) => { if (info.status === 'loading') DONE.delete(tabId); });
chrome.tabs.onRemoved.addListener((tabId) => DONE.delete(tabId));
const badge = (tabId, text, title) => {
  if (!text && DONE.has(tabId)) return;
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#2B6CA3' }).catch(() => {}); chrome.action.setBadgeTextColor({ tabId, color: '#FFFFFF' }).catch(() => {});
  chrome.action.setBadgeText({ tabId, text }).catch(() => {}); chrome.action.setTitle({ tabId, title: title || 'Internship Tracker' }).catch(() => {});
};
/* Shown or answered before? Only a short fingerprint is kept (the last 400), never the page or the email. */
const print = (s) => { let h = 5381, g = 52711; for (let i = 0; i < s.length; i++) { h = (h * 33) ^ s.charCodeAt(i); g = (g * 31) ^ s.charCodeAt(i); } return (h >>> 0).toString(36) + (g >>> 0).toString(36); };
async function seen(kind, key, add) {
  const f = print(kind + key), { memo = [] } = await chrome.storage.local.get('memo');
  if (add && !memo.includes(f)) await chrome.storage.local.set({ memo: memo.concat(f).slice(-400) });
  return memo.includes(f);
}

/* ---------- a posting you opened ---------- */
/* Reading takes a moment. If you moved on meanwhile, the answer is about a page you no longer see. */
const still = async (tab) => { const t = await chrome.tabs.get(tab.id).catch(() => null); return !!t && t.url === tab.url; };
async function readTab(tab, func) { const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func }); return r && r.result; }
async function seePosting(tab) {
  const j = await readTab(tab, extractJob);
  if (j) j.pageUrl = tab.url;
  if (!isPosting(j)) { badge(tab.id, ''); return false; }
  await session.set('read:' + tab.id, { company: j.company, role: j.role, url: j.url || tab.url, at: Date.now() }); // in case the application is finished on another site
  const url = j.url || tab.url, r = await post('/api/clip/check', { url, company: j.company, role: j.role, location: j.location });
  if (!await still(tab)) return false;
  if (r.match) { badge(tab.id, '✓', `In your tracker: ${r.match.status === 'applied' ? 'Applied' : STAGE[r.match.status] || 'Saved'}`); return true; }
  badge(tab.id, '+', 'Add this job to Internship Tracker');
  if (!isIntern(j) || await seen('job', r.url || url)) return true;
  await session.set('job:' + tab.id, { job: Object.assign({}, j, { pageText: '' }), url, track: r.track, key: r.url || url });
  await show(tab.id, { title: j.role, sub: [j.company, (j.location || '').split(';')[0]].filter(Boolean).join(' · '), stay: true, about: 1,
    facts: deciding(j.signals || {}, r, { deadline: j.deadline && ['Deadline', '', day(j.deadline)], pay: payText(j.pay) }),
    acts: [['add', 'Add to tracker', true], ['applied', 'Already applied']] });
  return true;
}
async function addFromCard(tab, status) {
  const s = await session.get('job:' + tab.id); if (!s) return;
  const j = s.job;
  try {
    const analyze = await getSync('analyze', true);
    const r = await post('/api/clip', clipBody(j, Object.assign({}, j, { url: s.url, track: s.track, status }), { analyze }));
    await seen('job', s.key, true); badge(tab.id, '✓', 'In your tracker');
    const id = r.status === 409 ? r.match && r.match.id : r.clip.id;
    await show(tab.id, { kind: 'ok', title: r.status === 409 ? 'Already in your tracker' : status === 'applied' ? 'Added as Applied' : 'Added to your tracker', sub: `${j.company} · ${j.role}`, open: id ? await jobUrl(id) : '' });
  } catch (e) { await show(tab.id, fail(e, 'Not added')); }
}
const fail = (e, title) => (isOffline(e) ? { kind: 'err', title: 'The tracker is not running', sub: 'Start it, then try again.' } : { kind: 'err', title, sub: e.message });

/* ---------- an email you opened ---------- */
const ABOUT_JOBS = /\b(appl(?:y|ied|ying|ication|icant)|candida(?:te|cy)|interview|assessment|hackerrank|codesignal|offer letter|recruit|position|internship)\b/i;
async function seeEmail(tab) {
  const m = await readTab(tab, readEmail);
  if (!m || !m.open) { badge(tab.id, ''); return false; }
  /* Mail that has nothing to do with applications goes nowhere, not even to your own tracker. */
  if (!ABOUT_JOBS.test(`${m.subject} ${m.text.slice(0, 4000)}`)) { badge(tab.id, ''); return true; }
  const key = [m.subject, m.from, m.date, m.text.length].join('|');
  const r = await post('/api/clip/email', { subject: m.subject, from: m.from, fromName: m.fromName, date: m.date, text: m.text });
  const o = r.options.find((x) => x.id === r.pick);
  if (o && r.stage && !o.change) { badge(tab.id, '✓', `${o.company}: ${STAGE[o.status]}`); return true; }
  if (!r.stage || !(r.sure || r.options.some((x) => x.change))) { badge(tab.id, ''); return true; }
  if (await seen('mail', key)) return true;
  if (!await still(tab)) return false;
  if (r.sure) {
    const c = await post('/api/clip/stage', { appId: o.id, stage: r.stage, date: r.date, due: r.due, auto: true });
    await seen('mail', key, true); badge(tab.id, '✓', `${o.company}: ${STAGE[r.stage]}`);
    await session.set('stage:' + tab.id, { id: c.clip.id, appId: o.id, stage: r.stage, date: c.clip.date, was: o.status, company: o.company, role: o.role });
    await show(tab.id, { kind: 'ok', title: `Marked as ${STAGE[r.stage]}`, sub: `${o.company} · ${o.role}`, quote: r.because, open: c.open, stay: 20, acts: [['undo', 'Undo']],
      facts: r.due ? [['Assessment due', '', day(r.due)]] : [] });
    return true;
  }
  badge(tab.id, '?', 'Choose which application this email is about');
  await session.set('ask:' + tab.id, key);
  await show(tab.id, { title: `${STAGE[r.stage]}: which application?`, sub: (o || r.options[0]).company, quote: r.because, stay: true, about: 1, acts: [['choose', 'Choose…', true]] });
  return true;
}
async function undoStage(tab) {
  const s = await session.get('stage:' + tab.id); if (!s) return;
  try { await post('/api/clip/unstage', s); badge(tab.id, ''); await show(tab.id, { kind: 'ok', title: 'Undone', sub: `${s.company} · ${s.role} is ${STAGE[s.was]} again` }); }
  catch (e) { await show(tab.id, fail(e, 'Not undone')); }
}

/* ---------- the two switches ----------
   Each registers its script on the sites Chrome says you allowed, and removes it when the switch or the permission goes. */
const SCRIPTS = [{ id: 'iat-watch-jobs', pref: 'jobs', sites: JOB_SITES, js: ['watch.js'] }, { id: 'iat-submitted', pref: 'jobs', sites: APPLY_SITES, js: ['submitted.js'], allFrames: true }, { id: 'iat-watch-mail', pref: 'mail', sites: MAIL_SITES, js: ['watch.js'] }];
async function syncSites() {
  const old = await getSync('detectSubmit', null); // 1.x: "Record applications when I submit them"
  if (old !== null) { if (old) await chrome.storage.sync.set({ jobs: true }); await chrome.storage.sync.remove('detectSubmit'); }
  const out = {};
  for (const s of SCRIPTS) {
    const on = await getSync(s.pref, false), ok = [];
    if (on) for (const o of s.sites) if (await chrome.permissions.contains({ origins: [o] }).catch(() => false)) ok.push(o);
    const have = (await chrome.scripting.getRegisteredContentScripts({ ids: [s.id] }).catch(() => []))[0];
    if (have && (have.matches || []).slice().sort().join() !== ok.slice().sort().join()) await chrome.scripting.unregisterContentScripts({ ids: [s.id] }).catch(() => {});
    if (ok.length && (!have || (have.matches || []).slice().sort().join() !== ok.slice().sort().join())) await chrome.scripting.registerContentScripts([{ id: s.id, matches: ok, js: s.js, runAt: 'document_idle', allFrames: !!s.allFrames, persistAcrossSessions: true }]).then(async () => {
      /* Pages already open get it now, so a switch works without reloading them. */
      for (const t of await chrome.tabs.query({ url: ok })) chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: !!s.allFrames }, files: s.js }).catch(() => {});
    }).catch(() => {});
    out[s.pref] = ok.length > 0; if (s.id !== 'iat-submitted') out[s.pref + 'Left'] = on ? s.sites.length - ok.length : 0;
  }
  return out;
}
globalThis.syncSites = syncSites;
chrome.runtime.onStartup.addListener(syncSites);
chrome.permissions.onRemoved.addListener(syncSites);
chrome.permissions.onAdded.addListener(syncSites); // Chrome may close the popup while it asks
chrome.runtime.onInstalled.addListener(() => {
  syncSites();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_LINK, title: 'Add this job to Internship Tracker', contexts: ['link'] });
    chrome.contextMenus.create({ id: MENU_PAGE, title: 'Add this page to Internship Tracker', contexts: ['page', 'selection'] });
  });
});

/* ---------- messages ---------- */
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || sender.id !== chrome.runtime.id) return;
  if (msg.type === 'iat-sync') { syncSites().then(reply); return true; }
  if (msg.type === 'iat-saved' && msg.tab) { badge(msg.tab, '✓', 'In your tracker'); chrome.scripting.executeScript({ target: { tabId: msg.tab }, func: () => { const c = document.getElementById('iat-toast'); if (c) c.remove(); } }).catch(() => {}); return; }
  const tab = sender.tab; if (!tab || !tab.id) return;
  if (msg.type === 'iat-page') { seePosting(tab).then((done) => reply({ done }), () => { badge(tab.id, ''); reply({ done: false }); }); return true; }
  if (msg.type === 'iat-mail') { seeEmail(tab).then((done) => reply({ done }), () => { badge(tab.id, ''); reply({ done: false }); }); return true; }
  if (msg.type === 'iat-submitted') { applicationSent(msg.job || {}, tab, sender.frameId || 0); return; }
  if (msg.type === 'iat-act' && (msg.act === 'was' || msg.act === 'not')) { answerSent(msg.act, tab, sender.frameId || 0); return; }
  if (msg.type === 'iat-act') {
    if (msg.act === 'add') addFromCard(tab, 'saved'); else if (msg.act === 'applied') addFromCard(tab, 'applied');
    else if (msg.act === 'undo') undoStage(tab); else if (msg.act === 'choose') openPopup(null, tab);
    else if (msg.act === 'close') (async () => { if (msg.kind) return; const s = await session.get('job:' + tab.id), k = await session.get('ask:' + tab.id); if (s) await seen('job', s.key, true); if (k) await seen('mail', k, true); })();
  }
});

/* The posting read last in this tab, or in the one that opened it, within two hours. */
async function cameFrom(tab) {
  for (const id of [tab.id, tab.openerTabId]) { const r = id && await session.get('read:' + id); if (r && Date.now() - r.at < 2 * 60 * 60 * 1000) return r; }
  return null;
}
/* "Was it this job?" answered: yes records it, no opens the form. */
async function answerSent(act, tab, frame) {
  const s = await session.get('sent:' + tab.id); if (!s) return;
  if (act === 'not') { await openPopup(Object.assign({ status: 'applied' }, s.job, { company: s.job.company || '', role: s.job.role || '' }), tab); return; }
  try { await post('/api/clip/submitted', { appId: s.id }); DONE.add(tab.id); badge(tab.id, '✓', 'In your tracker'); await show(tab.id, { kind: 'ok', mini: true, title: SENT.marked, sub: `${s.company} · ${s.role}`, open: await jobUrl(s.id) }, frame); }
  catch (e) { await show(tab.id, fail(e, 'Not recorded'), frame); }
}

/* A submit button, then a confirmation, in the same tab (submitted.js). Recorded is one quiet note; only what needs you is a card. */
const SENT = { marked: 'Marked as Applied in your tracker', added: 'Added to your tracker as Applied', already: 'Already Applied in your tracker' };
async function applicationSent(j, tab, frame) {
  const note = (kind, title, sub, open) => show(tab.id, { kind, title, sub, open }, frame), b = await base();
  const done = (title, m, open) => { DONE.add(tab.id); badge(tab.id, '✓', title); return show(tab.id, { kind: 'ok', mini: true, title, sub: [m.company || j.company, m.role || j.role].filter(Boolean).join(' · '), open }, frame); };
  try {
    const r = await post('/api/clip/submitted', { company: j.company || '', role: j.role || '', url: j.url || '', source: j.source || '', analyze: await getSync('analyze', true), hint: await cameFrom(tab) });
    const m = r.match || {}, open = m.id ? await jobUrl(m.id) : r.open || b;
    if (r.result === 'confirm') {
      await session.set('sent:' + tab.id, { id: m.id, company: m.company, role: m.role, job: { company: j.company || '', role: j.role || '', url: j.url || '' } });
      return show(tab.id, { title: 'Application sent. Was it this job?', sub: `${m.company} · ${m.role}`, stay: true, acts: [['was', 'Yes, mark as applied', true], ['not', 'Another job']] }, frame);
    }
    if (r.status === 422) { await session.set('prefill', Object.assign({ at: Date.now(), status: 'applied' }, j)); return note('ask', 'Application sent', 'The page did not say which job it was. Click the Internship Tracker icon to add it as Applied.'); }
    if (r.result === 'ambiguous') { const opts = (m.options || []).map((o) => o.role).slice(0, 3).join(' / '); return note('ask', 'Application sent: which one was it?', `You track more than one similar role at ${j.company || 'this company'}${opts ? ` (${opts})` : ''}. Open the tracker and move the right one to Applied.`, `${b}/#table`); }
    if (r.result === 'already' || r.status === 409) return done(SENT.already, m, open);
    if (r.result === 'marked') return done(SENT.marked, m, open);
    return done(SENT.added, m, open);
  } catch (e) {
    return isOffline(e) ? note('err', 'Application sent, but the tracker is not running', 'Start it, then add this job with the extension icon.') : note('err', 'Not recorded', e.message);
  }
}

/* ---------- right-click ---------- */
/* Opens the popup under the toolbar icon (no new window). What the job card showed waits in session storage for it. */
async function openPopup(prefill, tab) {
  if (prefill) await session.set('prefill', Object.assign({ at: Date.now() }, prefill));
  try { await chrome.action.openPopup(); return; } catch (_) { /* not allowed here (Chrome older than 127) */ }
  if (tab && tab.id) show(tab.id, { kind: 'ask', title: 'One more click', sub: 'Click the Internship Tracker icon in the toolbar, or press Alt+Shift+J.' });
}
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === MENU_PAGE) { await openPopup(null, tab); return; }
  if (info.menuItemId !== MENU_LINK || !info.linkUrl) return;
  let card = { url: info.linkUrl, role: (info.selectionText || '').trim() };
  if (tab && tab.id && /^https?:/.test(tab.url || '')) {
    try {
      const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [info.frameId || 0] }, func: readCard, args: [info.linkUrl] });
      if (res && res.result) card = Object.assign(card, res.result);
    } catch (_) { /* page blocked: the form asks */ }
  }
  if (!card.company || !card.role) { await openPopup(Object.assign({}, card, { from: tab && tab.url ? new URL(tab.url).hostname : '' }), tab); return; }
  const note = (c) => tab && tab.id && show(tab.id, c);
  try {
    const analyze = await getSync('analyze', true);
    const r = await post('/api/clip', { company: card.company, role: card.role, location: card.location || '', url: card.url, posted: card.posted || '', status: 'saved',
      source: card.source || '', notes: 'Added from a link with the right-click menu.', description: '', analyze, fetchText: true });
    if (r.status === 409) { const m = r.match || {}; note({ kind: 'ok', title: 'Already in your tracker', sub: `${m.company || card.company} · ${m.role || card.role}`, open: m.id ? await jobUrl(m.id) : await base() }); return; }
    note({ kind: 'ok', title: 'Added to your tracker', sub: `${card.company} · ${card.role}`, open: r.open });
  } catch (e) { note(fail(e, 'Not added')); }
});

/* Runs in the page. Finds the link you right-clicked and reads the job card around it. Self-contained. */
function readCard(linkUrl) {
  const one = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const T = (e) => (e ? one(e.innerText || e.textContent) : '');
  const host = location.hostname.replace(/^www\./, '');
  const key = (u) => { try { const x = new URL(u, location.href); const li = x.pathname.match(/\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/) || [null, x.searchParams.get('currentJobId')]; return li[1] ? 'li:' + li[1] : (x.origin + x.pathname).replace(/\/+$/, ''); } catch (_) { return u; } };
  const want = key(linkUrl);
  const all = [...document.querySelectorAll('a[href]')];
  /* The exact link first: many boards share one path and differ only in the query (Indeed's /rc/clk?jk=...). */
  const a = all.find((x) => x.href === linkUrl) || all.find((x) => key(x.href) === want);
  const out = { url: linkUrl, role: '', company: '', location: '', posted: '', source: '' };
  const li = want.startsWith('li:') ? want.slice(3) : '';
  if (li) out.url = `https://www.linkedin.com/jobs/view/${li}/`;
  try { const jk = new URL(linkUrl).searchParams.get('jk'); if (jk && /indeed\./.test(new URL(linkUrl).hostname)) out.url = `https://${new URL(linkUrl).hostname}/viewjob?jk=${encodeURIComponent(jk)}`; } catch (_) { /* bad link */ }
  if (!a) return out;
  out.role = one((a.getAttribute('aria-label') || T(a)).split('\n')[0]).replace(/\s+with verification$/i, '').slice(0, 200);
  let card = a;
  for (let i = 0; i < 8 && card.parentElement; i++) {
    card = card.parentElement;
    if (card.matches('li, article, tr, [data-job-id], [data-occludable-job-id], [class*="job-card"], [class*="JobCard"], [class*="jobCard"], [class*="job_seen_beacon"], [data-testid*="job"]') && T(card).length > out.role.length + 3) break;
  }
  const pick = (sel) => { for (const s of sel) { const e = card.querySelector(s); const t = T(e); if (t && t !== out.role) return t.split('\n')[0]; } return ''; };
  out.company = pick(['.artdeco-entity-lockup__subtitle', '.job-card-container__primary-description', '.base-search-card__subtitle', '[data-testid="company-name"]', '.companyName',
    '[class*="EmployerProfile"]', '[class*="employer-name"]', '[class*="employerName"]', '[class*="company-name"]', '[class*="companyName"]', '[class*="CompanyName"]', '[data-testid*="company"]', '[class*="company"]']);
  out.location = pick(['.job-card-container__metadata-item', '.artdeco-entity-lockup__caption', '.job-search-card__location', '[data-testid="text-location"]', '.companyLocation',
    '[class*="location"]', '[class*="Location"]']);
  const tm = card.querySelector('time[datetime]'); if (tm && /^\d{4}-\d{2}-\d{2}/.test(tm.getAttribute('datetime'))) out.posted = tm.getAttribute('datetime').slice(0, 10);
  if (!out.company) {
    /* A company's own careers page lists only its jobs: the company is the site. */
    const site = one((document.querySelector('meta[property="og:site_name"]') || {}).content || '').replace(/\b(careers?|jobs?)\b.*$/i, '').trim();
    const lines = T(card).split(/\n| · /).map(one).filter((x) => x && x !== out.role && !/^\d|ago$|applicants?|promoted|easy apply|viewed|actively|remote|hybrid|on-?site|,\s*[A-Z]{2}\b/i.test(x));
    out.company = site || (lines[0] && lines[0].length < 60 ? lines[0] : '');
  }
  out.company = out.company.replace(/\s*[·•|].*$/, '').slice(0, 120);
  out.location = out.location.replace(/\s*\(.*?\)\s*$/, '').slice(0, 120);
  out.cardText = T(card).slice(0, 2000);
  out.source = /linkedin\.com$/.test(host) ? 'LinkedIn' : /indeed\./.test(host) ? 'Indeed' : /glassdoor\./.test(host) ? 'Glassdoor' : /joinhandshake\.com$/.test(host) ? 'Handshake' : /simplify\.jobs$/.test(host) ? 'Simplify' : host;
  return out;
}

/* Runs in the page: one small card in the top right corner, in its own shadow root so the page's styles cannot reach
   it. A note leaves after 7 seconds unless you point at it; a card with a question stays until you answer or close it.
   mini: "done, nothing to do" as one line and a name, like a macOS banner, with one quiet action.
   Only a real press counts (isTrusted), so a page cannot press Add for you. Self-contained. */
function drawCard(c) {
  const id = 'iat-toast', old = document.getElementById(id); if (old) old.remove();
  const host = document.createElement('div'); host.id = id; host.style.cssText = `all:initial;position:fixed;z-index:2147483647;top:${c.mini ? 16 : 72}px;right:16px`;
  const root = host.attachShadow({ mode: 'open' }), el = (t, cls, text) => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const dark = c.look === 'dark' || (c.look !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const css = new CSSStyleSheet(); css.replaceSync(`
    :host{--bg:#FFFFFF;--ink:#14283A;--mut:#4C6478;--line:#DCE7F0;--acc:#2B6CA3;--on:#FFFFFF;--soft:#E3EFF9;--softink:#1F5A8C;--good:#17694F;--warn:#8A4B12;--bad:#B3261E}
    .c.dark{--bg:#2A3C4B;--ink:#F2F8FC;--mut:#B9CCDA;--line:#435A6C;--acc:#A9D6FB;--on:#10202D;--soft:#3A5163;--softink:#E3F2FE;--good:#8CE1C6;--warn:#FFCA8A;--bad:#FF9A92}
    .c{box-sizing:border-box;width:316px;max-width:calc(100vw - 32px);padding:14px;border-radius:14px;background:var(--bg);color:var(--ink);border:.5px solid var(--line);box-shadow:0 10px 30px rgba(20,40,58,.18);font:13px/1.4 -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
    .h{display:grid;grid-template-columns:28px minmax(0,1fr) 24px;gap:10px;align-items:start}
    .i{display:block;width:28px;height:28px}
    b{display:block;font-weight:600;font-size:14px;line-height:1.3;overflow-wrap:anywhere}
    .s{display:block;color:var(--mut);overflow-wrap:anywhere}
    .ok b{color:var(--good)}.err b{color:var(--bad)}
    .x{all:unset;box-sizing:border-box;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;color:var(--mut);cursor:pointer}
    .x:hover{background:var(--soft)}
    dl{margin:12px 0 0;border-top:.5px solid var(--line)}
    dl div{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:.5px solid var(--line)}
    dl div:last-child{border-bottom:0;padding-bottom:0}
    dt{color:var(--mut)}dd{margin:0;font-weight:500;text-align:right}.yes{color:var(--good)}.warn{color:var(--warn)}.no{color:var(--bad)}
    q{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:10px 0 0;color:var(--mut);quotes:"“" "”"}
    .a{display:flex;gap:8px;align-items:center;margin-top:12px}
    .a button,.a a{all:unset;box-sizing:border-box;cursor:pointer;min-height:30px;padding:0 12px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-weight:500;background:var(--soft);color:var(--softink)}
    .a .p{background:var(--acc);color:var(--on);font-weight:600;flex:1}
    .a [disabled]{opacity:.6;cursor:default}
    button:focus-visible,a:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
    .mini{width:auto;min-width:280px;max-width:min(400px,calc(100vw - 32px));padding:10px 8px 10px 12px;border-radius:16px;box-shadow:0 1px 2px rgba(20,40,58,.10),0 8px 24px rgba(20,40,58,.16);display:flex;align-items:center;gap:10px;transition:opacity .16s ease-out}
    .mini .i{flex:none;width:32px;height:32px}.mini .i circle{stroke:var(--bg)}
    .mini>div:nth-child(2){flex:1;min-width:0}
    .mini b{font-size:13px;color:var(--ink)}.mini .s{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mini .v{all:unset;flex:none;cursor:pointer;padding:5px 10px;border-radius:8px;font-weight:500;color:var(--softink)}.mini .v:hover{background:var(--soft)}
    .mini .x{flex:none}.mini.bye{opacity:0}
    @media (prefers-reduced-motion:no-preference){.c{animation:in .18s ease-out}.mini{animation:slide .26s cubic-bezier(.2,.8,.2,1)}.again{animation:none}@keyframes slide{from{opacity:0;transform:translateX(24px)}}@keyframes in{from{opacity:0;transform:translateY(-6px)}}}`); root.adoptedStyleSheets = [css]; // works under any page's content rules
  const box = el('div', `c ${c.kind || ''}${dark ? ' dark' : ''}${c.mini ? ' mini' : ''}${c.again ? ' again' : ''}`); box.setAttribute('role', c.acts && c.acts.length ? 'region' : 'status'); box.setAttribute('aria-label', 'Internship Tracker');
  const h = el('div', 'h'), img = el('div', 'i');
  img.innerHTML = '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><rect width="28" height="28" rx="7" fill="#8BB7DB"/><path d="M6 9a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H8a2 2 0 01-2-2z" fill="#2F6594"/><path d="M9 8.5h8.5l2 2V17H9z" fill="#F7F9FB"/><path d="M6 13c5 3 11 3 16 0v6a2 2 0 01-2 2H8a2 2 0 01-2-2z" fill="#4E88B8"/></svg>';
  /* The check is part of the drawing: a page's own rules may forbid images, never lines. */
  if (c.mini) { const v = img.firstChild; v.setAttribute('viewBox', '0 0 32 32'); v.setAttribute('width', '32'); v.setAttribute('height', '32'); v.insertAdjacentHTML('beforeend', '<circle cx="24" cy="24" r="7" fill="#17694F" stroke-width="2"/><path d="M21 24.2l2.1 2.1 4-4.4" fill="none" stroke="#FFFFFF" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'); }
  const tx = el('div'); tx.append(el('b', '', c.title), el('span', 's', c.sub || ''));
  const x = el('button', 'x'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.innerHTML = '<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg>';
  if (c.mini) { box.append(img, tx); if (c.open) { const v = el('a', 'v', 'View'); v.href = c.open; v.target = '_blank'; v.rel = 'noopener'; v.setAttribute('aria-label', 'View in Internship Tracker'); box.append(v); } box.append(x); tx.lastChild.title = c.sub || ''; }
  else { h.append(img, tx, x); box.append(h); }
  const say = (act) => { try { chrome.runtime.sendMessage({ type: 'iat-act', act, kind: c.kind || '' }); } catch (_) { /* extension reloaded */ } };
  if ((c.facts || []).length) { const dl = el('dl'); for (const [k, tone, v] of c.facts) { const d = el('div'); d.append(el('dt', '', k), el('dd', tone, v)); dl.append(d); } box.append(dl); }
  if (c.quote) box.append(el('q', '', c.quote));
  if ((c.acts || []).length || (c.open && !c.mini)) {
    const a = el('div', 'a');
    for (const [act, label, main] of c.acts || []) {
      const b = el('button', main ? 'p' : '', label); b.type = 'button';
      b.addEventListener('click', (e) => { if (!e.isTrusted) return; a.querySelectorAll('button').forEach((y) => { y.disabled = true; }); b.textContent = { add: 'Adding…', applied: 'Adding…', undo: 'Undoing…' }[act] || label; say(act); if (act === 'choose') host.remove(); });
      a.append(b);
    }
    if (c.open) { const l = el('a', '', 'Open in tracker'); l.href = c.open; l.target = '_blank'; l.rel = 'noopener'; a.append(l); }
    box.append(a);
  }
  x.addEventListener('click', (e) => { if (e.isTrusted) say('close'); if (c.mini) shut(); else host.remove(); });
  if (c.about) host.dataset.about = '1';
  root.append(box); document.documentElement.append(host);
  /* Sites that build themselves in the browser (Greenhouse's new job pages) may throw out what they did not draw while
     they start. The note is put back, at most five times; removed by us, it stays away. */
  let gone = false, back = 0; const shut = () => { gone = true; keep.disconnect(); host.remove(); };
  const keep = new MutationObserver(() => { if (gone || host.isConnected) return; if (document.getElementById(id) || ++back > 5) return keep.disconnect(); box.classList.add('again'); document.documentElement.append(host); });
  if (c.mini) keep.observe(document, { childList: true, subtree: true });
  if (c.stay !== true) { let t = 0; const go = () => { clearTimeout(t); t = setTimeout(() => { if (!c.mini) return host.remove(); box.classList.add('bye'); setTimeout(shut, 180); }, (c.stay || 7) * 1000); }; box.addEventListener('pointerenter', () => clearTimeout(t)); box.addEventListener('focusin', () => clearTimeout(t)); box.addEventListener('pointerleave', go); go(); }
}
