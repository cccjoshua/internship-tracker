/* Internship Tracker page · Back and Forward: one level up, and down again.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step.
   The app is a sidebar with pages, and jobs inside those pages, so Back works as in a Mac app of that shape (the system's
   NavigationSplitView): it goes up to the page that holds this one, never through everything you clicked.
     - A page chosen in the sidebar is the top. Both buttons are dimmed there.
     - A job is one level down: Back leads to the list it was opened from. Its steps, and other jobs opened from it, are
       side by side on that level, so they add nothing.
     - A page opened from a link on a job (its Profile entry, its contact) is one more level: Back leads to that job.
     - Forward returns to what Back just left, until you open something else.
   So Back is never more than two presses from the top. The browser's own Back still retraces every step, as on any site.
   The list lives in this tab's session storage and survives a reload, with the place on the page. */
'use strict';
const NAV = { list: [], i: -1, hold: null, side: false, fwd: [], next: null, parent: null };
try { const s = JSON.parse(sessionStorage.getItem('iat-nav') || 'null'), k = (history.state || {}).nav; if (s && Array.isArray(s.list) && s.list[k]) { NAV.list = s.list; NAV.i = k; NAV.fwd = k === s.i && Array.isArray(s.fwd) ? s.fwd : []; NAV.hold = { h: location.hash || '#dashboard', y: s.list[k].y || 0, until: Date.now() + 4000 }; } } catch (_) { /* private window: Back works until a reload */ }
try { history.scrollRestoration = 'manual'; } catch (_) { /* older browser */ }
const navSave = () => { try { sessionStorage.setItem('iat-nav', JSON.stringify({ list: NAV.list, i: NAV.i, fwd: NAV.fwd })); } catch (_) { /* private window */ } };
/* Change the address without a new step in the history (a Settings pane, a tidied address). */
const swapHash = (h) => history.replaceState(history.state, '', h);
/* The page above a new one, as its place in the list, or -1 at the top. */
function navAbove(inside) {
  let j = NAV.i - 1; if (NAV.side || !NAV.list[j]) return -1;
  if (!inside) return NAV.list[j].in ? j : -1;
  for (let n = 0; j >= 0 && NAV.list[j] && n < 60; n++) { const p = NAV.list[j], up = Number.isInteger(p.up) ? p.up : -1; if (p.in || (NAV.list[up] || {}).in) j = up; else return j; }
  return -1;
}
/* Called at the start of every render: is this a new page, or a return to one? */
function navSync() {
  const h = location.hash || '#dashboard', k = (history.state || {}).nav, last = NAV.fwd[NAV.fwd.length - 1];
  if (Number.isInteger(k) && NAV.list[k]) {
    if (k !== NAV.i) {
      const was = NAV.list[NAV.i];
      if (was && was.up === k) NAV.fwd.push({ k: NAV.i, h: was.h, t: was.t }); else if (last && last.k === k) NAV.fwd.pop(); else NAV.fwd = [];
      NAV.i = k; NAV.hold = { h, y: NAV.list[k].y || 0, until: Date.now() + 2500 };
    }
    NAV.list[k].h = h;
  } else {
    const inside = !!(VIEWS[route()] || [])[2];
    NAV.i += 1; NAV.list.length = NAV.i; NAV.list.push({ h, y: 0, t: '', in: inside, up: navAbove(inside) }); NAV.hold = null; NAV.fwd = NAV.next || [];
    history.replaceState(Object.assign({}, history.state, { nav: NAV.i }), '');
  }
  NAV.side = false; NAV.next = null; navSave();
}
/* Where Back leads from here: [address, name], or null at the top. A job opened by its address has no page above it in
   this tab, so its list stands in. */
function navTo() { const me = NAV.list[NAV.i], p = me && NAV.list[me.up]; return p ? [p.h, p.t || 'the list'] : me && me.in ? NAV.parent : null; }
const NAV_FAR = 40; // browsers keep about 50 steps; past that, the address is opened anew
function navBack() {
  const to = navTo(), me = NAV.list[NAV.i]; if (!to) return;
  if (NAV.list[me.up] && NAV.i - me.up <= NAV_FAR) { history.go(me.up - NAV.i); return; }
  NAV.next = [...NAV.fwd, { h: me.h, t: me.t }].map(({ h, t }) => ({ h, t })); NAV.side = true; location.hash = to[0];
}
function navFwd() {
  const f = NAV.fwd[NAV.fwd.length - 1]; if (!f) return;
  if (f.k > NAV.i && NAV.list[f.k]) { history.go(f.k - NAV.i); return; }
  NAV.next = NAV.fwd.slice(0, -1); location.hash = f.h;
}
/* After every render: the two toolbar buttons, and on narrow screens the named way back ("‹ New listings"). A button that
   has nowhere left to go hands its focus to the other. */
function navButton(title, parent) {
  const me = NAV.list[NAV.i]; if (me) me.t = title; NAV.parent = parent; navSave();
  const to = navTo(), f = NAV.fwd[NAV.fwd.length - 1], b = $('#navBack'), w = $('#navFwd'), v = $('#viewBack'), was = document.activeElement;
  b.disabled = !to; w.disabled = !f; v.hidden = !to;
  b.title = to ? `Back to ${to[1]}${IS_MAC ? ' (⌘[)' : ''}` : 'Back'; w.title = f ? `Forward to ${f.t || 'the page you left'}${IS_MAC ? ' (⌘])' : ''}` : 'Forward';
  if (to) { v.href = to[0]; v.title = `Back to ${to[1]}`; v.setAttribute('aria-label', `Back to ${to[1]}`); $('#viewBackT').textContent = to[1]; }
  if ((was === b && !to) || (was === w && !f)) (to ? b : f ? w : $('#view')).focus({ preventScroll: true });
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
  const at = (q) => e.target.closest && e.target.closest(q), plain = !(e.metaKey || e.ctrlKey || e.shiftKey || e.button);
  const hs = at('[data-hist]'); if (hs) { if (!hs.disabled) (hs.dataset.hist === '1' ? navFwd : navBack)(); return; }
  if (at('#viewBack') && plain) { e.preventDefault(); navBack(); return; }
  const n = at('[data-nav]'); if (n && plain && n.hash !== (location.hash || '#dashboard')) NAV.side = true; // chosen in the sidebar or the tab bar: the top
  /* "#view" is a place on the page, not a page. */
  if (e.target.closest && e.target.closest('.skip')) { e.preventDefault(); const v = $('#view'); v.focus({ preventScroll: true }); v.scrollIntoView({ block: 'start' }); }
});
/* ⌘[ and ⌘] do what the buttons do. At the top a browser tab keeps its own meaning for them; the installed app has none. */
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || (!IS_MAC && e.ctrlKey)) || e.shiftKey || e.altKey || !['[', ']'].includes(e.key) || document.querySelector('dialog[open]') || !$('#drawer').hidden) return;
  const go = e.key === '[' ? navTo() : NAV.fwd.length; if (!go && !matchMedia('(display-mode: standalone)').matches) return;
  e.preventDefault(); if (go) (e.key === '[' ? navBack : navFwd)();
});
