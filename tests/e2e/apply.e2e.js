/* From several saved jobs to one sent resume: prepare drafts in one go, find a person, apply, and the sent page stays as sent.
   Run by tests/e2e/run.sh, or:  node tests/e2e/apply.e2e.js http://127.0.0.1:8783   (demo data, stubbed Claude) */
const engine = require('playwright')[process.env.BROWSER || 'chromium']; // BROWSER=webkit runs it in Safari's engine
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8783';
const step = (m) => console.log('✓ apply: ' + m);

(async () => {
  const b = await engine.launch(), p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' });
  if (await p.locator('dialog#dlg[open]').count()) await p.keyboard.press('Escape');

  await p.locator('[data-prep-open]').click(); await p.locator('#prepForm').waitFor();
  const boxes = p.locator('[data-prep]'), n = await boxes.count(); assert.ok(n >= 1 && n <= 10, 'at most ten jobs in one go');
  for (let i = 0; i < n; i++) await boxes.nth(i).uncheck();
  assert.ok(await p.locator('#prepGo').isDisabled(), 'nothing chosen, nothing to start');
  assert.match(await p.locator('#prepForm').innerText(), /You review\s+every draft/);
  await boxes.first().check(); assert.equal(await p.locator('#prepGo').innerText(), 'Write 1 resume');
  await p.locator('#prepGo').click();
  await p.waitForFunction(() => /1 of 1 done/.test((document.querySelector('#prepH') || {}).textContent || ''), null, { timeout: 60000 });
  const row = await p.locator('.prep-s li').innerText(); assert.match(row, /Ready to read|Not finished · \S/, 'a result, or the reason there is none');
  step('several resumes are prepared from one dialog; each row ends with a draft or the reason');

  /* Demo job 1 is saved and has a posting on file */
  await p.goto(base + '/#job/demo-app-1/apply'); await p.locator('.ct-step').waitFor({ timeout: 8000 });
  assert.equal(await p.locator('#view .btn.primary:visible').count(), 1, 'one filled button on Apply');
  assert.ok(await p.evaluate(() => document.querySelector('.apply-main').firstElementChild.classList.contains('ct-step')), 'the person comes first on the page too');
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

  /* Jobs abroad have their own view; a full backup downloads and restores */
  await p.goto(base + '/#inbox'); await p.waitForFunction(() => location.hash === '#inbox');
  const n0 = await p.evaluate(() => visibleListings().length);
  await p.evaluate(() => { const l = F.listings[0]; for (const [i, city] of ['Toronto, ON, Canada', 'London, UK'].entries()) F.listings.push(Object.assign({}, l, { id: 'ab' + i, company: 'Abroad ' + i, url: 'https://example.com/ab' + i, location: city, locations: [city], isNew: false })); UI.scoredRev++; render(); });
  assert.deepEqual(await p.evaluate(() => [visibleListings().length, UI.awayN]), [n0, 2], 'not in the list, but counted');
  const rows = () => p.locator('article.lrow').allInnerTexts(), usBtn = p.locator('[data-place=us]'), away = p.locator('[data-place=abroad]');
  assert.match(await away.innerText(), /Abroad\s*2/); assert.equal(await usBtn.getAttribute('aria-pressed'), 'true'); assert.ok(!(await rows()).join().includes('Abroad 0'));
  await away.click(); assert.equal((await rows()).length, 2); assert.equal(await p.evaluate(() => visibleListings().length), n0, 'the Dashboard queue stays in the United States');
  await p.locator('#fCountry').selectOption('Canada'); assert.equal((await rows()).length, 1); assert.match((await rows())[0], /Toronto/);
  await usBtn.click(); assert.equal(await p.locator('#fCountry').count(), 0); assert.ok(!(await rows()).join().includes('Abroad 0'));
  await p.locator('#q').fill('Abroad 1'); await p.waitForFunction(() => document.querySelectorAll('article.lrow').length === 1); await p.locator('#q').fill(''); await usBtn.waitFor();
  step('United States and Abroad are two views of the listings; search looks through both');
  await p.goto(base + '/#settings/data'); await p.locator('[data-action=full-backup]').first().waitFor();
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('[data-action=full-backup]').first().click()]); const zip = await dl.path();
  assert.match(dl.suggestedFilename(), /^internship-tracker-backup-\d{4}-\d\d-\d\d\.zip$/);
  const apps0 = await p.evaluate(async () => { await Store.settled(); const n = S.apps.length; S.apps = S.apps.slice(1); save(); await Store.settled(); return n; });
  await p.locator('#fileFull').setInputFiles(zip); await p.locator('#rfGo').click(); await p.waitForEvent('load'); await p.waitForFunction(() => typeof S !== 'undefined' && S && S.apps);
  assert.equal(await p.evaluate(() => S.apps.length), apps0, 'the deleted application is back');
  step('a full backup downloads as one file and restores everything');

  /* The choice of list or board on a phone is its own */
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(base + '/#dashboard'); await p.reload({ waitUntil: 'networkidle' });
  assert.equal(await p.evaluate(() => appsView()), 'table', 'a phone starts with the list');
  assert.deepEqual(errors, [], 'no page errors');
  await b.close(); console.log('Apply E2E passed');
})().catch((e) => { console.error(e); process.exit(1); });
