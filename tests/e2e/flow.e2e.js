/* End-to-end flow in a real browser against an isolated server with stubbed Claude (no network, no cost).
   Start the server first:
     python3 scripts/make_demo_data.py /tmp/iat-e2e
     IAT_AI_STUB=1 python3 server.py --data /tmp/iat-e2e --no-fetch --no-browser --port 8783
   Then: node tests/e2e/flow.e2e.js http://127.0.0.1:8783 [screenshot-dir] */
const engine = require('playwright')[process.env.BROWSER || 'chromium']; // BROWSER=webkit runs it in Safari's engine
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8783', shots = process.argv[3] || '';
const step = (m) => console.log('✓ ' + m);
const api = async (p, path) => p.evaluate(async (u) => (await fetch(u, { cache: 'no-store' })).json(), path);

(async () => {
  const b = await engine.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  global.__page = p;
  /* Safari's engine reports a request of the page's own that a reload cancelled as "due to access control checks"; one to this very address cannot fail for that reason. */
  const errors = [], cancelled = (e) => /127\.0\.0\.1:\d+\/api\/\S+ due to access control checks/.test(e.message + ' ' + e.stack); p.on('pageerror', (e) => cancelled(e) || errors.push(`${e.message} @ ${p.url().split('#')[1] || ''} ${String(e.stack || '').split('\n').slice(0, 3).join(' | ')}`));
  p.on('response', async (r) => { if (r.status() >= 500) console.log('HTTP', r.status(), r.url(), (await r.text().catch(() => '')).slice(0, 200)); });
  await p.goto(base + '/#inbox', { waitUntil: 'networkidle' });
  assert.ok(await p.locator('#stubBanner').isVisible(), 'stub banner is shown');

  // 1. search and filter
  const search = p.getByPlaceholder('Search listings');
  await search.fill('mesa');
  await p.waitForTimeout(400);
  const rows = await p.locator('article.lrow').count();
  assert.equal(rows, 1, 'search narrows the list to one listing');
  step('search finds the fixture listing');

  // 2. save it
  await p.locator('article.lrow').first().locator('[data-trackl]').click();
  await p.waitForFunction(() => window.IAT.S.apps.some((a) => a.company === 'Mesa Verde Software'));
  const appId = await p.evaluate(() => window.IAT.S.apps.find((a) => a.company === 'Mesa Verde Software').id);
  await search.fill('');
  step('saved to Applications');

  // 3. analyze (stub) and see fit + eligibility
  await p.goto(base + '/#job/' + encodeURIComponent(appId), { waitUntil: 'networkidle' });
  // The fictional posting link cannot be read, so the app offers to paste the description (as it would for a login-only page).
  await p.locator('[data-jb="analyze"]').first().click();
  await p.locator('#jbPaste').waitFor();
  await p.locator('#jbPaste').fill('Backend Software Engineer Intern at Mesa Verde Software. You will build services in Java with SQL databases, ' +
    'ship them with Docker and Kubernetes, and write tests. Pursuing a BS or MS in Computer Science. International students on CPT or OPT are welcome to apply. '.repeat(3));
  /* A background redraw while the box is in use keeps the text, the focus and the cursor. */
  const kept = await p.evaluate(() => { const t = document.querySelector('#jbPaste'), n = t.value.length; t.focus(); t.setSelectionRange(5, 5); window.IAT.render(); const u = document.querySelector('#jbPaste'); return [t !== u, document.activeElement === u, u.value.length === n, u.selectionStart]; });
  assert.deepEqual(kept, [true, true, true, 5], 'typing survives a redraw');
  await p.locator('[data-jb="analyze-paste"]').click();
  await p.locator('.verdict').waitFor();
  assert.ok(await p.locator('.elig .el').count() >= 3, 'eligibility rows are listed');
  step('analysis shows a verdict and eligibility rows');
  // About the job: facts first, the posting's own words on request, the rest folded
  assert.ok(await p.locator('.fgrid .fc').count() >= 2, 'facts are in the grid');
  if (await p.locator('[data-jb="quotes"]').count()) {
    assert.equal(await p.locator('.fgrid .ev-q:visible').count(), 0, 'quotes are out of the way at first');
    await p.locator('[data-jb="quotes"]').click(); await p.waitForTimeout(200);
    assert.ok(await p.locator('.fgrid .ev-q:visible').count(), 'Show quotes shows the evidence');
    await p.locator('[data-jb="quotes"]').click(); await p.waitForTimeout(200);
  }
  assert.equal(await p.locator('.jf-folds details[open]').count(), 0, 'details start closed');
  step('about the job: facts, quotes on request, details folded');

  // 4. resume: tailor (stub), edit a bullet, autosave
  await p.goto(base + '/#job/' + encodeURIComponent(appId) + '/resume', { waitUntil: 'networkidle' });
  await p.locator('[data-jb="tailor"]').first().click();
  await p.locator('#tlForm button[type="submit"]').click();
  await p.locator('[data-rsopen="all"]').waitFor();
  assert.ok(await p.locator('.rs-sec[data-sec] [data-rs$=".text"], #rsEditW [data-rs$=".text"]').first().isHidden(), 'sections start closed: the page is what you read');
  const openAll = async () => { const b = p.locator('[data-rsopen="all"]'); if (await b.count()) await b.click(); await p.locator('[data-rs$=".text"]').first().waitFor(); };
  await openAll();
  const bullet = p.locator('textarea[data-rs*="bullets"]').first();
  await bullet.fill('Built SQL Server stored procedures for an approval workflow used by 3 departments (edited)');
  await p.waitForFunction(() => (document.querySelector('#rsState') || {}).textContent === 'Saved', null, { timeout: 15000 });
  if (shots) await p.screenshot({ path: shots + '/e2e-resume.png' });
  step('tailored (stub), edited a bullet, autosaved');

  // the page sits on the right and the editor on the left; the left side switches between Edit, Review and Ask Claude
  const box = async (sel) => p.locator(sel).first().boundingBox();
  const ed = await box('#rsEditW'), pg = await box('#rsPaper');
  assert.ok(ed && pg && ed.x < pg.x, 'the editor is left of the page');
  await p.click('[data-rspane="review"]');
  await p.locator('#rsScore .rscore').waitFor();
  assert.ok(!(await p.locator('#rsEditW').isVisible()), 'one tool at a time on the left');
  assert.ok(await p.locator('#rsPaper').isVisible(), 'the page stays in view');

  // a click anywhere on the page opens the field that writes it, even from another pane; focus marks it on the page
  await p.locator('#rsPaper .pv-hit[data-goto$=".entries.0.title"]').first().waitFor({ state: 'attached', timeout: 15000 });
  const focusedPath = () => p.evaluate(() => (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.rs) || '');
  await p.locator('#rsPaper .pv-hit[data-goto$=".entries.0.title"]').first().click({ force: true });
  await p.waitForFunction(() => ((document.activeElement && document.activeElement.dataset.rs) || '').endsWith('.entries.0.title'), null, { timeout: 5000 });
  assert.ok(await p.locator('#rsEditW').isVisible(), 'the editor comes back from Review');
  await p.locator('#rsPaper .pv-hit[data-goto="rs:header.name"]').click({ force: true });
  await p.waitForFunction(() => ((document.activeElement && document.activeElement.dataset.rs) || '') === 'header.name', null, { timeout: 5000 });
  assert.equal(await focusedPath(), 'header.name');
  assert.equal(await p.locator('#rsPaper .pv-hit.cur[data-goto="rs:header.name"]').count(), 1, 'the focused field is marked on the page');
  const skill = p.locator('#rsPaper .pv-hit[data-goto*=".lines."][data-goto$=".value"]').first();
  if (await skill.count()) { await skill.click({ force: true }); await p.waitForFunction(() => /\.lines\.\d+\.value$/.test((document.activeElement && document.activeElement.dataset.rs) || ''), null, { timeout: 5000 }); }
  step('resume: a click on the page opens its field (entry title, name, skills); the focused field is marked on the page');
  await p.click('[data-rspane="review"]'); await p.locator('#rsScore .rscore').waitFor();

  // 4b. revise in your own words, then undo it
  await p.click('[data-rspane="ask"]');
  await p.locator('.rv-idea').first().click();
  assert.equal(await p.inputValue('#rvIns'), await p.locator('.rv-idea').first().getAttribute('data-rv'), 'an idea fills the box');
  await p.fill('#rvIns', 'Put SQL first');
  await p.press('#rvIns', 'Control+Enter');
  await p.locator('.rv-last', { hasText: 'Last request: “Put SQL first”' }).waitFor({ timeout: 15000 });
  assert.equal(await p.inputValue('#rvIns'), '', 'the box clears after a revision');
  assert.ok(!(await p.inputValue('textarea[data-rs*="bullets"] >> nth=0')).includes('(edited)'), 'the revised draft replaced the edited one');
  await p.locator('[data-jb="rv-undo"]').click();
  await p.waitForFunction(() => [...document.querySelectorAll('textarea[data-rs*="bullets"]')].some((t) => t.value.includes('(edited)')));
  assert.equal(await p.locator('[data-jb="rv-undo"]').count(), 0, 'undo is offered once');
  if (shots) await p.screenshot({ path: shots + '/e2e-revise.png' });
  step('revised with a request (⌘/Ctrl+↵), then undone');
  await p.click('[data-rspane="edit"]');

  // 5. race: edit, then switch to another job before the debounce fires; the edit must land on the right job only
  await bullet.fill('RACE EDIT for Mesa Verde');
  const other = await p.evaluate(() => window.IAT.S.apps.find((a) => a.company === 'Copperline Telecom').id);
  await p.goto(base + '/#job/' + encodeURIComponent(other) + '/resume');
  await p.waitForTimeout(1600);
  const keyOf = (id) => p.evaluate((x) => { const a = window.IAT.S.apps.find((y) => y.id === x); return window.IAT.listingKey(a); }, id);
  const mine = await api(p, 'api/job?key=' + encodeURIComponent(await keyOf(appId)));
  const theirs = await api(p, 'api/job?key=' + encodeURIComponent(await keyOf(other)));
  assert.ok(JSON.stringify(mine.resume.current).includes('RACE EDIT'), 'pending edit saved to its own job');
  assert.ok(!theirs.resume || !JSON.stringify(theirs.resume.current).includes('RACE EDIT'), 'other job untouched');
  step('switching jobs mid-save keeps each edit with its own job');

  // 6. cover letter (stub)
  await p.goto(base + '/#job/' + encodeURIComponent(appId) + '/letter', { waitUntil: 'networkidle' });
  await p.locator('[data-lt="write"]').first().click();
  await p.locator('textarea[data-lt-p^="paragraphs"]').first().waitFor();
  step('cover letter written (stub)');

  // 6b. a Claude-tailored base resume for a track, revised, then used as a job's starting point
  await p.goto(base + '/#docs', { waitUntil: 'networkidle' });
  await p.locator('[data-tb="tailor:DE"]').click();
  await p.locator('dialog#dlg.tbd .tb-paper .paper').waitFor({ timeout: 15000 });
  assert.match(await p.textContent('dialog#dlg .tb-head'), /Data Engineering starting resume.*Tailored by Claude/s, 'opens for review once tailored');
  await p.fill('#tbIns', 'Lead Skills with SQL');
  await p.press('#tbIns', 'Control+Enter');
  await p.locator('[data-tb="undo:DE"]').waitFor({ timeout: 15000 });
  const vers = await api(p, 'api/bases');
  assert.ok(vers.bases.DE.versions.some((v) => /revise: Lead Skills with SQL/.test(v.label)), 'revision saved as a version');
  if (shots) await p.screenshot({ path: shots + '/e2e-base.png' });
  await p.locator('dialog#dlg [data-close].primary').click();
  assert.ok(await p.locator('.dbase-l [data-tb="open:DE"]').isVisible(), 'the row offers Review now');
  const deApp = await p.evaluate(() => window.IAT.S.apps.find((a) => a.track === 'DE'));
  assert.ok(deApp, 'demo data has a DE application');
  await p.goto(base + '/#job/' + encodeURIComponent(deApp.id) + '/resume', { waitUntil: 'networkidle' });
  await p.locator('[data-jb="base"]').first().click();
  await p.locator('#toast', { hasText: 'Started from your Data Engineering starting resume' }).waitFor({ timeout: 5000 });
  step('DE base resume tailored, revised, and used as the starting point');

  // 7a. mark reviewed while an autosave is still on its way (a slow disk or a busy Mac): both must land
  await p.goto(base + '/#job/' + encodeURIComponent(appId) + '/resume', { waitUntil: 'networkidle' });
  await p.route('**/api/resume', async (r) => { await new Promise((ok) => setTimeout(ok, 900)); await r.continue(); });
  await openAll(); { const f = p.locator('[data-rs$=".text"]').first(); await f.fill((await f.inputValue()) + ' again'); }
  await p.waitForRequest((r) => r.method() === 'PUT' && /api\/resume$/.test(r.url()));
  await p.locator('[data-jb="review"]').click();
  await p.locator('#toast', { hasText: 'Marked reviewed' }).waitFor({ timeout: 8000 });
  await p.unroute('**/api/resume');
  const raced = (await api(p, 'api/job?key=' + encodeURIComponent(await keyOf(appId)))).resume;
  assert.equal(raced.state.reviewed, true, 'reviewed is kept when an autosave was in flight');
  assert.match(JSON.stringify(raced.current), / again"/, 'and so is the edit');
  step('marking reviewed during an autosave keeps both');

  // 7. export the reviewed resume (.docx, .pdf)
  for (const fmt of ['docx', 'pdf']) {
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator(`[data-jb="${fmt}"]`).click()]);
    assert.ok(dl.suggestedFilename().endsWith('.' + fmt), dl.suggestedFilename());
  }
  /* The export is recorded by a save after the download starts: wait for it (up to 5 s) instead of a fixed pause. */
  let doc;
  for (let t = 0; t < 25; t++) { doc = (await api(p, 'api/job?key=' + encodeURIComponent(await keyOf(appId)))).resume; if (doc.state.exported && (doc.state.exportedFormats || []).length === 2) break; await p.waitForTimeout(200); }
  assert.equal(doc.state.exported, true); assert.deepEqual(doc.state.exportedFormats, ['docx', 'pdf']); assert.equal(doc.state.reviewed, true);
  step('exported .docx and .pdf; reviewed + exported recorded for this exact content');

  // 8. editing after export: no longer "exported"
  await openAll(); await p.locator('textarea[data-rs*="bullets"]').first().fill('Changed after export');
  await p.waitForFunction(() => (document.querySelector('#rsState') || {}).textContent === 'Saved', null, { timeout: 15000 });
  const doc2 = (await api(p, 'api/job?key=' + encodeURIComponent(await keyOf(appId)))).resume;
  assert.equal(doc2.state.exported, false); assert.equal(doc2.state.exportedBefore, true); assert.equal(doc2.state.reviewed, false);
  step('an edit after export clears "exported" and "reviewed"');

  // 9. mark applied, reload, confirm
  await p.goto(base + '/#job/' + encodeURIComponent(appId) + '/apply', { waitUntil: 'networkidle' });
  assert.equal(await p.locator('.ans [role="tab"]').count(), 3); await p.locator('.ans-r').first().click(); await p.locator('.ans-c', { hasText: 'Copied' }).waitFor({ timeout: 3000 });
  await p.locator('.ans [aria-selected="true"]').focus(); await p.keyboard.press('ArrowRight'); assert.equal(await p.locator('.ans [aria-selected="true"]').innerText(), 'Experience');
  await p.locator('.ans-h [data-jcopy]').first().waitFor({ timeout: 3000 }); await p.click('[data-anstab="about"]'); assert.match(await p.locator('#ansBody').innerText(), /Email/); await p.click('[data-anstab="auth"]');
  step('form answers: three short lists, one press copies, arrow keys switch');
  await p.locator(`[data-applied-app="${appId}"]`).first().click();
  await p.waitForTimeout(1200);
  await p.reload({ waitUntil: 'networkidle' });
  const st = await p.evaluate((x) => window.IAT.S.apps.find((a) => a.id === x).status, appId);
  assert.equal(st, 'applied');
  const saved = await api(p, 'api/state');
  assert.equal(saved.apps.find((a) => a.id === appId).status, 'applied');
  step('marked applied; still applied after reload and in tracker.json');
  const sub = (await api(p, 'api/job?key=' + encodeURIComponent(await keyOf(appId)))).resume;
  assert.ok(sub.submitted && sub.versions.some((v) => v.submitted && v.id === sub.submitted.id), 'the resume you sent is frozen as Submitted');
  assert.equal(sub.state.editedSinceSubmit, false);
  await p.goto(base + '/#job/' + encodeURIComponent(appId) + '/resume', { waitUntil: 'networkidle' });
  await p.waitForSelector('.ready .chip.v-yes');
  assert.match(await p.locator('.ready').innerText(), /Submitted/);
  await p.goto(base + '/#settings/health', { waitUntil: 'networkidle' }); await p.waitForTimeout(600);
  assert.ok(await p.locator('#s-health').isVisible(), 'Data check pane opens');
  step('applying froze the resume as Submitted; the page says so; Data check runs');

  // The order of each list is what the page says it is.
  const before = await p.evaluate(() => { const back = { apps: JSON.stringify(S.apps), ui: JSON.stringify(S.ui) }; const day = (n) => { const d = new Date(TODAY); d.setDate(d.getDate() - n); return iso(d); };
    const mk = (id, status, n, o = {}) => Object.assign(JSON.parse(JSON.stringify(S.apps[0])), { id, company: id, url: '', status, track: 'DE', applied: day(n), deadline: '', nextText: '', nextDate: '', followedUp: '', snoozeUntil: '', followLog: [], rounds: [], contacts: [], resume: '', history: [{ s: 'applied', d: day(n) }].concat(status === 'applied' || status === 'interview' ? [] : [{ s: status, d: day(1) }]) }, o);
    S.apps = [mk('Wait 15', 'applied', 15, { priority: 3 }), mk('New 2', 'applied', 2), mk('Wait 25', 'applied', 25, { priority: 1 }), mk('Meet', 'interview', 9, { rounds: [{ kind: 'Technical', date: day(-3), time: '10:00', with: '', notes: '' }] }), mk('Meet today', 'interview', 9, { rounds: [{ kind: 'Technical', date: day(0), time: '23:00', with: '', notes: '' }] }), mk('No', 'rejected', 30), mk('Gone', 'ghosted', 40)];
    S.ui.sorts = {}; S.ui.stage = 'open'; S.ui.layout = 'table'; S.ui.tsec = {}; return back; });
  await p.evaluate(() => { location.hash = 'table'; render(); }); await p.waitForSelector('.t-active');
  const cos = (sel) => p.$$eval(sel + ' td.co > button', (L) => L.map((b) => b.textContent));
  assert.deepEqual(await cos('.t-active'), ['Meet today', 'Meet', 'Wait 25', 'Wait 15', 'New 2'], 'dates first, then the longest wait');
  assert.match(await p.locator('.tsec.s-active .hint').innerText(), /longest wait first/); assert.equal(await p.locator('.t-active .chip.tag').count(), 0, 'the role is text, not a label');
  await p.click('[data-stage="all"]'); assert.ok(await p.locator('.t-closed').isVisible(), 'All shows the closed ones');
  await p.click('[data-stage="closed"]'); await p.click('[data-cwhy="ghosted"]'); assert.deepEqual(await cos('.t-closed'), ['Gone']); assert.equal(await p.evaluate(() => document.activeElement.dataset.cwhy), 'ghosted'); await p.click('[data-cwhy=""]'); assert.equal((await cos('.t-closed')).length, 2);
  await p.evaluate(() => { location.hash = 'dashboard'; render(); }); await p.waitForSelector('#attn');
  assert.deepEqual(await p.$$eval('#attn .todo b', (L) => L.map((b) => b.textContent)), ['Meet today', 'Wait 25', 'Wait 15'], 'today before every follow-up');
  // One number, one name: every page, the file and the server agree.
  await p.evaluate(() => { const d = new Date(TODAY); d.setDate(d.getDate() + 2); S.apps.find((a) => a.id === 'Wait 25').snoozeUntil = iso(d); S.ui.insRange = 'all'; save(); return Store.settled(); });
  const srv = (await (await p.request.get(base + '/api/state')).json()).apps, count = (...k) => srv.filter((a) => k.includes(a.status)).length;
  const nums = async (h, sel) => { await p.evaluate((x) => { location.hash = x; render(); }, h); await p.waitForSelector(sel); return p.$$eval(sel, (L) => L.map((x) => +(x.textContent.match(/\d+/) || [0])[0])); };
  assert.deepEqual(await nums('table', '.stagef [data-stage]'), [count('applied', 'interview'), 0, count('applied', 'interview'), count('rejected', 'ghosted'), srv.length]);
  assert.deepEqual(await nums('board', '.board .col h2 .count'), [0, count('applied'), 0, count('interview'), 0, count('rejected', 'ghosted')]);
  assert.equal(await p.$eval('.nav a[data-nav="apps"] .n, .nav a[href="#apps"] .n', (x) => +x.textContent.match(/\d+/)[0]), count('applied', 'interview'));
  assert.match(await p.evaluate(() => { location.hash = 'settings/data'; render(); return $('#s-data h2').textContent; }), new RegExp('^Backup and export ' + srv.length + ' applications'));
  await p.evaluate(() => { location.hash = 'dashboard'; render(); }); await p.waitForSelector('#attn'); const due = await p.locator('#attn .todo li', { hasText: 'No reply for' }).count();
  await p.evaluate(() => { location.hash = 'insights'; render(); }); await p.waitForSelector('.ins-acts'); assert.match(await p.locator('.ins-acts').innerText(), new RegExp(`^${due} to follow up`), 'Insights asks for what the Dashboard shows; one put off until later is not asked for'); assert.equal(due, 1);
  await p.evaluate(() => { const d = new Date(TODAY); d.setDate(d.getDate() + 2); S.apps.find((a) => a.id === 'Wait 15').snoozeUntil = iso(d); render(); }); assert.match(await p.locator('.ins-acts').innerText(), /2 to follow up from .*the day you chose/);
  assert.equal(await p.evaluate(() => fileTail('Ana_Lee_Resume_Acme.docx') + '|' + fileTail('my cv.pdf')), 'Acme.docx|my cv.pdf');
  await p.evaluate((b) => { S.apps = JSON.parse(b.apps); S.ui = JSON.parse(b.ui); save(); location.hash = 'inbox'; render(); }, before); await p.waitForSelector('.lsec');
  await p.evaluate(() => { const L = scored().filter((l) => !l.dup && !['low', 'blocked'].includes(action(l)[0])).slice(0, 4); [20, 5, 30, 9].forEach((n, i) => { const x = L[i] && F.listings.find((l) => l.id === L[i].id); if (x) { const d = new Date(TODAY); d.setDate(d.getDate() + n); x.deadline = iso(d); } }); UI.scoredRev++; });
  for (const [name, key, sub] of [['Newest first', 'posted', 'Newest first'], ['Deadline soonest', 'deadline', 'Closing soonest first']]) {
    await p.click('[data-action="view-menu"]'); await p.locator('#menu [data-mi]', { hasText: name }).click(); assert.equal(await p.locator('header.top').getByText(sub, { exact: true }).count(), 1);
    const seen = await p.evaluate((k) => [...document.querySelectorAll('.lsec')].filter((x) => { const h = x.querySelector('[data-sec]'); return h && h.dataset.sec !== 'low'; }).flatMap((x) => [...x.querySelectorAll('.lrow')].map((r) => (scored().find((l) => 'l:' + l.id === r.dataset.ref) || {})[k] || '')).filter(Boolean), key);
    assert.ok(seen.length > 1, name + ': ' + seen.length); assert.deepEqual(seen, seen.slice().sort((x, y) => (key === 'posted' ? y.localeCompare(x) : x.localeCompare(y))), name + ' is in order from the top of the page');
  }
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('.lrow .l2')].filter((x) => /Deadline .*due /.test(x.textContent)).length), 0, 'a deadline is named once');
  await p.click('[data-action="view-menu"]'); assert.equal(await p.locator('#menu [aria-checked="true"]').count(), 1); await p.locator('#menu [data-mi]', { hasText: 'Best match first' }).click(); await p.evaluate(() => Store.settled());
  await p.setViewportSize({ width: 390, height: 844 }); await p.click('.top-acts a[href="#contacts"]'); await p.waitForFunction(() => location.hash === '#contacts'); await p.goto(base + '/#profile', { waitUntil: 'networkidle' }); await p.selectOption('#secPick', '#profile/skills'); await p.locator('#s-skills').waitFor({ state: 'visible' }); await p.setViewportSize({ width: 1280, height: 860 });
  step('the sidebar, List, Board, Settings, Insights and the server give the same numbers; Insights asks for what the Dashboard shows');
  step('each list keeps the order it names: applications, needs attention, listings by date and by deadline; Closed by how it ended; Contacts and Profile on a phone');

  // The Settings sidebar: named groups, a pane for every entry with the same title, and no name used twice on screen.
  await p.goto(base + '/#settings', { waitUntil: 'networkidle' });
  await p.waitForSelector('.stoc a[data-stoc]');
  const panes = await p.$$eval('.stoc a[data-stoc]', (L) => L.map((a) => [a.dataset.stoc, a.querySelector('span').textContent])), pages = await p.$$eval('.nav .lbl', (L) => L.map((x) => x.textContent));
  assert.deepEqual(await p.$$eval('.stoc-grp', (L) => L.map((g) => document.getElementById(g.getAttribute('aria-labelledby')).textContent)), ['Job search', 'Connections', 'Your data', 'App']);
  for (const [k, l] of panes) { await p.click(`.stoc a[data-stoc="${k}"]`); assert.equal(await p.$eval(`#s-${k} h2`, (h) => h.firstChild.textContent.trim()), l, k); assert.deepEqual(await p.$$eval('.sbody > section', (L) => L.filter((x) => x.offsetParent).map((x) => x.id)), ['s-' + k]); assert.ok(!pages.includes(l), l + ' is also a page of the app'); }
  assert.equal(await p.locator('.sbody > section').count(), panes.length, 'no pane without an entry');
  await p.goto(base + '/#settings/outcomes', { waitUntil: 'networkidle' }); await p.locator('#s-scoring').waitFor({ timeout: 5000 }); // an old link still opens its pane (Safari tells the page about a new address a moment later)
  await p.setViewportSize({ width: 390, height: 844 }); await p.selectOption('#secPick', '#settings/sponsor'); assert.ok(await p.locator('#s-sponsor #p-hide').isVisible() && !(await p.locator('.stoc a').first().isVisible()), 'on a phone one menu changes the pane'); assert.match(p.url(), /settings\/sponsor/);
  await p.setViewportSize({ width: 1280, height: 860 });
  step('Settings: four named groups, one pane an entry, no name shared with a page, one menu on a phone');

  // Settings › About: the version, an update check that runs only on a press, and a report that carries the version.
  let asked = 0; await p.route('**/api/update-check', (r) => { asked++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ latest: '99.0', newer: true, git: true, url: 'https://github.com/cccjoshua/internship-tracker/releases/latest' }) }); });
  await p.goto(base + '/#settings/about', { waitUntil: 'networkidle' }); await p.waitForFunction(() => /Internship Tracker \d+\.\d+/.test(document.querySelector('#s-about').innerText));
  assert.equal(asked, 0, 'nothing is asked of GitHub until the button is pressed');
  assert.match(decodeURIComponent(await p.locator('#s-about a', { hasText: 'Report a problem' }).getAttribute('href')), /Internship Tracker \d+\.\d+/, 'the report names the version');
  await p.click('#updCheck'); await p.waitForFunction(() => /Version 99\.0 is out/.test(document.querySelector('#s-about [role=status]').innerText));
  assert.equal(await p.evaluate(() => document.activeElement.id), 'updCheck', 'focus stays on the button');
  await p.unroute('**/api/update-check');
  // Clearing everything asks in words, can be refused, and can be undone.
  await p.goto(base + '/#settings/data', { waitUntil: 'networkidle' });
  const all = await p.evaluate(() => window.IAT.S.apps.length); assert.ok(all > 0);
  await p.click('[data-action="clear-all"]'); assert.match(await p.locator('dialog[open]').innerText(), /Clear all applications\?[\s\S]*Profile, resumes and cover letters stay/);
  await p.click('dialog[open] [data-close]'); assert.equal(await p.evaluate(() => window.IAT.S.apps.length), all, 'Keep them changes nothing');
  await p.click('[data-action="clear-all"]'); await p.click('[data-action="clear-yes"]'); assert.equal(await p.evaluate(() => window.IAT.S.apps.length), 0);
  await p.click('#toast button'); await p.waitForFunction((n) => window.IAT.S.apps.length === n, all); await p.waitForTimeout(700);
  step('About shows the version and checks for updates only on a press; clearing everything asks first and can be undone');

  // Employer checks: mark an employer enrolled in E-Verify from the preview; every row for it shows the tag; it is saved.
  await p.goto(base + '/#inbox', { waitUntil: 'networkidle' }); await p.waitForTimeout(400);
  const firstRow = p.locator('.lrow').first();
  const co = await firstRow.locator('.lmain b').first().innerText();
  await firstRow.locator('.lmain').click();
  await p.waitForSelector('.emp-ck');
  await p.click('.emp-ck > summary');
  assert.match(await p.locator('.emp-ck').innerText(), /Not checked/);
  await p.click('.emp-ck [data-emp-set="everify:yes"]');
  await p.waitForSelector('.emp-ck b.pos');
  assert.match(await p.locator('.emp-ck').innerText(), /Enrolled · checked/);
  assert.match(await firstRow.locator('.lc-visa').innerText(), /E-Verify/);
  await p.waitForTimeout(1200);
  const emp = (await api(p, 'api/state')).settings.employers || {};
  assert.ok(Object.values(emp).some((e) => e.name === co && e.everify === 'yes'), 'saved per employer in tracker.json');
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z'); await p.waitForTimeout(400);
  assert.match(await p.locator('.emp-ck').innerText(), /Not checked/, 'undo clears it');
  step('E-Verify marked from the preview, tagged on the row, saved, and undone');

  // Long text is never cut off: a wrapping field grows to show all of it, and keeps growing when the window narrows
  await p.keyboard.press('Escape');
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' });
  await p.click('#addBtn');
  const role = p.locator('#f-role');
  await role.fill('Business Data Analyst Intern, Strategy & Planning, Global Finance and Operations Analytics');
  await p.waitForTimeout(100);
  const fits = () => role.evaluate((t) => t.scrollHeight <= t.clientHeight + 2);
  assert.ok(await fits(), 'role field shows all its text');
  assert.ok(await role.evaluate((t) => t.clientHeight > 40), 'and wraps onto more lines');
  await p.setViewportSize({ width: 900, height: 800 }); await p.waitForTimeout(300);
  assert.ok(await fits(), 'still all visible after the window narrows');
  await p.setViewportSize({ width: 1280, height: 800 });
  // Enter in a one-line field acts like a single-line field (no line break)
  await role.press('End'); await role.press('Enter');
  assert.ok(!(await role.inputValue()).includes('\n'), 'Enter adds no line break');
  step('long text wraps and stays visible at any width');

  // Leaving the sheet with edits asks first; Discard closes it, Keep editing keeps the text
  await p.locator('#f-company').fill('Fictional Unsaved Co');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#discardBar:not([hidden])');
  await p.click('[data-discard="keep"]');
  assert.equal(await p.locator('#f-company').inputValue(), 'Fictional Unsaved Co', 'Keep editing keeps the edits');
  await p.click('#scrim', { force: true }).catch(() => {});
  await p.keyboard.press('Escape');
  await p.click('[data-discard="drop"]');
  assert.ok(await p.locator('#drawer').isHidden(), 'Discard closes the sheet');
  assert.ok(!(await p.evaluate(() => window.IAT.S.apps.some((a) => a.company === 'Fictional Unsaved Co'))), 'nothing was saved');
  step('unsaved edits in the sheet ask before closing (Keep editing / Discard)');

  // Watchlist: watch a fictional company from the View menu; its row and the undo work
  await p.goto(base + '/#inbox', { waitUntil: 'networkidle' });
  await p.click('[data-action="view-menu"]');
  await p.click('#menu [data-mi]:has-text("Watch a company")');
  await p.fill('#wName', 'Fictional Orbit Labs');
  await p.click('#watchForm button[type="submit"]');
  await p.waitForSelector('.watch-l li:has-text("Fictional Orbit Labs")');
  assert.match(await p.locator('.watch-l li:has-text("Fictional Orbit Labs")').innerText(), /Not open yet/);
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z'); await p.waitForTimeout(300);
  assert.equal(await p.locator('.watch-l li:has-text("Fictional Orbit Labs")').count(), 0, 'undo removes it');
  step('watchlist: add from the View menu, shown with its status, undone');

  // Contacts page: lists contacts across applications; Contacted today updates the date
  await p.evaluate(() => { const a = window.IAT.S.apps.find((x) => x.status !== 'saved'); a.contacts = [{ id: 'ct1', name: 'Fictional Recruiter', title: 'Recruiter', email: 'r@example.com', link: '', note: '', contacted: '', followUp: new Date().toISOString().slice(0, 10), referred: false }]; window.IAT.save(); });
  await p.goto(base + '/#contacts', { waitUntil: 'networkidle' });
  await p.waitForSelector('.t-contacts td:has-text("Fictional Recruiter")');
  await p.click('[data-cf="due"]');
  assert.equal(await p.locator('.t-contacts tbody tr').count() >= 1, true, 'follow-up filter shows the due contact');
  await p.click('.t-contacts [data-ct-log]');
  await p.waitForTimeout(200);
  assert.ok(await p.evaluate(() => window.IAT.S.apps.some((a) => (a.contacts || []).some((c) => c.id === 'ct1' && c.contacted && !c.followUp))), 'contacted today set, follow-up cleared');
  step('contacts page lists contacts, filters follow-ups, logs a contact');

  // Follow-up email: copied from the row menu of a sent application
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await p.goto(base + '/#table', { waitUntil: 'networkidle' });
  const sentId = await p.evaluate(() => (window.IAT.S.apps.find((a) => a.status === 'applied') || {}).id);
  if (sentId) {
    const btn = p.locator(`[data-rowmenu="a:${sentId}"]`).first();
    if (await btn.count()) {
      await btn.click(); await p.click('#menu [data-mi]:has-text("Copy follow-up email")'); await p.waitForTimeout(200);
      const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
      if (clip) assert.match(clip, /^Subject: Following up on my /, 'email starts with a subject line');
    }
  }
  step('follow-up email copies from the row menu');

  // Guided tour: starts, moves across pages, ends with Esc
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' });
  await p.evaluate(() => window.IATTour.start());
  await p.waitForSelector('.tour-card h2');
  await p.waitForTimeout(300);
  assert.match(await p.locator('.tour-n').textContent(), /^1 of 6$/, 'six stops');
  assert.match(await p.evaluate(() => location.hash), /profile/, 'the tour starts at the Profile');
  await p.click('[data-tour="next"]');
  await p.waitForTimeout(300);
  assert.match(await p.evaluate(() => location.hash), /inbox/, 'the tour opened New listings');
  for (let i = 0; i < 3; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600); }
  assert.match(await p.locator('.tour-n').textContent(), /^5 of 6$/); assert.match(await p.evaluate(() => location.hash), /^#job\//, 'the step about one job opens a real one');
  assert.ok(await p.locator('.tour-ring').isVisible(), 'its four steps are highlighted');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.tour').count(), 0, 'Esc ends the tour');
  step('guided tour walks across pages and closes with Esc');

  // Selection: the row shown in the preview carries the selection fill, follows j, and clears when the preview closes
  /* New listings: every row that can still be measured has one action where it is expected, and the button says what it covers. */
  await p.goto(base + '/#inbox', { waitUntil: 'networkidle' });
  {
    const kept = await p.evaluate(() => { const c = JSON.stringify(F.listings); Object.assign(S.settings, { lowShare: 0, minScore: 1 }); // which group a row lands in is not what is tested here
      const xs = visibleListings().filter((l) => !l.dup && !l.permit && canAnalyze(l)).slice(0, 4).map((l) => l.id);
      for (const l of F.listings) { l.isNew = xs.includes(l.id); const n = xs.indexOf(l.id); if (n >= 0 && n < 2) Object.assign(l, { source: 'simplify', textRead: false, textTries: n ? 1 : 3, skillsFound: [] }); } UI.scoredRev++; render(); return { c, xs }; });
    if (kept.xs.length === 4) {
      const sec = p.locator('.lsec[aria-label="New since the last refresh"]'), row = (id) => sec.locator(`[data-ref="l:${id}"]`);
      assert.match(await sec.locator('[data-analyze-many]').first().innerText(), /^Analyze 2 of 4/);
      assert.match(await row(kept.xs[0]).locator('.lc-fit').innerText(), /not read[\s\S]*Open it in Chrome/); assert.equal(await row(kept.xs[0]).locator('.an-btn').innerText(), 'Open ↗'); assert.equal(await row(kept.xs[0]).locator('.est').count(), 0, 'no number for a posting nobody read');
      assert.match(await row(kept.xs[1]).locator('.lc-fit').innerText(), /Retrying at the next refresh/); assert.equal(await row(kept.xs[1]).locator('.an-btn').innerText(), 'Analyze');
      assert.deepEqual(await sec.locator('.lrow').evaluateAll((L) => L.map((e) => e.dataset.ref.slice(2)).slice(-2)), [kept.xs[1], kept.xs[0]], 'what Analyze skips comes last'); assert.match(await sec.locator('.lsec-cut').innerText(), /^1 posting to open in Chrome/);
      for (const x of kept.xs) { await row(x).hover(); await p.waitForFunction((r) => getComputedStyle(document.querySelector(`[data-ref="l:${r}"] .an-btn`)).opacity === '1', x, { timeout: 5000 }); } // the action shows on every row you point at
      await row(kept.xs[0]).hover(); await p.evaluate((i) => { location.hash = 'job/' + encodeURIComponent(i); }, kept.xs[0]); await p.locator('.step-hero h2', { hasText: 'Open this posting in Chrome' }).waitFor({ timeout: 5000 }); await p.locator('.step-hero [data-jb="paste"]').click(); await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'jbPaste');
      step('New listings: each row offers Analyze or Open, and the button says how many of the section it covers');
    } else throw new Error('the fixture needs four listings that can be analyzed');
    await p.goto(base + '/#inbox', { waitUntil: 'networkidle' }); await p.evaluate((c) => { F.listings = JSON.parse(c); Object.assign(S.settings, { lowShare: C.DEFAULTS.lowShare, minScore: C.DEFAULTS.minScore }); UI.scoredRev++; render(); }, kept.c);
    /* One standard: estimates are checked against every job that has both a free reading and an analysis, applications included. */
    const cal = await p.evaluate(() => { const was = HOOKS.verdictOf, apps = S.apps, kit = KIT, skills = [{ k: 'skills', known: true, v: 0.4 }];
      S.apps = Array.from({ length: 9 }, (_, i) => blankApp({ company: 'Cal ' + i, role: 'Data Analyst Intern', status: 'applied', location: 'Austin, TX' }));
      KIT = Object.assign({}, KIT); for (const a of S.apps) KIT[listingKey(a)] = { fitIn: {}, read: { skillsFound: ['Python', 'SQL'], degrees: [], textRead: true } };
      const raw = estimateOf(factsListing(S.apps[0], KIT[listingKey(S.apps[0])].read)).total;
      HOOKS.verdictOf = (x) => /^Cal /.test(x.company) ? { total: raw - 6, verdict: 'ok', parts: skills, skills: { reqHit: [], optHit: [], reqMiss: [], optMiss: [] } } : was(x); UI.scoredRev++;
      const l = scored().find((x) => x.kind === 'est'), un = Object.assign({}, S.apps[0], { id: 'u', company: 'Un' }); KIT[listingKey(un)] = { read: KIT[listingKey(S.apps[0])].read }; S.apps.push(un); UI.scoredRev++; scored();
      const out = [UI.calib.off, UI.calib.err, Math.abs(UI.prior - 0.4) < 0.2, l.total === Math.max(0, Math.min(100, estimateOf(l).total - 6)), appScore(un).n === raw - 6, appScore(un).kind];
      HOOKS.verdictOf = was; S.apps = apps; KIT = kit; UI.scoredRev++; scored(); return out; });
    assert.deepEqual(cal, [-6, 1, true, true, true, 'est']);
    step('estimates are calibrated with the applications you analyzed, not only the listings of this week');
  }
  await p.goto(base + '/#inbox', { waitUntil: 'networkidle' });
  { const more = p.locator('.lsec[aria-label="Worth a look"] [aria-expanded="false"]').first(); if (await more.count() && await p.locator('.lrow').count() < 2) await more.click(); } // two rows to move between
  await p.locator('.lrow .lmain').first().click();
  await p.waitForSelector('.lrow.peeking');
  const selBg = () => p.evaluate(() => { const r = document.querySelector('.lrow.peeking'); return r ? getComputedStyle(r).backgroundColor : ''; });
  assert.ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(await selBg()), 'the previewed row is filled');
  assert.equal(await p.locator('.peeking').count(), 1, 'exactly one selected row');
  const first = await p.locator('.lrow.peeking').getAttribute('data-ref');
  await p.mouse.move(2, 2); await p.keyboard.press('j'); await p.waitForTimeout(300);
  assert.notEqual(await p.locator('.lrow.peeking').getAttribute('data-ref'), first, 'j moves the selection');
  assert.equal(await p.locator('.peeking').count(), 1, 'still one selected row');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  assert.equal(await p.locator('.peeking').count(), 0, 'closing the preview clears the selection');
  step('selection: the previewed row is filled, follows j, clears on close');

  // Freshness: a saved job never sent, posted 60 days ago, never leads the queue; it is closed only if you asked for that
  await p.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() - 60); const old = d.toISOString().slice(0, 10);
    window.IAT.S.apps.push({ id: 'oldsaved1', company: 'Fictional Stale Co', role: 'Data Intern', track: 'DA', status: 'saved', priority: 2, sponsor: 'unknown', location: '', url: '', posted: old, deadline: '', applied: '', resume: '', notes: '', nextText: '', nextDate: '', followedUp: '', snoozeUntil: '', followLog: [], rounds: [], contacts: [], history: [{ s: 'saved', d: old }] });
    window.IAT.S.settings.tidyRan = ''; window.IAT.save();
  });
  await p.waitForTimeout(800);
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' }); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
  assert.equal(await p.evaluate(() => window.IAT.S.apps.find((a) => a.id === 'oldsaved1').status), 'saved', 'off by default: nothing is closed without asking');
  assert.doesNotMatch(await p.locator('.a-top').innerText(), /Fictional Stale Co/, 'the queue never recommends what the tidy-up offers to close');
  assert.match(await p.locator('#attn').textContent(), /1 saved job posted over 30 days ago/, 'it waits under Also to do');
  await p.evaluate(() => { window.IAT.S.settings.autoCloseOld = true; window.IAT.S.settings.tidyRan = ''; window.IAT.save(); }); await p.waitForTimeout(800);
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForFunction(() => (window.IAT.S.apps.find((a) => a.id === 'oldsaved1') || {}).status === 'missed', null, { timeout: 8000 });
  assert.match(await p.locator('#toast').innerText(), /Closed 1 saved job posted over 30 days ago/);
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z'); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => window.IAT.S.apps.find((a) => a.id === 'oldsaved1').status), 'saved', 'Undo reopens it');
  assert.match(await p.locator('.notice').first().innerText(), /Fictional Stale Co/, 'and the Dashboard keeps saying which ones');
  await p.evaluate(() => { window.IAT.S.settings.autoCloseOld = false; window.IAT.save(); });
  step('freshness: an old saved job never leads the queue; closing it by itself is a choice, with Undo');

  // Insights: results count decided applications; this week's application is "too early", and the cohort chart draws
  await p.goto(base + '/#insights', { waitUntil: 'networkidle' }); await p.waitForTimeout(400);
  const ins = await p.locator('main').innerText();
  assert.match(ins, /Where you stand/); assert.match(ins, /Waiting/); assert.match(ins, /Sent each week/);
  /* Plain enough to read without help: one color of bars, the goal named on its line, no legend, no notes on how to read it */
  assert.equal(await p.locator('.panel.chart .legend').count(), 0); assert.doesNotMatch(ins, /How to read|no longer waiting|quiet/);
  assert.equal(await p.evaluate(() => new Set([...document.querySelectorAll('#weekChart .wbar')].map((b) => getComputedStyle(b).fill)).size), 1);
  /* the last group of How long you have waited is the part of No reply still open; the first ones add up to Waiting */
  { const [wait, ages] = await p.evaluate(() => [+[...document.querySelectorAll('.ins-sum .sm-c')].find((x) => /Waiting/.test(x.textContent)).querySelector('b').textContent, [...document.querySelectorAll('.ins-age .ag>b')].map((x) => +x.textContent)]); if (ages.length) assert.equal(ages.slice(0, -1).reduce((x, y) => x + y, 0), wait); }
  assert.doesNotMatch(ins, /\breplied\b/, 'progress, not "replied", is the headline');
  // The four outcomes add up to the applications sent
  const sum = await p.evaluate(() => [...document.querySelectorAll('.ins-sum .sm-c b')].map((b) => +b.textContent));
  assert.equal(sum.length, 5); assert.equal(sum[1] + sum[2] + sum[3] + sum[4], sum[0], 'Moved forward + Rejected + No reply + Waiting = Sent');
  assert.ok(await p.locator('#weekChart svg').count(), 'the weekly chart is drawn');
  // The chart covers the period above it, so its bars add up to at least the applications counted there
  for (const [k, w] of [['30', 5], ['90', 13]]) {
    await p.locator(`[data-insp="${k}"]`).click(); await p.waitForTimeout(250);
    assert.match(await p.locator('.panel.chart h2').innerText(), new RegExp(`last ${w} weeks`));
    const [sent, bars] = await p.evaluate(() => [+document.querySelector('.ins-sum .sm-c b').textContent, [...document.querySelectorAll('#weekChart text.val')].reduce((t, x) => t + +x.textContent, 0)]);
    assert.ok(bars >= sent, `${k} days: ${bars} on the chart, ${sent} counted`);
  }
  await p.locator('[data-insp="all"]').click();
  // One vocabulary: the Dashboard, the board and the list name and count a status the same way
  const words = {};
  for (const h of ['dashboard', 'board', 'inbox', 'docs', 'insights']) { await p.goto(base + '/#' + h, { waitUntil: 'networkidle' }); await p.waitForTimeout(500); words[h] = await p.locator('#view').innerText();
    assert.doesNotMatch(words[h], /\b(Fit|Listing priority|[Tt]op priority|Interviewing|Base resumes?|H-1B filings|SWE|BIE)\b/, `${h}: one name for each thing`); }
  const nOf = await p.evaluate(() => Object.fromEntries(['saved', 'applied', 'oa', 'interview'].map((k) => [k, window.IAT.S.apps.filter((a) => a.status === k).length])));
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' });
  assert.deepEqual(await p.$$eval('.pg-st dl>div', (L) => L.slice(0, 4).map((x) => [x.querySelector('dt').textContent, +x.querySelector('dd').textContent])), [['To apply', nOf.saved], ['Applied', nOf.applied], ['Assessment', nOf.oa], ['Interview', nOf.interview]]);
  step('insights: the summary adds up; waiting applications are kept out of the rates');

  // Profile holds facts about you: the old Settings › Work authorization link opens Profile › Work authorization
  await p.goto(base + '/#settings/workauth', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  assert.equal(await p.evaluate(() => location.hash), '#profile/auth');
  await p.locator('#s-auth').waitFor({ timeout: 10000 }); // Profile renders after its data loads; wait instead of racing it
  assert.match(await p.locator('#s-auth').innerText(), /F-1 timeline/);
  assert.equal(await p.locator('.settings:not(.pf) [data-wa]').count(), 0, 'no work-authorization fields left in Settings');
  // Dashboard is only what to do today: results live on Insights
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' }); await p.waitForTimeout(400);
  assert.equal(await p.locator('.a-more').count(), 0, 'no Results panel on the Dashboard');
  assert.ok(await p.locator('.a-top').count(), 'Today’s queue is shown');
  step('profile and settings: facts in Profile, app behaviour in Settings; Dashboard shows today only');

  // Coming up: a fixed date is listed before follow-ups that can move; a day opens its jobs; focus stays on the day
  const keepD = await p.evaluate(() => { const I = window.IAT, day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return I.iso(d); }, a = I.S.apps.find((x) => !I.CLOSED.includes(x.status));
    const was = [a.id, a.nextText, a.nextDate]; a.nextText = 'Send the transcript'; a.nextDate = day(3); I.save(); I.render(); return was; });
  await p.locator('.ag-l', { hasText: 'Send the transcript' }).waitFor({ timeout: 5000 });
  assert.match(await p.locator('.ag-l').innerText(), /Send the transcript/, 'a next step in three days is under Coming up');
  assert.equal(await p.locator('#attn .todo:has-text("Send the transcript")').count(), 0, 'and not under Needs attention as well');
  const in3 = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 3); return window.IAT.iso(d); });
  await p.locator(`.ag-g [data-ag-day="${in3}"]`).click(); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-pressed')), 'true', 'the chosen day keeps the focus');
  assert.match(await p.locator('.ag-l').innerText(), /Send the transcript/);
  await p.locator('.ag .panel-foot [data-ag-day=""]').click(); await p.waitForTimeout(200);
  assert.equal(await p.locator('.ag-g [aria-pressed="true"]').count(), 0, 'All dates clears the day');
  await p.evaluate(([id, t, d]) => { const I = window.IAT, a = I.S.apps.find((x) => x.id === id); a.nextText = t; a.nextDate = d; I.save(); I.render(); }, keepD);
  // The toolbar: hide the sidebar and keep it hidden after a reload
  { await p.locator('#railTg').click(); await p.waitForTimeout(320);
    assert.deepEqual(await p.evaluate(() => [document.querySelector('#railTg').getAttribute('aria-expanded'), getComputedStyle(document.querySelector('.rail')).visibility, document.documentElement.scrollWidth > innerWidth]), ['false', 'hidden', false]);
    await p.evaluate(() => Store.settled()); await p.reload({ waitUntil: 'networkidle' }); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.rail')).visibility), 'hidden', 'remembered');
    await p.locator('#railTg').click(); await p.waitForTimeout(320); assert.ok(await p.locator('.rail').isVisible());
    }
  // "Sent today" and "This week" list what was sent, and the list adds up to the number
  for (const [sel, k] of [['.pg-day', 'day'], ['.pg-week', 'week']]) {
    const shownN = parseInt(await p.locator(`${sel} [data-sent]`).innerText(), 10);
    await p.locator(`${sel} [data-sent="${k}"]`).click(); await p.locator('#dlg.sent[open]').waitFor({ timeout: 3000 });
    assert.equal(await p.locator('#dlg .sn-row').count(), shownN, `the ${k} list adds up to its number`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(150); assert.equal(await p.locator('#dlg[open]').count(), 0);
  }
  { const id = await p.evaluate(() => { const a = blankApp({ company: 'Sentco', role: 'Data Intern', status: 'rejected', history: [{ s: 'applied', d: iso(TODAY) }, { s: 'rejected', d: iso(TODAY) }] }); S.apps.push(a); save(); render(); return a.id; });
    await p.locator('.pg-day [data-sent]').click(); assert.match(await p.locator('#dlg .sn-row', { hasText: 'Sentco' }).innerText(), /Rejected/, 'one closed the same day is listed with its status');
    await p.locator('#dlg [data-sent="week"]').click(); assert.equal(await p.locator('#dlgTitle').innerText(), 'Sent this week');
    await p.locator('#dlg .sn-row a', { hasText: 'Sentco' }).click(); await p.waitForTimeout(400); assert.match(p.url(), new RegExp('#job/' + id)); assert.equal(await p.locator('#dlg[open]').count(), 0, 'the dialog leaves with the page');
    /* Deleting says that nothing is deleted yet, keeps it on "Keep it", and is saved to the file on "Delete application" */
    await p.evaluate((i) => openDrawer(i), id); await p.locator('#drawer .dfoot [data-action="delete"]').click();
    assert.match(await p.locator('#deleteBar').innerText(), /Delete Sentco\?[\s\S]*not deleted yet/); await p.locator('[data-delete-no]').click();
    assert.ok(await p.evaluate((i) => S.apps.some((a) => a.id === i), id)); assert.ok(await p.locator('#deleteBar').isHidden());
    await p.locator('#drawer .dfoot [data-action="delete"]').click(); await p.locator('#deleteBar [data-action="delete"]').click();
    await p.evaluate(() => Store.settled()); assert.ok(!(await p.evaluate(async (i) => (await (await fetch('api/state')).json()).apps.some((a) => a.id === i), id)), 'gone from the file, not only from the page');
    await p.evaluate(() => { location.hash = 'dashboard'; }); await p.locator('.pg').waitFor(); }
  step('dashboard: Coming up lists fixed dates first, a day opens its jobs; Sent today and This week list what was sent; deleting asks in words');

  // Analyzing a batch: the ring is the progress, one place counts, nothing shifts, Stop stops, then measured rings
  { await p.setViewportSize({ width: 1440, height: 900 });
    let open = 0, most = 0; await p.route('**/api/ai/analyze', async (r) => { most = Math.max(most, ++open); await new Promise((x) => setTimeout(x, 500)); open--; const d = JSON.parse(r.request().postData()); await r.continue({ postData: JSON.stringify(Object.assign(d, { text: 'Data Analyst Intern. '.repeat(3) + 'You will write SQL and Python for dashboards. Requirements: Python, SQL, Tableau. Pursuing a degree in Computer Science. '.repeat(6) })) }); });
    await p.evaluate(() => { location.hash = 'inbox'; }); await p.waitForTimeout(400);
    const n0 = await p.locator('.lrow .est').count(), cols = () => p.evaluate(() => [...new Set([...document.querySelectorAll('.lrow .lc-fit')].map((e) => Math.round(e.getBoundingClientRect().left)))].join()), c0 = await cols();
    if (n0 > 1) {
      /* a pressed button stays where it was (the press effect once undid its centering, and Safari pressed the header behind it) */
      { const r = await p.locator('.lsec-ab[data-analyze-many]').first().boundingBox(), at = () => p.locator('.lsec-ab[data-analyze-many]').first().evaluate((e) => { const k = e.getBoundingClientRect(); return k.top + k.height / 2; }), y0 = await at(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(250); const y1 = await at(); await p.mouse.move(5, 5); await p.mouse.up(); assert.ok(Math.abs(y1 - y0) < 1, `moved ${y1 - y0} px when pressed`); }
      await p.locator('.lsec-ab[data-analyze-many]').first().click(); await p.locator('.est.an-now').first().waitFor({ timeout: 4000 });
      assert.equal(await p.locator('.an-run').count(), 1, 'one place counts'); assert.equal(await p.locator('.an-spin').count(), 0, 'no spinners in the list'); assert.equal(await cols(), c0, 'no column moves');
      assert.ok(await p.evaluate(() => { const b = document.querySelector('#working'); return !b || b.hidden; }), 'no second sign in the corner');
      await p.locator('.an-run').waitFor({ state: 'detached', timeout: 30000 }); await p.waitForTimeout(900);
      assert.ok(await p.locator('.lrow .est').count() < n0, 'measured rings replace the estimates'); assert.equal(await cols(), c0); assert.ok(most <= 3);
    }
    if (await p.locator('.lsec-ab[data-analyze-many]').count()) { // Stop: what is being read finishes, nothing new starts, and the page is quiet again
      await p.locator('.lsec-ab[data-analyze-many]').first().click(); const stop = p.locator('[data-an-stop]').first(); if (await stop.count()) { await stop.click(); await p.locator('.an-run').waitFor({ state: 'detached', timeout: 15000 }); assert.equal(await p.locator('.est.an-now,.est.an-wait').count(), 0); }
    }
    { /* work that runs while you are on another page: a capsule in the corner names it, and leaves when it is done */
      await p.route('**/api/ai/tailor', async (r) => { await new Promise((x) => setTimeout(x, 2500)); await r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"x"}' }); });
      await p.evaluate(() => { location.hash = 'insights'; fetch('api/ai/tailor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ company: 'Acme' }) }); });
      const w = p.locator('#working'); await w.waitFor({ timeout: 3000 }); assert.match(await w.innerText(), /Writing the resume · Acme/); assert.equal(await p.locator('#netbar').count(), 0);
      await w.waitFor({ state: 'hidden', timeout: 6000 }); await p.unroute('**/api/ai/tailor');
    }
    { /* Apply: the two presses that send it come first, and pay is one sentence and one strip */
      const id = await p.evaluate(() => { let n = 0; for (const a of S.apps) if (n < 8) a.pay = `$${28 + 2 * n++}/hr`; const a = S.apps[0]; a.pay = '$45/hr'; return a.id; });
      await p.evaluate((i) => { location.hash = 'job/' + encodeURIComponent(i) + '/apply'; }, id); await p.locator('.kit-card').waitFor({ timeout: 6000 });
      assert.ok(await p.evaluate(() => document.querySelector('.kit-card').getBoundingClientRect().top < document.querySelector('.ans').getBoundingClientRect().top && !!document.querySelector('.kit-card .kit-go')), 'what you send is first');
      assert.equal(await p.locator('.pay-cmp').count(), 1); assert.match(await p.locator('.pay-say').innerText(), /^More than any of your other \d+ jobs with pay\.$/);
      assert.equal(await p.locator('.pay-ask').innerText(), '$45');
    }
    /* the tracker was updated while this page was open */
    assert.ok(await p.locator('#reloadNew').isHidden()); await p.route('**/api/clips?*', async (r) => { const x = await r.fetch(), d = await x.json(); await r.fulfill({ response: x, json: Object.assign(d, { build: 'newer' }) }); });
    await p.evaluate(() => { dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); }); await p.locator('#reloadNew').waitFor({ state: 'visible', timeout: 25000 }); await p.unroute('**/api/clips?*'); await p.reload({ waitUntil: 'networkidle' }); assert.ok(await p.locator('#reloadNew').isHidden());
    await p.unroute('**/api/ai/analyze'); step('analyzing: the ring shows the progress, the header counts, no column moves'); }

  // Back: only on a page inside another, named after where it leads, to the place you left; it survives a reload
  const y = () => p.evaluate(() => Math.round(window.scrollY)), backTo = () => p.evaluate(() => { const b = document.querySelector('#viewBack'); return b.hidden ? '' : b.innerText.trim(); }), go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(400); };
  const J = await p.evaluate(() => window.IAT.S.apps.slice(0, 2).map((a) => 'job/' + a.id));
  await p.setViewportSize({ width: 1280, height: 420 });
  for (const n of ['inbox', 'apps', 'contacts', 'insights', 'profile', 'docs', 'settings', 'dashboard', 'inbox']) { await p.locator(`nav [data-nav="${n}"], [data-nav="${n}"]`).first().click(); await p.waitForTimeout(150); assert.equal(await backTo(), '', n + ' is in the sidebar: no Back'); }
  await p.waitForTimeout(300); await p.mouse.move(700, 300); await p.evaluate(() => window.scrollTo(0, 240)); await p.waitForTimeout(150); const y0 = await y(); assert.ok(y0 > 0);
  await go(J[0]); assert.equal(await backTo(), 'New listings'); assert.equal(await y(), 0, 'a new page starts at the top');
  await go(J[0] + '/resume'); await go(J[1]); assert.equal(await backTo(), 'New listings', 'past the steps and the other job, to the list');
  await p.reload({ waitUntil: 'networkidle' }); assert.equal(await backTo(), 'New listings', 'Back still works after a reload');
  await p.locator('#navBack').click(); await p.waitForTimeout(600);
  assert.equal(await p.evaluate(() => location.hash), '#inbox'); assert.equal(await y(), y0, 'back where you were on the page'); assert.equal(await backTo(), '');
  await go(J[0]); await go('profile'); assert.ok(await backTo(), 'a link on a job page leads back to that job'); await p.locator('#navBack').click(); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => location.hash), '#' + J[0]);
  await p.locator('[data-nav="profile"]').first().click(); await p.waitForTimeout(300); assert.equal(await backTo(), '', 'the sidebar starts fresh');
  /* Back is one level up, never the whole trail; Forward undoes it until something else is opened */
  { const st = () => p.evaluate(() => [location.hash, document.querySelector('#navBack').disabled, document.querySelector('#navFwd').disabled]), tap = async (id) => { await p.locator(id).click(); await p.waitForTimeout(450); };
    for (const n of ['inbox', 'insights', 'docs', 'inbox']) { await p.locator(`[data-nav="${n}"]`).first().click(); await p.waitForTimeout(200); assert.deepEqual((await st()).slice(1), [true, true], n + ' is the top: both dimmed'); }
    await go(J[0]); await go(J[0] + '/resume'); await go(J[0] + '/letter'); await go(J[1]); await go(J[1] + '/apply');
    await tap('#navBack'); assert.deepEqual(await st(), ['#inbox', true, false], 'five pages of jobs are one level: one press to the list');
    await tap('#navFwd'); assert.deepEqual(await st(), ['#' + J[1] + '/apply', false, true], 'Forward returns to the step you left');
    for (let i = 0; i < 4; i++) { await go('profile'); await go(J[0]); } await go('profile');
    let n = 0; while (!(await st())[1] && n < 9) { await tap('#navBack'); n++; } assert.equal(n, 2, 'to and fro between a job and the Profile does not pile up'); assert.equal((await st())[0], '#inbox');
    await tap('#navFwd'); assert.equal((await st())[0], '#' + J[0]); await tap('#navFwd'); assert.equal((await st())[0], '#profile'); await tap('#navBack');
    await p.reload({ waitUntil: 'networkidle' }); assert.deepEqual((await st()).slice(1), [false, false], 'both survive a reload'); await tap('#navBack');
    await p.locator('[data-nav="inbox"]').first().click(); /* the page you are on: nothing happens, and nothing is remembered wrongly */ await go(J[1]); assert.equal(await backTo(), 'New listings'); assert.ok((await st())[2], 'opening something else ends Forward');
    await p.keyboard.press(await p.evaluate(() => IS_MAC) ? 'Meta+BracketLeft' : 'Control+BracketLeft'); await p.waitForTimeout(400); assert.equal((await st())[0], '#inbox', 'the keyboard does the same');
    await p.goBack().catch(() => {}); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => typeof NAV.i), 'number'); }
  { const q = await p.context().browser().newPage(); /* its own context: WebKit refuses a second page where clipboard access was asked for */ await q.goto(base + '/#' + J[0], { waitUntil: 'networkidle' }); assert.ok(await q.evaluate(() => !document.querySelector('#viewBack').hidden && document.querySelector('#viewBack').getAttribute('href').startsWith('#')), 'opened in a new tab: Back leads to its list');
    await q.locator('#navBack').click(); await q.waitForTimeout(400); assert.ok(await q.locator('#navBack').isDisabled()); await q.locator('#navFwd').click(); await q.waitForTimeout(400); assert.equal(await q.evaluate(() => location.hash), '#' + J[0], 'and Forward to the job'); await q.close(); }
  await p.locator('[data-nav="inbox"]').first().click(); await p.waitForTimeout(300);
  await p.locator('.skip').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => location.hash + document.activeElement.id), '#inboxview', 'Skip to content stays on the page');
  await p.evaluate(() => { location.hash = 'no-such-page'; }); await p.locator('#toast', { hasText: 'No page at that address' }).waitFor({ timeout: 3000 });
  assert.equal(await p.evaluate(() => location.hash), '#dashboard');
  for (const [x, y1] of [['applications', '#board'], ['documents', '#docs'], ['listings', '#inbox']]) { await go(x); assert.equal(await p.evaluate(() => location.hash), y1); }
  // New listings: the tab and the line under it give the same number, also right after saving one; Esc closes the filtered-out list
  await go('inbox'); { const same = () => p.evaluate(() => { const t = document.querySelector('.place-bar [aria-pressed="true"] .cnt'), n = document.querySelector('.inbox-head .g1 b'); return !t || t.textContent === n.textContent; }); assert.ok(await same());
    const sv = p.locator('.lrow .s-main .btn', { hasText: /^Save$/ }).first(); if (await sv.count()) { await sv.click(); await p.waitForTimeout(400); assert.ok(await same(), 'after saving one'); }
    if (await p.locator('.exl summary').count()) { await p.locator('.exl summary').click(); await p.keyboard.press('Escape'); assert.equal(await p.locator('.exl[open]').count(), 0); } }
  const own = [];
  for (const h of ['dashboard', 'inbox', 'table', 'contacts', 'insights', 'profile', 'docs', 'settings/sponsor', 'job/' + await p.evaluate(() => window.IAT.S.apps[0].id)]) {
    await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(300);
    own.push(...await p.$$eval('a[href^="http"]', (L) => L.filter((a) => a.target !== '_blank' || !/noopener/.test(a.rel)).map((a) => a.outerHTML.slice(0, 120))));
  }
  assert.deepEqual(own, [], 'a link to another site opens its own tab, so the tracker stays where it is');
  await p.setViewportSize({ width: 1280, height: 800 });
  step('back: only inside a page, named, returns to the same place, survives a reload; outside links never replace the page');

  // Insights: a week's bar opens its applications (mouse and keyboard), Done and Escape close it; Export PDF is offered
  await p.goto(base + '/#insights', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  const bar = p.locator('[data-wk]').last();
  assert.ok(await bar.count(), 'weeks with applications are buttons');
  await bar.click(); await p.locator('#wkDetail').waitFor({ timeout: 3000 });
  assert.match(await p.locator('#wkDetail').innerText(), /Week of/);
  assert.equal(await p.locator('[data-wk][aria-pressed="true"]').count(), 1, 'the open week is marked');
  await p.click('[data-wk-close]'); await p.waitForTimeout(300);
  assert.equal(await p.locator('#wkDetail').count(), 0, 'Done closes it');
  await p.locator('[data-wk]').last().focus(); await p.keyboard.press('Enter'); await p.locator('#wkDetail').waitFor({ timeout: 3000 });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  assert.equal(await p.locator('#wkDetail').count(), 0, 'Escape closes it');
  assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.wk ? 'bar' : 'other'), 'bar', 'focus returns to the bar');
  assert.ok(await p.locator('[data-action="ins-print"]').count(), 'Export PDF is offered');
  step('insights: a week opens its applications; keyboard and Escape work; PDF export');

  // Applications › To apply: one button analyzes every saved job not read yet, like New listings (shown when Claude is set up)
  await p.goto(base + '/#table', { waitUntil: 'networkidle' });
  await p.evaluate(() => { window.IAT.HOOKS.aiReady = () => true; window.IAT.S.ui.stage = 'todo'; window.IAT.render(); });
  const want = await p.evaluate(() => window.IAT.S.apps.filter((a) => a.status === 'saved' && a.url && !(window.IAT.kitOf(a) || {}).analyzed).length);
  if (want) assert.match(await p.locator('.s-todo [data-analyze-apps]').innerText(), new RegExp(`Analyze ${Math.min(8, want)}`));
  else assert.equal(await p.locator('[data-analyze-apps]').count(), 0, 'nothing to analyze, no button');
  step('applications: To apply has one Analyze button for every saved job not read yet');

  // Applications: a row opens the preview beside the list (not the modal form); status, next step and notes save in place;
  // J moves to the next row, Escape closes; Edit details still opens the full form; the board opens the same preview
  await p.evaluate(() => { window.IAT.S.ui.stage = 'open'; window.IAT.render(); });
  const row = p.locator('.tsec.s-active tbody tr').first(), rid = await row.getAttribute('data-open');
  await row.locator('td').nth(3).click(); await p.locator('#peek:not([hidden])').waitFor({ timeout: 3000 });
  assert.equal(await p.locator('#drawer:not([hidden])').count(), 0, 'no modal form');
  assert.match(await row.getAttribute('class'), /peeking/, 'the row shows it is selected');
  await p.fill('#pkf-nextText', 'Email the recruiter'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  await p.selectOption('#pkf-status', 'interview'); await p.waitForTimeout(300);
  await p.fill('#pkf-notes', 'Asked about the team'); await p.locator('#pkf-deadline').focus(); await p.waitForTimeout(300);
  const pkSaved = await p.evaluate((id) => { const a = window.IAT.S.apps.find((x) => x.id === id); return [a.nextText, a.status, a.notes]; }, rid);
  assert.deepEqual(pkSaved, ['Email the recruiter', 'interview', 'Asked about the team'], 'edits in the preview are saved');
  assert.ok(await p.locator('#peek:not([hidden])').count(), 'the preview stays open after a status change');
  await p.locator('[data-pkm="edit"]').click(); await p.locator('#drawer:not([hidden])').waitFor({ timeout: 3000 });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.evaluate(() => document.activeElement && document.activeElement.blur()); const t1 = await p.locator('#pkTitle').innerText();
  await p.keyboard.press('j'); await p.waitForTimeout(300);
  assert.notEqual(await p.locator('#pkTitle').innerText(), t1, 'J opens the next application');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  assert.equal(await p.locator('#peek:not([hidden])').count(), 0, 'Escape closes the preview');
  await p.goto(base + '/#board', { waitUntil: 'networkidle' }); await p.locator('.card').first().click();
  await p.locator('#peek:not([hidden])').waitFor({ timeout: 3000 });
  step('applications: a row opens the preview; status, next step and notes save in place; J, Escape, Edit details');

  // With the preview open the list fits beside it: no section scrolls sideways at common laptop widths
  await p.keyboard.press('Escape');
  for (const w of [1280, 1440, 1600]) {
    await p.setViewportSize({ width: w, height: 900 }); await p.goto(base + '/#table', { waitUntil: 'networkidle' });
    await p.locator('.tsec tbody tr').first().locator('.co button').click(); await p.locator('#peek:not([hidden])').waitFor({ timeout: 3000 });
    const wide = await p.evaluate(() => { const pl = document.querySelector('#peek').getBoundingClientRect().left;
      return [...document.querySelectorAll('.tsec .tablewrap')].filter((t) => t.scrollWidth > t.clientWidth + 1 || t.getBoundingClientRect().right > pl + 1).length; });
    assert.equal(wide, 0, `at ${w}px every section fits beside the preview`);
    await p.keyboard.press('Escape');
  }
  await p.setViewportSize({ width: 1280, height: 800 });
  step('applications: with the preview open the list fits beside it (1280, 1440, 1600px), no sideways scroll');

  errors.forEach((x) => console.log('PAGE ERROR ' + x)); assert.deepEqual(errors, [], 'no page errors');
  await b.close();
  console.log('E2E OK');
})().catch(async (e) => {
  console.error(e);
  if (shots && global.__page) await global.__page.screenshot({ path: shots + '/e2e-failure.png' }).catch(() => {});
  process.exit(1);
});
