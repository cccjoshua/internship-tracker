/* First run on an empty data folder: setup asks what the eligibility checks need, saves it to the Profile, finds skills in
   pasted text, and hands over to a checklist that ticks itself. */
const engine = require('playwright')[process.env.BROWSER || 'chromium']; // BROWSER=webkit runs it in Safari's engine
const assert = require('node:assert/strict');
const base = process.argv[2];
(async () => {
  const b = await engine.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  await p.fill('#ob-places', 'TX, Remote'); await p.click('[data-ob=next]');
  await p.selectOption('#ob-degree', 'Master'); await p.fill('#ob-grad', '2028-05'); await p.check('[value="f1-later"]'); await p.click('[data-ob=next]');
  assert.ok(await p.locator('#ob-sk label:visible').count() <= 15, 'the skill list is short until asked for');
  await p.fill('#ob-resume', 'Built ETL pipelines in Python and SQL on AWS; dashboards in Tableau for the operations team.');
  await p.locator('#ob-count', { hasText: /Found \d+ skills/ }).waitFor({ timeout: 5000 });
  for (const k of ['Python', 'SQL', 'AWS', 'Tableau']) assert.ok(await p.locator(`[data-ob-skill="${k}"]`).isChecked(), k);
  await p.click('[data-ob=back]'); assert.ok(await p.locator('[value="f1-later"]').isChecked(), 'answers are kept when you go back'); await p.click('[data-ob=next]');
  assert.ok(await p.locator('[data-ob-skill="Python"]').isChecked()); await p.click('[data-ob=next]');
  await p.click('[data-ob=finish]'); await p.locator('.tour-card').waitFor({ timeout: 5000 }); await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  const pr = (await (await p.request.get(base + '/api/profile')).json()).preferences;
  assert.deepEqual([pr.degreePursuing, pr.graduation, pr.needsSponsorship, pr.cptOpt, pr.usCitizen], ['Master', '2028-05', true, true, false]);
  await p.goto(base + '/#dashboard'); await p.locator('.start-l').waitFor();
  assert.match(await p.locator('.panel.start').innerText(), /1 of 5 done/);
  assert.equal(await p.locator('.start-l li.now').count(), 1, 'one next step');
  assert.ok(await p.locator('[data-action="refresh"]').isVisible(), 'an empty queue offers to load listings');
  assert.deepEqual(errs, []);
  console.log('✓ first run: work status, degree and skills set up; the checklist shows one next step');
  await b.close();
})().catch((e) => { console.error(e.message, '\n   ', (e.stack || '').split('\n').find((l) => l.includes('setup.e2e.js:')) || ''); process.exit(1); });
