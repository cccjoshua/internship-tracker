/* Does every page look like the same app? Measures what is really drawn, on every page, pane, job step, dialog and form:
   text sizes and weights, the height and corners of buttons, fields and segments, card padding, and that text cut short has
   its full words in a tooltip. The rules are docs/DESIGN.md; anything else is printed with where it is and fails.
   Run with: npm run test:consistency */
const { chromium, webkit } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8767';
const PAGES = ['dashboard', 'insights', 'inbox', 'table', 'board', 'contacts', 'docs',
  ...['basics', 'prefs', 'auth', 'education', 'experience', 'projects', 'leadership', 'skills', 'rules', 'cover', 'tools'].map((x) => 'profile/' + x),
  ...['search', 'scoring', 'sponsor', 'goals', 'claude', 'extension', 'calendar', 'data', 'health', 'notify', 'appearance', 'about'].map((x) => 'settings/' + x),
  'job/JOB', 'job/JOB/resume', 'job/JOB/letter', 'job/JOB/apply'];
const SIZE = { mac: { text: [12, 13, 14, 16, 20, 24], ctl: 32, sm: 28, xs: 24, seg: 26, r: 8 }, touch: { text: [10, 13, 15, 17, 22, 28, 0], ctl: 44, sm: 36, xs: 36, seg: 36, r: 10, dot: 40 } };

const measure = ([root, R]) => {
  const bad = [], seen = { text: 0, button: 0, field: 0, segment: 0, card: 0 };
  const shown = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && c.opacity !== '0'; };
  const name = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''} "${(e.innerText || e.value || '').trim().slice(0, 30).replace(/\n/g, ' ')}"`;
  const say = (e, what) => bad.push(`${what}: ${name(e)}`), near = (a, b) => Math.abs(a - b) <= 1;
  for (const e of document.querySelector(root).querySelectorAll('*')) {
    if (!shown(e) || e.closest('.paper,.rs-paper,svg,#stubBanner,.vh,.sr,.skip')) continue; // a resume on screen has its own type
    const c = getComputedStyle(e), h = e.getBoundingClientRect().height, px = parseFloat(c.fontSize);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      seen.text++;
      if (!R.text.includes(px)) say(e, `text ${px} px`);
      if (!['400', '500', '600'].includes(c.fontWeight)) say(e, `weight ${c.fontWeight}`);
      if (e.scrollWidth > e.clientWidth + 1 && c.textOverflow === 'ellipsis' && !e.closest('[title]') && !e.matches('select,input')) say(e, 'cut short without a tooltip');
    }
    if (e.matches('.btn') && !e.matches('#addBtn')) {
      seen.button++;
      const want = e.matches('.sm.icon') && R.dot ? R.dot : e.matches('.xs') ? R.xs : e.matches('.sm') ? R.sm : R.ctl, filled = !e.matches('.ghost,.plain,.linkbtn') && c.backgroundColor !== 'rgba(0, 0, 0, 0)';
      if (!near(h, want)) say(e, `button ${Math.round(h)} px high, not ${want}`);
      if (filled && !e.matches('.icon,.tint,.on') && c.fontWeight !== '500') say(e, `filled button in weight ${c.fontWeight}`);
    } else if (e.matches('select:not(.stsel),input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not(.wa-title)')) {
      seen.field++;
      if (!near(h, R.ctl)) say(e, `field ${Math.round(h)} px high, not ${R.ctl}`);
      if (![R.r, 999].includes(parseFloat(c.borderTopLeftRadius))) say(e, `field corner ${c.borderTopLeftRadius}`);
    } else if (e.matches('.stagef>button,.segctl>a,.segctl>button,.ins-seg>button')) {
      seen.segment++;
      const on = e.getAttribute('aria-pressed') === 'true' || e.hasAttribute('aria-current');
      if (!near(h, R.seg)) say(e, `segment ${Math.round(h)} px high, not ${R.seg}`);
      if (c.fontWeight !== (on ? '500' : '400')) say(e, `segment in weight ${c.fontWeight}`);
    } else if (e.matches('main .sbody>.panel')) { seen.card++; if (c.paddingLeft !== '16px') say(e, `card padding ${c.paddingLeft}`); }
  }
  return { bad, seen };
};

(async () => {
  const b = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch(); const all = new Map(), total = {}; let screens = 0;
  for (const [kind, opt] of [['mac', { viewport: { width: 1280, height: 860 } }], ['touch', { viewport: { width: 390, height: 844 }, hasTouch: true }]]) {
    const p = await (await b.newContext(opt)).newPage();
    await p.goto(base + '/#dashboard', { waitUntil: 'networkidle' }); await p.keyboard.press('Escape');
    const job = await p.evaluate(() => S.apps.find((a) => a.status === 'saved').id);
    const look = async (where, root = 'body') => { const r = await p.evaluate(measure, [root, SIZE[kind]]); screens++; for (const [k, n] of Object.entries(r.seen)) total[k] = (total[k] || 0) + n; for (const x of r.bad) { const k = `${kind} · ${x}`; if (!all.has(k)) all.set(k, []); all.get(k).push(where); } };
    for (const h of PAGES) { await p.goto(`${base}/#${h.replace('JOB', job)}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(150); await look(h); }
    await p.goto(base + '/#settings/data', { waitUntil: 'networkidle' }); await p.click('[data-action="clear-all"]'); await look('Clear all', 'dialog[open]'); await p.keyboard.press('Escape');
    await p.goto(base + '/#table', { waitUntil: 'networkidle' }); await p.locator('td.co button').first().click(); await p.waitForTimeout(300); await look('preview', '#peek'); await p.keyboard.press('Escape');
    await p.evaluate(() => openDrawer(null)); await p.waitForTimeout(300); await look('application form', '#drawer');
    await p.close();
  }
  await b.close();
  for (const [k, where] of all) console.log(`FAIL ${k}  < ${[...new Set(where)].slice(0, 4).join(', ')}${new Set(where).size > 4 ? ` +${new Set(where).size - 4}` : ''}`);
  console.log(`${screens} screens measured: ${Object.entries(total).map(([k, n]) => `${n} ${k}s`).join(', ')}; ${all.size} out of line`);
  process.exit(all.size ? 1 : 0);
})();
