/* Internship Tracker page · The interface studio/ uses (window.IAT) and start-up.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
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
  ringH, ringSvg, more, appScore, skillsNow, estimateOf, factsListing, freeFacts, matchBars, capWhy, shiftNote, estRange,
  $, $$, esc, clone, uid, iso, parse, fmt, ago, daysFrom, plural, safeUrl, urlKey, norm, listingKey, inferTrack,
  R, VIEWS, HOOKS, UI, copyText, render, route, go, toast, save, scored, visibleListings, resumeFor, ring, lring, unreadable, band, link, eff, stChip, opts,
  sectionNav, trackListings, openDrawer, workAuthPane, strategyField, resumeVersionsField, loadKit, cleanupLists, sponsorRecords, empTagsHtml, employerChecks, withLegal, kitOf, kitAll: () => KIT, kitRev: () => KIT_REV, jobIdForKey: (key) => { const a = S.apps.find((x) => listingKey(x) === key); if (a) return a.id; const l = scored().find((x) => listingKey(x) === key); return l ? (l.dup ? l.dup.id : l.id) : null; }, appForKey: (key) => S.apps.find((x) => listingKey(x) === key) || null, checkpoint, setStatus, menuAt, openDialog, dlg, settingChanged, appliedOn, refreshFeed: () => checkRemote(),
  LABEL, STAGES, TRACKS, TRACK_NAME, CLOSED, DEFAULTS,
  get S() { return S; }, get F() { return F; }, Store,
  palette: {
    startRefresh: () => startRefresh(), doExport: () => doExport(), showHelp: () => showHelp(), cycleTheme: () => cycleTheme(), undo: () => undo(), queue: () => queueList(),
    watch: () => watchDialog(''),
    openListing: (id) => { UI.peek = 'l:' + id; if (route() === 'inbox') render(); else location.hash = 'inbox'; setTimeout(() => { const h = $('#pkTitle'); if (h) h.focus(); }, 60); },
    showSettingsPane: (el) => { const sec = el.closest('section[id^="s-"]'); if (sec && route() === 'settings') { const k = sec.id.slice(2); history.replaceState(history.state, '', '#settings/' + k); applySettingsPane(k); } for (let d = el.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; },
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
  const what = f === 'everify' ? (v === 'yes' ? 'enrolled in E-Verify' : v === 'no' ? 'not found in E-Verify' : 'E-Verify not checked') : (v === 'exempt' ? 'no H-1B lottery' : v === 'subject' ? 'in the H-1B lottery' : 'H-1B cap from the name');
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

/* ---------- boot ----------
   Starts once every script on the page has run (DOMContentLoaded), so studio/ is always registered before boot
   checks for it, however the files arrive. */
async function bootApp() {
  $('#kHint').textContent = MOD === '⌘' ? '⌘K' : 'Ctrl K';
  applyTheme(themeNow());
  const { user, feed } = await Store.init();
  S = user ? migrate(user) : fresh();
  if (!S.ui.layoutV2) { S.ui.layout = 'table'; S.ui.layoutV2 = true; } // List is the default; Board stays one click away and is remembered if you pick it
  F = normFeed(feed);
  applyClosures();
  takeDailySnapshot();
  $('#fTrack').insertAdjacentHTML('beforeend', TRACKS.map((t) => `<option value="${t}">${TRACK_NAME[t]}</option>`).join(''));
  S.ui.q = ''; $('#fTrack').value = S.ui.track || ''; $('#fSponsor').value = S.ui.sponsor || ''; $('#q').value = '';
  await Promise.all([window.IATStudio ? window.IATStudio.boot() : null, loadKit()]);
  render();
  renderInstallHint();
  setSaved(Store.mode === 'file' ? 'Saved to data/tracker.json' : 'Saved in this browser only', Store.mode !== 'file');
  if (Store.mode === 'file' && (!user || user.v !== SCHEMA)) save();
  if (!S.settings.onboarded && !S.apps.length) showOnboarding(1);
  else setTimeout(autoTidy, 1200); // the daily tidy-up runs after the first paint, so its toast is seen
  notifyCheck();
  ingestClips();
  backfillFacts();
  window.__iat = { get S() { return S; }, get F() { return F; }, Store }; // for debugging in the console
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootApp, { once: true }); else bootApp();
/* A week's bar is a button: Enter or Space opens its applications, like a click. */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && UI.insWeek && e.target.closest && e.target.closest('#weekChart,#wkDetail')) { e.preventDefault(); UI.wkFocus = UI.insWeek; UI.insWeek = ''; render(); return; }
  const g = e.target.closest && e.target.closest('[data-wk]'); if (!g || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
/* Under 950px the sidebar is a top bar and the views sit behind a Menu button. Choosing a view, Escape or a click
   outside closes it; focus goes back to the button when Escape closes it. */
(() => {
  const rail = document.querySelector('.rail'), btn = document.getElementById('railMenu');
  if (!rail || !btn) return;
  const set = (open) => { rail.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', () => set(!rail.classList.contains('open')));
  rail.addEventListener('click', (e) => { if (e.target === rail && rail.classList.contains('open')) set(false); }); // the dimmed area beside the iPad sidebar
  rail.addEventListener('click', (e) => { if (e.target.closest('#railNav a')) set(false); });
  document.addEventListener('click', (e) => { if (rail.classList.contains('open') && !rail.contains(e.target)) set(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && rail.classList.contains('open')) { set(false); btn.focus(); } });
  window.addEventListener('hashchange', () => set(false));
})();
