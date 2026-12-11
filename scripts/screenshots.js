/* Regenerates the README screenshots from the synthetic demo data (fictional companies only).
   Run on a Mac so the pages render in SF Pro, the way they are meant to look:
     npm run screenshots
   which starts a throwaway demo server on port 8767, captures, and stops it. To capture from a server you started
   yourself:  node scripts/screenshots.js http://127.0.0.1:8766
   Writes 2x PNGs to docs/screenshots/. The job pages and the extension screenshots are not regenerated here. */
const { chromium } = require('playwright');
const path = require('node:path');

const base = process.argv[2] || 'http://127.0.0.1:8767';
const out = (n) => path.join(__dirname, '..', 'docs', 'screenshots', n);
const settle = (p, ms = 500) => p.waitForTimeout(ms);

async function open(p, hash) {
  await p.goto(base + '/' + hash, { waitUntil: 'networkidle' });
  if (await p.locator('dialog#dlg[open]').count()) await p.keyboard.press('Escape'); // first-run guide
  await p.addStyleTag({ content: '.stub-banner,[data-stub-banner]{display:none!important}' }).catch(() => {}); // demo-mode notice
  await settle(p);
}

(async () => {
  const b = await chromium.launch();
  const shots = [];
  for (const scheme of ['light']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: scheme });
    const p = await ctx.newPage();

    await open(p, '#dashboard');
    await p.screenshot({ path: out('dashboard.png') }); shots.push('dashboard.png');

    await open(p, '#inbox');
    const row = p.locator('.lrow .lmain').first();
    if (await row.count()) { await row.click(); await settle(p); }
    await p.screenshot({ path: out('listings.png') }); shots.push('listings.png');
    await p.keyboard.press('Escape');

    await open(p, '#board');
    await p.screenshot({ path: out('applications-board.png') }); shots.push('applications-board.png');

    await open(p, '#profile');
    await p.screenshot({ path: out('profile.png') }); shots.push('profile.png');

    await open(p, '#insights');
    await p.screenshot({ path: out('insights.png') }); shots.push('insights.png');
    await ctx.close();
  }

  const phone = await b.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const q = await phone.newPage();
  await open(q, '#inbox');
  await q.screenshot({ path: out('phone-listings.png') }); shots.push('phone-listings.png');
  await phone.close();

  await b.close();
  console.log('Wrote docs/screenshots/: ' + shots.join(', '));
})().catch((e) => { console.error(e); process.exit(1); });
