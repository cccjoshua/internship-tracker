/* Every button answers: on each view, press each kind of button on a fresh page and check that something a person can
   see happens within 400 ms (the page, a dialog, a message, the address, a new tab, a download or a file picker).
     node scripts/feedback.js [baseURL]    exit 1 when a button is silent.
   Run on demo data with the AI stub (npm run test:feedback): it changes data. */
const engine = require('playwright')[process.env.BROWSER || 'chromium']; // BROWSER=webkit runs it in Safari's engine
const BASE = process.argv[2] || 'http://127.0.0.1:8767';
const VIEWS = ['dashboard', 'board', 'table', 'inbox', 'contacts', 'insights', 'docs', 'profile', 'settings/search', 'settings/scoring', 'settings/goals', 'settings/calendar', 'settings/notify', 'settings/extension', 'settings/claude', 'settings/sponsor', 'settings/health', 'settings/about', 'settings/data', 'settings/appearance',
  'job/demo-app-1/analyze', 'job/demo-app-1/resume', 'job/demo-app-1/letter', 'job/demo-app-1/apply', 'job/sx-demo1/analyze', 'job/sx-demo1/resume', 'job/sx-demo1/letter', 'job/sx-demo1/apply'];
/* A selected tab or a pressed segment says so already; pressing it again rightly does nothing. */
const SKIP = (b) => b.matches('[aria-current],[aria-pressed="true"],[aria-selected="true"],:disabled') || !!b.closest('dialog:not([open]),[hidden],[inert]');
(async () => {
  const browser = await engine.launch();
  const silent = [], slow = [], mute = new Set(); let n = 0;
  const seen = new Set();
  for (const v of VIEWS) {
    let i = 0;
    for (;;) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
      const state = await (await page.request.get(BASE + '/api/state')).json();
      let out = ''; page.on('download', () => { out = out || 'download'; }); page.on('popup', (p) => { out = out || 'tab'; p.close().catch(() => {}); }); page.on('filechooser', () => { out = out || 'file'; });
      const errs = []; page.on('pageerror', (e) => errs.push(e.message));
      await page.addInitScript(() => { window.print = () => { window.__printed = true; }; });
      await page.goto(`${BASE}/#${v}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(150);
      const b = await page.evaluateHandle(([skipSrc, from, done]) => {
        const skip = eval(skipSrc), seen = new Set(done);
        const folded = (x) => { const d = x.closest('details:not([open])'); return !!d && !(x.matches('summary') && x.parentElement === d && !d.parentElement.closest('details:not([open])')); };
        const L = [...document.querySelectorAll('button,summary,a.btn[href^="#"]')].filter((x) => (x.getClientRects().length || folded(x)) && !skip(x));
        for (let k = from; k < L.length; k++) {
          const x = L[k], d = Object.keys(x.dataset).map((q) => q + (/^(action|fu|lt|tb|rsa|pfa|st|act|ck)$/.test(q) ? '=' + x.dataset[q].split(':')[0] : '')).sort().join(',');
          const sig = (d || x.id || x.className) + '|' + x.textContent.trim().replace(/[\d.,$]+/g, '#').slice(0, 24);
          if (seen.has(sig)) continue;
          window.__sig = sig; window.__next = k + 1; for (let d = x.matches('summary') ? x.parentElement.parentElement.closest('details') : x.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; return x;
        }
        return null;
      }, [SKIP.toString(), i, [...seen]]);
      const el = b.asElement(); if (!el) { await page.close(); break; }
      const { sig, next } = await page.evaluate(() => ({ sig: window.__sig, next: window.__next })); i = next; seen.add(sig); n++;
      /* What a person can see: text, fields, layout and colors of what is in the window. */
      const look = () => page.evaluate(() => { const o = [location.hash, Math.round(scrollY / 8), !!window.__printed, document.documentElement.dataset.theme || '', document.body.className];
        for (const e of document.querySelectorAll('body *')) { if (!e.getClientRects().length || e.closest('.savestate')) continue; const own = [...e.childNodes].filter((c) => c.nodeType === 3).map((c) => c.data.trim()).join(''); o.push(e.tagName + own + (e.value || '') + (e.checked ? 1 : 0) + (e.disabled ? 'd' : '') + (e.open ? 'o' : '') + (e.getAttribute('aria-expanded') || '') + (e.getAttribute('aria-pressed') || '')); }
        const f = document.activeElement; o.push('focus:' + (f && /INPUT|TEXTAREA|SELECT/.test(f.tagName) ? f.id || f.name || f.className : '')); return o.join('\n'); });
      try {
        await el.scrollIntoViewIfNeeded(); const before = await look(); const t = Date.now();
        await el.click({ timeout: 2500 });
        let ok = false; while (Date.now() - t < 400) { if (out || await look() !== before) { ok = true; break; } await page.waitForTimeout(25); }
        if (!ok) { await page.waitForTimeout(1500); (out || await look() !== before ? slow : silent).push(`${v}  ${sig}`); }
      } catch (e) { silent.push(`${v}  ${sig}  (could not press: ${e.message.split('\n')[0].slice(0, 90)})`); }
      if (errs.length) silent.push(`${v}  ${sig}  threw ${errs[0]}`);
      await page.waitForTimeout(120); await page.close();
      const now = await (await fetch(BASE + '/api/state')).json(); // put the data back, so buttons stay independent
      if (now.rev !== state.rev) await fetch(BASE + '/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify(Object.assign({}, state, { baseRev: now.rev })) });
    }
  }
  /* A button that cannot be pressed says why, in its label or its tooltip. */
  { const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    for (const v of VIEWS) { await page.goto(`${BASE}/#${v}`); await page.waitForTimeout(400);
      for (const s of await page.evaluate(() => [...document.querySelectorAll('button:disabled')].filter((b) => b.getClientRects().length && !b.title && !/…/.test(b.textContent) && !b.getAttribute('aria-describedby') && !/^Move (up|down)$/.test(b.getAttribute('aria-label') || '')) // the first row cannot move up: the place says why
        .map((b) => (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 40)))) mute.add(`${v}  ${s}`); } }
  await browser.close();
  console.log(`${n} kinds of buttons pressed on ${VIEWS.length} pages`);
  for (const s of slow) console.log('SLOW   ' + s);
  for (const s of silent) console.log('SILENT ' + s);
  for (const s of mute) console.log('NO REASON ' + s);
  process.exit(silent.length + slow.length + mute.size ? 1 : 0);
})();
