/* Builds the online demo: the real page and code, with the server's answers recorded once from made-up data.
     npm run build:demo        writes _site/ (static files; open it with any web server)
   .github/workflows/demo.yml publishes it to GitHub Pages. Nothing personal can get in: the data folder is created by
   make_demo_data.py for this run, and the build stops if anything but reserved example addresses shows up. */
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, '_site'), base = process.argv[2] || 'http://127.0.0.1:8767';
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36); };
(async () => {
  const answers = {};
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('response', async (r) => {
    const q = r.request(), u = new URL(r.url()); if (!u.pathname.startsWith('/api/')) return;
    let body; try { body = await r.json(); } catch (_) { return; }
    const sent = q.postData() || '', k = `${q.method()} ${u.pathname.slice(1)}${u.search}${sent ? '#' + hash(sent) : ''}`;
    if (q.method() === 'PUT' || /^POST api\/(ai|submitted|clip|fetch)/.test(k)) return;
    if (u.pathname === '/api/about') body = { ...body, data: 'data', system: 'Online demo' };
    answers[k] = { status: r.status(), body };
  });
  await p.goto(base, { waitUntil: 'networkidle' });
  const jobs = await p.evaluate(() => [...window.IAT.S.apps.map((a) => a.id), ...window.IAT.F.listings.map((l) => l.id)]);
  const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(250); await p.waitForLoadState('networkidle'); };
  /* Give the demo a finished page to look at: a resume built from the made-up Profile for two jobs (no Claude involved). */
  for (const j of ['sx-demo1', 'demo-app-1']) { await go(`#job/${j}/resume`); const m = p.locator('[data-jb="master"], [data-jb="base"]').first(); if (await m.count()) { await m.click(); await p.locator('#rsPaper svg').first().waitFor({ timeout: 15000 }); await p.waitForTimeout(1200); } }
  for (const k of Object.keys(answers)) delete answers[k];
  await p.reload({ waitUntil: 'networkidle' });
  for (const h of ['#dashboard', '#insights', '#inbox', '#board', '#table', '#contacts', '#calendar', '#docs', '#profile', '#settings/data', '#settings/claude', '#settings/health']) await go(h);
  for (const j of jobs) for (const t of ['', '/resume', '/letter', '/apply']) await go(`#job/${encodeURIComponent(j)}${t}`);
  const now = await p.evaluate(() => Date.now()); await b.close();
  const data = JSON.stringify({ now, answers });
  const mails = [...data.matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g)].map((m) => m[0]).filter((x) => !/@(?:[\w-]+\.)*example\.(?:com|org|edu)$/i.test(x)); if (mails.length) throw new Error('Not demo data: ' + mails.slice(0, 3));
  if (/\/Users\/|\/home\//.test(data)) throw new Error('A folder path of this computer is in the recorded answers: ' + data.match(/.{40}(?:\/Users\/|\/home\/).{40}/)[0]);
  fs.rmSync(OUT, { recursive: true, force: true }); fs.cpSync(path.join(ROOT, 'web'), OUT, { recursive: true });
  const html = fs.readFileSync(path.join(OUT, 'internship-tracker.html'), 'utf8').replace(/<script/, '<script src="demo-data.js"></script>\n<script src="demo-shim.js"></script>\n<script').replace('<title>Internship Tracker</title>', '<title>Internship Tracker: demo with made-up data</title>');
  fs.writeFileSync(path.join(OUT, 'index.html'), html); fs.rmSync(path.join(OUT, 'internship-tracker.html'));
  fs.writeFileSync(path.join(OUT, 'demo-data.js'), 'window.IAT_DEMO_DATA=' + data.replace(/</g, '\\u003c') + ';'); fs.copyFileSync(path.join(__dirname, 'demo_shim.js'), path.join(OUT, 'demo-shim.js'));
  fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
  console.log(`_site: ${Object.keys(answers).length} recorded answers, ${jobs.length} jobs, ${(data.length / 1024).toFixed(0)} KB of data`);
})().catch((e) => { console.error(e.message); process.exit(1); });
