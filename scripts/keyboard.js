/* What axe cannot see, checked by using the page (docs/DESIGN.md, "Accessibility"): walk every view with Tab, and look at
   what a person with a keyboard, a tremor or large text meets.
     - every stop has a name, can be seen, and shows a focus ring;  - Tab leaves no control out of reach behind another;
     - a control is at least 24 px, or has that much room around it (WCAG 2.5.8);  - text spacing set by the reader (1.4.12) cuts nothing off;
     - a dialog keeps the focus inside, closes with Esc and gives the focus back.
   Run: npm run test:keyboard */
const engine = require('playwright')[process.env.BROWSER || 'chromium'];
const base = process.argv[2] || 'http://127.0.0.1:8767';
const VIEWS = ['dashboard', 'inbox', 'board', 'table', 'contacts', 'insights', 'docs', 'profile', 'settings/search', 'settings/scoring', 'settings/claude', 'settings/data', 'settings/sponsor', 'settings/extension', 'settings/about', 'JOB', 'JOB/resume', 'JOB/letter', 'JOB/apply'];
const TAB = process.env.BROWSER === 'webkit' ? 'Alt+Tab' : 'Tab'; // Safari reaches links with Option-Tab
(async () => {
  const b = await engine.launch(), bad = new Set(); let stops = 0;
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  p.on('pageerror', (e) => bad.add('error: ' + e.message));
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  const job = await p.evaluate(() => { S.settings.toured = true; return (S.apps.find((a) => a.status === 'saved' && (kitOf(a) || {}).analyzed) || S.apps[0]).id; });
  for (const v of VIEWS) {
    await p.evaluate((h) => { location.hash = h; }, v.replace('JOB', 'job/' + job)); await p.waitForTimeout(600);
    await p.evaluate(() => { document.activeElement.blur(); window.getSelection().removeAllRanges(); const s = document.querySelector('.skip'); s.focus(); });
    let last = '';
    for (let i = 0; i < 170; i++) {
      await p.keyboard.press(TAB);
      const r = await p.evaluate(() => {
        const x = document.activeElement; if (!x || x === document.body) return null;
        x.dataset.kbd = x.dataset.kbd || String((window.__k = (window.__k || 0) + 1));
        const q = x.getBoundingClientRect(), c = getComputedStyle(x), host = x.closest('label') || x, hq = host.getBoundingClientRect();
        const ring = (n) => { const s = getComputedStyle(n); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1) || (s.boxShadow !== 'none' && /\d/.test(s.boxShadow)); };
        const name = (x.getAttribute('aria-label') || (x.getAttribute('aria-labelledby') || '').split(' ').map((i) => (document.getElementById(i) || {}).textContent || '').join(' ') || (x.labels && [...x.labels].map((l) => l.textContent).join(' ')) || x.innerText || x.title || x.placeholder || '').trim();
        const at = document.elementFromPoint(q.x + q.width / 2, q.y + Math.min(q.height / 2, 12)), seen = q.width > 0 && q.bottom > 0 && q.top < innerHeight && (!at || at === x || x.contains(at) || at.contains(x) || host.contains(at));
        const inline = /^inline$/.test(c.display) && !!x.closest('p,li,span,td,small,.sub');
        /* room: the 24 px circle around a small target must not touch another target */
        let room = true; const w = Math.max(q.width, hq.width), h = Math.max(q.height, hq.height);
        if ((w < 23.5 || h < 23.5) && !inline) { const cx = q.x + q.width / 2, cy = q.y + q.height / 2; room = ![...document.querySelectorAll('a[href],button,input,select,summary')].some((o) => { if (o === x || o.contains(x) || x.contains(o)) return false; const z = o.getBoundingClientRect(); if (!z.width) return false; const dx = Math.max(z.x - cx, 0, cx - z.right), dy = Math.max(z.y - cy, 0, cy - z.bottom); return Math.hypot(dx, dy) < 12; }); }
        const who = x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + '.' + [...x.classList].slice(0, 3).join('.') + ' "' + name.slice(0, 30).replace(/\s+/g, ' ') + '"';
        return { k: x.dataset.kbd, who, name: !!name, seen, ring: ring(x) || [...x.querySelectorAll('.hit')].some((n) => getComputedStyle(n).stroke !== 'none') || (x.parentElement && ring(x.parentElement)) || ring(host), size: `${Math.round(w)}x${Math.round(h)}`, room };
      });
      if (!r || r.k === last) break; last = r.k; stops++;
      if (!r.name) bad.add(`no name: ${r.who} on ${v}`); if (!r.ring) bad.add(`no focus ring: ${r.who} on ${v}`);
      if (!r.seen) bad.add(`focus is hidden: ${r.who} on ${v}`); if (!r.room) bad.add(`too small (${r.size}): ${r.who} on ${v}`);
    }
    /* the reader's own text spacing */
    const cut = await p.evaluate(() => {
      const s = document.createElement('style'); s.textContent = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}'; document.head.append(s);
      const L = [...document.querySelectorAll('#view :is(button,a.btn,h1,h2,h3,label,.chip), .rail a, header.top :is(button,h1)')].filter((x) => { const c = getComputedStyle(x); return x.getClientRects().length && !x.matches('.sr') && !x.closest('.pk-preview,.rs-paper') && c.textOverflow !== 'ellipsis' && /hidden|clip/.test(c.overflowX + c.overflowY) && (x.scrollWidth > x.clientWidth + 2 || x.scrollHeight > x.clientHeight + 3); }).map((x) => x.className + ' "' + x.textContent.trim().slice(0, 30) + '"');
      s.remove(); return L.slice(0, 4);
    });
    for (const c of cut) bad.add(`text spacing cuts it off: ${c} on ${v}`);
  }
  /* a dialog: focus inside, Esc, focus back */
  await p.evaluate(() => { location.hash = 'dashboard'; }); await p.waitForTimeout(400);
  for (const [name, sel] of [['Sent this week', '.pg [data-sent="week"]'], ['Shortcuts', '[data-action="help"]']]) {
    const o = p.locator(sel).first(); await o.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    for (let i = 0; i < 12; i++) { await p.keyboard.press(TAB); if (!await p.evaluate(() => { const a = document.activeElement; return a === document.body || !!a.closest('dialog[open]'); })) { bad.add(`${name}: Tab leaves the dialog`); break; } }
    if (!await p.evaluate(() => { const d = document.querySelector('dialog[open]'); return d && (d.getAttribute('aria-label') || document.getElementById(d.getAttribute('aria-labelledby'))); })) bad.add(`${name}: the dialog has no name`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    if (await p.locator('dialog[open]').count()) bad.add(`${name}: Esc does not close it`); if (!await o.evaluate((x) => x === document.activeElement)) bad.add(`${name}: the focus does not come back`);
  }
  /* the sidebar button: with the sidebar hidden nothing in it takes the focus */
  await p.locator('#railTg').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  if (await p.locator('#railTg').getAttribute('aria-expanded') !== 'false') bad.add('sidebar button does not say it is closed');
  await p.evaluate(() => document.querySelector('.skip').focus()); for (let i = 0; i < 6; i++) { await p.keyboard.press(TAB); if (await p.evaluate(() => !!document.activeElement.closest('.rail'))) { bad.add('the hidden sidebar takes the focus'); break; } }
  await p.locator('#railTg').click();
  await b.close();
  for (const x of bad) console.log('FAIL ' + x);
  console.log(`${stops} Tab stops in ${VIEWS.length} views, ${bad.size} problems`); process.exit(bad.size ? 1 : 0);
})();
