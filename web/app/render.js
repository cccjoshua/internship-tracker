/* Internship Tracker page · Routing and rendering; the F-1 work authorization timeline.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- render ---------- */
function route() { const h = location.hash.slice(1).split('/')[0]; return h === 'prefs' ? 'settings' : VIEWS[h] ? h : 'dashboard'; }
/* A background update (a finished check, a save) redraws the page. The field you are typing or pasting in keeps the
   focus, the selection and what it holds, so the next keystroke is never lost. Returns the function that restores it. */
function heldField() {
  const el = document.activeElement;
  if (!el || !el.id || !$('#view').contains(el) || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return null;
  const id = el.id, text = 'selectionStart' in el && el.selectionStart !== null, val = el.value, sel = text ? [el.selectionStart, el.selectionEnd] : null;
  return () => {
    const n = document.getElementById(id); if (!n || document.activeElement === n) return;
    if (text && n.value === '' && val) n.value = val;
    n.focus({ preventScroll: true });
    if (sel) try { n.setSelectionRange(sel[0], sel[1]); } catch (_) { /* not a text field */ }
  };
}
let lastView = null;
let lastHash = null;
let navLast = null;
function render() {
  /* An address that names no page (an old link, a typing error) says so instead of showing the Dashboard under it. */
  { const p0 = location.hash.slice(1).split('/')[0], p = { home: 'dashboard', listings: 'inbox', applications: 'board', apps: 'board', documents: 'docs' }[p0] || p0; if (p !== p0) swapHash('#' + p); if (p && p !== 'prefs' && !VIEWS[p]) { swapHash('#dashboard'); toast('No page at that address, so this is the Dashboard'); } }
  navSync();
  const v = route();
  const navKey = (v === 'board' || v === 'table') ? 'apps' : v === 'job' ? (HOOKS.jobNav ? HOOKS.jobNav() : 'inbox') : v;
  /* Applications opens the List by default; the Board/List switch (not every visit) sets your preference. */
  $$('[data-nav]').forEach((a) => a.dataset.nav === navKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#navApps').setAttribute('href', '#' + appsView());
  $('#viewTitle').textContent = VIEWS[v][0];
  const pageName = VIEWS[v].tab ? VIEWS[v].tab() : VIEWS[v][0];
  navButton(pageName, VIEWS[v][2] ? VIEWS[v][2]() : null);
  document.title = pageName + ' · Internship Tracker';
  $('#viewSub').textContent = (filtersOn() && (v === 'board' || v === 'table')) ? `Showing ${filtered().length} of ${S.apps.length} applications · filters on` : VIEWS[v][1]();
  $('#tools').hidden = !['board', 'table', 'inbox'].includes(v);
  $('#clearF').hidden = !filtersOn();
  /* Badges count only what needs you: items due today or overdue, open applications (To apply + In progress), and top-priority listings. */
  const nAtt = attentionItems().filter((i) => i.n < 1).length + sentUnsure().length, nAct = S.apps.filter((a) => !CLOSED.includes(a.status)).length, nNow = listingPicks().length;
  const badge = (id, n, tip) => { const el = $(id); el.textContent = n || ''; el.title = n ? tip : ''; el.classList.remove('hot'); };
  { const nCt = contactList().filter((x) => x.due).length; badge('#nContacts', nCt, `${plural(nCt, 'contact')} to follow up with`); }
  if ('setAppBadge' in navigator) { try { (nAtt ? navigator.setAppBadge(nAtt) : navigator.clearAppBadge()).catch(() => {}); } catch (err) { /* no badge here */ } } // the Dock icon, once installed
  badge('#nDash', nAtt, `${plural(nAtt, 'item')} due today, overdue or waiting for a follow-up`); badge('#nApps', nAct, `${plural(nAct, 'open application')}: to apply + in progress`); badge('#nInbox', nNow, `${nNow} best match${nNow === 1 ? '' : 'es'} in New listings`);
  $('#banner').hidden = !(S.apps.some((a) => a.sample) || S.manualListings.some((l) => l.sample));
  const y = window.scrollY, h = location.hash;
  const held = v === lastView && h === lastHash ? heldField() : null;
  $('#view').innerHTML = R[v]();
  if (v !== lastView && lastView !== null) { const el = $('#view'); el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
  if (held) held();
  /* Same page re-rendered: keep the scroll. A new address (another job, step or pane): start at the top,
     before the after-render hooks so a jump to a field (GOTO) can still scroll to it. */
  if (v === lastView && h === lastHash) { if (!navScroll()) window.scrollTo(0, y); }
  else if (lastHash !== null) window.scrollTo(0, 0);
  lastHash = h;
  if (v === 'settings' && Store.mode === 'file') { loadBackups(); loadAbout(); }
  if (v === 'insights') fitChart();
  for (const f of HOOKS.afterRender) f(v);
  if (!['inbox', 'dashboard', 'table', 'board'].includes(v)) UI.peek = null;
  if (v !== 'inbox') UI.justSaved.clear();
  renderPeek();
  spyToc();
  $('#q').placeholder = v === 'inbox' ? 'Search listings' : 'Search applications';
  if (v !== 'settings') UI.baseline = null;
  if (v !== lastView && lastView !== null) window.scrollTo(0, 0);
  if (h !== navLast) { navLast = h; navScroll(); }
  if (v !== lastView && document.activeElement && document.activeElement.closest && document.activeElement.closest('.rail')) $('#view').focus({ preventScroll: true });
  lastView = v;
}
/* Settings are panes, one per category (like System Settings): the sidebar list picks the pane. */
/* ---------- work authorization (F-1): your dates in, the windows and limits out ---------- */
const waOf = () => Object.assign({ status: 'F-1', programEnd: '', stem: false, optStart: '', cpt: [] }, S.settings.workAuth || {});
const waPlan = () => C.workAuthPlan(waOf(), iso(TODAY));
/* Shown in Profile › Work authorization (moved from Settings, DESIGN.md §21). */
function strategyField() { const st = S.settings; return `<label class="field"><span>What you are after ${eff(true)}</span><select id="p-strategy"><option value="experience"${st.strategy !== 'stay' ? ' selected' : ''}>Experience first: any internship I can do on CPT</option><option value="stay"${st.strategy === 'stay' ? ' selected' : ''}>A path to stay: OPT, STEM OPT and H-1B after graduation</option></select><span class="hint">With a path to stay, listings you could not stay after (no future sponsorship, not in E-Verify) leave today's queue and Best matches. They stay in New listings.</span></label>`; }
function resumeVersionsField() {
  const st = S.settings;
  return `<div class="field"><span>Starting resume per role ${eff(true)} <span class="hint">shown on each listing as “Resume: …”; keep one per role and tailor it per posting</span></span>
    <div class="weights" style="grid-template-columns:minmax(0,1fr) minmax(0,1.3fr)">${['DS', 'DA', 'BIE', 'DE', 'SWE'].map((k) => `<label for="rv-${k}">${TRACK_NAME[k]}</label><input id="rv-${k}" type="text" data-resume="${k}" value="${esc((st.resumes || DEFAULTS.resumes)[k] || '')}">`).join('')}</div></div>`;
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
function settingsPaneNow() { let sub = (location.hash.split('/')[1] || '').trim(); sub = PANE_ALIAS[sub] || sub; if (MOVED_TO_PROFILE[sub]) { setTimeout(() => go('#profile/' + MOVED_TO_PROFILE[sub]), 0); return 'search'; } return SECTIONS.some(([k]) => k === sub) ? sub : (UI.setPane && SECTIONS.some(([k]) => k === UI.setPane) ? UI.setPane : 'search'); }
function applySettingsPane(k) {
  k = k || settingsPaneNow(); UI.setPane = k;
  const box = $('.settings'); if (!box) return; box.dataset.pane = k;
  $$('.sbody > section[id^="s-"]').forEach((sec) => { sec.hidden = sec.id !== 's-' + k; });
  $$('.stoc a').forEach((a) => (a.dataset.stoc === k ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const m = $('#secPick'); if (m) m.value = '#settings/' + k;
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
const TOAST_BAD = /could not|can[’']t|cannot|failed|not saved|not readable|did not|needs a|no longer|is not running|error/i;
const TOAST_IC = { ok: '<path d="M3.5 8.5l3 3 6-7"/>', bad: '<path d="M8 4v5M8 11.6v.2"/>' };
/* A result in words, with a sign a glance can read: a tick when it worked, a mark when it did not. A problem stays longer. */
function toast(msg, undoable, link) {
  const t = $('#toast'), tone = TOAST_BAD.test(msg) ? 'bad' : 'ok'; t.dataset.tone = tone;
  t.innerHTML = `<svg class="tic" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOAST_IC[tone]}</svg><span>${esc(msg)}</span>${link ? `<a class="tbtn" href="${esc(link[0])}">${esc(link[1])}</a>` : ''}${undoable ? `<button type="button" class="tbtn" data-action="undo">Undo</button><span class="tkey">${IS_MAC ? '⌘Z' : 'Ctrl+Z'}</span>` : ''}`;
  t.hidden = false; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; // a second message slides in too, so it is not mistaken for the first
  toast.ms = undoable ? 10000 : tone === 'bad' ? 9000 : Math.max(3500, Math.min(8000, msg.length * 60)); toastTimer();
}
function toastTimer() { clearTimeout(toast.t); toast.t = setTimeout(() => { $('#toast').hidden = true; }, toast.ms); }
$('#toast').addEventListener('pointerenter', () => clearTimeout(toast.t)); $('#toast').addEventListener('pointerleave', toastTimer);
$('#toast').addEventListener('focusin', () => clearTimeout(toast.t)); $('#toast').addEventListener('focusout', toastTimer);
$('#reloadNew').addEventListener('click', async (e) => { e.currentTarget.textContent = 'Reloading…'; try { await Store.settled(); } catch (_) { /* reload anyway: a failed save says so itself */ } location.reload(); });
