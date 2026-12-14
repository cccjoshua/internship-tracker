/* Work-authorization questions on an application form. Both functions run inside the page through
   chrome.scripting.executeScript, after authq.js was injected into the same frame (self.IATAuthQ), so each must be
   self-contained: no imports, no outside variables.

   scanAuthQuestions(): finds the questions (radio groups, ARIA radio groups and yes/no button pairs, <select>, text
   fields, and custom dropdowns such as Workday's), marks each with data-iat-q and returns
   [{ id, kind, question, type, options }].
   fillAuthAnswers(list): sets the chosen answers and dispatches the input/change events frameworks listen for.
   It never clicks Submit, Next or anything else, and outlines what it filled so you can check it before you send. */

export function scanAuthQuestions() {
  const Q = self.IATAuthQ;
  if (!Q) return { questions: [], error: 'reader not loaded' };
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').replace(/\s*\*\s*$/, '').trim();
  const text = (el) => clean(el ? (el.innerText || el.textContent || '') : '');
  const shown = (el) => !!el && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
  const byIds = (ids) => clean(String(ids || '').split(/\s+/).map((i) => text(document.getElementById(i))).join(' '));
  const ownLabel = (el) => {
    if (!el) return '';
    if (el.getAttribute('aria-labelledby')) { const t = byIds(el.getAttribute('aria-labelledby')); if (t) return t; }
    if (el.getAttribute('aria-label')) return clean(el.getAttribute('aria-label'));
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return text(l); }
    const wrap = el.closest('label'); if (wrap) return text(wrap);
    return '';
  };
  /* The question for a group of options: a legend or group label, else the nearest ancestor's text with the
     option labels taken out (Lever and Greenhouse put the question in a div above the options). */
  const questionFor = (box, optionTexts) => {
    const g = box.closest('fieldset'), lg = g && g.querySelector('legend');
    if (lg && text(lg)) return text(lg);
    const grp = box.closest('[role="radiogroup"],[role="group"]');
    if (grp) { const t = ownLabel(grp); if (t) return t; }
    let el = box;
    for (let i = 0; i < 6 && el && el !== document.body; i++, el = el.parentElement) {
      let t = text(el);
      for (const o of optionTexts) if (o) t = t.split(o).join(' ');
      t = clean(t);
      if (t.length >= 12) return t.slice(0, 400);
    }
    return '';
  };
  const out = [], used = new Set();
  let n = document.querySelectorAll('[data-iat-q]').length;
  const add = (anchor, question, type, options) => {
    if (!anchor || used.has(anchor)) return;
    const kind = Q.classify(question);
    if (!kind) return;
    used.add(anchor);
    const id = anchor.getAttribute('data-iat-q') || 'iatq' + (n++);
    anchor.setAttribute('data-iat-q', id);
    out.push({ id, kind, question: question.slice(0, 240), type, options: (options || []).slice(0, 12) });
  };
  // 1. native radio groups, by name (or by their group when unnamed)
  const groups = new Map();
  for (const r of document.querySelectorAll('input[type="radio"]')) {
    const box = r.closest('fieldset,[role="radiogroup"],[role="group"]');
    const key = r.name ? 'n:' + r.name : box || r.parentElement;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  for (const rs of groups.values()) {
    const labels = rs.map((r) => ownLabel(r) || clean(r.value));
    if (!rs.some((r) => shown(r) || shown(r.closest('label')) || shown(r.parentElement))) continue;
    let box = rs[0].closest('fieldset,[role="radiogroup"],[role="group"]');
    if (!box) { box = rs[0].parentElement; while (box && box.parentElement && !rs.every((r) => box.contains(r))) box = box.parentElement; }
    add(box, questionFor(box, labels), 'radio', labels);
  }
  // 2. ARIA radio groups and yes/no button pairs (Ashby, custom React forms)
  for (const g of document.querySelectorAll('[role="radiogroup"]')) {
    const opts = [...g.querySelectorAll('[role="radio"]')]; if (!opts.length || !shown(g)) continue;
    add(g, questionFor(g, opts.map(text)), 'aria', opts.map(text));
  }
  for (const yes of document.querySelectorAll('button,[role="button"]')) {
    if (!/^yes$/i.test(text(yes)) || !shown(yes)) continue;
    const box = yes.parentElement, no = box && [...box.querySelectorAll('button,[role="button"]')].find((b) => /^no$/i.test(text(b)));
    if (!no || box.querySelector('input[type="radio"]')) continue;
    add(box, questionFor(box, ['Yes', 'No']), 'buttons', ['Yes', 'No']);
  }
  // 3. <select>
  for (const s of document.querySelectorAll('select')) {
    if (!shown(s)) continue;
    const opts = [...s.options].map((o) => clean(o.text));
    add(s, ownLabel(s) || questionFor(s, opts), 'select', opts);
  }
  // 4. custom dropdowns (Workday "Select One", react-select): read only; the popup offers Copy
  for (const c of document.querySelectorAll('button[aria-haspopup="listbox"],[role="combobox"]')) {
    if (!shown(c) || c.tagName === 'SELECT') continue;
    const box = c.closest('[data-automation-id^="formField"],.field,.form-group,.application-question') || c.parentElement;
    const q = ownLabel(c) || (box && text(box.querySelector('label,legend'))) || questionFor(c, [text(c)]);
    add(c, q, 'custom', []);
  }
  // 5. text fields: only "explain" and "status" questions get typed text
  for (const f of document.querySelectorAll('textarea,input[type="text"],input:not([type])')) {
    if (!shown(f) || f.readOnly || f.disabled || f.getAttribute('role') === 'combobox') continue;
    const q = ownLabel(f) || questionFor(f, []);
    const k = Q.classify(q);
    if (k === 'explain' || k === 'status') add(f, q, 'text', []);
  }
  return { questions: out, frame: location.hostname };
}

export function fillAuthAnswers(list) {
  const Q = self.IATAuthQ;
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const text = (el) => clean(el ? (el.innerText || el.textContent || '') : '');
  const mark = (el) => { if (!el) return; el.style.outline = '2px solid #0071E3'; el.style.outlineOffset = '3px'; el.style.borderRadius = el.style.borderRadius || '6px'; };
  const setValue = (el, v) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const set = Object.getOwnPropertyDescriptor(proto, 'value').set; set.call(el, v); // React keeps its own copy of value
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const labelOf = (r) => { if (r.id) { const l = document.querySelector(`label[for="${CSS.escape(r.id)}"]`); if (l) return text(l); } return text(r.closest('label')) || clean(r.value); };
  const res = [];
  for (const it of list || []) {
    const el = document.querySelector(`[data-iat-q="${CSS.escape(it.id)}"]`);
    if (!el) { res.push({ id: it.id, ok: false, why: 'The question is no longer on the page' }); continue; }
    const ans = { short: it.short, value: it.value };
    try {
      if (it.type === 'radio') {
        const rs = [...el.querySelectorAll('input[type="radio"]')], i = Q.pick(rs.map(labelOf), ans, it.kind);
        if (i < 0) { res.push({ id: it.id, ok: false, why: 'No matching option' }); continue; }
        if (!rs[i].checked) rs[i].click();
        mark(el); res.push({ id: it.id, ok: true, chose: labelOf(rs[i]) });
      } else if (it.type === 'aria' || it.type === 'buttons') {
        const opts = [...el.querySelectorAll(it.type === 'aria' ? '[role="radio"]' : 'button,[role="button"]')], i = Q.pick(opts.map(text), ans, it.kind);
        if (i < 0) { res.push({ id: it.id, ok: false, why: 'No matching option' }); continue; }
        if (opts[i].getAttribute('aria-checked') !== 'true' && opts[i].getAttribute('aria-pressed') !== 'true') opts[i].click();
        mark(el); res.push({ id: it.id, ok: true, chose: text(opts[i]) });
      } else if (it.type === 'select') {
        const opts = [...el.options], i = Q.pick(opts.map((o) => o.text), ans, it.kind);
        if (i < 0) { res.push({ id: it.id, ok: false, why: 'No matching option' }); continue; }
        setValue(el, opts[i].value); mark(el); res.push({ id: it.id, ok: true, chose: clean(opts[i].text) });
      } else if (it.type === 'text') {
        if (!it.value) { res.push({ id: it.id, ok: false, why: 'No answer in your Profile' }); continue; }
        if (clean(el.value)) { res.push({ id: it.id, ok: false, why: 'Already filled: left as it is' }); continue; }
        setValue(el, it.value); mark(el); res.push({ id: it.id, ok: true, chose: 'typed' });
      } else res.push({ id: it.id, ok: false, why: 'A custom dropdown: copy the answer and choose it yourself' });
    } catch (e) { res.push({ id: it.id, ok: false, why: String(e.message || e) }); }
  }
  return res;
}
