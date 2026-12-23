/* End-to-end: the Chrome extension records an application when you submit it.
   Loads the real extension into Chromium, serves fictional application sites (Greenhouse, Lever, LinkedIn, Workday)
   from inside the test, and talks to an isolated tracker (tests/e2e/run.sh starts it on a throwaway data folder).
   The one difference from real use: the test copy of the extension lists the application sites as granted up front,
   because Chrome's "Allow these sites?" prompt cannot be clicked by a script. Everything after that is the shipped code.
   Run: node tests/e2e/submit.e2e.js http://127.0.0.1:8799 */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const base = process.argv[2] || 'http://127.0.0.1:8799';
const step = (m) => console.log('✓ ' + m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SITES = ['https://*.greenhouse.io/*', 'https://*.lever.co/*', 'https://*.ashbyhq.com/*', 'https://*.myworkdayjobs.com/*', 'https://*.myworkdaysite.com/*',
  'https://*.icims.com/*', 'https://*.smartrecruiters.com/*', 'https://*.jobvite.com/*', 'https://*.workable.com/*', 'https://*.joinhandshake.com/*', 'https://www.linkedin.com/*'];
/* Pressing the button on an open email grants that tab only (activeTab), which a script cannot do either. */
const MAIL = 'https://mail.google.com/*';

/* ---- fictional pages ---- */
const page = (title, body, extraHead = '') => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>${extraHead}</head><body>${body}</body></html>`;
const JD = '<p>Thank you for your interest in our team. We review every application. Submit your application by March 1.</p>' + '<p>Build data pipelines in Python and SQL.</p>'.repeat(5);
const PAGES = {
  // Greenhouse: posting with an application form; submitting goes to the confirmation address
  'https://boards.greenhouse.io/acmerobotics/jobs/4001': page('Job Application for Software Engineer Intern, Summer 2027 at Acme Robotics',
    `<h1 class="app-title">Software Engineer Intern, Summer 2027</h1><div class="company-name">at Acme Robotics</div>${JD}
     <form method="get" action="/acmerobotics/jobs/4001/confirmation"><input type="email" name="e" value="a@b.c"><textarea name="t">hi</textarea>
     <button type="submit" id="go">Submit Application</button></form>`),
  'https://boards.greenhouse.io/acmerobotics/jobs/4001/confirmation': page('Thank you', '<main><h1>Thank you for applying.</h1><p>Your application has been received.</p></main>'),
  // Lever: a description only, and an Apply button that leads nowhere yet (no confirmation): must record nothing
  'https://jobs.lever.co/globex/77': page('Globex - Data Analyst Intern', `<div class="posting-headline"><h2>Data Analyst Intern</h2></div>${JD}<button id="apply">Apply</button>`),
  // Gmail: a thread with an older message, and the one on screen; and a list with no message open
  'https://mail.google.com/mail/u/0/1': page('Inbox', `<h2 class="hP">Application Update: Data Analyst Intern</h2>
    <div class="adn"><span class="gD" email="me@example.com" name="Me">Me</span><span class="g3" title="Dec 1, 2026, 9:00 AM">Dec 1</span><div class="a3s">Hello, I applied last week.</div></div>
    <div class="adn"><span class="gD" email="no-reply@globex.com" name="Globex Careers">Globex Careers</span><span class="g3" title="2026年12月10日 下午10:15">12月10日</span>
      <div class="a3s"><p>Hi, thank you for applying for the Data Analyst Intern position at Globex.</p><p>Unfortunately, we have decided to move forward with other candidates.</p></div></div>`),
  'https://mail.google.com/mail/u/0/2': page('Inbox', '<h2 class="hP">An update on Research Intern</h2><div class="adn"><span class="gD" email="jobs@globex.com" name="Globex">Globex</span><div class="a3s">Thank you for applying for the Hardware Research Intern position. Please complete this HackerRank test within 5 days.</div></div>'),
  'https://mail.google.com/mail/u/0/3': page('Inbox', '<table><tr><td>Globex Careers: Application Update</td></tr></table>'),
  // LinkedIn Easy Apply: a single-page modal; the confirmation appears in a dialog without a page load
  'https://www.linkedin.com/jobs/view/4123456789/': page('Zeta Labs hiring Machine Learning Intern', `
    <h1 class="job-details-jobs-unified-top-card__job-title">Machine Learning Intern</h1>
    <div class="job-details-jobs-unified-top-card__company-name">Zeta Labs</div>${JD}
    <button id="easy">Submit application</button>
    <script>document.getElementById('easy').onclick = () => setTimeout(() => { const d = document.createElement('div'); d.setAttribute('role', 'dialog');
      d.textContent = 'Your application was sent to Zeta Labs'; document.body.append(d); }, 300);</script>`),
  // Workday: the posting, then form steps whose headings are not the job title, then the confirmation
  'https://initech.wd5.myworkdayjobs.com/en-US/careers/job/Austin/BI-Engineer-Intern_R123': page('Initech careers',
    `<h2 data-automation-id="jobPostingHeader">Business Intelligence Engineer Intern</h2>${JD}<a id="toForm" href="/en-US/careers/job/Austin/BI-Engineer-Intern_R123/apply/myInformation">Apply</a>`),
  'https://initech.wd5.myworkdayjobs.com/en-US/careers/job/Austin/BI-Engineer-Intern_R123/apply/myInformation': page('Initech careers',
    `<h2>My Information</h2><form method="get" action="/en-US/careers/job/Austin/BI-Engineer-Intern_R123/apply/done"><input type="email" value="a@b.c"><button type="submit" id="sub">Submit</button></form>`),
  'https://initech.wd5.myworkdayjobs.com/en-US/careers/job/Austin/BI-Engineer-Intern_R123/apply/done': page('Initech careers',
    `<div role="status">Application Submitted. Thanks for applying to Initech.</div>`),
};

(async () => {
  /* the extension, with the application sites granted (see the note at the top) */
  const src = path.join(__dirname, '..', '..', 'extension'), ext = fs.mkdtempSync(path.join(os.tmpdir(), 'iat-ext-'));
  fs.cpSync(src, ext, { recursive: true });
  const man = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  man.host_permissions = [...man.host_permissions, ...SITES, MAIL];
  fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(man, null, 2));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'iat-prof-'));
  const ctx = await chromium.launchPersistentContext(profile, { channel: 'chromium', headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  const errors = [];
  try {
    await ctx.route(/^https:\/\/(boards\.greenhouse\.io|jobs\.lever\.co|www\.linkedin\.com|initech\.wd5\.myworkdayjobs\.com|mail\.google\.com)\//, (r) => {
      const u = r.request().url().split('?')[0].split('#')[0];
      return PAGES[u] ? r.fulfill({ status: 200, contentType: 'text/html', body: PAGES[u] }) : r.fulfill({ status: 404, body: 'not in fixture: ' + u });
    });
    let sw = ctx.serviceWorkers()[0]; if (!sw) sw = await ctx.waitForEvent('serviceworker');

    /* 0. off by default: nothing registered until the switch is on */
    assert.equal(await sw.evaluate(() => syncSubmitScript()), false, 'off until turned on');
    await sw.evaluate((b) => new Promise((r) => chrome.storage.sync.set({ base: b, detectSubmit: true, analyze: false }, r)), base);
    assert.equal(await sw.evaluate(() => syncSubmitScript()), true, 'switch on + sites allowed = on');
    assert.equal((await sw.evaluate(() => chrome.scripting.getRegisteredContentScripts({ ids: ['iat-submitted'] }))).length, 1);
    step('the switch registers the script only when it is on and the sites are allowed');

    /* the tracker page: two saved jobs whose names differ from the sites' wording */
    const t = await ctx.newPage(); t.on('pageerror', (e) => errors.push('tracker: ' + e.message));
    await t.goto(base + '/#board', { waitUntil: 'networkidle' });
    await t.evaluate(() => {
      for (const [company, role] of [['Acme Robotics, Inc.', 'Software Engineering Intern'], ['Globex', 'Data Analyst Intern']])
        window.IAT.S.apps.push(blankApp({ company, role, status: 'saved', history: [{ s: 'saved', d: iso(TODAY) }] }));
      save();
    });
    await t.evaluate(() => Store.settled());
    const statusOf = (co) => t.evaluate((c) => { const a = window.IAT.S.apps.find((x) => x.company === c); return a ? a.status : null; }, co);
    const ingest = () => t.evaluate(async () => { await ingestClips(); await Store.settled(); });
    const queue = () => t.evaluate(async () => (await (await fetch('api/clips', { cache: 'no-store' })).json()).pending);

    /* 0. A new extension is answered only after you allow it once; your data stays closed to it either way */
    const extId0 = new URL(sw.url()).host, ask = await ctx.newPage(); await ask.goto(`chrome-extension://${extId0}/popup.html`);
    await ask.locator('#askOk').waitFor({ timeout: 6000 }); assert.equal(await ask.locator('#extId').innerText(), extId0.slice(-6));
    const reach = () => sw.evaluate(async (b) => Promise.all(['/api/state', '/api/profile', '/api/backup/full'].map(async (p) => (await fetch(b + p)).status)), base);
    assert.deepEqual(await reach(), [403, 403, 403], 'an extension cannot read your data');
    await t.bringToFront(); await t.evaluate(() => ingestClips()); await t.locator('#exOk').waitFor({ timeout: 5000 });
    assert.ok((await t.locator('#dlg').innerText()).includes(extId0.slice(-6)), 'the dialog names the same ID ending');
    await t.click('#exOk'); await t.waitForFunction(() => !document.querySelector('#dlg').open);
    await ask.reload(); await ask.locator('#conn.on').waitFor({ timeout: 6000 }); assert.ok(await ask.locator('#askOk').isHidden());
    assert.deepEqual(await reach(), [403, 403, 403], 'allowed to add jobs, still not to read everything'); await ask.close();
    step('a new extension waits for one Allow in the tracker, and can never read your data');
    const toastOf = async (p) => { const el = p.locator('#iat-toast'); await el.waitFor({ timeout: 6000 }); return el.innerText(); };

    /* 1. Greenhouse: submit -> confirmation page. The saved job (named differently) moves to Applied. */
    const g = await ctx.newPage(); g.on('pageerror', (e) => errors.push('greenhouse: ' + e.message));
    await g.goto('https://boards.greenhouse.io/acmerobotics/jobs/4001');
    await sleep(800);
    assert.equal((await queue()).length, 0, 'reading a posting that says "Thank you for your interest" records nothing');
    await g.click('#go');
    await g.waitForURL(/confirmation/);
    const gt = await toastOf(g);
    assert.match(gt, /Recorded as applied/); assert.match(gt, /Acme Robotics, Inc\./);
    await ingest();
    assert.equal(await statusOf('Acme Robotics, Inc.'), 'applied');
    step('Greenhouse: submit + confirmation moves the saved job to Applied (company and title worded differently)');

    /* 1b. the same confirmation again (reload): nothing new */
    await g.reload(); await sleep(1500);
    assert.equal((await queue()).length, 0, 'a reloaded confirmation is not counted twice');
    step('a reloaded confirmation page is not counted twice');

    /* 1c. ⌘Z in the tracker undoes it */
    await t.evaluate(() => undo());
    assert.equal(await statusOf('Acme Robotics, Inc.'), 'saved');
    await t.evaluate(() => redo());
    assert.equal(await statusOf('Acme Robotics, Inc.'), 'applied');
    step('⌘Z in the tracker undoes the change');

    /* 2. Lever: Apply pressed, but no confirmation -> nothing */
    const l = await ctx.newPage();
    await l.goto('https://jobs.lever.co/globex/77'); await l.click('#apply'); await sleep(1500);
    assert.equal(await l.locator('#iat-toast').count(), 0); assert.equal((await queue()).length, 0);
    assert.equal(await statusOf('Globex'), 'saved');
    step('Lever: pressing Apply without a confirmation records nothing');

    /* 3. LinkedIn Easy Apply (no page load), a job not in the tracker -> added as Applied */
    const li = await ctx.newPage();
    await li.goto('https://www.linkedin.com/jobs/view/4123456789/'); await sleep(500);
    await li.click('#easy');
    assert.match(await toastOf(li), /Added as applied/);
    await ingest();
    const z = await t.evaluate(() => { const a = window.IAT.S.apps.find((x) => x.company === 'Zeta Labs'); return a && { status: a.status, role: a.role, url: a.url }; });
    assert.deepEqual(z, { status: 'applied', role: 'Machine Learning Intern', url: 'https://www.linkedin.com/jobs/view/4123456789/' });
    step('LinkedIn Easy Apply: a job not yet tracked is added as Applied with its title, company and link');

    /* 4. Workday: posting -> "My Information" form step -> submit -> confirmation; the title is the posting's */
    const w = await ctx.newPage();
    await w.goto('https://initech.wd5.myworkdayjobs.com/en-US/careers/job/Austin/BI-Engineer-Intern_R123'); await sleep(500);
    await w.click('#toForm'); await w.waitForURL(/myInformation/); await sleep(500);
    await w.click('#sub'); await w.waitForURL(/done/);
    assert.match(await toastOf(w), /Added as applied/);
    await ingest();
    const i = await t.evaluate(() => { const a = window.IAT.S.apps.find((x) => /initech/i.test(x.company)); return a && { status: a.status, role: a.role }; });
    assert.deepEqual(i, { status: 'applied', role: 'Business Intelligence Engineer Intern' });
    step('Workday: a form step ("My Information") never replaces the job title');

    /* 4b. Update from this email: the open message, a suggestion with its sentence, one press, Undo */
    const extId = new URL(sw.url()).host, mail = async (n) => {
      const m = await ctx.newPage(); await m.goto(`https://mail.google.com/mail/u/0/${n}`);
      const id = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((x) => x.url === u).id, m.url());
      const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push('popup: ' + e.message)); await p.goto(`chrome-extension://${extId}/popup.html?tab=${id}`); return p;
    };
    await t.evaluate(async () => { setStatus(S.apps.find((x) => x.company === 'Globex'), 'applied', '2026-12-01'); save(); await Store.settled(); });
    const m1 = await mail(1); await m1.locator('#mail').waitFor({ timeout: 6000 });
    assert.match(await m1.locator('#mBecause').innerText(), /move forward with other candidates/, 'shows the sentence it went by');
    assert.equal(await m1.locator('#mSave').innerText(), 'Mark as Rejected'); assert.equal(await m1.locator('#mDate').inputValue(), '2026-12-10', 'the date of the message on screen, in a Chinese Gmail too');
    assert.equal((await queue()).length, 0, 'reading an email changes nothing');
    if (process.env.SHOTS) await m1.screenshot({ path: process.env.SHOTS + '/mail1.png' });
    await m1.click('#mSave'); await m1.locator('#done').waitFor(); await ingest();
    assert.deepEqual(await t.evaluate(() => S.apps.find((x) => x.company === 'Globex').history.at(-1)), { s: 'rejected', d: '2026-12-10' });
    await t.evaluate(() => undo()); assert.equal(await statusOf('Globex'), 'applied');
    await t.evaluate(() => Store.settled());
    step('Update from this email: a rejection is suggested with its sentence, confirmed in one press, and undone');
    const m2 = await mail(2); await m2.locator('#mail').waitFor({ timeout: 6000 });
    assert.ok(await m2.locator('#mSave').isDisabled(), 'a different role at the same company is never ticked for you');
    assert.match(await m2.locator('#mWhy').innerText(), /Hardware Research Intern/); assert.ok(await m2.locator('#mDue').inputValue(), 'an assessment gets its due date');
    if (process.env.SHOTS) await m2.screenshot({ path: process.env.SHOTS + '/mail2.png' });
    await m2.click('#mNew'); assert.equal(await m2.locator('#role').inputValue(), 'Hardware Research Intern');
    const m3 = await mail(3); await m3.locator('#pageNote').waitFor({ timeout: 6000 });
    assert.match(await m3.locator('#pageNote').innerText(), /Open one email first/); assert.ok(await m3.locator('#mail').isHidden());
    step('an email about another role asks instead of guessing; an inbox list says to open an email first');

    /* 5. tracker not running -> a clear note, nothing lost silently */
    await sw.evaluate(() => new Promise((r) => chrome.storage.sync.set({ base: 'http://127.0.0.1:9' }, r)));
    const g2 = await ctx.newPage();
    await g2.goto('https://boards.greenhouse.io/acmerobotics/jobs/4001'); await sleep(400);
    await g2.evaluate(() => sessionStorage.clear());
    await g2.reload(); await sleep(400); await g2.click('#go'); await g2.waitForURL(/confirmation/);
    assert.match(await toastOf(g2), /tracker is not running/);
    await sw.evaluate((b) => new Promise((r) => chrome.storage.sync.set({ base: b }, r)), base);
    step('with the tracker stopped, the page says so instead of failing silently');

    /* 6. switch off: the script is removed */
    await sw.evaluate(() => new Promise((r) => chrome.storage.sync.set({ detectSubmit: false }, r)));
    assert.equal(await sw.evaluate(() => syncSubmitScript()), false);
    assert.equal((await sw.evaluate(() => chrome.scripting.getRegisteredContentScripts({ ids: ['iat-submitted'] }))).length, 0);
    step('turning the switch off removes the script');

    /* 7. the popup's switch is a real, full-size checkbox */
    const id = new URL(sw.url()).host, pop = await ctx.newPage();
    await pop.goto(`chrome-extension://${id}/popup.html`); await pop.locator('.foot details summary').click();
    const bb = await pop.locator('#detectSubmit').boundingBox();
    assert.ok(bb && bb.width >= 14 && bb.height >= 14, `switch is ${bb && bb.width}x${bb && bb.height}`);
    step('the popup switch is full size (' + Math.round(bb.width) + '×' + Math.round(bb.height) + ')');

    assert.deepEqual(errors, [], 'no page errors');
    console.log('Submit detection E2E passed');
  } finally {
    await ctx.close();
    fs.rmSync(ext, { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
