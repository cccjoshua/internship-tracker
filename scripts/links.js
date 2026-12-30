/* Every link goes somewhere, and no page logs an error.
     node scripts/links.js [baseURL]    exit 1 on a dead link inside the app, an outside link that would replace the
   tracker or does not say that it opens a new tab, a broken file link in the docs, or a script error.
   Outside addresses are checked for form only: tests never call other people's sites. */
const engine = require('playwright')[process.env.BROWSER || 'chromium'];
const fs = require('fs'), path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8767', ROOT = path.join(__dirname, '..');
const VIEWS = ['dashboard', 'insights', 'inbox', 'board', 'table', 'contacts', 'docs', ...['basics', 'prefs', 'auth', 'education', 'experience', 'projects', 'leadership', 'skills', 'rules', 'letters', 'io'].map((x) => 'profile/' + x),
  ...['search', 'goals', 'calendar', 'notify', 'extension', 'appearance', 'claude', 'scoring', 'sponsor', 'data', 'health', 'about'].map((x) => 'settings/' + x), ...['analyze', 'resume', 'letter', 'apply'].flatMap((x) => ['job/sx-demo1/' + x, 'job/demo-app-1/' + x]), 'job/sx-demo6/analyze'];
(async () => {
  const b = await engine.launch(), bad = new Set(), inside = new Map(); let out = 0;
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }); let at = '';
  p.on('pageerror', (e) => bad.add(`${at}  script error: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') bad.add(`${at}  console error: ${m.text().slice(0, 160)}`); });
  p.on('response', (r) => { if (r.status() >= 400) bad.add(`${at}  ${r.status()} ${r.url().replace(BASE, '')}`); });
  const open = async (h) => { at = h; await p.goto(`${BASE}/#${h}`); await p.waitForTimeout(350); };
  for (const v of VIEWS) {
    await open(v); if (v === VIEWS[0]) await p.reload();
    await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; })); await p.waitForTimeout(80);
    for (const a of await p.$$eval('a', (L) => L.filter((x) => !x.closest('dialog:not([open])')).map((x) => ({ href: x.getAttribute('href'), t: x.target, rel: x.rel, txt: (x.getAttribute('aria-label') || x.textContent).trim().replace(/\s+/g, ' ').slice(0, 60), all: x.textContent + (x.title || '') + (x.getAttribute('aria-label') || ''), dl: x.hasAttribute('download') })))) {
      const say = (w) => bad.add(`${v}  ${w}: "${a.txt}" ${a.href}`);
      if (!a.href) say('link without an address');
      else if (a.href.startsWith('#')) { if (!inside.has(a.href)) inside.set(a.href, v); }
      else if (/^https?:/.test(a.href)) {
        out++; let u = null; try { u = new URL(a.href); } catch (_) { say('not a web address'); continue; }
        if (u.protocol !== 'https:' && u.hostname !== '127.0.0.1') say('not https');
        if (a.t !== '_blank' || !/noopener/.test(a.rel)) say('would replace the tracker');
        if (!/↗|new tab/i.test(a.all)) say('does not say it opens a new tab');
      } else if (!/^(mailto:|webcal:|\/|blob:|api\/)/.test(a.href) && !a.dl) say('unknown kind of address');
      if (!a.txt) say('link without a name');
    }
  }
  for (const [h, from] of inside) {
    if (h === '#view') continue; // Skip to content
    await open(h.slice(1)); const r = await p.evaluate(() => ({ h: location.hash, toast: (document.querySelector('#toast') || {}).textContent || '', n: document.querySelector('#view').innerText.trim().length }));
    if (/No page at that address/.test(r.toast) || r.n < 20) bad.add(`${from}  dead link: ${h}`);
    await p.evaluate(() => { const t = document.querySelector('#toast'); if (t) t.textContent = ''; });
  }
  await b.close();
  let files = 0;
  for (const f of ['README.md', 'CHANGELOG.md', 'extension/README.md', ...fs.readdirSync(path.join(ROOT, 'docs')).filter((x) => x.endsWith('.md')).map((x) => 'docs/' + x)]) {
    for (const m of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/\]\((?!https?:|mailto:|#)([^)\s#]+)(?:#[^)]*)?\)/g)) { files++; if (!fs.existsSync(path.join(ROOT, path.dirname(f), decodeURI(m[1])))) bad.add(`${f}  missing file: ${m[1]}`); }
  }
  console.log(`${VIEWS.length} pages, ${inside.size} links inside the app, ${out} to other sites, ${files} files linked from the docs`);
  for (const x of bad) console.log(x);
  process.exit(bad.size ? 1 : 0);
})();
