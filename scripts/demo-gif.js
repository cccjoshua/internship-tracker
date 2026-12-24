/* Records docs/demo.gif, the README tour, from the synthetic demo data (fictional companies only):
     npm run demo-gif
   starts a throwaway demo server on port 8767, records the tour as a video with Playwright, and turns it into a
   960 px, 10 fps GIF with ffmpeg (which must be on PATH). Tailoring uses the stubbed Claude, so it costs nothing. */
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const base = process.argv[2] || 'http://127.0.0.1:8767';
const gif = path.join(__dirname, '..', 'docs', 'demo.gif');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iat-gif-'));
const W = 1280, H = 800;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, colorScheme: 'light', recordVideo: { dir: tmp, size: { width: W, height: H } } });
  const p = await ctx.newPage();
  const hold = (ms) => p.waitForTimeout(ms);
  const css = '.stub-banner,#toast{display:none!important}body .rail{top:0!important}'; // demo-mode notice and toasts
  await p.addInitScript((c) => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = c; document.head.append(s); }), css);
  const go = async (hash) => {
    await p.goto(base + '/' + hash, { waitUntil: 'networkidle' });
    if (await p.locator('dialog#dlg[open]').count()) await p.keyboard.press('Escape'); // first-run guide
  };

  await go('#dashboard'); await hold(3500);                                   // today's queue
  await p.click('[data-nav="inbox"]'); await hold(2000);                      // ranked listings
  const row = p.locator('.lrow .lmain').first();
  if (await row.count()) { await row.click(); await hold(3500); }             // why it ranks there
  await p.keyboard.press('Escape');
  await go('#job/sx-demo1'); await hold(3000);                                // eligibility and fit
  await p.mouse.wheel(0, 500); await hold(2000);
  await go('#job/sx-demo1/resume');
  const tailor = p.locator('[data-jb="tailor"]').first();
  if (await tailor.count()) {
    await tailor.click(); await hold(800);
    await p.locator('#tlForm button[type="submit"]').click();
    { const o = p.locator('[data-rsopen="all"]'); await o.waitFor({ timeout: 15000 }); await o.click(); }
    await p.locator('[data-rs$=".text"]').first().waitFor({ timeout: 15000 });
    await hold(3500);                                                         // the editor and the exact export
  }
  await go('#insights'); await hold(3000);                                    // where applications stop

  const video = p.video(); await ctx.close(); await b.close();
  const webm = await video.path();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1', // the blank first frames
    '-i', webm,
    '-vf', 'fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    gif]);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('Wrote', path.relative(process.cwd(), gif), Math.round(fs.statSync(gif).size / 1024) + ' KB');
})();
