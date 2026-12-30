/* Under the pointer: every kind of control on every page must answer when the pointer rests on it, and one kind answers
   in one way (docs/DESIGN.md, "Under the pointer"). What is selected or switched off already is left out: it stays as it is.
   Run: npm run test:hover   (the demo server must be on the port below) */
const engine = require('playwright')[process.env.BROWSER || 'chromium']; // BROWSER=webkit runs it in Safari's engine
const base = process.argv[2] || 'http://127.0.0.1:8767';
const VIEWS = ['dashboard', 'inbox', 'board', 'table', 'contacts', 'insights', 'docs', 'profile', ...['search', 'goals', 'scoring', 'calendar', 'notify', 'extension', 'appearance', 'claude', 'sponsor', 'data', 'health', 'about'].map((x) => 'settings/' + x), 'JOB', 'JOB/analyze', 'JOB/resume', 'JOB/letter', 'JOB/apply', '+sent', '+edit', '+menu'];
const SEL = ':is(#view,.rail,.titlebar,header,#dlg[open],#drawer:not([hidden])) :is(a[href],button,summary,[role="button"],tr[data-open],.stk)';

/* The words that name a kind: its tag, its classes without states, and where it lives when it has no class. */
function kind(x) {
  const r = x.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return null;
  if (x.disabled || x.matches('[aria-pressed="true"],[aria-current],[aria-selected="true"],[aria-disabled="true"],.on')) return null;
  const c = [...x.classList].filter((k) => !/^(on|now|done|sel|part|peeking|b[123]|u-\w+|is-\w+)$/.test(k)), p = x.parentElement;
  return x.tagName.toLowerCase() + (c.length ? '.' + c.slice(0, 4).join('.') : ` in ${[...p.classList].slice(0, 2).join('.') || p.tagName.toLowerCase()}`);
}
/* How it looks: itself, the row it sits in, and the part of it that carries the effect. */
function looks(x) {
  const f = (n) => { if (!n) return ''; const c = getComputedStyle(n); return [c.backgroundColor, c.color, c.textDecorationLine, c.textDecorationThickness, c.boxShadow, c.opacity, c.filter, c.fill].join('|'); };
  const row = x.closest('li,tr,.lrow,.card');
  return [x, row, x.closest('td') || (x.cells && x.cells[0]), ...x.querySelectorAll('b,.nx-l,.hit')].slice(0, 6).map(f).join('\n');
}
(async () => {
  const b = await engine.launch(), p = await b.newPage({ viewport: { width: 1440, height: 1000 } }), seen = new Set(), silent = [], errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  const job = await p.evaluate(() => { S.settings.toured = true; S.apps.push(blankApp({ company: 'Hovertest', role: 'Data Intern', status: 'applied', url: 'https://example.org/1', history: [{ s: 'applied', d: iso(TODAY) }] })); return (S.apps.find((a) => a.status === 'saved' && (kitOf(a) || {}).analyzed) || S.apps[0]).id; });
  for (const v of VIEWS) {
    if (v[0] === '+') {
      await p.evaluate(() => { location.hash = 'dashboard'; }); await p.waitForTimeout(400);
      if (v === '+sent') await p.locator('.pg [data-sent="week"]').first().click(); else if (v === '+edit') await p.evaluate((i) => openDrawer(i), job); else await p.locator('.more-btn, .btn.icon[aria-haspopup]').first().click();
    } else await p.evaluate((h) => { location.hash = h; }, v.replace('JOB', 'job/' + job));
    await p.waitForTimeout(600);
    for (const e of await p.$$(SEL)) {
      const k = await e.evaluate(kind).catch(() => null); if (!k || seen.has(k)) continue;
      try {
        await e.scrollIntoViewIfNeeded({ timeout: 400 }); await p.mouse.move(1, 999); await p.waitForTimeout(190);
        const at = await e.evaluate((x) => { const r = x.getClientRects()[0], q = [r.x + Math.min(8, r.width / 2), r.y + r.height / 2], t = document.elementFromPoint(...q); return t && (t === x || x.contains(t) || (x.matches('tr') && t.closest('tr') === x)) ? q : null; });
        if (!at) continue; // under a sticky bar or folded away: another one of its kind may be free
        const before = await e.evaluate(looks); await p.mouse.move(...at); await p.waitForTimeout(210);
        const after = await e.evaluate(looks), hand = await e.evaluate((x) => { const c = getComputedStyle(x).cursor; return c === 'auto' && x.matches('a[href]') ? 'pointer' : c; }); // WebKit says auto for a link and shows the hand
        seen.add(k);
        if (before === after || !['pointer', 'grab'].includes(hand)) silent.push(`${k} on ${v}${before === after ? ' does not answer' : ` has the ${hand} cursor`}`);
      } catch (_) { /* gone since the list was made */ }
    }
    if (v[0] === '+') { await p.keyboard.press('Escape'); await p.waitForTimeout(250); }
  }
  /* One kind, one answer: every row you can open takes the same tint. */
  await p.evaluate(() => { location.hash = 'dashboard'; }); await p.waitForTimeout(400);
  const tints = new Map(), tint = async (name, sel) => { const e = p.locator(sel).first(); if (!await e.count()) return; await e.hover(); await p.waitForTimeout(220); tints.set(name, await e.evaluate((x) => getComputedStyle(x.matches('tr') ? x.cells[0] : x).backgroundColor)); };
  await tint('Up next', '.tmatch li:not(.peeking)');
  await p.locator('.pg [data-sent="week"]').first().click(); await p.waitForTimeout(300); await tint('Sent this week', '.sn-row'); await p.keyboard.press('Escape');
  await p.evaluate(() => { location.hash = 'inbox'; }); await p.waitForTimeout(500); await tint('New listings', '.lrow:not(.peeking)');
  await p.evaluate(() => { location.hash = 'table'; }); await p.waitForTimeout(500); await tint('Applications', 'tr[data-open]');
  const mixed = new Set(tints.values()).size > 1 || tints.size < 4;
  await b.close();
  for (const s of silent) console.log('FAIL ' + s); for (const s of new Set(errors)) console.log('FAIL ' + s);
  if (mixed) console.log('FAIL rows answer in different ways: ' + JSON.stringify([...tints]));
  console.log(`${seen.size} kinds of controls pointed at in ${VIEWS.length} views, ${silent.length} silent`);
  process.exit(silent.length || errors.length || mixed ? 1 : 0);
})();
