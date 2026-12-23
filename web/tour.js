/* Guided tour (DESIGN.md §17): coach marks that walk a first-time user through the daily workflow, page by page.
   Each step names one place on screen, says what it is for and what to do there. The highlighted element stays
   visible through a cut-out; everything else is dimmed. Keyboard: → / Enter next, ← back, Esc ends. On a phone, or
   when a step's element is hidden, the card is centred instead. Started after the first-run setup, from Settings › Appearance,
   from the shortcuts sheet (?) and from Search ("Take the tour"). */
(() => {
  'use strict';
  const I = window.IAT; if (!I) return;
  const $ = (s) => document.querySelector(s);
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  /* Six steps in the order of a working day: facts first, then what to apply to, then keeping it moving.
     Contacts, Insights and Settings are named in the last step rather than toured one by one. */
  const STEPS = [
    { view: 'profile', sel: '[data-nav="profile"]', title: 'Start with your Profile',
      body: 'Six stops, about a minute. Your Profile is the only source of facts for scores, eligibility, resumes and letters: nothing is invented, and points you have not confirmed are never used. It is stored on your computer; Claude reads only what a task needs, when you ask.' },
    { view: 'inbox', sel: '[data-nav="inbox"]', title: 'New listings',
      body: 'Fresh internships every two hours, ranked for your tracks, skills and visa situation. Select a row to see why; with the preview open, S saves and X skips. Watch a company to hear when it posts.' },
    { view: 'dashboard', sel: '.a-top', title: 'Today’s queue',
      body: 'Each morning, the few things worth doing now: deadlines first, then saved jobs, then the best new listings. Beside it, Needs attention lists next steps, interviews and follow-ups.' },
    { view: 'board', sel: '[data-nav="apps"]', title: 'Applications',
      body: `Every job you saved or sent. Drag a card to change its stage, or switch to List to sort by date. Add a job you found elsewhere with + (${MOD} N), or clip it with the Chrome extension.` },
    { view: 'board', sel: null, title: 'One job, four steps',
      body: 'Open a job to Analyze the posting (fit and eligibility from your Profile), build a tailored Resume, write an optional Cover letter, then Apply with the answers forms ask for.' },
    { view: 'dashboard', sel: '.rail-search', title: 'Find anything',
      body: `${MOD} K searches applications, contacts, listings and settings. Contacts and Insights are in the sidebar; press ? for every shortcut. Take this tour again by searching “tour”.`, last: true },
  ];
  let i = 0, root = null, ring = null, card = null, lastFocus = null, raf = 0;
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(), c = getComputedStyle(el); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
  function build() {
    root = document.createElement('div'); root.className = 'tour'; root.innerHTML = '<div class="tour-ring" aria-hidden="true"></div>';
    card = document.createElement('div'); card.className = 'tour-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'tourT'); card.setAttribute('aria-describedby', 'tourB');
    root.appendChild(card); document.body.appendChild(root); ring = root.querySelector('.tour-ring');
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tour]'); if (b) { const k = b.dataset.tour; if (k === 'next') return step(i + 1); if (k === 'back') return step(i - 1); return end(k === 'done'); }
      if (e.target === root) e.stopPropagation(); // clicks on the dimmed page do nothing
    });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
  }
  function onKey(e) {
    if (!root) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return end(false); }
    if ((e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest('button'))) && !e.isComposing) { e.preventDefault(); e.stopPropagation(); return step(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); return step(i - 1); }
    if (e.key === 'Tab') { // keep focus inside the card
      const f = [...card.querySelectorAll('button')]; if (!f.length) return;
      const k = f.indexOf(document.activeElement);
      if (e.shiftKey && k <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && k === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
    if (!['Shift', 'Tab'].includes(e.key) && !e.target.closest('.tour-card')) e.stopPropagation(); // shortcuts stay off while touring
  }
  /* A step whose element is missing (an empty account has no attention list yet) uses its alternative, if it has one. */
  const cur = () => { const s = STEPS[i]; if (s.alt && !visible($(s.sel)) && visible($(s.alt.sel))) return Object.assign({}, s, s.alt); return s; };
  function target() { const s = cur(); if (!s.sel) return null; const el = $(s.sel); return visible(el) ? el : null; }
  function place() {
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      if (!root) return;
      const el = target(), W = innerWidth, H = innerHeight, cw = Math.min(360, W - 32);
      card.style.width = cw + 'px';
      if (!el) { ring.hidden = true; root.classList.add('dim'); card.style.left = Math.round((W - cw) / 2) + 'px'; card.style.top = Math.round(Math.max(24, (H - card.offsetHeight) / 2)) + 'px'; card.classList.add('center'); return; }
      root.classList.remove('dim'); card.classList.remove('center');
      const r = el.getBoundingClientRect(), pad = 6;
      ring.hidden = false;
      Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
      const ch = card.offsetHeight, gap = 14;
      let left, top;
      if (r.right + gap + cw <= W - 16 && r.width < W * 0.4) { left = r.right + gap; top = Math.min(Math.max(16, r.top), H - ch - 16); } // beside (sidebar items)
      else if (r.bottom + gap + ch <= H - 16) { top = r.bottom + gap; left = Math.min(Math.max(16, r.left), W - cw - 16); }          // below
      else if (r.top - gap - ch >= 16) { top = r.top - gap - ch; left = Math.min(Math.max(16, r.left), W - cw - 16); }               // above
      else { top = Math.max(16, H - ch - 16); left = Math.max(16, (W - cw) / 2); }
      card.style.left = Math.round(left) + 'px'; card.style.top = Math.round(top) + 'px';
    });
  }
  function step(n) {
    if (n < 0) return; if (n >= STEPS.length) return end(true);
    i = n;
    const show = () => {
      const s = cur(), el = s.sel && $(s.sel);
      if (el && visible(el)) el.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      card.innerHTML = `<p class="tour-n">${i + 1} of ${STEPS.length}</p><h2 id="tourT">${s.title}</h2><p id="tourB">${s.body}</p>
        <div class="tour-acts">${s.last ? '' : '<button class="btn ghost" type="button" data-tour="skip">Skip tour</button>'}<span class="spacer"></span>${i ? '<button class="btn" type="button" data-tour="back">Back</button>' : ''}<button class="btn primary" type="button" data-tour="${s.last ? 'done' : 'next'}">${s.last ? 'Start using it' : i ? 'Next' : 'Show me'}</button></div>`;
      place(); setTimeout(() => { const b = card.querySelector('.btn.primary'); if (b) b.focus({ preventScroll: true }); }, 0);
    };
    if (I.route() !== STEPS[i].view) { location.hash = STEPS[i].view; setTimeout(show, 160); } else show();
  }
  function end(done) {
    if (!root) return;
    document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true);
    root.remove(); root = null;
    try { I.S.settings.toured = true; I.save(); } catch (_) { /* best effort */ }
    if (location.hash !== '#dashboard') location.hash = 'dashboard';
    I.toast(done ? 'Tour finished. Start with your Profile.' : 'Tour closed. Take it again any time: search “tour”.');
    if (lastFocus && lastFocus.focus) setTimeout(() => lastFocus.focus(), 200);
  }
  function start() {
    if (root) return; lastFocus = document.activeElement; i = 0; build(); step(0);
  }
  window.IATTour = { start };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-action="tour"]'); if (b) { e.preventDefault(); const d = document.querySelector('dialog[open]'); if (d) d.close(); start(); } });
})();
