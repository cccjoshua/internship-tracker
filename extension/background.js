/* Right-click menu: add a job from a link (search results, job lists, emails) without opening it.
   Reads the job card around the link in the page you clicked on (activeTab, granted by the click), saves the clip
   to your tracker and shows a short note in the page. When the card does not name the company or role, it opens the
   usual form with what it found, so nothing is saved half-filled. */
const DEF_BASE = 'http://127.0.0.1:8765';
const MENU_LINK = 'iat-add-link', MENU_PAGE = 'iat-add-page';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_LINK, title: 'Add this job to Internship Tracker', contexts: ['link'] });
    chrome.contextMenus.create({ id: MENU_PAGE, title: 'Add this page to Internship Tracker', contexts: ['page', 'selection'] });
  });
});

const getSync = (k, d) => new Promise((r) => { try { chrome.storage.sync.get({ [k]: d }, (v) => r(v[k])); } catch (_) { r(d); } });

async function api(base, path, body) {
  const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-IAT-Client': 'extension' }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (_) { /* not JSON */ }
  if (!r.ok && r.status !== 409) throw new Error((j && j.error) || `Tracker answered ${r.status}`);
  return Object.assign({ status: r.status }, j);
}

/* Opens the extension's own popup under its toolbar icon (no new window). What the job card showed waits in session
   storage for the popup to pick up. If Chrome refuses (older than 127), a note asks for one click on the icon. */
async function openPopup(prefill, tab) {
  if (prefill) await chrome.storage.session.set({ prefill: Object.assign({ at: Date.now() }, prefill) });
  try { await chrome.action.openPopup(); return; } catch (_) { /* not allowed here */ }
  if (tab && tab.id) chrome.scripting.executeScript({ target: { tabId: tab.id }, func: toast, args: ['dup', 'One more click', 'Click the Internship Tracker icon in the toolbar (or press Alt+Shift+J) to finish adding this job.', ''] }).catch(() => {});
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === MENU_PAGE) { await openPopup(null, tab); return; }
  if (info.menuItemId !== MENU_LINK || !info.linkUrl) return;
  const base = String(await getSync('base', DEF_BASE)).replace(/\/+$/, '');
  let card = { url: info.linkUrl, role: (info.selectionText || '').trim() };
  if (tab && tab.id && /^https?:/.test(tab.url || '')) {
    try {
      const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [info.frameId || 0] }, func: readCard, args: [info.linkUrl] });
      if (res && res.result) card = Object.assign(card, res.result);
    } catch (_) { /* page blocked: the form asks */ }
  }
  if (!card.company || !card.role) { await openPopup(Object.assign({}, card, { from: tab && tab.url ? new URL(tab.url).hostname : '' }), tab); return; }
  const note = (kind, title, sub, open) => tab && tab.id && chrome.scripting.executeScript({ target: { tabId: tab.id }, func: toast, args: [kind, title, sub, open || ''] }).catch(() => {});
  try {
    const analyze = await getSync('analyze', true);
    const r = await api(base, '/api/clip', { company: card.company, role: card.role, location: card.location || '', url: card.url, posted: card.posted || '', status: 'saved',
      source: card.source || '', notes: 'Added from a link with the right-click menu.', description: '', analyze, fetchText: true });
    if (r.status === 409) { const m = r.match || {}; note('dup', 'Already in your tracker', `${m.company || card.company} · ${m.role || card.role}`, m.id ? `${base}/#job/${encodeURIComponent(m.id)}` : base); return; }
    note('ok', 'Saved to Internship Tracker', `${card.company} · ${card.role}${analyze ? ' · Claude will read and analyze it' : ''}`, r.open);
  } catch (e) {
    note('err', /fetch|network|Failed/i.test(e.message) ? 'The tracker is not running' : 'Not saved', /fetch|network|Failed/i.test(e.message) ? 'Start it, then try again.' : e.message, '');
  }
});

/* ---- Record applications when you submit them (off until turned on in the popup) ----
   The popup asks Chrome for these sites once; submitted.js then runs there and reports a submit-then-confirmation.
   Turning it off removes the script and gives the sites back. */
const SUBMIT_SITES = ['https://*.greenhouse.io/*', 'https://*.lever.co/*', 'https://*.ashbyhq.com/*', 'https://*.myworkdayjobs.com/*', 'https://*.myworkdaysite.com/*',
  'https://*.icims.com/*', 'https://*.smartrecruiters.com/*', 'https://*.jobvite.com/*', 'https://*.workable.com/*', 'https://*.joinhandshake.com/*', 'https://www.linkedin.com/*'];
const SUBMIT_ID = 'iat-submitted';
async function syncSubmitScript() {
  const on = await getSync('detectSubmit', false);
  let granted = false; try { granted = await chrome.permissions.contains({ origins: SUBMIT_SITES }); } catch (_) { /* old Chrome */ }
  const have = (await chrome.scripting.getRegisteredContentScripts({ ids: [SUBMIT_ID] }).catch(() => [])).length > 0;
  if (on && granted && !have) await chrome.scripting.registerContentScripts([{ id: SUBMIT_ID, matches: SUBMIT_SITES, js: ['submitted.js'], runAt: 'document_idle', allFrames: true, persistAcrossSessions: true }]).catch(() => {});
  if (!(on && granted) && have) await chrome.scripting.unregisterContentScripts({ ids: [SUBMIT_ID] }).catch(() => {});
  return on && granted;
}
chrome.runtime.onStartup.addListener(syncSubmitScript);
chrome.runtime.onInstalled.addListener(syncSubmitScript);
chrome.permissions.onRemoved.addListener(syncSubmitScript);

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.type === 'iat-sync-submit') { syncSubmitScript().then((v) => reply({ on: v })); return true; }
  if (!msg || msg.type !== 'iat-submitted' || !sender.tab || !sender.tab.id) return;
  const tab = sender.tab, frame = sender.frameId || 0;
  (async () => {
    const note = (kind, title, sub, open) => chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frame] }, func: toast, args: [kind, title, sub, open || ''] }).catch(() => {});
    const base = String(await getSync('base', DEF_BASE)).replace(/\/+$/, '');
    const j = msg.job || {}, what = [j.company, j.role].filter(Boolean).join(' · ');
    try {
      const r = await fetch(base + '/api/clip/submitted', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-IAT-Client': 'extension' },
        body: JSON.stringify({ company: j.company || '', role: j.role || '', url: j.url || '', source: j.source || '', analyze: await getSync('analyze', true) }) });
      const b = await r.json().catch(() => ({}));
      const m = b.match || {}, open = m.id ? `${base}/#job/${encodeURIComponent(m.id)}` : b.open || base;
      if (r.status === 422) { await chrome.storage.session.set({ prefill: Object.assign({ at: Date.now(), status: 'applied' }, j) }); note('dup', 'Application sent', 'The page did not say which job it was. Click the Internship Tracker icon to add it as Applied.'); return; }
      if (!r.ok && r.status !== 409) throw new Error(b.error || `Tracker answered ${r.status}`);
      if (b.result === 'ambiguous') { const opts = ((m.options) || []).map((o) => o.role).slice(0, 3).join(' / '); note('dup', 'Application sent: which one was it?', `You track more than one similar role at ${j.company || 'this company'}${opts ? ` (${opts})` : ''}. Open the tracker and move the right one to Applied.`, `${base}/#table`); return; }
      if (b.result === 'already' || r.status === 409) note('dup', 'Already recorded', `${m.company || j.company} · ${m.role || j.role} is already marked as applied.`, open);
      else if (b.result === 'marked') note('ok', 'Recorded as applied', `${m.company || j.company} · ${m.role || j.role} moved to Applied in your tracker.`, open);
      else note('ok', 'Added as applied', `${what || 'This job'} is now in your tracker as Applied today.`, open);
    } catch (e) {
      note('err', /fetch|network|Failed/i.test(e.message) ? 'Application sent, but the tracker is not running' : 'Not recorded', /fetch|network|Failed/i.test(e.message) ? 'Start it, then add this job with the extension icon.' : e.message, '');
    }
  })();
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

/* Runs in the page: a short note in the corner, removed after a few seconds. Self-contained. */
function toast(kind, title, sub, open) {
  const id = 'iat-toast'; const old = document.getElementById(id); if (old) old.remove();
  const box = document.createElement('div'); box.id = id; box.setAttribute('role', 'status');
  const c = { ok: '#1d7a35', dup: '#0066cc', err: '#b3261e' }[kind] || '#333';
  box.style.cssText = `position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:340px;padding:12px 14px;border-radius:12px;background:#fff;color:#1d1d1f;box-shadow:0 6px 24px rgba(0,0,0,.18);font:13px/1.4 -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;border-left:4px solid ${c}`;
  const b = document.createElement('b'); b.textContent = title; b.style.cssText = `display:block;color:${c};margin-bottom:2px`;
  const s = document.createElement('div'); s.textContent = sub;
  box.append(b, s);
  if (open) { const l = document.createElement('a'); l.href = open; l.target = '_blank'; l.rel = 'noopener'; l.textContent = 'Open in tracker →'; l.style.cssText = 'display:inline-block;margin-top:6px;color:#0066cc;text-decoration:none'; box.append(l); }
  document.documentElement.append(box);
  setTimeout(() => box.remove(), 5000);
}
