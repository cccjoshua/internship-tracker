/* The three messages around an application: after applying, after a conversation, and when nobody answers.
   Start the server as in flow.e2e.js, then: node tests/e2e/messages.e2e.js http://127.0.0.1:8783 [screenshot-dir] */
const engine = require('playwright')[process.env.BROWSER || 'chromium'];
const assert = require('node:assert/strict');
const fs = require('fs');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const base = process.argv[2] || 'http://127.0.0.1:8783', shots = process.argv[3] || '';
const step = (m) => console.log('✓ ' + m);
(async () => {
  const b = await engine.launch(), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, bypassCSP: true, permissions: process.env.BROWSER ? [] : ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage();
  const errors = [], opened = []; p.on('pageerror', (e) => /127\.0\.0\.1:\d+\/api\/\S+ due to access control checks/.test(e.message + ' ' + e.stack) || errors.push(e.message)); // Safari's word for a request a reload cancelled (see flow.e2e.js)
  await ctx.route(/^https:\/\/(mail\.google|www\.linkedin)\.com\//, (r) => { opened.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'text/html', body: 'x' }); });
  const shot = async (n) => { if (shots) { await p.waitForTimeout(350); await p.screenshot({ path: `${shots}/${n}.png` }); } };
  const a11y = async (what) => { await p.waitForTimeout(350); await p.addScriptTag({ content: axe }); assert.deepEqual(await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((x) => x.id + ': ' + x.nodes.map((n) => n.target).join(' '))), [], what); };
  const app = (id) => p.evaluate((i) => JSON.parse(JSON.stringify(S.apps.find((a) => a.id === i))), id), dlg = p.locator('dialog#dlg[open]');
  await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' });
  await p.evaluate(async () => {
    window.__apps = JSON.stringify(S.apps); window.__people = JSON.stringify(S.people || []);
    S.apps = S.apps.filter((a) => a.status !== 'applied');
    const mk = (id, company, role, d) => S.apps.push(blankApp({ id, company, role, track: 'DA', status: 'applied', applied: rel(d), history: [{ s: 'saved', d: rel(d - 1) }, { s: 'applied', d: rel(d) }] }));
    mk('mg1', 'Fictional Phoenix', 'Business Intelligence Intern', -14); mk('mg2', 'Fictional Quiet Co', 'Data Analyst Intern', -20); save(); render(); await Store.settled();
  });

  /* Contacts: the guide says when, and who is next */
  await p.goto(base + '/#contacts'); await p.locator('.msg-guide').waitFor();
  const g = await p.locator('.msg-guide').innerText(); assert.match(g, /14 days after you apply[\s\S]*Fictional Quiet Co|Fictional Phoenix[\s\S]*You talked to someone[\s\S]*No answer to your message[\s\S]*14 days later/);
  await a11y('Contacts'); await shot('1-guide'); step('the guide names the three moments and what is waiting now');

  /* 1. two weeks after applying, from the Dashboard */
  await p.goto(base + '/#dashboard'); const row = p.locator('#attn .todo li', { hasText: 'Fictional Phoenix' }); await row.waitFor();
  assert.match(await row.innerText(), /No reply for 14 days/); await shot('2-dashboard');
  await row.getByRole('button', { name: 'Write' }).click(); await dlg.waitFor();
  assert.match(await p.locator('#mgBody').inputValue(), /^Dear Hiring Team,\n\nMy name is .*, and I am an? .* student at .*\. I applied for the Business Intelligence Intern role at Fictional Phoenix on .*, and I remain very interested\./);
  assert.match(await p.locator('#mgCheck').innerText(), /No name yet/);
  assert.equal(await dlg.locator('.mg-find a').count() >= 1, true, 'a way to find someone when there is nobody yet'); await a11y('nobody yet');
  await dlg.getByRole('button', { name: /Find a recruiter for me · up to \$0\.03/ }).click(); const f = dlg.locator('.mg-f'); await f.waitFor(); assert.match(await f.innerText(), /Robin Sample[\s\S]*on LinkedIn/);
  assert.match(await p.locator('#mgBody').inputValue(), /^Hi Robin, /); assert.equal(await dlg.locator('[data-mgf][aria-pressed="true"]').count(), 1); await a11y('someone found'); await shot('2b-found');
  await p.keyboard.press('Escape'); await row.getByRole('button', { name: 'Write' }).click(); await f.waitFor(); assert.equal(await p.locator('#mgName').inputValue(), 'Robin Sample', 'found once, there the next time');
  await dlg.getByRole('button', { name: 'Email', exact: true }).click();
  await p.fill('#mgName', 'Dana Lee'); await p.fill('#mgAddr', 'dana@phoenix.example'); assert.equal(await dlg.locator('[data-mgf][aria-pressed="true"]').count(), 0); assert.match(await p.locator('#mgBody').inputValue(), /^Dear Dana Lee,/, 'the message follows the fields');
  assert.ok(await p.locator('#mgCheck').isHidden(), 'nothing left to fix'); assert.match(await p.locator('#mgHint').innerText(), /^✓ \d+ words/);
  assert.equal(await p.locator('#mgFrom').innerText(), 'From alex.rivera@example.edu'); await dlg.getByRole('button', { name: 'Alum', exact: true }).click(); assert.match(await p.locator('#mgBody').inputValue(), /15 to 20 minutes/); await dlg.getByRole('button', { name: 'Recruiter', exact: true }).click(); assert.match(await p.locator('#mgBody').inputValue(), /whether the team is still reviewing applications/, 'who reads it decides the question');
  await p.fill('#mgAddr', 'dana@phoenix.example'); await p.locator('#mgSub').focus();
  await a11y('the sheet'); await shot('3-applied');
  await p.fill('#mgBody', (await p.locator('#mgBody').inputValue()).replace('Sincerely,', 'Many thanks,').replace('My name ', 'I hope this email finds you well! My name ')); await p.fill('#mgName', 'Dana K. Lee');
  assert.match(await p.locator('#mgBody').inputValue(), /Many thanks/, 'your own wording is never overwritten');
  assert.match(await p.locator('#mgCheck').innerText(), /could be in any email/); await a11y('the check'); await shot('3b-check'); assert.ok(await dlg.getByRole('button', { name: /Open in Gmail/ }).isEnabled(), 'advice, never a lock');
  const pop = ctx.waitForEvent('page'); await dlg.getByRole('button', { name: /Open in Gmail/ }).click(); await (await pop).close();
  const u = new URL(opened.at(-1)); assert.equal(u.searchParams.get('to'), 'dana@phoenix.example'); assert.equal(u.searchParams.get('authuser'), 'alex.rivera@example.edu', 'from the address on the Profile'); assert.match(u.searchParams.get('body'), /Many thanks/);
  assert.equal((await app('mg1')).msgs.length, 0, 'opening a draft records nothing'); await dlg.getByText('Did you send it?').waitFor(); await shot('4-sent');
  await dlg.getByRole('button', { name: 'Yes, I sent it' }).click(); await dlg.waitFor({ state: 'detached' }).catch(() => {});
  let a = await app('mg1'); assert.equal(a.contacts[0].email, 'dana@phoenix.example'); assert.equal(a.contacts[0].name, 'Dana K. Lee'); assert.equal(a.contacts[0].title, 'Recruiter'); assert.equal(a.msgs[0].k, 'applied'); assert.equal(a.followLog.length, 0, 'a first message is not a follow-up');
  assert.match(await p.locator('#toast').innerText(), /you wrote to Dana[\s\S]*Dashboard/); assert.equal(await row.count(), 0);
  step('two weeks after applying: one sheet finds a person, drafts, opens Gmail, and records it only when you say you sent it');

  /* 2. after a conversation: the one thing they said is required; tomorrow is a choice */
  await p.goto(base + '/#contacts'); await p.locator('[data-msg="chat:"]').click(); await dlg.waitFor();
  await p.fill('#mgName', 'Priya Shah'); await p.fill('#mgCo', 'Fictional Fair Co'); await p.fill('#mgWhere', 'the fall career fair');
  assert.ok(await dlg.locator('[data-mgo="copy"]').isDisabled(), 'not without one thing they told you'); assert.match(await p.locator('#mgHint').innerText(), /one thing they told you/);
  await p.fill('#mgDetail', 'how your team tests a new ranking'); assert.ok(await dlg.locator('[data-mgo="copy"]').isEnabled()); await a11y('the thank-you'); await shot('5-chat');
  await dlg.getByRole('button', { name: 'Remind me tomorrow' }).click(); await p.waitForTimeout(200);
  const pr = await p.evaluate(() => S.people.find((x) => x.name === 'Priya Shah')); assert.equal(pr.company, 'Fictional Fair Co'); assert.equal(pr.talk.detail, 'how your team tests a new ranking'); assert.ok(pr.followUp);
  await p.evaluate(() => { S.people.find((x) => x.name === 'Priya Shah').followUp = rel(0); save(); }); await p.goto(base + '/#dashboard');
  const th = p.locator('#attn .todo li', { hasText: 'Say thank you' }); await th.waitFor(); await th.getByRole('button', { name: 'Thank Priya' }).click(); await dlg.waitFor();
  assert.match(await p.locator('#mgBody').inputValue(), /^Dear \w+,\n\nThank you for taking the time to speak with me at the fall career fair\. I especially appreciated what you shared about how your team tests a new ranking/, 'what you typed yesterday is still there');
  await p.fill('#mgAddr', 'https://www.linkedin.com/in/priya-demo'); await p.locator('#mgAddr').blur(); await dlg.locator('[data-mgch="note"][aria-pressed="true"]').waitFor(); assert.ok((await p.locator('#mgBody').inputValue()).length <= 200); await shot('6-note');
  const pop2 = ctx.waitForEvent('page'); await dlg.getByRole('button', { name: /Copy and open profile/ }).click(); await (await pop2).close(); assert.match(opened.at(-1), /linkedin\.com\/in\/priya-demo/);
  await dlg.getByRole('button', { name: 'Yes, I sent it' }).click(); await p.waitForTimeout(200);
  assert.ok(await p.evaluate(() => { const c = S.people.find((x) => x.name === 'Priya Shah'); return c.talk.sent && !c.followUp && c.contacted; })); assert.equal(await th.count(), 0);
  step('after a conversation: a thank-you with one real detail, now or tomorrow, as an email or a LinkedIn note');

  /* 3. no answer: a first question for the quiet one; a reply in the same thread where you wrote before */
  await p.evaluate(() => { const a = S.apps.find((x) => x.id === 'mg1'); for (const h of a.history) h.d = rel(-20); a.applied = rel(-20); a.msgs[0].d = rel(-14); a.contacts[0].contacted = rel(-14); save(); render(); });
  const q = p.locator('#attn .todo li', { hasText: 'Fictional Phoenix' }); await q.waitFor(); assert.match(await q.innerText(), /No reply for 14 days/, 'the wait counts from your message');
  await q.getByRole('button', { name: 'Ask Dana' }).click(); await dlg.waitFor();
  assert.match(await p.locator('#mgSub').inputValue(), /^Re: Business Intelligence Intern application/); await p.fill('#mgNews', 'finished a statistics course'); assert.match(await p.locator('#mgBody').inputValue(), /I am following up on my message of .* Since I wrote, I finished a statistics course, and I remain very interested\./); await a11y('the follow-up'); await shot('7-nudge');
  const pop3 = ctx.waitForEvent('page'); await dlg.getByRole('button', { name: /open the thread/ }).click(); const thread = await pop3; await thread.waitForURL(/#search/); assert.match(decodeURIComponent(thread.url()), /authuser=alex\.rivera@example\.edu#search\/in:sent subject:"Business Intelligence Intern application"/); await thread.close();
  await dlg.getByRole('button', { name: 'Yes, I sent it' }).click(); await p.waitForTimeout(200);
  a = await app('mg1'); assert.equal(a.msgs.at(-1).k, 'nudge'); assert.equal(a.followLog.length, 1); assert.equal(await q.count(), 0);
  await p.locator('#attn .todo li', { hasText: 'Fictional Quiet Co' }).getByRole('button', { name: 'Write' }).click(); await dlg.waitFor();
  assert.match(await p.locator('#mgBody').inputValue(), /I am an? .* student at .*\. I applied for the Data Analyst Intern role/, 'a first message says who you are'); await p.keyboard.press('Escape');
  step('no answer: a reply in the same thread, once; and a first question where you never wrote');

  /* the job page says what comes next, and a phone shows it all */
  await p.evaluate(() => { const a = S.apps.find((x) => x.id === 'mg1'); a.msgs = []; a.followLog = []; a.followedUp = ''; a.contacts = []; for (const h of a.history) h.d = rel(0); a.applied = rel(0); save(); render(); });
  await p.goto(base + '/#job/mg1/apply'); await p.locator('.ct-step', { hasText: 'Next: write on ' }).waitFor({ timeout: 8000 }); assert.match(await p.locator('.ct-step').first().innerText(), /To Robin Sample[\s\S]*found on LinkedIn/); await shot('8-job');
  await p.evaluate(() => { const x = S.apps.find((y) => y.id === 'mg1'); x.contacts = [{ id: 'k1', name: 'Dana Lee', title: '', email: 'dana@phoenix.example', link: '', note: '' }]; x.msgs = [{ k: 'applied', d: rel(0), c: 'k1', to: 'Dana', s: 'x' }]; save(); render(); });
  await p.locator('.ct-step', { hasText: 'You wrote to Dana' }).waitFor(); await p.locator('.ct-step', { hasText: 'Your contact at Fictional Phoenix' }).waitFor();
  await p.evaluate(() => { const x = S.apps.find((y) => y.id === 'mg1'); x.contacts = []; x.msgs = []; save(); render(); });
  await p.setViewportSize({ width: 390, height: 844 }); await p.locator('.ct-step [data-msg]').click(); await dlg.waitFor(); await shot('9-phone');
  assert.ok(await p.evaluate(() => { const d = document.querySelector('#dlg'); return d.scrollWidth <= d.clientWidth + 1; })); await p.keyboard.press('Escape');
  await p.goto(base + '/#contacts'); await p.locator('.msg-guide').waitFor(); await shot('10-phone-guide'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  step('the Apply step leads to the message, on a phone too');
  await p.evaluate(async () => { S.apps = S.apps.filter((a) => !/^mg/.test(a.id)).concat(JSON.parse(window.__apps || '[]').filter((a) => a.status === 'applied')); S.people = (S.people || []).filter((x) => x.name !== 'Priya Shah'); save(); await Store.settled(); });
  assert.deepEqual(errors, []); await b.close(); console.log('messages: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
