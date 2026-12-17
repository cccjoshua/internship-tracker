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
  const STEPS = [
    { view: 'dashboard', sel: null, title: 'Welcome to your internship tracker',
      body: 'This tour takes about a minute. It shows the daily routine: see what to apply to, apply with a tailored resume, keep every application moving, and learn from the results. Everything stays on your Mac.' },
    { view: 'dashboard', sel: '.strip', title: 'Your pace for today',
      body: 'Applications sent today and this week against your goals, what needs you within three days, and what you saved but have not sent. Select a number to change a goal or open that list.' },
    { view: 'dashboard', sel: '.a-top', title: 'Today’s queue',
      body: 'The few things worth doing now, ranked by your own rules: deadlines first, then saved applications, then the best new listings. Select a row to preview it; Save or Analyze moves it forward.' },
    { view: 'dashboard', sel: '#attn', title: 'Needs attention',
      body: 'Deadlines, next steps, interviews, follow-ups and companies on your Watchlist that just opened. Each line has its own action, such as Copy email for a follow-up.',
      alt: { sel: '.a-att', title: 'Get started', body: 'With no applications yet, this column lists your first three steps. Once you apply, it becomes Needs attention: deadlines, next steps, interviews and follow-ups, each with its own action.' } },
    { view: 'inbox', sel: '[data-nav="inbox"]', title: 'New listings',
      body: 'Fresh internships from the feed every two hours, scored for your tracks, skills and visa situation. Select a row to see why it ranks where it does. With the preview open, S saves and X skips.' },
    { view: 'inbox', sel: '[data-action="view-menu"]', title: 'Sort, filter and watch',
      body: 'Sort by priority or date, hide postings that will not sponsor, select many at once, or Watch a company to be told the moment it posts an internship.' },
    { view: 'board', sel: '[data-nav="apps"]', title: 'Applications',
      body: 'Every job you saved or sent. Drag a card to change its stage, or switch to List for dates, next actions and sorting. Open any application to edit dates, interviews, contacts and notes.' },
    { view: 'board', sel: '#addBtn', title: 'Add an application',
      body: 'For a job you found elsewhere. The Chrome extension in the extension folder clips a posting from any page in one click. Shortcut: N.' },
    { view: 'board', sel: null, title: 'One job, four steps',
      body: 'Open a job page to Analyze the posting (fit and eligibility, computed from your Profile), build a tailored Resume, write an optional Cover letter, then Apply with the answers application forms ask for.' },
    { view: 'contacts', sel: '[data-nav="contacts"]', title: 'Contacts',
      body: 'Recruiters, referrals and alumni from all your applications in one list, with follow-up dates. Add people inside an application; log a conversation here with Contacted today.' },
    { view: 'insights', sel: '[data-nav="insights"]', title: 'Insights',
      body: 'Are you doing better than last month, where do applications stop, what is waiting for a reply, and which track works best. Switch between 30 days, 90 days and the season.' },
    { view: 'profile', sel: '[data-nav="profile"]', title: 'Your Profile comes first',
      body: 'The only source of facts for scores, eligibility, resumes and letters. Fill it in before you tailor anything: nothing is ever invented, and points you have not confirmed are never used.' },
    { view: 'dashboard', sel: '.rail-search', title: 'Find anything',
      body: `Press ${MOD} K (or /) to search applications, contacts, listings, settings and actions. Press ? for every keyboard shortcut.` },
    { view: 'dashboard', sel: null, title: 'You are ready',
      body: 'Start with your Profile, then save three listings you like. You can take this tour again from Settings › Appearance, from the shortcuts sheet (?) or by searching “tour”.', last: true },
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
