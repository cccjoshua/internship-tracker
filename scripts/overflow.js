/* Nothing is cut, and nothing sticks out: every page, menu and dialog at five window widths, on data with long names.
     node scripts/overflow.js [baseURL]    exit 1 when text is clipped, leaves its card, or the page scrolls sideways.
   A line that ends in "…" is allowed only when the whole text is one hover away (title) or opens on click. */
const engine = require('playwright')[process.env.BROWSER || 'chromium']; // BROWSER=webkit runs it in Safari's engine
const BASE = process.argv[2] || 'http://127.0.0.1:8767';
const VIEWS = ['dashboard', 'insights', 'inbox', 'board', 'table', 'contacts', 'profile', 'docs', ...['search', 'goals', 'calendar', 'notify', 'extension', 'appearance', 'claude', 'scoring', 'sponsor', 'data', 'health', 'about'].map((x) => 'settings/' + x),
  ...(process.env.JOBS ? process.env.JOBS.split(',').flatMap((x) => ['analyze', 'resume', 'letter', 'apply'].map((y) => `job/${x}/${y}`)) : ['job/sx-demo1/analyze', 'job/sx-demo1/resume', 'job/sx-demo1/letter', 'job/sx-demo1/apply', 'job/sx-demo6/analyze'])];
const WIDTHS = [320, 390, 820, 1100, 1440, 2200]; // 320: what WCAG 1.4.10 asks for, and a laptop at 400% zoom
const check = () => {
  const out = [], seen = new Set(), say = (why, e) => { const s = `${why}: "${(e.innerText || e.textContent).trim().replace(/\s+/g, ' ').slice(0, 60)}" <${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).split(' ').slice(0, 2).join('.')}>`; if (!seen.has(s)) { seen.add(s); out.push(s); } };
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page scrolls sideways');
  const top = [...document.querySelectorAll('dialog[open]')].pop(), root = top || document.body;
  for (const e of root.querySelectorAll('*')) {
    if (!e.getClientRects().length || e.closest('.sr,.vh,svg,.rs-paper,.tb-paper,textarea,#ltPaper,.stub-banner,[aria-hidden="true"]') || !top && e.closest('dialog')) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    const c = getComputedStyle(e), r = e.getBoundingClientRect(); if (r.width < 2 || c.visibility === 'hidden') continue;
    /* cut by itself */
    if (c.overflowX !== 'visible' && c.overflowX !== 'auto' && c.overflowX !== 'scroll' && !/INPUT|TEXTAREA|SELECT/.test(e.tagName)) {
      const wide = e.scrollWidth > e.clientWidth + 1, tall = e.scrollHeight > e.clientHeight + 3;
      const full = e.closest('[title]') || e.closest('button,a,[data-open],[data-peek]');
      if ((wide || tall) && !((c.textOverflow === 'ellipsis' || c.webkitLineClamp !== 'none') && full)) say('clipped', e);
    }
    /* sticks out of the card, menu or dialog that holds it (a table that scrolls on its own is fine) */
    if (c.overflowX === 'hidden' || e.closest('.tscroll,.tablewrap,.rs-canvas,table.calib')) continue;
    const box = e.closest('dialog,.panel,.nextup,.card,.notice,.toast,.peek,.lsec'); if (!box) continue;
    const range = document.createRange(); range.selectNodeContents(e); const t = range.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (t.right > b.right + 1 || t.left < b.left - 1) say('sticks out', e);
  }
  /* small print and small targets: 12 px text at least; controls 28 px high with a pointer, 44 px to touch on a phone */
  const phone = innerWidth <= 760;
  for (const e of root.querySelectorAll('*')) {
    if (!e.getClientRects().length || !top && e.closest('dialog') || e.closest('.sr,.vh,.skip,.rs-paper,.paper,svg,.lbl-s,.stub-banner')) continue;
    if ([...e.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim()) && ((f) => f > 0 && f < 11.9)(parseFloat(getComputedStyle(e).fontSize))) say(`text ${getComputedStyle(e).fontSize}`, e);
    if (!e.matches('.btn,.dlpair button,select,input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file])')) continue;
    const h = e.getBoundingClientRect().height, a = getComputedStyle(e, '::after'), hit = a.content !== 'none' && a.position === 'absolute' ? Math.max(h, parseFloat(a.height) || 0) : h;
    if (h > 1 && hit < (phone ? 43.5 : 23.5)) say(`${Math.round(hit)} px high`, e);
  }
  /* a button lying on top of a text */
  const btns = [...root.querySelectorAll('.btn,.an-run')].filter((b) => b.getClientRects().length && (top || !b.closest('dialog,.toast,.selbar,.peek,header.top,.rail')) && !(() => { for (let x = b; x && x !== root; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return true; })() && getComputedStyle(b).opacity > .1).map((b) => [b, b.getBoundingClientRect()]);
  for (const e of root.querySelectorAll('h2,h3,b,p,small,.cnt,.hint,.sub,.lrole,.co')) {
    if (!e.getClientRects().length || e.closest('.btn,.sr,.vh,[aria-hidden="true"],.toast,.selbar,.peek,.stub-banner') || !top && e.closest('dialog') || !e.textContent.trim()) continue;
    /* only lines that show: a text cut after two lines with "…" still reports where its hidden lines would be */
    const shown = () => { const o = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let t; (t = w.nextNode());) { let box = null; for (let x = t.parentElement; x; x = x.parentElement) { if (getComputedStyle(x).overflowY === 'hidden') { box = x.getBoundingClientRect(); break; } if (x === e) break; } const g = document.createRange(); g.selectNodeContents(t); for (const r of g.getClientRects()) if (r.width > 2 && (!box || (r.top + r.bottom) / 2 < box.bottom)) o.push(r); } return o; };
    const L = shown();
    const hit = btns.find(([b, r]) => !b.contains(e) && !e.contains(b) && L.some((t) => Math.min(t.right, r.right) - Math.max(t.left, r.left) > 3 && Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top) > 4));
    if (!hit) continue;
    /* what is really on top there: a menu or an open popover may lie over the button, not the button over the text */
    e.scrollIntoView({ block: 'center' }); const t = shown(), r = hit[0].getBoundingClientRect(), l = t.find((k) => Math.min(k.right, r.right) - Math.max(k.left, r.left) > 3 && Math.min(k.bottom, r.bottom) - Math.max(k.top, r.top) > 4); if (!l) continue;
    const on = document.elementFromPoint((Math.max(l.left, r.left) + Math.min(l.right, r.right)) / 2, (Math.max(l.top, r.top) + Math.min(l.bottom, r.bottom)) / 2);
    if (on && hit[0].contains(on)) say(`covered by "${hit[0].innerText.trim().slice(0, 24)}"`, e);
  }
  for (const e of root.querySelectorAll('.rs-canvas,.nx-acts>*,.ct-cmp')) { const b = e.closest('.panel,.nextup'), r = e.getBoundingClientRect(); if (b && r.width && r.right > b.getBoundingClientRect().right + 1) say('sticks out', e); }
  return out;
};
(async () => {
  const browser = await engine.launch(); const bad = new Map(); let n = 0;
  const run = async (page, where) => { n++; for (const x of await page.evaluate(check)) { const k = `${where.replace(/ @\d+/, '')}  ${x}`; bad.set(k, [...(bad.get(k) || []), where.match(/@(\d+)/)[1]]); } };
  for (const w of WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: 1000 }, ...(w === 1100 && !process.env.BROWSER ? { hasTouch: true, isMobile: true } : {}) }) /* 1100: a tablet, so touch sizes on a wide screen are covered too */;
    await page.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'body{letter-spacing:.02em!important}'; document.head.appendChild(s); })); // as a wider font would be
    for (const v of VIEWS) {
      await page.goto(`${BASE}/#${v}`); await page.waitForTimeout(350);
      await page.evaluate(() => document.querySelectorAll('#view details').forEach((d) => { d.open = true; })); await page.waitForTimeout(80);
      await run(page, `${v} @${w}`);
      if (w === 390 || w === 1100) { // the middle of every button really is that button: nothing beside it reaches over it
        const under = await page.evaluate(() => { document.querySelectorAll('.exl[open]').forEach((d) => { d.open = false; }); const o = []; for (const e of document.querySelectorAll('#view .btn,#view .dlpair button')) { if (e.disabled || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (t && r.width > 2 && !e.contains(t) && !t.contains(e) && !t.closest('header.top,.nav,.toast')) o.push(`${(e.innerText.trim() || e.getAttribute('aria-label') || '').slice(0, 24)} under ${t.className && t.className.baseVal === undefined ? t.className : t.tagName}`); } scrollTo(0, 0); return [...new Set(o)].slice(0, 5); });
        for (const x of under) bad.set(`${v}  cannot be pressed: ${x}`, [w]);
      }
      await page.evaluate(() => document.querySelectorAll('.exl[open]').forEach((d) => { d.open = false; })); // a popover, not part of the page: it would lie over the menus below
      /* one of each kind of menu */
      const kinds = await page.evaluate(() => { const seen = new Set(), L = []; document.querySelectorAll('#view [aria-haspopup="menu"],#view [data-action="view-menu"]').forEach((b, i) => { const k = b.dataset.fu || b.dataset.action || (b.dataset.rowmenu || '')[0] + (b.closest('.lsec,.tsec,.col') ? [...document.querySelectorAll('.lsec,.tsec,.col')].indexOf(b.closest('.lsec,.tsec,.col')) : ''); if (b.getClientRects().length && !seen.has(k)) { seen.add(k); b.dataset.ov = i; L.push([i, k]); } }); return L; });
      for (const [i, k] of kinds) { const b = page.locator(`[data-ov="${i}"]`); if (!await b.count()) continue; await b.click(); await page.waitForTimeout(140); if (await page.locator('#menu[open]').count()) { await run(page, `${v} menu ${k} @${w}`); await page.keyboard.press('Escape'); } await page.waitForTimeout(60); }
    }
    await page.goto(`${BASE}/#table`); await page.waitForTimeout(200); await page.locator('[data-layout=board]').first().click().catch(() => {}); await page.waitForTimeout(250); await run(page, `board chosen @${w}`);
    for (const a of ['help', 'glossary', 'cleanup', 'watch-add', 'install-help', 'onboarding', 'add']) {
      await page.goto(`${BASE}/#dashboard`); await page.reload(); await page.waitForTimeout(400);
      await page.evaluate((x) => { const b = document.createElement('button'); b.dataset.action = x; document.body.appendChild(b); b.click(); b.remove(); }, a); await page.waitForTimeout(250);
      await run(page, `dialog ${a} @${w}`);
    }
    await page.close();
  }
  await browser.close();
  console.log(`${n} screens checked at ${WIDTHS.join(', ')} px`);
  for (const [k, ws] of bad) console.log(`${k}  [${[...new Set(ws)].join(', ')}]`);
  process.exit(bad.size ? 1 : 0);
})();
