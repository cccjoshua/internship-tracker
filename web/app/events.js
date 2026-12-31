/* Internship Tracker page · Listing actions, notifications, theme and event handlers.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- listings actions ---------- */
function trackListings(ids, status) {
  const L = scored(); const added = [];
  checkpoint();
  for (const id of ids) {
    const l = L.find((x) => x.id === id); if (!l || l.dup) continue;
    const tr = TRACKS.includes(l.t) ? l.t : inferTrack(l.role);
    const note = [`Estimated match ${l.total} when tracked.`, sponsorRecords(l).length ? `${sponsorRecords(l).join('; ')}.` : '', (l.flags || []).length ? `Flags: ${l.flags.join(', ')}.` : '',
      l.matched.length ? `Skills to highlight: ${l.matched.join(', ')}.` : '', l.missing.length ? `Not on resume: ${l.missing.join(', ')}.` : ''].filter(Boolean).join(' ');
    const a = blankApp({ company: l.company, role: l.role, track: tr, location: l.location, url: safeUrl(l.url), posted: l.posted, deadline: l.deadline || '', sponsor: l.sponsor, sample: l.sample, priority: l.total >= 80 ? 3 : l.total >= 65 ? 2 : 1, notes: note, score: l.total, est: l.priority, listingId: l.id, history: [{ s: 'saved', d: iso(TODAY) }] });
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
   button does not keep retrying them; their own row offers Paste instead of Analyze. */
async function analyzeRun(xs) {
  if (!HOOKS.analyzeListings) return;
  if (UI.analyzing) { toast(`Already analyzing ${UI.anProg ? `${UI.anProg.done} of ${UI.anProg.total}` : ''}… the rest waits until it finishes`); return; }
  if (!xs.length) { toast('Nothing to analyze here any more · the list changed, so it was refreshed'); render(); return; }
  UI.analyzing = true; UI.anStop = false; UI.anIds = new Set(xs.map((x) => x.id)); UI.anOk = new Set(); UI.anNow = new Set(); UI.anProg = { done: 0, total: xs.length }; render();
  const prog = (done, failedIds, why, now, ok) => {
    UI.anProg = { done, total: xs.length }; UI.anNow = new Set(now || []); for (const id of ok || []) UI.anOk.add(id);
    for (const id of failedIds || []) UI.anFailed.add(id); for (const [id, m] of Object.entries(why || {})) UI.anWhy[id] = m; anPaint();
  };
  prog.stopped = () => UI.anStop;
  try { await HOOKS.analyzeListings(xs, prog); } finally { const read = UI.anOk; UI.analyzing = false; UI.anIds = null; UI.anProg = null; UI.anStop = false; anReveal(read); }
}
/* Progress is painted onto the page as it stands: drawing the whole list again would restart every turn of a ring. */
function anPaint() {
  for (const e of $$('#view .est[data-an]')) { const s = anState(e.dataset.an); e.className = 'est' + (s ? ' an-' + s : ''); if (s) e.setAttribute('aria-label', e.getAttribute('aria-label').replace(/, [^,]*$/, ', ' + AN_WORD[s])); }
  for (const w of $$('#view .an-runw')) { const t = document.createElement('template'); t.innerHTML = anRun(); const f = t.content.firstElementChild, i = w.querySelector('i'), to = f.querySelector('i').style.transform, bar = w.querySelector('.an-run'); i.style.transform = to; bar.setAttribute('aria-valuenow', UI.anProg.done); w.querySelector('.an-run-t').textContent = f.querySelector('.an-run-t').textContent; w.querySelector('.an-stop').disabled = UI.anStop; }
}
/* The batch is done: the measured rings draw in, and rows glide to their new place instead of jumping. */
function anReveal(read) {
  const rows = () => new Map($$('#view [data-ref]').map((e) => [e.dataset.ref, e])), top = new Map([...rows()].map(([k, e]) => [k, e.getBoundingClientRect().top])), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  render(); if (still) return;
  let i = 0;
  for (const [k, e] of rows()) {
    const id = k.slice(2), now = e.getBoundingClientRect().top, was = top.get(k), dy = was === undefined ? 0 : was - now, r = read.has(id) && e.querySelector('.ring .rg-a'), seen = (y) => y > -80 && y < innerHeight + 80;
    if (Math.abs(dy) > 1 && (seen(now) || seen(was))) e.animate([{ transform: `translateY(${Math.max(-600, Math.min(600, dy))}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
    if (r) r.animate([{ strokeDasharray: '0 100' }, { strokeDasharray: r.getAttribute('stroke-dasharray') }], { duration: 650, delay: 120 + 45 * i++, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  }
}
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-an-stop]')) { UI.anStop = true; anPaint(); } });
function runAnalyze(ids) { const L = scored(); return analyzeRun(ids.map((id) => L.find((x) => x.id === id)).filter(Boolean)); }
/* Analyses whose posting text changed: the job is a saved application or a listing; either carries what the call needs. */
async function reanalyzeKeys(keys) {
  if (UI.analyzing || !HOOKS.analyzeListings) return;
  const L = scored(), jobs = keys.map((k) => S.apps.find((a) => listingKey(a) === k) || L.find((l) => listingKey(l) === k)).filter(Boolean);
  if (!jobs.length) return;
  UI.analyzing = true; render();
  try { await HOOKS.analyzeListings(jobs); } finally { UI.analyzing = false; render(); }
}
/* Follow-ups in one go (Dashboard › Do several at once). */
function followUpAll() { const A = fuGroups().filter((x) => !x.close).flatMap((x) => x.g); if (!A.length) return; checkpoint(); for (const a of A) { logFollowUp(a, iso(TODAY)); a.snoozeUntil = ''; } save(); render(); toast(`Follow-up logged for ${plural(A.length, 'application')}`, true); }
function closeQuietAll() { const A = fuGroups().filter((x) => x.close).flatMap((x) => x.g); if (!A.length) return; checkpoint(); for (const a of A) moveToStage(a, 'ghosted'); save(); render(); toast(`Closed ${plural(A.length, 'application')} as No response`, true); }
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
  if (IS_MAC) return; // on a Mac the server sends one morning reminder (server.py daily_reminder), so nothing twice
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
/* The button at the start of the toolbar and ⌃⌘S hide or show the sidebar, as in Mail and Finder; the choice is remembered on this Mac. */
function railState() {
  const off = document.body.classList.contains('rail-hidden'), b = $('#railTg');
  b.setAttribute('aria-expanded', String(!off)); b.title = `${off ? 'Show' : 'Hide'} sidebar (⌃⌘S)`;
}
let railT = 0;
function toggleRail(force) {
  const on = force === undefined ? !document.body.classList.contains('rail-hidden') : force;
  if (on && document.activeElement && document.activeElement.closest('.rail')) $('#railTg').focus({ preventScroll: true });
  document.body.classList.add('rail-moving'); clearTimeout(railT); railT = setTimeout(() => document.body.classList.remove('rail-moving'), 260);
  document.body.classList.toggle('rail-hidden', on); railState();
  try { localStorage.setItem('iat-rail-hidden', on ? '1' : ''); } catch (err) { /* private mode: not remembered */ }
}
try { if (localStorage.getItem('iat-rail-hidden')) document.body.classList.add('rail-hidden'); } catch (err) { /* nothing stored */ }
railState();
/* A row's menu, from its ⋯ button or (macOS) a right-click anywhere on the row, opened at the pointer. */
function rowMenuItems(ref) {
  const it = menuFor(ref);
  let items = UI.peek === ref || !['inbox', 'dashboard'].includes(route()) ? it.filter((m) => m.value !== 'peek') : it;
  if (items[0] && items[0].sep) items = [Object.assign({}, items[0], { sep: false }), ...items.slice(1)];
  return items;
}
function rowMenuTitle(ref) {
  const x = ref[0] === 'l' ? (scored().find((y) => y.id === ref.slice(2)) || {}) : (S.apps.find((y) => y.id === ref.slice(2)) || {});
  return { title: x.company || '', sub: x.role || '' };
}
function openRowMenu(btn, at) {
  const ref = btn.dataset.rowmenu, items = rowMenuItems(ref);
  if (!items.length) return;
  if (at) return showMenu(at.x, at.y, rowMenuTitle(ref), items, (v) => runMenu(ref, v, btn));
  return menuAt(btn, rowMenuTitle(ref), items, (v) => runMenu(ref, v, btn), { align: 'right' });
}
document.addEventListener('contextmenu', (e) => {
  const t = e.target;
  const th = t.closest && t.closest('.tsec thead th'); if (th) { e.preventDefault(); return columnsMenu(e.clientX, e.clientY); }
  if (!t.closest || t.closest('input, textarea, select, [contenteditable], a[href^="http"], dialog, .peek')) return; // keep the browser menu for text and links
  if (String(window.getSelection && window.getSelection()) !== '') return;
  const row = t.closest('[data-rowmenu]') ? t : t.closest('tr, li, article, .lrow, .card');
  const btn = row && (row.closest('[data-rowmenu]') || row.querySelector('[data-rowmenu]'));
  if (!btn) return;
  e.preventDefault();
  openRowMenu(btn, { x: e.clientX, y: e.clientY });
});
document.addEventListener('click', (e) => {
  const t = e.target;
  $$('details.info[open]').forEach((d) => { if (!d.contains(t)) d.open = false; }); // close the labels popover on an outside click
  if (t.closest('#dlg') && t.closest('[data-close]')) return dlg.close();
  const go1 = t.closest('[data-goto]'); if (go1) { UI.expanded.add(go1.dataset.goto); return; }
  const pkx = t.closest('[data-pkclose]'); if (pkx) return closePeek();
  /* ⌘-click or ⇧-click a listing selects it, as in Finder: Select mode starts without its button (⇧ selects a range). */
  const pkSel = t.closest('[data-peek^="l:"]');
  if (pkSel && (e.metaKey || e.ctrlKey || e.shiftKey) && route() === 'inbox') {
    e.preventDefault(); const id = pkSel.dataset.peek.slice(2);
    if (!UI.select) { UI.select = true; UI.selected.clear(); UI.lastPick = null; if (UI.peek) closePeek(false); }
    return pickToggle(id, !UI.selected.has(id), e.shiftKey && UI.lastPick != null);
  }
  const pk = t.closest('[data-peek]'); if (pk) return UI.peek === pk.dataset.peek ? closePeek(false) : openPeek(pk.dataset.peek);
  const rm2 = t.closest('[data-rowmenu]'); if (rm2) return openRowMenu(rm2);
  const pkm = t.closest('[data-pkm]'); if (pkm && UI.peek) return runMenu(UI.peek, pkm.dataset.pkm, pkm);
  const ptg = t.closest('[data-picktoggle]'); if (ptg) { pickToggle(ptg.dataset.picktoggle, !UI.selected.has(ptg.dataset.picktoggle), e.shiftKey); return; }
  /* The logo goes to the Dashboard. Already there: back to the top instead (a same-hash link would do nothing).
     Cmd/Ctrl/Shift/middle clicks keep the browser's own behavior (new tab or window). */
  const brand = t.closest('[data-brand]');
  if (brand && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0 && route() === 'dashboard') {
    e.preventDefault(); if (UI.peek) closePeek(false);
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('#view').focus({ preventScroll: true }); return;
  }
  const lay = t.closest('[data-layout]'); if (lay) { S.ui[onPhone() ? 'layoutPhone' : 'layout'] = lay.dataset.layout; save(); }
  const stoc = t.closest('[data-stoc]'); if (stoc && route() === 'settings') { e.preventDefault(); history.replaceState(history.state, '', '#settings/' + stoc.dataset.stoc); applySettingsPane(stoc.dataset.stoc); window.scrollTo(0, 0); return; }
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
  const cw = t.closest('[data-cwhy]'); if (cw) { UI.closedWhy = cw.dataset.cwhy; UI.limits['tsec-closed'] = 0; render(); const b = $(`[data-cwhy="${UI.closedWhy}"]`); if (b) b.focus(); return; }
  const sf = t.closest('[data-stage]'); if (sf) { S.ui.stage = sf.dataset.stage; save(); render(); const b = $(`[data-stage="${sf.dataset.stage}"]`); if (b) b.focus(); return; }
  const ts = t.closest('[data-tsec]'); if (ts) { const k = ts.dataset.tsec; S.ui.tsec = Object.assign({}, S.ui.tsec, { [k]: ts.getAttribute('aria-expanded') !== 'true' }); save(); render(); const b = $(`[data-tsec="${k}"]`); if (b) b.focus(); return; }
  const tr = t.closest('[data-trackl]'); if (tr) return trackListings([tr.dataset.trackl], 'saved');
  const am = t.closest('[data-analyze-many]'); if (am) return runAnalyze(am.dataset.analyzeMany.split(','));
  const anA = t.closest('[data-analyze-apps]'); if (anA) return runAnalyzeApps(anA.dataset.analyzeApps.split(','));
  const ra = t.closest('[data-reanalyze]'); if (ra) return reanalyzeKeys(ra.dataset.reanalyze.split('\n'));
  const dl = t.closest('[data-dismissl]'); if (dl) { const lid = dl.dataset.dismissl; return menuAt(dl, 'Why not interested?', dismissItems(), (r) => { dismissListings([lid], r); location.hash = '#inbox'; }); }
  const dm = t.closest('[data-dismiss]'); if (dm) { const id = dm.dataset.dismiss; return menuAt(dm, 'Why dismiss it?', dismissItems(), (r) => dismissListings([id], r)); }
  const ag = t.closest('[data-ag-day]');
  if (ag) { const d = ag.dataset.agDay; UI.agDay = UI.agDay === d ? '' : d; render(); const b = $(`.ag-g [data-ag-day="${d}"]`) || $('.ag-g button'); if (b) b.focus(); return; }
  const sent = t.closest('[data-sent]'); if (sent) return showSent(sent.dataset.sent);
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
    if (k === 'toggle-rail') return toggleRail();
    if (k === 'glossary') return showGlossary();
    if (k === 'install-help') return showInstallHelp();
    if (k === 'install-hint-off') { try { localStorage.setItem('iat-install-hint', 'off'); } catch (err) { /* not remembered */ } return renderInstallHint(); }
    if (k === 'onboarding') return showOnboarding(1);
    if (k === 'save-retry') { Store.blocked = null; Store.fails = 0; clearTimeout(Store.rt); if (!Store.queued) Store.queued = userData(); setSaved('Saving…'); return Store.flush(); }
    if (k === 'save-download') return downloadUnsaved();
    if (k === 'attn-focus') { const el = $('#attn'); if (el) { el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); const f = el.querySelector('button.what'); if (f) f.focus({ preventScroll: true }); } return; }
    if (k === 'notice-ok') { UI.closedNotice = null; return render(); }
    if (k === 'ag-all') { UI.agAll = !UI.agAll; render(); const b = $('[data-action="ag-all"]'); if (b) b.focus(); return; }
    if (k === 'attn-all') { UI.attnAll = !UI.attnAll; return render(); }
    if (k === 'tidied-ok') { UI.tidied = null; return render(); }
    if (k === 'fu-bulk') {
      const G = fuGroups(), op = G.filter((x) => !x.close).flatMap((x) => x.g).length, cl = G.filter((x) => x.close).flatMap((x) => x.g).length;
      return menuAt(act, 'Do several at once', [...(op > 1 ? [{ value: 'fu', label: `Mark ${op} as followed up today`, hint: 'only if you wrote to them' }] : []), ...(cl > 1 ? [{ value: 'close', label: `Close ${cl} as no response`, hint: 'no reply for 30+ days' }] : [])],
        (v) => (v === 'fu' ? followUpAll() : closeQuietAll()), { align: 'right' });
    }
    if (k === 'ins-csv') return insCsv();
    if (k === 'sync-goals') { S.settings.weeklyGoal = Math.min(60, (+S.settings.dailyGoal || 3) * 5); if ((+S.settings.weeklyMax || 0) <= S.settings.weeklyGoal) S.settings.weeklyMax = 0; save(); render(); return toast(`Weekly goal: ${S.settings.weeklyGoal} applications`); }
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
      return menuAt(t.closest('[data-action]'), 'View', [
        { value: 'score', on: !['newest', 'deadline'].includes(S.ui.lsort), label: 'Best match first', hint: 'grouped by match' }, { value: 'deadline', on: S.ui.lsort === 'deadline', label: 'Deadline soonest', hint: 'grouped by when they close' }, { value: 'newest', on: S.ui.lsort === 'newest', label: 'Newest first', hint: 'grouped by when they were posted' },
        { value: 'hide', on: !!S.settings.hideNoSponsor, label: 'Hide listings without sponsorship', sep: true },
        { value: 'select', label: 'Select several…', on: false, hint: 'save or dismiss many at once', sep: true },
        { value: 'watch', label: 'Watch a company…', on: false, hint: 'know when it opens' }], (v) => {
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
    if (k === 'scoring-reset') { checkpoint(true); Object.assign(S.settings, { weights: clone(DEFAULTS.weights), topScore: DEFAULTS.topScore, minScore: DEFAULTS.minScore, topShare: DEFAULTS.topShare, lowShare: DEFAULTS.lowShare, noSponsorPenalty: DEFAULTS.noSponsorPenalty, recencyHalfLife: DEFAULTS.recencyHalfLife }); save(); render(); return toast('Scoring reset to defaults', true); }
    if (k === 'check-update') return checkUpdate();
    if (k === 'clear-all') {
      const n = S.apps.length + S.manualListings.length; if (!n && !S.dismissed.length) return toast('There is nothing to clear');
      return openDialog(`<div class="mbody"><h2 id="dlgTitle">Clear all applications?</h2><p>This removes ${plural(S.apps.length, 'application')} with their dates, notes and contacts, and the listings you added or hid. Your Profile, resumes and cover letters stay.</p><p class="sub">A backup is saved first, and you can undo it.</p><div class="mfoot"><button class="btn" type="button" data-close>Keep them</button><button class="btn danger" type="button" data-action="clear-yes">Clear all</button></div></div>`);
    }
    if (k === 'clear-yes') { dlg.close(); checkpoint(true); S.apps = []; S.manualListings = []; S.dismissed = []; S.dismissLog = []; UI.scoredRev++; save(true); render(); return toast('All applications cleared. A backup was saved first.', true); }
    if (k === 'refresh') return startRefresh();
    if (k === 'degree-hidden') return showDegreeHidden();
    if (k === 'cleanup') return showCleanup();
    if (k === 'place') { S.ui.place = act.dataset.place; S.ui.country = ''; save(); render(); const b = $(`[data-place="${S.ui.place}"]`); if (b) b.focus(); return; }
    if (k === 'full-backup') return fullBackup();
    if (k === 'pick-full') return $('#fileFull').click();
    if (k === 'export') return doExport();
    if (k === 'export-csv') return csvExport();
    if (k === 'copy-cal') { const i = $('#calUrl'); i.select(); try { copyText(i.value).then(() => toast('Address copied'), () => toast('Select the address and copy it')); } catch (_) { toast('Select the address and copy it'); } return; }
    if (k === 'notify-test') { try { new Notification('Internship Tracker', { body: 'Notifications are working.', icon: $('link[rel=icon]').href }); } catch (_) { toast('The browser did not show the notification.'); } return; }
    if (k === 'import') { try { importText($('#io').value); } catch (err) { toast('Could not read that. Check it is valid JSON or CSV.'); } return; }
    if (k === 'restore') { try { const d = JSON.parse($('#io').value); if (!d || !Array.isArray(d.apps)) throw new Error('no apps'); restoreFrom(d, 'Restored from export'); } catch (err) { toast('Restore needs a JSON export from this tracker.'); } return; }
    if (k === 'delete') {
      if (!act.closest('#deleteBar')) return askDelete(S.apps.find((x) => x.id === editing));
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
  const uq = t.closest('[data-unsure]'); if (uq) { const x = UNSURE.find((y) => y.id === uq.dataset.unsure); return x ? unsureMenu(uq, x) : undefined; }
  const ms = t.closest('[data-missed]');
  if (ms) { const a = S.apps.find((x) => x.id === ms.dataset.missed); if (!a) return; checkpoint(); setStatus(a, 'missed'); save(); render(); return toast(`${a.company} moved to Closed (missed deadline)`, true); }
  const bk = t.closest('[data-bk]');
  const xo = t.closest('[data-ext-off]'); if (xo) { fetch('api/clip/extensions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: xo.dataset.extOff, allow: false }) }).then(() => { loadExtensions(); toast('Removed. It has to ask again.'); }); return; }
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
    if (k === 'status') moveToStage(a, v);
    else if (k === 'applied') { const h = a.history.find((x) => x.s === 'applied'); if (h && v) h.d = v; else if (v) a.history.push({ s: 'applied', d: v }); a.applied = v; }
    else a[k] = v;
    save();
    /* Redraw after focus has moved (Tab to the next field keeps working), then put it back where it went. */
    setTimeout(() => { const fid = document.activeElement && document.activeElement.id; render(); const back = fid && document.getElementById(fid); if (back && back !== document.activeElement) back.focus(); }, 0);
    return;
  }
  if (t.dataset.statusFor) {
    const a = S.apps.find((x) => x.id === t.dataset.statusFor); if (!a) return; checkpoint(); moveToStage(a, t.value); save(); render();
    if (t.classList.contains('move')) focusCard(a.id); return toast(`${a.company} → ${LABEL[a.status]}`, true);
  }
  if (t.dataset.wa) { const k = t.dataset.wa; return setWa({ [k]: t.type === 'checkbox' ? t.checked : t.value }); }
  if (t.dataset.cptF) { const i = +t.closest('[data-cpt]').dataset.cpt, cpt = (waOf().cpt || []).map((c) => Object.assign({}, c)); cpt[i] = Object.assign(cpt[i] || {}, { [t.dataset.cptF]: t.type === 'checkbox' ? t.checked : t.value }); return setWa({ cpt }); }
  if (t.id === 'p-strategy') { S.settings.strategy = t.value; save(); render(); return toast(t.value === 'stay' ? 'Today’s queue now favours employers you could stay with' : 'Today’s queue shows any internship you can do'); }
  if (t.id === 'p-autoclose') { checkpoint(true); S.settings.autoCloseOld = t.checked; S.settings.tidyRan = ''; save(); if (t.checked) autoTidy(); return toast(t.checked ? 'Old saved jobs will be closed once a day' : 'The Dashboard will ask before closing old saved jobs', true); }
  if (t.id === 'p-notify') { S.settings.notifyNew = t.checked; save(); return toast(t.checked ? 'Mac notifications on for new strong matches' : 'Mac notifications off'); }
  if (t.dataset.secpick !== undefined) { const a = t.closest('nav').querySelector(`a[href="${t.value}"]`); if (a) a.click(); return; }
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
  if (t.dataset.target) { const s = new Set(S.settings.targets); t.checked ? s.add(t.dataset.target) : s.delete(t.dataset.target); S.settings.targets = TRACKS.filter((x) => s.has(x)); return settingChanged('Roles saved · listings re-ranked'); }
  if (t.dataset.weight) { S.settings.weights = Object.assign({}, S.settings.weights, { [t.dataset.weight]: Math.max(0, Math.min(100, +t.value || 0)) }); return settingChanged('Weights saved · listings re-ranked'); }
  if (t.id === 'p-places') { S.settings.places = t.value.split(',').map((x) => x.trim()).filter(Boolean); return settingChanged('Locations saved · listings re-ranked'); }
  if (t.id === 'p-theme') return setTheme(t.value);
  if (t.id === 'p-remind') { S.settings.remindDue = t.checked; save(); return toast(t.checked ? 'A reminder will arrive each morning when something is due' : 'Morning reminders off'); }
  if (t.id === 'p-remind-web') {
    if (!t.checked) { S.settings.notify = false; return settingChanged('Notifications off'); }
    Notification.requestPermission().then((p) => { S.settings.notify = p === 'granted'; settingChanged(p === 'granted' ? 'Notifications on' : 'The browser did not allow notifications'); notifyCheck(); });
    return;
  }
  if (t.id === 'fileFull') { const f = t.files[0]; t.value = ''; if (f) restoreFull(f); return; }
  if (t.id === 'fTrack') { S.ui.track = t.value; save(); return render(); }
  if (t.id === 'fCountry') { S.ui.country = t.value; save(); render(); const c = $('#fCountry'); if (c) c.focus(); return; }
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
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === ',') { e.preventDefault(); location.hash = 'settings'; return; }
  /* Mac app shortcuts: ⌘1–⌘7 the sidebar pages in order, ⌘N a new application, ⌃⌘S the sidebar.
     In a browser tab the browser may keep ⌘N and ⌘1–⌘9 for itself; in the installed app window they reach the page. */
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && /^[1-7]$/.test(e.key)) { e.preventDefault(); return go(['dashboard', appsView(), 'inbox', 'contacts', 'insights', 'docs', 'profile'][+e.key - 1]); }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); return openDrawer(null); }
  if (e.ctrlKey && e.metaKey && e.key.toLowerCase() === 's') { e.preventDefault(); return toggleRail(); }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') { const f = !$('#tools').hidden ? $('#q') : $('#docQ'); if (f) { e.preventDefault(); f.focus(); f.select(); return; } } // filter this page; elsewhere the browser's Find
  const inText = e.target.closest('textarea,select,input:not([type=checkbox]):not([type=radio])');
  if (e.key === 'Escape' && UI.peek && !inText) { e.preventDefault(); return closePeek(); }
  if (e.key === 'Escape' && UI.select && !inText) { e.preventDefault(); UI.select = false; UI.selected.clear(); return render(); }
  if (e.target.closest('input,textarea,select')) return;
  if ((UI.peek || docked()) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'j' || e.key === 'k')) { e.preventDefault(); return peekStep(e.key === 'j' ? 1 : -1); }
  /* Triage in the preview: S saves, X marks not interested; either way the next listing opens. */
  if (UI.peek && UI.peek.startsWith('l:') && route() === 'inbox' && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 's' || e.key === 'x' || e.key === 'Backspace' || e.key === 'Delete')) {
    e.preventDefault(); const id = UI.peek.slice(2);
    const refs = $$('[data-peek]').map((b) => b.dataset.peek).filter((r, i, arr) => arr.indexOf(r) === i), i = refs.indexOf(UI.peek), next = refs[i + 1] || refs[i - 1];
    if (e.key === 's') trackListings([id], 'saved'); else dismissListings([id], ''); // x, ⌫ and Delete: not interested
    if (next && next !== UI.peek) { openPeek(next); const row = $(`.lrow[data-ref="${CSS.escape(next)}"]`); if (row) row.scrollIntoView({ block: 'nearest' }); } else closePeek();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); return redo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const c = e.target.closest('.card');
  if (c && e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    e.preventDefault(); const a = S.apps.find((x) => x.id === c.dataset.id); const i = FLOW.indexOf(a.status);
    if (i < 0) return toast('Open the card to reopen a closed application.');
    const ni = i + (e.key === 'ArrowRight' ? 1 : -1); if (ni < 0 || ni >= FLOW.length) return;
    checkpoint(); moveToStage(a, FLOW[ni]); save(); render(); focusCard(a.id); return toast(`${a.company} → ${LABEL[a.status]}`, true);
  }
  /* Space works like Quick Look: it opens the focused row in the preview, and closes the preview when it is open. */
  if (e.key === ' ' && !e.shiftKey && !e.target.closest('button,a,select,input,summary')) {
    if (UI.peek && !e.target.closest('li[data-open]')) { e.preventDefault(); return closePeek(); }
    const r = e.target.closest('[data-ref]'); if (r && !r.matches('li.card')) { e.preventDefault(); return UI.peek === r.dataset.ref ? closePeek() : openPeek(r.dataset.ref); }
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
  const move = (st) => { if (st === a.status) return render(); checkpoint(); moveToStage(a, st); save(); render(); toast(`${a.company} → ${LABEL[a.status]}`, true); };
  if (col.dataset.drop !== 'closed') return move(col.dataset.drop);
  if (CLOSED.includes(a.status)) return render();
  render();
  showMenu(e.clientX, e.clientY, `Close ${a.company} as…`, CLOSE_REASONS.map(([value, label, hint]) => ({ value, label, hint })), move);
});
window.addEventListener('hashchange', (e) => {
  /* A page change with unsaved edits in the sheet goes back and asks first */
  if (drawerDirty()) { history.replaceState(null, '', e.oldURL); navSync(); askDiscard(); return; }
  if (dlg.open && dlg.classList.contains('sent')) dlg.close(); // its links lead to a job page
  closeDrawer(true); render();
});
let rzT, wasDock = null; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (route() === 'insights') fitChart(); const d = docked(); if (d !== wasDock) { wasDock = d; renderPeek(); } }, 120); });
function tick() { const n = new Date(); n.setHours(0, 0, 0, 0); if (+n !== +TODAY) { TODAY = n; takeDailySnapshot(); UI.cache = null; if ($('#drawer').hidden) render(); } notifyCheck(); }
setInterval(tick, 60000);
setInterval(() => { if (!document.hidden) checkRemote(); }, 90000);
for (const ev of ['click', 'auxclick']) document.addEventListener(ev, (e) => { const l = e.target.closest && e.target.closest('a[target="_blank"][href^="http"]'); if (l) noteOpened(l.href); }, true);
setInterval(() => { if (!document.hidden) ingestClips(); }, 15000);
window.addEventListener('focus', () => ingestClips());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); checkRemote(); } });
window.addEventListener('beforeunload', (e) => { if (Store.queued || Store.busy) Store.flush(); if (Store.queued || Store.busy || drawerDirty()) { e.preventDefault(); e.returnValue = ''; } });
/* Split view: drag the preview's left edge to resize it (320 px up to what leaves the list 560 px); double-click resets.
   The width is remembered on this Mac. */
(() => {
  const KEYW = 'iat-peek-w';
  const set = (w) => { if (w) document.body.style.setProperty('--peekw', w + 'px'); else document.body.style.removeProperty('--peekw'); };
  try { const w = +localStorage.getItem(KEYW); if (w) set(w); } catch (err) { /* nothing stored */ }
  const onEdge = (e) => { const p = e.target.closest && e.target.closest('#peek'); if (!p || window.innerWidth < 1100) return null; const r = p.getBoundingClientRect(); return e.clientX - r.left <= 6 ? p : null; };
  document.addEventListener('dblclick', (e) => { if (!onEdge(e)) return; set(0); try { localStorage.removeItem(KEYW); } catch (err) { /* fine */ } });
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !onEdge(e)) return;
    e.preventDefault(); document.body.classList.add('resizing');
    const rail = document.querySelector('.rail'), railW = rail && !document.body.classList.contains('rail-hidden') ? rail.getBoundingClientRect().width : 0;
    let w = 0;
    const move = (ev) => { w = Math.round(Math.max(320, Math.min(720, window.innerWidth - railW - 560, window.innerWidth - ev.clientX))); set(w); };
    const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.body.classList.remove('resizing'); if (w) { try { localStorage.setItem(KEYW, String(w)); } catch (err) { /* not remembered */ } } };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
  });
})();
