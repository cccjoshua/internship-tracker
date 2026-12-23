/* From several saved jobs to one sent resume: prepare drafts in one go, find a person, apply, and the sent page stays as sent.
   Run by tests/e2e/run.sh, or:  node tests/e2e/apply.e2e.js http://127.0.0.1:8783   (demo data, stubbed Claude) */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8783';
const step = (m) => console.log('✓ apply: ' + m);

(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' });
  if (await p.locator('dialog#dlg[open]').count()) await p.keyboard.press('Escape');

  await p.locator('[data-prep-open]').click(); await p.locator('#prepForm').waitFor();
  const boxes = p.locator('[data-prep]'), n = await boxes.count(); assert.ok(n >= 1 && n <= 10, 'at most ten jobs in one go');
  for (let i = 0; i < n; i++) await boxes.nth(i).uncheck();
  assert.ok(await p.locator('#prepGo').isDisabled(), 'nothing chosen, nothing to start');
  assert.match(await p.locator('#prepForm').innerText(), /You review every draft/);
  await boxes.first().check(); assert.equal(await p.locator('#prepGo').innerText(), 'Prepare 1');
  await p.locator('#prepGo').click();
  await p.waitForFunction(() => /1 of 1 done/.test((document.querySelector('#prepH') || {}).textContent || ''), null, { timeout: 60000 });
  const row = await p.locator('.prep-s li').innerText(); assert.match(row, /Ready to read|Not finished · \S/, 'a result, or the reason there is none');
  step('several resumes are prepared from one dialog; each row ends with a draft or the reason');

  /* Demo job 1 is saved and has a posting on file */
  await p.goto(base + '/#job/demo-app-1/apply'); await p.locator('.ct-step').waitFor({ timeout: 8000 });
  assert.equal(await p.locator('#view .btn.primary:visible').count(), 1, 'one filled button on Apply');
  await p.locator('.ct-msg summary').click(); const msg = await p.locator('.ct-msg p').innerText();
  assert.ok(msg.length <= 200 && /Could I ask/.test(msg) && !/refer/i.test(msg), 'a short message that asks for a talk');
  await p.locator('[data-ct-skip]').click(); await p.locator('.ct-step.skipped').waitFor();
  await p.evaluate(() => Store.settled()); // leaving sooner makes the browser ask first; a script would skip that question
  await p.reload({ waitUntil: 'networkidle' }); await p.locator('.ct-step.skipped').waitFor({ timeout: 8000 });
  await p.locator('[data-ct-skip]').click(); await p.locator('.ct-step:not(.skipped)').waitFor(); await p.evaluate(() => Store.settled());
  step('Apply starts with one person at the company; skipping is a choice that is saved and can be taken back');

  /* A sent resume is read-only until you ask for a copy */
  await p.goto(base + '/#docs'); await p.locator('.docs-t a[href*="#job/"]').first().waitFor({ timeout: 8000 });
  const jobs = await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href*="#job/"]')].map((a) => a.getAttribute('href').split('/')[1]))]);
  let sent = 0;
  for (const j of jobs) {
    await p.goto(`${base}/#job/${j}/resume`); await p.locator('#view .rs .rs-paper svg').first().waitFor({ timeout: 10000 }).catch(() => {});
    if (!await p.locator('.rs.sent').count()) continue;
    sent++; assert.equal(await p.locator('#view .rs textarea, #view .rs input[type=text]').count(), 0, 'nothing to type into');
    await p.locator('[data-unlock]').click(); await p.locator('#view .rs textarea').first().waitFor({ timeout: 4000 }); break;
  }
  assert.equal(sent, 1, 'the demo data has a submitted resume');
  step('a sent resume is shown as sent; “Edit a copy” opens the editor');

  /* The choice of list or board on a phone is its own */
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(base + '/#dashboard'); await p.reload({ waitUntil: 'networkidle' });
  assert.equal(await p.evaluate(() => appsView()), 'table', 'a phone starts with the list');
  assert.deepEqual(errors, [], 'no page errors');
  await b.close(); console.log('Apply E2E passed');
})().catch((e) => { console.error(e); process.exit(1); });
