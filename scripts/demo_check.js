/* The built demo in _site/: every page opens without errors, a change is kept in the tab, and Claude says it is not here.
     npm run build:demo && npm run test:demo */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { chromium } = require('playwright');
const OUT = path.join(__dirname, '..', '_site'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const f = path.join(OUT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/internship-tracker/, '').replace(/\/$/, '/index.html'));
  if (!f.startsWith(OUT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f));
}).listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${srv.address().port}/internship-tracker/`, b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 860 } }), bad = new Set();
  p.on('pageerror', (e) => bad.add(e.message)); p.on('response', (r) => { if (r.status() >= 400) bad.add(`${r.status()} ${r.url()}`); });
  try {
    for (const h of ['dashboard', 'inbox', 'board', 'table', 'contacts', 'insights', 'docs', 'profile', 'settings/data', 'job/sx-demo1', 'job/sx-demo1/resume', 'job/demo-app-1/apply']) {
      await p.goto(base + '#' + h); await p.locator('#view > *').first().waitFor({ timeout: 8000 }); await p.waitForTimeout(250);
      assert.match(await p.locator('#stubBanner').innerText(), /made-up/, h + ': says it is a demo');
    }
    await p.goto(base + '#board'); await p.evaluate(() => { checkpoint(); setStatus(S.apps[0], 'rejected'); save(); render(); return Store.settled(); });
    assert.equal(await p.evaluate(async () => (await (await fetch('api/state')).json()).apps[0].status), 'rejected');
    assert.equal(await p.evaluate(async () => (await fetch('api/ai/tailor', { method: 'POST', body: '{}' })).status), 501);
    assert.deepEqual([...bad], []); console.log('Demo: 12 pages open, changes stay in the tab, no errors');
  } catch (e) { console.error(e.message, [...bad]); process.exitCode = 1; } finally { await b.close(); srv.close(); }
});
