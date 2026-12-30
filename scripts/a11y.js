const engine = require('playwright')[process.env.BROWSER || 'chromium']; // BROWSER=webkit runs it in Safari's engine
const fs = require('fs');
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
/* WCAG 2.2 AA scan with axe-core of every main view, in Light, Dark and Increase Contrast (npm run test:a11y).
   Exits 1 on any violation, so a release cannot ship with one. */
const base = process.argv[2] || 'http://127.0.0.1:8767';
const routes = ['#dashboard', '#inbox', '#board', '#table', '#contacts', '#insights', '#docs', '#profile', '#settings', '#settings/sponsor', '#settings/extension', '#settings/data', '#settings/about', '#job/sx-demo1', '#job/sx-demo6', '#job/sx-demo1/resume'];
(async () => {
  const b = await engine.launch();
  const out = [];
  for (const [scheme, contrast] of [['light', 'no-preference'], ['dark', 'no-preference'], ['light', 'more'], ['dark', 'more']]) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: scheme, contrast, bypassCSP: true }); // axe is injected as a script tag; the page's own policy forbids that
    for (const r of routes) {
      await p.goto(base + '/' + r, { waitUntil: 'networkidle' });
      if (await p.locator('dialog#dlg[open]').count()) await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
      await p.addScriptTag({ content: axeSrc });
      const res = await p.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, t: v.nodes.slice(0, 3).map((x) => x.target.join(' ') + ' :: ' + (x.failureSummary || '').split('\n').slice(1, 2).join('')) })));
      for (const v of res) out.push({ scheme, contrast, r, ...v });
    }
    await p.close();
  }
  await b.close();
  if (out.length) { console.log(JSON.stringify(out, null, 1)); process.exitCode = 1; } else console.log(`Accessibility: 0 WCAG 2.2 AA violations on ${routes.length} views x 4 appearances`);
})();
