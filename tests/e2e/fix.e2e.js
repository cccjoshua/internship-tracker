/* Also to do › Fix: a draft that says something the Profile does not is put right from the Dashboard, without leaving it.
   Start the server as in flow.e2e.js, then: node tests/e2e/fix.e2e.js http://127.0.0.1:8783 [screenshot-dir] */
const engine = require('playwright')[process.env.BROWSER || 'chromium'];
const assert = require('node:assert/strict');
const fs = require('fs');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const base = process.argv[2] || 'http://127.0.0.1:8783', shots = process.argv[3] || '';
const step = (m) => console.log('✓ ' + m);
(async () => {
  const b = await engine.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 }, bypassCSP: true });
  const errors = []; p.on('pageerror', (e) => /127\.0\.0\.1:\d+\/api\/\S+ due to access control checks/.test(e.message + ' ' + e.stack) || errors.push(e.message)); // Safari's word for a request a reload cancelled (see flow.e2e.js)
  const shot = async (n) => { if (shots) { await p.waitForTimeout(350); await p.screenshot({ path: `${shots}/${n}.png` }); } };
  const calls = []; p.on('request', (r) => { if (/api\/ai\//.test(r.url()) && r.method() === 'POST') calls.push(r.url().split('/api/')[1]); });
  const get = (u) => p.evaluate(async (x) => (await fetch(x, { cache: 'no-store' })).json(), u);
  const a11y = async (what) => { await p.waitForTimeout(350); await p.addScriptTag({ content: axe }); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((x) => x.id + ': ' + x.nodes.map((n) => n.target).join(' '))); assert.deepEqual(v, [], what); };
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' });
  /* A saved job whose draft has: a wrong number, a count written in digits that the Profile spells out, a fact that is gone,
     a tool nobody backs, and a wrong number in a hidden project (which does not print, so it asks for nothing). */
  const key = await p.evaluate(async () => {
    const S = window.IAT.S, a = { id: 'fixjob1', company: 'Fictional Fix Co', role: 'Data Intern', track: 'DA', status: 'saved', priority: 2, sponsor: 'unknown', location: '', url: 'https://jobs.example.com/fix/1', posted: '', deadline: '', applied: '', resume: '', notes: '', nextText: '', nextDate: '', followedUp: '', snoozeUntil: '', followLog: [], rounds: [], contacts: [], history: [{ s: 'saved', d: window.IAT.iso(new Date()) }] };
    S.apps.push(a); window.IAT.save(); const k = window.IAT.listingKey(a);
    const bl = (id, text, src) => ({ id, text, src });
    const resume = { v: 3, font: 'serif', size: 10.5, header: { name: 'Alex Rivera', contact: 'Houston, TX' }, sections: [
      { id: 's1', kind: 'skills', title: 'Technical Skills', lines: [{ label: 'Languages', value: 'Python, SQL, COBOL' }] },
      { id: 's2', kind: 'entries', key: 'experience', title: 'Professional Experience', entries: [{ id: 'e1', title: 'Northbeam Data Co.', date: 'Feb 2025 – Apr 2025', subtitle: 'Software Engineering Intern', lines: [], bullets: [
        bl('b1', 'Built SQL Server stored procedures for an approval workflow used by 5 departments', 'dw.1'),
        bl('b2', 'Documented 8 API endpoints for the team that maintains the service', 'dw.6'),
        bl('b3', 'Fixed 12 reported defects in a C# reporting service before release', 'dw.99')] },
      { id: 'e2', title: 'Hidden project', hidden: true, lines: [], bullets: [bl('b4', 'Raised accuracy by 77%', 'dw.1')] }] }] };
    await fetch('api/resume', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: k, company: a.company, role: a.role, url: a.url, resume, label: 'Claude · test', by: 'ai' }) });
    return k;
  });
  const url = 'api/job?key=' + encodeURIComponent(key), bullets = async () => (await get(url)).resume.current.sections[1].entries[0].bullets;
  await p.waitForTimeout(900); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(600);
  const row = p.locator('#attn .todo-l li', { hasText: 'Fictional Fix Co' });
  await row.waitFor({ state: 'attached' });
  if (!await row.isVisible()) await p.locator('.tidy > summary').click();
  assert.match(await row.innerText(), /Fictional Fix Co resume: 3 lines to check/, 'the row names the job and counts only what prints');
  assert.equal(calls.length, 0, 'nothing is asked of Claude until you press Fix');
  await a11y('the Dashboard'); await shot('1-row');
  step('the row names the job and what is wrong');

  await row.getByRole('button', { name: /^Fix/ }).click();
  const dlg = p.locator('dialog#dlg[open]'); await dlg.locator('[data-fx="use"]').waitFor();
  assert.equal(p.url().split('#')[1], 'dashboard', 'the page behind stays');
  let t = await dlg.innerText();
  assert.match(t, /Line 1 of 3 · Northbeam Data Co\./); assert.match(t, /Your Profile does not show the number 5 here\./); assert.match(t, /used by 3 departments[\s\S]*Claude suggests[\s\S]*used by 3 departments/);
  assert.equal(await dlg.locator('mark').innerText(), '5'); assert.equal(await dlg.locator('ins').innerText(), '3');
  assert.deepEqual(calls, ['ai/rewrite'], 'one call, for the line on screen');
  await a11y('the sheet'); await shot('2-suggestion');
  for (const scheme of ['dark', 'light']) { await p.emulateMedia({ colorScheme: scheme }); await a11y('the sheet, ' + scheme); if (scheme === 'dark') await shot('2b-dark'); }
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await shot('2c-phone');
  assert.ok(await p.evaluate(() => { const d = document.querySelector('#dlg'); return d.scrollWidth <= d.clientWidth + 1; }), 'no sideways scrolling on a phone'); await p.setViewportSize({ width: 1440, height: 900 });
  await dlg.locator('[data-fx="use"]').click();
  await dlg.getByText('Line 2 of 3').waitFor();
  assert.match((await bullets())[0].text, /used by 3 departments$/);
  assert.ok((await get(url)).resume.versions.some((v) => v.label === 'Before fixing lines' && /5 departments/.test(JSON.stringify(v.resume))), 'the page as it was is kept as a version');
  step('a suggestion is used: saved at once, the old page kept as a version');

  await dlg.locator('[data-fx="use"]').waitFor(); t = await dlg.innerText();
  assert.match(t, /The fact behind this line is no longer in your Profile/); assert.match(t, /Nearest in your Profile[\s\S]*with the team lead/);
  await shot('3-gone');
  await dlg.locator('[data-fx="edit"]').click();
  await p.locator('#fxText').fill('Fixed 40 reported defects in a C# reporting service'); assert.match(await p.locator('#fxLive').innerText(), /number 40/);
  await shot('4-edit');
  await dlg.locator('[data-fx="back"]').click(); await dlg.locator('[data-fx="keep"]').click();
  await dlg.getByText('Line 3 of 3').waitFor();
  step('your own wording is checked as you type; a true line can be kept');

  assert.match(await dlg.innerText(), /Your Profile does not list COBOL/); await shot('5-skill');
  await dlg.getByRole('button', { name: 'Take COBOL off' }).click();
  await dlg.getByText('It still fits one page.').waitFor(); await a11y('the last step'); await shot('6-done');
  assert.match(await dlg.innerText(), /Every line matches your Profile now/);
  await dlg.locator('[data-fx="undo"]').click(); await dlg.getByText('Take COBOL off').waitFor();
  await p.waitForTimeout(200); assert.match((await get(url)).resume.current.sections[0].lines[0].value, /COBOL/, 'Undo saves too');
  await dlg.getByRole('button', { name: 'Take COBOL off' }).click(); await dlg.getByRole('button', { name: 'Done' }).click();
  await p.waitForTimeout(500);
  assert.equal(await p.locator('#attn .todo-l li', { hasText: 'Fictional Fix Co' }).count(), 0, 'the row is gone');
  assert.equal((await get(url)).resume.current.sections[0].lines[0].value, 'Python, SQL');
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(600);
  assert.equal(await p.locator('#attn .todo-l li', { hasText: 'Fictional Fix Co' }).count(), 0, 'and stays gone: a line you kept is not flagged again');
  step('the last line, Undo, and the row leaves the Dashboard');

  /* The same sheet from the Review tab; what it saves shows in the editor behind it. */
  await p.evaluate(async (k) => { const d = (await (await fetch('api/job?key=' + encodeURIComponent(k))).json()).resume; d.current.sections[1].entries[0].bullets[1].text = 'Documented 9 API endpoints for the team that maintains the service'; await fetch('api/resume', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: k, company: 'Fictional Fix Co', role: 'Data Intern', url: 'https://jobs.example.com/fix/1', resume: d.current }) }); }, key);
  await p.goto(base + '/#job/fixjob1/resume'); await p.reload({ waitUntil: 'networkidle' });
  await p.locator('.rs-flag').click(); await shot('7-review');
  await p.locator('#rsTodo [data-fix]').click(); await dlg.locator('[data-fx="use"]').click(); await dlg.getByRole('button', { name: 'Done' }).click();
  await p.waitForTimeout(400); assert.match((await p.locator('#rsPaper').innerText()).replace(/\s+/g, ' '), /Documented 8 API endpoints/); assert.equal(await p.locator('.rs-flag').count(), 0);
  step('the Review tab opens the same sheet, and the page behind follows');
  await p.evaluate(() => { const S = window.IAT.S; S.apps = S.apps.filter((a) => a.id !== 'fixjob1'); window.IAT.save(); }); await p.waitForTimeout(900);
  assert.deepEqual(errors, []); await b.close(); console.log('fix: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
