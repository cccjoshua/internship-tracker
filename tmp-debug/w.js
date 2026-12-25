const { webkit } = require('playwright'); (async () => { const b = await webkit.launch();
const tryIt = async (name, w0, h0, hash0, css) => { const p = await b.newPage({ viewport: { width: w0, height: h0 } }); await p.goto('http://127.0.0.1:8767/#' + hash0, { waitUntil: 'networkidle' }); if (css) await p.addStyleTag({ content: css }); await p.waitForTimeout(400);
  await p.setViewportSize({ width: 1440, height: 900 }); await p.evaluate(() => { location.hash = 'inbox'; }); await p.waitForTimeout(500);
  await p.evaluate(() => { window.T = []; for (const t of ['mousemove', 'mousedown']) addEventListener(t, (e) => { T.push(t + ':' + (e.target.className || e.target.tagName) + '@' + Math.round(e.clientX) + ',' + Math.round(e.clientY)); if (t === 'mousedown') { e.preventDefault(); e.stopPropagation(); } }, true); addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); }, true); });
  const r = await p.evaluate(() => { const k = document.querySelector('.lsec-ab').getBoundingClientRect(); return [k.left + k.width / 2, k.top + k.height / 2]; });
  await p.mouse.move(r[0], r[1]); await p.waitForTimeout(100); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100); await p.mouse.move(r[0] + 3, r[1]); await p.waitForTimeout(100); await p.mouse.down(); await p.mouse.up();
  console.log('PRE', name, JSON.stringify(r), JSON.stringify(await p.evaluate(() => T))); await p.close(); };
await tryIt('same', 1440, 900, 'inbox'); await tryIt('dash1440', 1440, 900, 'dashboard'); await tryIt('dash1280', 1280, 900, 'dashboard'); await tryIt('dash390', 390, 844, 'dashboard'); await tryIt('dash1440x1200', 1440, 1200, 'dashboard'); await tryIt('insights1100', 1100, 700, 'insights');
await b.close(); })();
