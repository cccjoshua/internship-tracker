/* Draws docs/social-preview.png (1280 x 640), the card GitHub, LinkedIn and chat apps show for a link to the repository.
     node scripts/social-preview.js
   Run `npm run screenshots` first: it uses docs/screenshots/dashboard.png and the app icon. Upload the result in the
   repository's Settings > General > Social preview. */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const img = (p) => 'data:image/png;base64,' + fs.readFileSync(path.join(root, p)).toString('base64');
const html = `<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0}
  body{width:1280px;height:640px;overflow:hidden;background:#F3F6F9;color:#182F43;
    font:16px/1.4 -apple-system,BlinkMacSystemFont,"SF Pro Display","Inter",system-ui,sans-serif;display:grid;grid-template-columns:470px 1fr}
  .l{padding:72px 0 64px 72px;display:flex;flex-direction:column}
  .mark{width:96px;height:96px}
  h1{margin-top:36px;font-size:52px;line-height:1.05;font-weight:650;letter-spacing:-.025em}
  p{margin-top:20px;font-size:22px;line-height:1.4;color:#50677B;max-width:360px}
  .tags{margin-top:auto;display:flex;flex-wrap:wrap;gap:8px}
  .tags span{font-size:15px;padding:6px 12px;border-radius:8px;background:#DFEDF7;color:#245A83;font-weight:600}
  .r{position:relative}
  .shot{position:absolute;left:0;top:72px;width:1180px;border-radius:16px;border:1px solid #D6E1EA;box-shadow:0 24px 64px rgba(24,47,67,.16)}
</style>
<div class="l"><img class="mark" src="${img('web/mark-120.png')}" alt="">
  <h1>Internship<br>Tracker</h1>
  <p>Is this internship open to an international student? Checks each posting and shows the sentence it went by.</p>
  <div class="tags"><span>Python</span><span>JavaScript</span><span>Claude API</span><span>Chrome extension</span></div></div>
<div class="r"><img class="shot" src="${img('docs/screenshots/dashboard.png')}" alt=""></div>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: 'load' });
  const out = path.join(root, 'docs', 'social-preview.png');
  await p.screenshot({ path: out });
  await b.close();
  console.log('Wrote', path.relative(process.cwd(), out));
})();
