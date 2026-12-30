/* Work-authorization questions on an application form: finds them and reads what the form says now, so the popup can show
   the right answer beside each and warn when they differ. It changes nothing on the page.

   Runs inside the page through chrome.scripting.executeScript, after authq.js was injected into the same frame
   (self.IATAuthQ), so it must be self-contained: no imports, no outside variables. It knows radio buttons, ARIA radio
   groups, Yes/No button pairs, <select>, custom dropdowns such as Workday's, and text boxes that ask you to explain.
   Returns { questions: [{ kind, question, type, now }] }; now is the form's current answer, or ''. */

export function readForm() {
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
  const word = (s) => new RegExp('(^|[^\\p{L}\\p{N}])' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^\\p{L}\\p{N}])', 'gu'); // "No" is not the start of "Now"
  const FIELD = 'input:not([type="hidden"]):not([aria-hidden="true"]),select,textarea,[role="combobox"],[role="radiogroup"],button[aria-haspopup="listbox"]';
  const questionFor = (box, optionTexts) => {
    const g = box.closest('fieldset'), lg = g && g.querySelector('legend');
    if (lg && text(lg)) return text(lg);
    const grp = box.closest('[role="radiogroup"],[role="group"]');
    if (grp) { const t = ownLabel(grp); if (t) return t; }
    let el = box;
    for (let i = 0; i < 6 && el && el !== document.body; i++, el = el.parentElement) {
      /* The text around another field as well is not this field's question. */
      if ([...el.querySelectorAll(FIELD)].some((c) => c !== box && !box.contains(c))) return '';
      let t = text(el);
      for (const o of optionTexts) if (o) t = t.replace(word(o), '$1 ');
      t = clean(t);
      if (t.length >= 12) return t.slice(0, 400);
    }
    return '';
  };
  const out = [], used = new Set();
  const add = (anchor, question, type, now) => {
    if (!anchor || used.has(anchor)) return;
    const kind = Q.classify(question);
    if (!kind) return;
    used.add(anchor);
    out.push({ kind, question: question.slice(0, 240), type, now: clean(now).slice(0, 80) });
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
    const at = rs.findIndex((r) => r.checked); add(box, questionFor(box, labels), 'radio', at < 0 ? '' : labels[at]);
  }
  // 2. ARIA radio groups and yes/no button pairs (Ashby, custom React forms)
  for (const g of document.querySelectorAll('[role="radiogroup"]')) {
    const opts = [...g.querySelectorAll('[role="radio"]')]; if (!opts.length || !shown(g)) continue;
    add(g, questionFor(g, opts.map(text)), 'aria', text(opts.find((o) => o.getAttribute('aria-checked') === 'true')));
  }
  for (const yes of document.querySelectorAll('button,[role="button"]')) {
    if (!/^yes$/i.test(text(yes)) || !shown(yes)) continue;
    const box = yes.parentElement, no = box && [...box.querySelectorAll('button,[role="button"]')].find((b) => /^no$/i.test(text(b)));
    if (!no || box.querySelector('input[type="radio"]')) continue;
    add(box, questionFor(box, ['Yes', 'No']), 'buttons', text([yes, no].find((b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true')));
  }
  // 3. <select>
  for (const s of document.querySelectorAll('select')) {
    if (!shown(s)) continue;
    const opts = [...s.options].map((o) => clean(o.text));
    const cur = opts[s.selectedIndex] || ''; add(s, ownLabel(s) || questionFor(s, opts), 'select', !s.value || /^(-|select|choose|please)/i.test(cur) ? '' : cur);
  }
  // 4. custom dropdowns (Workday "Select One", react-select)
  for (const c of document.querySelectorAll('button[aria-haspopup="listbox"],[role="combobox"]')) {
    if (!shown(c) || c.tagName === 'SELECT') continue;
    const box = c.closest('[data-automation-id^="formField"],.field,.form-group,.application-question') || c.parentElement;
    const q = ownLabel(c) || (box && text(box.querySelector('label,legend'))) || questionFor(c, [text(c)]);
    const said = box && box.querySelector('[class*="singleValue"],[class*="single-value"]'), cur = text(said) || text(c) || c.value || ''; add(c, q, 'custom', /^(-|select|choose|please)/i.test(cur) ? '' : cur);
  }
  // 5. text fields: only "explain" and "status" questions are answered in words
  for (const f of document.querySelectorAll('textarea,input[type="text"],input:not([type])')) {
    if (!shown(f) || f.readOnly || f.disabled || f.getAttribute('role') === 'combobox') continue;
    const q = ownLabel(f) || questionFor(f, []);
    const k = Q.classify(q);
    if (k === 'explain' || k === 'status') add(f, q, 'text', f.value);
  }
  return { questions: out };
}
