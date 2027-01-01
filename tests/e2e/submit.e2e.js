/* End-to-end: the Chrome extension recognizes postings and emails you open, and records an application when you submit it.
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

const SITES = ['https://www.workatastartup.com/*', 'https://*.greenhouse.io/*', 'https://*.lever.co/*', 'https://*.ashbyhq.com/*', 'https://*.myworkdayjobs.com/*', 'https://*.myworkdaysite.com/*',
  'https://*.successfactors.com/*', 'https://*.icims.com/*', 'https://*.smartrecruiters.com/*', 'https://*.jobvite.com/*', 'https://*.workable.com/*', 'https://*.joinhandshake.com/*', 'https://www.linkedin.com/*'];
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
  // like the real one, it clears what it did not draw itself while it starts
  'https://boards.greenhouse.io/acmerobotics/jobs/4001/confirmation': page('Thank you', `<main><h1>Thank you for applying.</h1><p>Your application has been received.</p></main>
    <script>let n = 0; const t = setInterval(() => { const c = document.getElementById('iat-toast'); if (c && ++n <= 2) { c.remove(); window.threw = n; } if (n >= 2) clearInterval(t); }, 200);</script>`),
  // Lever: a description only, and an Apply button that leads nowhere yet (no confirmation): must record nothing
  'https://jobs.lever.co/globex/77': page('Globex - Data Analyst Intern', `<div class="posting-headline"><h2>Data Analyst Intern</h2></div>${JD}<button id="apply">Apply</button>`),
  'https://initrode.avature.net/externaljobs/JobDetail/Austin/531804': page('Software Developer Intern - Initrode', `<main><h1>Software Developer Intern</h1><p>Initrode</p>${JD}<h2>Requirements</h2>${JD}</main>`),
  // an application form that asks about work authorization, with one answer already wrong
  'https://jobs.lever.co/globex/77/apply': page('Globex - Data Analyst Intern', `<h2>Submit your application</h2><form onsubmit="window.sent=1;return false"><label for="fn">Full name</label><input id="fn">
    <div><div>Are you legally authorized to work in the United States?</div><label><input type="radio" name="a" value="Yes" checked> Yes</label><label><input type="radio" name="a" value="No"> No</label></div>
    <div><div>Will you now or in the future require visa sponsorship?</div><label><input type="radio" name="s" value="Yes"> Yes</label><label><input type="radio" name="s" value="No" checked> No</label></div>
    <div><label for="ex">Please explain your work authorization</label><textarea id="ex"></textarea></div><button>Submit application</button></form>`),
  // Gmail: a thread with an older message, and the one on screen; and a list with no message open
  'https://mail.google.com/mail/u/0/1': page('Inbox', `<h2 class="hP">Application Update: Data Analyst Intern</h2>
    <div class="adn"><span class="gD" email="me@example.com" name="Me">Me</span><span class="g3" title="Dec 1, 2026, 9:00 AM">Dec 1</span><div class="a3s">Hello, I applied last week.</div></div>
    <div class="adn"><span class="gD" email="no-reply@globex.com" name="Globex Careers">Globex Careers</span><span class="g3" title="2026年12月10日 下午10:15">12月10日</span>
      <div class="a3s"><p>Hi, thank you for applying for the Data Analyst Intern position at Globex.</p><p>Unfortunately, we have decided to move forward with other candidates.</p></div></div>`),
  'https://mail.google.com/mail/u/0/2': page('Inbox', '<h2 class="hP">An update on Research Intern</h2><div class="adn"><span class="gD" email="jobs@globex.com" name="Globex">Globex</span><div class="a3s">Thank you for applying for the Hardware Research Intern position. Please complete this HackerRank test within 5 days.</div></div>'),
  // from the employer itself, about the one role that fits: clear enough to apply
  'https://mail.google.com/mail/u/0/4': page('Inbox', '<h2 class="hP">Next steps: Data Analyst Intern</h2><div class="adn"><span class="gD" email="recruiting@globex.com" name="Globex Careers">Globex Careers</span><div class="a3s">Thank you for applying for the Data Analyst Intern position at Globex. Please complete this online assessment within 7 days.</div></div>'),
  // the same words, but forwarded from a personal address: never applied without asking
  'https://mail.google.com/mail/u/0/5': page('Inbox', '<h2 class="hP">Fwd: Data Analyst Intern</h2><div class="adn"><span class="gD" email="a.friend@gmail.com" name="Globex Careers">A friend</span><div class="a3s">Your application for the Data Analyst Intern position at Globex: we would like to schedule an interview with you.</div></div>'),
  'https://mail.google.com/mail/u/0/6': page('Inbox', '<h2 class="hP">Dinner on Friday</h2><div class="adn"><span class="gD" email="a.friend@gmail.com" name="A friend">A friend</span><div class="a3s">Shall we meet at seven?</div></div>'),
  // the posting Joshua found on Dec 25: abroad, a visa field of its own, another language
  'https://www.workatastartup.com/jobs/123533': page("Forward Deployed Engineer Intern at Netter | Y Combinator's Work at a Startup", `<main><span>Netter · P26</span><h1>Forward Deployed Engineer Intern</h1><div><div>Location</div><div>Paris, Île-de-France, FR</div></div><div><div>Salary</div><div>€3K EUR / monthly</div></div><div><div>Visa</div><div>US citizenship/visa not required</div></div><section class="description"><p>Fluent spoken French is required for this role.</p><p>Final-year internships only.</p>${JD}</section></main>`),
  // a list of openings, not one posting
  'https://boards.greenhouse.io/acmerobotics': page('Jobs at Acme Robotics', `<h1>Software and Data Internships at Acme Robotics</h1><div class="company-name">Acme Robotics</div>${JD}`),
  'https://jobs.lever.co/umbra/0a1b2c3d-1111-2222-3333-444455556666': page('Umbra - Data Science Intern, Summer 2027', `<div class="posting-headline"><h2>Data Science Intern, Summer 2027</h2></div><div class="posting-categories"><span class="location">Seattle, WA</span></div><div data-qa="job-description">${JD}<p>International students on CPT are welcome.</p><p>Apply by March 1, 2027.</p></div>`),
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
  // Workday again: the job is already tracked under another spelling of its address, and the page data prints a ledger number before the name
  'https://umbrel.wd1.myworkdayjobs.com/en-US/External/job/Santa-Clara%2CCA/AI-Intern_R2635961/apply/applyManually': page('Umbrel careers',
    `<h2>My Information</h2><button id="sub" type="button">Submit</button><script>document.getElementById('sub').onclick = () => setTimeout(() => { document.body.innerHTML = '<div role="dialog">Application Submitted</div>'; }, 300);</script>`,
    `<script type="application/ld+json">{"@type":"JobPosting","title":"Summer 2027 AI Engineering Intern- Master's/PhD (Santa Clara, CA)","hiringOrganization":{"name":"0001 Umbrel Materials, Inc"}}</script>`),
  // SuccessFactors: the form is on another site than the posting, and neither step names the job
  'https://career4.successfactors.com/career': page('Career Opportunities', `<h1>Career Opportunities</h1><a id="send" href="#" role="button">Submit</a>
    <script>document.getElementById('send').onclick = (e) => { e.preventDefault(); setTimeout(() => { document.querySelector('h1').textContent = 'Thank you for your application'; }, 300); };</script>`),
  'https://career4.successfactors.com/portalcareer': page('Career Opportunities: Intern, Data Science &amp; Analytics - Summer 2027 (8046)', `<div>Job application</div><button id="ap" type="button">Apply</button>
    <script>document.getElementById('ap').onclick = () => setTimeout(() => { document.title = 'Career Opportunities: Successfully Applied to Intern, Data Science & Analytics - Summer 2027 (8046)'; document.body.append('Back to search'); }, 300);</script>`),
  // SmartRecruiters: the button and the confirmation live inside web components
  'https://jobs.smartrecruiters.com/Vandelay/744000012345678-data-intern': page('Data Platform Intern', `<h1>Data Platform Intern</h1>${JD}<x-form></x-form>
    <script>customElements.define('x-form', class extends HTMLElement { connectedCallback() { const r = this.attachShadow({ mode: 'open' }); r.innerHTML = '<button id="go">Submit</button>';
      r.querySelector('button').onclick = () => setTimeout(() => { r.innerHTML = '<h2>Your application has been successfully submitted</h2>'; }, 300); } });</script>`, '<meta property="og:site_name" content="Vandelay">'),
  // a form that quotes a confirmation in its own text and then refuses the submission
  'https://jobs.lever.co/hooli/88': page('Hooli - QA Intern', `<div class="posting-headline"><h2>QA Intern</h2></div><main>After you finish we will show: Thank you for applying.</main><button id="no">Submit application</button><p id="err"></p><script>document.getElementById('no').onclick = () => { document.getElementById('err').textContent = 'Please attach a resume.'; };</script>`),
};

(async () => {
  /* the extension, with the application sites granted (see the note at the top) */
  const src = path.join(__dirname, '..', '..', 'extension'), ext = fs.mkdtempSync(path.join(os.tmpdir(), 'iat-ext-'));
  fs.cpSync(src, ext, { recursive: true });
  const man = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  man.host_permissions = [...man.host_permissions, ...SITES, MAIL, 'https://*.avature.net/*' /* pressing the button grants that tab (activeTab) */];
  fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(man, null, 2));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'iat-prof-'));
  const ctx = await chromium.launchPersistentContext(profile, { channel: 'chromium', headless: true, deviceScaleFactor: process.env.SHOTS ? 2 : 1,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  const errors = [];
  /* WCAG 2.2 AA on every state, light and dark; pictures too when SHOTS names a folder. */
  const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'), a11y = [];
  const shot = async (p, n) => {
    if (!/^card/.test(n)) for (const c of ['light', 'dark']) {
      await p.emulateMedia({ colorScheme: c }); await p.evaluate(axe);
      for (const v of await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}: ${x.nodes.map((y) => y.target.join(' ')).slice(0, 3)}`))) a11y.push(`${n} ${c} ${v}`);
      const cut = await p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 7 && !/^(INPUT|SELECT|TEXTAREA|BLOCKQUOTE|OPTION|svg)$/.test(e.tagName) && getComputedStyle(e).display !== 'inline').map((e) => e.tagName + '#' + e.id)); if (cut.length) a11y.push(`${n} text cut: ${cut}`);
    }
    await p.emulateMedia({ colorScheme: 'light' }); if (!process.env.SHOTS) return; for (const c of ['light', 'dark']) { await p.emulateMedia({ colorScheme: c }); await p.setViewportSize(/^card/.test(n) ? { width: 760, height: 420 } : { width: 360, height: 640 }); await p.waitForTimeout(150); await p.screenshot({ path: `${process.env.SHOTS}/${n}-${c}.png` }); } await p.emulateMedia({ colorScheme: 'light' }); };
  try {
    await ctx.route(/^https:\/\/(boards\.greenhouse\.io|jobs\.lever\.co|www\.linkedin\.com|www\.workatastartup\.com|initech\.wd5\.myworkdayjobs\.com|umbrel\.wd1\.myworkdayjobs\.com|career4\.successfactors\.com|jobs\.smartrecruiters\.com|initrode\.avature\.net|mail\.google\.com)\//, (r) => {
      const u = r.request().url().split('?')[0].split('#')[0];
      return PAGES[u] ? r.fulfill({ status: 200, contentType: 'text/html', body: PAGES[u] }) : r.fulfill({ status: 404, body: 'not in fixture: ' + u });
    });
    let sw = ctx.serviceWorkers()[0]; if (!sw) sw = await ctx.waitForEvent('serviceworker');

    for (let i = 0; i < 50 && !(await sw.evaluate(() => typeof syncSites === 'function')); i++) await sleep(100); // the worker is a module

    /* 0. off by default: nothing registered until a switch is on */
    const pref = (o) => sw.evaluate((v) => new Promise((r) => chrome.storage.sync.set(v, r)), o), scripts = () => sw.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).map((x) => x.id).sort());
    assert.deepEqual(await sw.evaluate(() => syncSites().then((v) => ({ jobs: v.jobs, mail: v.mail }))), { jobs: false, mail: false }, 'off until turned on'); assert.deepEqual(await scripts(), []);
    await pref({ base, detectSubmit: true, analyze: false });
    assert.deepEqual(await sw.evaluate(() => syncSites().then((v) => ({ jobs: v.jobs, mail: v.mail }))), { jobs: true, mail: false }, 'the 1.x switch carries over');
    assert.deepEqual(await scripts(), ['iat-submitted', 'iat-watch-jobs']);
    step('nothing runs on any site until a switch is on; the old switch carries over');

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
    await ask.reload(); await ask.locator('#conn.on').waitFor({ timeout: 6000, state: 'attached' }); assert.ok(await ask.locator('#askOk').isHidden());
    assert.deepEqual(await reach(), [403, 403, 403], 'allowed to add jobs, still not to read everything'); await ask.close();
    step('a new extension waits for one Allow in the tracker, and can never read your data');
    const toastOf = async (p) => { const el = p.locator('#iat-toast .c'); await el.waitFor({ timeout: 6000 }); return el.innerText(); };

    /* 1. Greenhouse: submit -> confirmation page. The saved job (named differently) moves to Applied. */
    const g = await ctx.newPage(); g.on('pageerror', (e) => errors.push('greenhouse: ' + e.message));
    await g.goto('https://boards.greenhouse.io/acmerobotics/jobs/4001');
    await sleep(800);
    assert.equal((await queue()).length, 0, 'reading a posting that says "Thank you for your interest" records nothing');
    await g.click('#go');
    await g.waitForURL(/confirmation/);
    const gt = await toastOf(g);
    assert.match(gt, /Marked as Applied in your tracker/); assert.match(gt, /Acme Robotics, Inc\./);
    await g.waitForFunction(() => window.threw === 2); await sleep(300);
    const nb = await g.evaluate(() => { const h = document.querySelectorAll('#iat-toast'), r = h[0] && h[0].shadowRoot.querySelector('.c').getBoundingClientRect(); return { n: h.length, w: r && r.width, h: r && r.height, right: r && innerWidth - r.right, top: r && r.top }; });
    assert.equal(nb.n, 1, 'put back when the page throws it out'); assert.ok(nb.w <= 400 && nb.h <= 60 && nb.top <= 20, 'small, in the corner: ' + JSON.stringify(nb));
    assert.equal(await sw.evaluate(async (u) => { const x = (await chrome.tabs.query({})).find((y) => (y.url || '').includes(u)); return chrome.action.getBadgeText({ tabId: x.id }); }, '/confirmation'), '✓', 'and the icon keeps the mark');
    /* the page is read as a possible posting too, sometimes after the note: that finds none and must leave the mark alone */
    const late = await sw.evaluate(async (u) => { const t = (await chrome.tabs.query({})).find((y) => (y.url || '').includes(u)); await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => chrome.runtime.sendMessage({ type: 'iat-page' }) }); await new Promise((r) => setTimeout(r, 500)); return chrome.action.getBadgeText({ tabId: t.id }); }, '/confirmation');
    assert.equal(late, '✓', 'a late look at the same page does not wipe it');
    await shot(g, 'card-applied');
    await ingest();
    assert.equal(await statusOf('Acme Robotics, Inc.'), 'applied');
    await g.mouse.move(5, 400); await g.locator('#iat-toast').waitFor({ state: 'detached', timeout: 12000 }); await sleep(600); assert.equal(await g.locator('#iat-toast').count(), 0, 'leaves by itself and stays away');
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
    assert.equal((await queue()).length, 0);
    assert.equal(await statusOf('Globex'), 'saved');
    step('Lever: pressing Apply without a confirmation records nothing');

    /* 3. LinkedIn Easy Apply (no page load), a job not in the tracker -> added as Applied */
    const li = await ctx.newPage();
    await li.goto('https://www.linkedin.com/jobs/view/4123456789/'); await sleep(500);
    await li.click('#easy');
    await li.locator('#iat-toast', { hasText: 'Added to your tracker as Applied' }).waitFor({ timeout: 6000 });
    await ingest();
    const z = await t.evaluate(() => { const a = window.IAT.S.apps.find((x) => x.company === 'Zeta Labs'); return a && { status: a.status, role: a.role, url: a.url }; });
    assert.deepEqual(z, { status: 'applied', role: 'Machine Learning Intern', url: 'https://www.linkedin.com/jobs/view/4123456789/' });
    step('LinkedIn Easy Apply: a job not yet tracked is added as Applied with its title, company and link');

    /* 4. Workday: posting -> "My Information" form step -> submit -> confirmation; the title is the posting's */
    const w = await ctx.newPage();
    await w.goto('https://initech.wd5.myworkdayjobs.com/en-US/careers/job/Austin/BI-Engineer-Intern_R123'); await sleep(500);
    await w.click('#toForm'); await w.waitForURL(/myInformation/); await sleep(500);
    await w.click('#sub'); await w.waitForURL(/done/);
    await w.locator('#iat-toast', { hasText: 'Added to your tracker as Applied' }).waitFor({ timeout: 6000 });
    await ingest();
    const i = await t.evaluate(() => { const a = window.IAT.S.apps.find((x) => /initech/i.test(x.company)); return a && { status: a.status, role: a.role }; });
    assert.deepEqual(i, { status: 'applied', role: 'Business Intelligence Engineer Intern' });
    step('Workday: a form step ("My Information") never replaces the job title');

    /* 4a. The same job under another address, wording and ledger number: the saved one moves, no second record, one application counted */
    await t.evaluate(async () => {
      for (const x of [{ company: 'Umbrel Materials', role: 'AI Engineering Intern', location: 'Santa Clara, CA', url: 'https://umbrel.wd1.myworkdayjobs.com/External/job/Santa-ClaraCA/AI-Intern_R2635961' },
        { company: 'Sefora', role: 'Applied AI Intern', url: 'https://jobs.sefora.example/USA/job/Applied-AI-Intern/1371172855/' }]) S.apps.push(blankApp({ ...x, status: 'saved', history: [{ s: 'saved', d: iso(TODAY) }] }));
      save(); await Store.settled();
    });
    const before = await t.evaluate(() => [S.apps.length, appliedOn(iso(TODAY))]);
    const um1 = await ctx.newPage(); await um1.goto('https://umbrel.wd1.myworkdayjobs.com/en-US/External/job/Santa-Clara%2CCA/AI-Intern_R2635961/apply/applyManually'); await sleep(500); await um1.click('#sub');
    await um1.locator('#iat-toast', { hasText: 'Marked as Applied in your tracker' }).waitFor({ timeout: 6000 }); await ingest();
    assert.equal(await statusOf('Umbrel Materials'), 'applied'); assert.deepEqual(await t.evaluate(() => [S.apps.length, appliedOn(iso(TODAY))]), [before[0], before[1] + 1]);
    step('Workday: another address and "0001 …, Inc" are the same job, so the saved one moves and nothing is added twice');

    /* 4a2. An older double: counted once, and merged from the Data check with Undo */
    await t.evaluate(async () => { S.apps.push(blankApp({ id: 'twin', company: '0001 Umbrel Materials, Inc', role: 'AI Engineering Intern (Santa Clara, CA)', url: 'https://umbrel.wd1.myworkdayjobs.com/en-US/External/job/Santa-Clara%2CCA/AI-Intern_R2635961/apply', status: 'withdrawn', applied: iso(TODAY), history: [{ s: 'applied', d: iso(TODAY) }, { s: 'withdrawn', d: iso(TODAY) }] })); save(); await Store.settled(); });
    assert.equal(await t.evaluate(() => appliedOn(iso(TODAY))), before[1] + 1, 'two records of one job are one application');
    assert.equal(await t.evaluate(() => dataChecks().filter((x) => /tracked twice/.test(x.text)).length), 1);
    await t.evaluate(() => { const d = document.createElement('div'); d.id = 'mt'; d.innerHTML = dataChecks().find((x) => /data-merge/.test(x.fix)).fix; document.body.append(d); });
    await t.evaluate(() => { document.querySelector('#mt button').click(); document.querySelector('#mt').remove(); });
    assert.deepEqual(await t.evaluate(() => [S.apps.some((a) => a.id === 'twin'), S.apps.filter((a) => /Umbrel/.test(a.company)).length]), [false, 1]);
    await t.evaluate(() => undo()); assert.ok(await t.evaluate(() => S.apps.some((a) => a.id === 'twin'))); await t.evaluate(() => redo()); await t.evaluate(() => Store.settled());
    step('two records of one job count once, and "Keep one" merges them, with Undo');

    /* 4a3. The form is on another site and names no job: it asks about the posting opened from the tracker, and records only on yes */
    await t.evaluate(() => { const a = document.createElement('a'); a.id = 'op'; a.target = '_blank'; a.href = S.apps.find((x) => x.company === 'Sefora').url; a.textContent = 'x'; document.body.append(a); a.addEventListener('click', (e) => e.preventDefault()); a.click(); a.remove(); });
    await sleep(400);
    const sf = await ctx.newPage(); await sf.goto('https://career4.successfactors.com/career?company=x'); await sleep(500); await sf.click('#send');
    await sf.locator('#iat-toast', { hasText: 'Was it this job?' }).waitFor({ timeout: 8000 }); assert.match(await toastOf(sf), /Sefora · Applied AI Intern/); await shot(sf, 'card-confirm');
    await ingest(); assert.equal(await statusOf('Sefora'), 'saved', 'asked, not recorded');
    await sf.locator('#iat-toast button', { hasText: 'Yes, mark as applied' }).click(); await sf.locator('#iat-toast', { hasText: 'Marked as Applied in your tracker' }).waitFor({ timeout: 6000 }); await ingest();
    assert.equal(await statusOf('Sefora'), 'applied');
    step('SuccessFactors: a form that names no job asks about the posting you opened, and records it only on yes');

    /* the title names the job but not the employer, and it is the posting just opened: recorded on the saved job, no second record */
    await t.evaluate(async () => { S.apps.push(blankApp({ company: 'Kiesi', role: 'Data Science & Analytics Intern', url: 'https://careers.kiesi.example/job/Boston/1379730757/', status: 'saved', history: [{ s: 'saved', d: iso(TODAY) }] })); save(); await Store.settled(); noteOpened('https://careers.kiesi.example/job/Boston/1379730757/'); });
    const n0 = await t.evaluate(() => S.apps.length); await sleep(400);
    const ki = await ctx.newPage(); await ki.goto('https://career4.successfactors.com/portalcareer?_s.crb=x'); await sleep(500); await ki.click('#ap');
    await ki.locator('#iat-toast', { hasText: 'Marked as Applied in your tracker' }).waitFor({ timeout: 8000 }); assert.match(await toastOf(ki), /Kiesi/); await ingest();
    assert.equal(await statusOf('Kiesi'), 'applied'); assert.equal(await t.evaluate(() => S.apps.length), n0);
    step('SuccessFactors: "Successfully Applied to …" in the title is matched to the saved job, without a second record');

    /* 4a4. Buttons and confirmations inside web components; words that were on the page before the press prove nothing */
    const sr = await ctx.newPage(); await sr.goto('https://jobs.smartrecruiters.com/Vandelay/744000012345678-data-intern'); await sleep(500); await sr.locator('x-form button').click();
    await sr.locator('#iat-toast', { hasText: 'Added to your tracker as Applied' }).waitFor({ timeout: 8000 }); await ingest(); assert.equal(await statusOf('Vandelay'), 'applied');
    const ho = await ctx.newPage(); await ho.goto('https://jobs.lever.co/hooli/88'); await sleep(500); await ho.click('#no'); await sleep(3500);
    assert.equal((await queue()).length, 0); assert.equal(await statusOf('Hooli'), null, 'a refused form is not an application');
    step('SmartRecruiters: seen inside web components; a refused form that quotes a confirmation records nothing');

    /* 4b. Update from this email: the open message, a suggestion with its sentence, one press, Undo */
    const extId = new URL(sw.url()).host, mail = async (n) => {
      const m = await ctx.newPage(); await m.goto(`https://mail.google.com/mail/u/0/${n}`);
      const id = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((x) => x.url === u).id, m.url());
      const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push('popup: ' + e.message)); await p.goto(`chrome-extension://${extId}/popup.html?tab=${id}`); return p;
    };
    await t.evaluate(async () => { setStatus(S.apps.find((x) => x.company === 'Globex'), 'applied', '2026-12-01'); save(); await Store.settled(); });
    const m1 = await mail(1); await m1.locator('#mail').waitFor({ timeout: 6000 });
    assert.match(await m1.locator('#mBecause').innerText(), /move forward with other candidates/, 'shows the sentence it went by');
    assert.equal(await m1.locator('#mT').innerText(), 'Globex: Applied to Rejected');
    assert.equal(await m1.locator('#mSave').innerText(), 'Mark as Rejected'); assert.equal(await m1.locator('#mDate').inputValue(), '2026-12-10', 'the date of the message on screen, in a Chinese Gmail too');
    assert.equal((await queue()).length, 0, 'reading an email changes nothing');
    await shot(m1, 'mail');
    await m1.click('#mSave'); await m1.locator('#done').waitFor(); await ingest(); await shot(m1, 'done');
    assert.deepEqual(await t.evaluate(() => S.apps.find((x) => x.company === 'Globex').history.at(-1)), { s: 'rejected', d: '2026-12-10' });
    await m1.click('#undo'); await m1.locator('#doneTitle', { hasText: 'Undone' }).waitFor(); await ingest();
    assert.equal(await statusOf('Globex'), 'applied', 'Undo in the popup takes it back in the tracker');
    step('Update from an email: suggested with its sentence, confirmed in one press, and undone from the popup');
    const m2 = await mail(2); await m2.locator('#mail').waitFor({ timeout: 6000 });
    assert.ok(await m2.locator('#mSave').isDisabled(), 'a different role at the same company is never chosen for you');
    assert.match(await m2.locator('#mWhy').innerText(), /Hardware Research Intern/); assert.ok(await m2.locator('#mDue').inputValue(), 'an assessment gets its due date');
    await shot(m2, 'mail-ask');
    await m2.click('#mNew'); assert.equal(await m2.locator('#role').inputValue(), 'Hardware Research Intern');
    const m3 = await mail(3); await m3.locator('#none').waitFor({ timeout: 6000 });
    assert.match(await m3.locator('#noneT').innerText(), /Open one email/); assert.ok(await m3.locator('#mail').isHidden());
    step('an email about another role asks instead of guessing; an inbox list says to open an email first');

    /* 4c. Email switch on: a clear email is applied when opened, with Undo; an unclear one asks; others are left alone */
    await pref({ mail: true }); assert.deepEqual(await sw.evaluate(() => syncSites().then((v) => ({ jobs: v.jobs, mail: v.mail }))), { jobs: true, mail: true });
    const open = async (u) => { const p = await ctx.newPage(); await p.goto(u); return p; }, gm = (n) => open(`https://mail.google.com/mail/u/0/${n}`);
    const a4 = await gm(4); await a4.locator('#iat-toast', { hasText: 'Marked as Assessment' }).waitFor({ timeout: 8000 });
    await shot(a4, 'card-mail'); await ingest(); assert.equal(await statusOf('Globex'), 'oa'); assert.ok(await t.evaluate(() => S.apps.find((x) => x.company === 'Globex').nextDate), 'the due date becomes the next step');
    await a4.locator('#iat-toast button', { hasText: 'Undo' }).click(); await a4.locator('#iat-toast', { hasText: 'Undone' }).waitFor({ timeout: 6000 }); await ingest();
    assert.equal(await statusOf('Globex'), 'applied'); assert.equal(await t.evaluate(() => S.apps.find((x) => x.company === 'Globex').nextDate), '');
    await a4.reload(); await sleep(2500); assert.equal((await queue()).length, 0, 'an email you undid is not applied again'); assert.equal(await a4.locator('#iat-toast').count(), 0);
    const a5 = await gm(5); await a5.locator('#iat-toast', { hasText: 'which application?' }).waitFor({ timeout: 8000 }); assert.equal((await queue()).length, 0, 'a personal address is never enough');
    const heard = []; await sw.evaluate(() => { globalThis.__sent = []; const f = fetch; globalThis.fetch = (u, o) => { __sent.push(String(u)); return f(u, o); }; });
    const a6 = await gm(6); await sleep(2500); heard.push(...await sw.evaluate(() => __sent.filter((u) => /clip\/email/.test(u)))); assert.deepEqual(heard, [], 'an email about something else goes nowhere'); assert.equal(await a6.locator('#iat-toast').count(), 0);
    step('Email switch: a clear email is applied with Undo, a forwarded one asks, and private mail is not sent anywhere');

    const popOn = async (p) => { const id = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((x) => x.url === u).id, p.url()); const q = await ctx.newPage(); q.on('pageerror', (e) => errors.push('popup: ' + e.message)); await q.goto(`chrome-extension://${extId}/popup.html?tab=${id}`); await q.waitForFunction(() => document.body.dataset.ready); return q; };

    /* 4d. Job postings switch on: one posting gets a card, a list of openings does not */
    const li0 = await open('https://boards.greenhouse.io/acmerobotics'); await sleep(3000); assert.equal(await li0.locator('#iat-toast').count(), 0, 'a list of openings is not a posting');
    const um = 'https://jobs.lever.co/umbra/0a1b2c3d-1111-2222-3333-444455556666';
    const u1 = await open(um); await u1.locator('#iat-toast', { hasText: 'Data Science Intern' }).waitFor({ timeout: 8000 }); const ct = await toastOf(u1);
    assert.match(ct, /Umbra · Seattle, WA/); assert.match(ct, /CPT\/OPT mentioned/); assert.match(ct, /Mar 1/); await shot(u1, 'card-job');
    { const q = await popOn(u1); assert.equal(await q.locator('#facts dd').first().innerText(), 'CPT/OPT mentioned'); assert.match(await q.locator('#facts').innerText(), /Summer 2027[\s\S]*Mar 1/); await shot(q, 'popup-new'); await q.close(); }
    await u1.evaluate(() => document.querySelector('#iat-toast').shadowRoot && document.querySelector('#iat-toast').shadowRoot.querySelector('button.p').click()); await sleep(700);
    assert.equal((await queue()).length, 0, 'a page cannot press Add for you');
    await u1.locator('#iat-toast button', { hasText: 'Add to tracker' }).click(); await u1.locator('#iat-toast', { hasText: 'Added to your tracker' }).waitFor({ timeout: 6000 }); await ingest();
    assert.deepEqual(await t.evaluate(() => { const a = S.apps.find((x) => x.company === 'Umbra'); return [a.status, a.role, a.deadline]; }), ['saved', 'Data Science Intern, Summer 2027', '2027-03-01']);
    await u1.reload(); await sleep(2500); assert.equal(await u1.locator('#iat-toast').count(), 0, 'a tracked job shows no card');
    const badgeOf = async (p) => sw.evaluate(async (u) => { const x = (await chrome.tabs.query({})).find((y) => y.url === u); return chrome.action.getBadgeText({ tabId: x.id }); }, p.url());
    assert.equal(await badgeOf(u1), '✓');
    step('Job postings switch: a card with the deciding facts, one press to add, ✓ on the icon afterwards');

    /* 4e. The popup on a posting: new, then tracked */
    const gl = await open('https://jobs.lever.co/globex/77'); await t.evaluate(() => { S.apps.find((x) => x.company === 'Globex').role = 'Old name'; save(); return Store.settled(); });
    const p1 = await popOn(gl); assert.equal(await p1.locator('#sRole').innerText(), 'Data Analyst Intern'); assert.equal(await p1.locator('#save').innerText(), 'Add to tracker'); assert.ok(await p1.locator('#company').isHidden(), 'the form stays closed when nothing is missing'); await shot(p1, 'popup-job');
    await p1.click('#edit summary'); await shot(p1, 'popup-edit'); await p1.click('#save'); await p1.locator('#done').waitFor(); await ingest();
    { /* a row of New listings whose site cannot be read: one press on its page, and the match comes back to the row */
      const dl = path.join(process.env.IAT_DATA, 'listings.json'), had = fs.existsSync(dl) ? JSON.parse(fs.readFileSync(dl)) : { listings: [] };
      had.listings = [...(had.listings || []), { id: 'sx-br', sid: 'br', source: 'simplify', company: 'Initrode', role: 'Software Developer Intern', url: 'https://initrode.avature.net/careers/JobDetail/531804', locations: ['Austin, TX'], location: 'Austin, TX', textRead: false, textTries: 3 }]; fs.writeFileSync(dl, JSON.stringify(had));
      const n0 = (await queue()).length, br = await open('https://initrode.avature.net/externaljobs/JobDetail/Austin/531804'), pb = await popOn(br);
      assert.match(await pb.locator('#dup').innerText(), /In New listings\. Its site shows/); assert.ok(await pb.locator('#readIt').isVisible()); assert.equal(await pb.locator('.btn.primary:visible').count(), 1, 'one main button'); await shot(pb, 'popup-listing');
      await pb.click('#readIt'); await pb.locator('#done').waitFor(); assert.match(await pb.locator('#doneSub').innerText(), /Initrode/); assert.equal((await queue()).length, n0, 'nothing is added to the applications');
      const k = await (await fetch(base + '/api/studio/index')).json(); assert.ok(k['https://initrode.avature.net/careers/jobdetail/531804'].read.skillsFound.includes('Python'), 'the listing has its text'); await pb.close();
      step('A posting only a browser can show: one press sends it to its row in New listings');
    }
    const p2 = await popOn(u1); assert.match(await p2.locator('#dup').innerText(), /In your tracker: To apply/); assert.equal(await p2.locator('#save').innerText(), 'Open in tracker'); await shot(p2, 'popup-tracked');
    await p2.click('#applied'); await p2.locator('#done').waitFor(); await ingest(); assert.equal(await statusOf('Umbra'), 'applied');
    const p3 = await popOn(li0); assert.ok(await p3.locator('#none').isVisible()); await shot(p3, 'popup-none');
    await p3.click('#toSet'); await shot(p3, 'popup-settings');
    const ne = await open('https://www.workatastartup.com/jobs/123533'); await ne.locator('#iat-toast', { hasText: 'Forward Deployed' }).waitFor({ timeout: 8000 }); await shot(ne, 'card-abroad');
    const p4 = await popOn(ne), facts = await p4.locator('#facts').innerText(); await shot(p4, 'popup-abroad');
    assert.match(facts, /France permit needed/); assert.match(facts, /Fluent French required/); assert.match(facts, /Final-year students/); assert.match(facts, /€3K \/ month/); assert.ok(!/Visa history/.test(facts), 'U.S. records say nothing about a job in France');
    await p4.click('#edit summary'); assert.ok(await p4.locator('#jobId').isHidden(), 'empty fields wait'); await shot(p4, 'popup-abroad-edit'); await p4.click('#moreF'); assert.ok(await p4.locator('#jobId').isVisible());
    /* the job added in the popup takes the card off the page */
    await p4.click('#save'); await p4.locator('#done').waitFor(); await ne.locator('#iat-toast').waitFor({ state: 'detached', timeout: 4000 }); assert.equal(await badgeOf(ne), '✓'); await ingest();
    /* moving to another posting on a single-page site takes the old card along */
    const sp = await open(um.replace(/6$/, '7')); await sleep(1200);
    await sp.evaluate(() => { const h = document.createElement('div'); h.id = 'iat-toast'; h.dataset.about = '1'; document.documentElement.append(h); history.pushState({}, '', '/umbra/0a1b2c3d-1111-2222-3333-444455556668'); document.body.append('x'); });
    await sp.waitForFunction(() => !document.querySelector('#iat-toast[data-about]:empty'), null, { timeout: 5000 });
    /* it fits: nothing wider than the popup, no text cut */
    for (const q of [p2, p3]) assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    step('The popup shows one job and one main button; a tracked job opens or moves to Applied');

    /* 4f. An application form: the answers from the Profile beside its questions, a warning where they differ, and nothing changed */
    const af = await open('https://jobs.lever.co/globex/77/apply'), was = await af.evaluate(() => document.forms[0].outerHTML), p5 = await popOn(af);
    await p5.locator('#wa').waitFor({ timeout: 6000 }); await shot(p5, 'popup-form');
    assert.match(await p5.locator('#waT').innerText(), /^3 work-authorization questions/); assert.match(await p5.locator('#waBad').innerText(), /^One answer on the form/);
    const wl = await p5.locator('#waList li').allInnerTexts(); assert.match(wl[0], /Yes[\s\S]*The form says the same/); assert.match(wl[1], /Yes[\s\S]*The form says “No”/); assert.match(wl[2], /F-1 CPT/, 'your own wording');
    assert.equal(await af.evaluate(() => document.forms[0].outerHTML), was); assert.deepEqual(await af.evaluate(() => [window.sent, document.querySelector('[name=s]:checked').value, document.getElementById('ex').value]), [undefined, 'No', '']);
    assert.ok(await p5.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.ok(await p1.locator('#wa').isHidden(), 'a posting without a form shows none');
    step('An application form: your answers beside its questions, a warning where they differ, and the form left as it was');

    /* 5. tracker not running -> a clear note, nothing lost silently */
    await sw.evaluate(() => new Promise((r) => chrome.storage.sync.set({ base: 'http://127.0.0.1:9' }, r)));
    const g2 = await ctx.newPage();
    await g2.goto('https://boards.greenhouse.io/acmerobotics/jobs/4001'); await sleep(400);
    await g2.evaluate(() => sessionStorage.clear());
    await g2.reload(); await sleep(400); await g2.click('#go'); await g2.waitForURL(/confirmation/);
    assert.match(await toastOf(g2), /tracker is not running/);
    await sw.evaluate((b) => new Promise((r) => chrome.storage.sync.set({ base: b }, r)), base);
    step('with the tracker stopped, the page says so instead of failing silently');

    /* 6. switches off: the scripts are removed */
    await pref({ jobs: false, mail: false }); assert.deepEqual(await sw.evaluate(() => syncSites().then((v) => ({ jobs: v.jobs, mail: v.mail }))), { jobs: false, mail: false }); assert.deepEqual(await scripts(), []);
    step('turning the switches off removes the scripts');

    a11y.forEach((x) => console.log('A11Y ' + x)); assert.deepEqual(a11y, [], 'WCAG 2.2 AA and nothing cut off');
    step('every popup state passes the accessibility scan in light and dark');
    assert.deepEqual(errors, [], 'no page errors');
    console.log('Extension E2E passed');
  } finally {
    await ctx.close();
    fs.rmSync(ext, { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
