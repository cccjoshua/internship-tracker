/* Internship Tracker page · Back: where you were, and how far down the page.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step.
   Every page has its own address, so the browser's Back and Forward work. This adds what they do not give: Back and
   Forward in the toolbar (an installed app has no browser buttons), the way from a job back to its list, and the scroll
   position. The list lives in this tab's session storage and survives a reload. */
'use strict';
const NAV = { list: [], i: -1, hold: null, side: null, back: 0 };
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
  navSave(); navArrows();
}
/* Back and Forward at the start of the toolbar, as in Safari and Finder: every step, one at a time. An installed app has
   no browser buttons, so these are the only ones there. A button that has nowhere left to go hands its focus to the other. */
function navArrows() {
  const b = $('#navBack'), f = $('#navFwd'), was = document.activeElement, name = (k) => (NAV.list[k] || {}).t;
  b.disabled = NAV.i <= 0; f.disabled = NAV.i >= NAV.list.length - 1;
  b.title = b.disabled ? 'Back' : `Back${name(NAV.i - 1) ? ` to ${name(NAV.i - 1)}` : ''}`; f.title = f.disabled ? 'Forward' : `Forward${name(NAV.i + 1) ? ` to ${name(NAV.i + 1)}` : ''}`;
  if ((was === b && b.disabled) || (was === f && f.disabled)) (b.disabled ? (f.disabled ? $('#view') : f) : b).focus({ preventScroll: true });
}
/* The Back button, only where there is something to go back to:
     - a page inside another (a job) leads to the list you came from, past other jobs and steps in between;
     - a page in the sidebar has none. The one exception: a link on a job page sent you there (its Profile, its contact),
       so the way back to that job stays in reach. The sidebar itself always starts fresh.
   It carries the name of the place it leads to. The browser's own Back still walks every step. */
function navButton(title, parent) {
  const me = NAV.list[NAV.i], b = $('#viewBack'); let j = -1;
  if (me) { me.t = title; me.in = !!parent; if (NAV.side !== null) { me.side = NAV.side; NAV.side = null; } navSave(); }
  if (parent) { j = NAV.i - 1; while (j >= 0 && NAV.list[j].in) j--; }
  else if (me && !me.side && NAV.i > 0 && NAV.list[NAV.i - 1].in) j = NAV.i - 1;
  const p = NAV.list[j], to = p ? [p.h, p.t || 'the list'] : parent;
  NAV.back = p ? j - NAV.i : 0; b.hidden = !to; if (!to) return;
  b.href = to[0]; b.title = `Back to ${to[1]}`; b.setAttribute('aria-label', `Back to ${to[1]}`); $('#viewBackT').textContent = to[1];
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
  const hs = e.target.closest && e.target.closest('[data-hist]'); if (hs) { if (!hs.disabled) history.go(+hs.dataset.hist); return; }
  const b = e.target.closest && e.target.closest('#viewBack');
  if (b && NAV.back < 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button)) { e.preventDefault(); history.go(NAV.back); return; }
  if (e.target.closest && e.target.closest('[data-nav]')) NAV.side = true; // chosen in the sidebar or the tab bar
  /* "#view" is a place on the page, not a page. */
  if (e.target.closest && e.target.closest('.skip')) { e.preventDefault(); const v = $('#view'); v.focus({ preventScroll: true }); v.scrollIntoView({ block: 'start' }); }
});
