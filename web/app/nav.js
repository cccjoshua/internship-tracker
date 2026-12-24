/* Internship Tracker page · Back: where you were, and how far down the page.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step.
   Every page has its own address, so the browser's Back and Forward work. This adds what they do not give: a Back button
   in the same place on every page (an installed app has no browser buttons), the name of the page it returns to, and the
   scroll position. The list lives in this tab's session storage and survives a reload. */
'use strict';
const NAV = { list: [], i: -1, hold: null };
try { const s = JSON.parse(sessionStorage.getItem('iat-nav') || 'null'), k = (history.state || {}).nav; if (s && Array.isArray(s.list) && s.list[k]) { NAV.list = s.list; NAV.i = k; NAV.hold = { h: location.hash || '#dashboard', y: s.list[k].y || 0, until: Date.now() + 4000 }; } } catch (_) { /* private window: Back works until a reload */ }
try { history.scrollRestoration = 'manual'; } catch (_) { /* older browser */ }
const navSave = () => { try { sessionStorage.setItem('iat-nav', JSON.stringify({ list: NAV.list, i: NAV.i })); } catch (_) { /* private window */ } };
/* Change the address without a new step in the history (a Settings pane, a tidied address). */
const swapHash = (h) => history.replaceState(history.state, '', h);
/* Called at the start of every render: is this a new page, or a return to one? */
function navSync() {
  const h = location.hash || '#dashboard', k = (history.state || {}).nav;
  if (Number.isInteger(k) && NAV.list[k]) {
    if (k !== NAV.i) { NAV.i = k; NAV.hold = { h, y: NAV.list[k].y || 0, until: Date.now() + 2500 }; }
    NAV.list[k].h = h;
  } else {
    NAV.i += 1; NAV.list.length = NAV.i; NAV.list.push({ h, y: 0, t: '' }); NAV.hold = null;
    history.replaceState(Object.assign({}, history.state, { nav: NAV.i }), '');
  }
  navSave();
}
/* The Back button: the page before this one; with nothing before it (a link opened in a new tab), the list this job is in. */
function navButton(title, parent) {
  if (NAV.list[NAV.i]) { NAV.list[NAV.i].t = title; navSave(); }
  const b = $('#viewBack'), p = NAV.list[NAV.i - 1], to = p ? [p.h, p.t || 'the last page'] : parent;
  b.hidden = !to; if (!to) return;
  b.href = to[0]; b.title = `Back to ${to[1]}`; b.setAttribute('aria-label', `Back to ${to[1]}`);
}
/* Where the page should sit after a render: a page you return to opens where you left it, also when its data comes later. */
function navScroll() {
  const H = NAV.hold; if (!H) return false;
  if (H.h !== (location.hash || '#dashboard') || Date.now() > H.until) { NAV.hold = null; return false; }
  window.scrollTo(0, H.y); return true;
}
const navLetGo = () => { NAV.hold = null; };
for (const ev of ['wheel', 'touchstart', 'keydown', 'mousedown']) window.addEventListener(ev, navLetGo, { passive: true });
window.addEventListener('scroll', () => { const p = NAV.list[NAV.i]; if (p && !NAV.hold && p.h === (location.hash || '#dashboard')) p.y = window.scrollY; }, { passive: true });
window.addEventListener('pagehide', navSave);
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('#viewBack');
  if (b && NAV.i > 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button)) { e.preventDefault(); history.back(); return; }
  /* "#view" is a place on the page, not a page. */
  if (e.target.closest && e.target.closest('.skip')) { e.preventDefault(); const v = $('#view'); v.focus({ preventScroll: true }); v.scrollIntoView({ block: 'start' }); }
});
