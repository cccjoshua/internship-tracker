/* Internship Tracker studio · Fix lines: the one sheet where a line your Profile does not back is put right.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- one line at a time: what the page says, what your Profile says, what Claude would write ----------
   Opened by a press (Dashboard, Documents, the Review tab, the Apply step), never by itself, so the one short Claude call
   is always asked for. Every suggestion passes the same free check before it is shown. Nothing changes until you choose. */
const FX = { at: 0, items: [] };
/* all: also the lines Claude was not sure of when it wrote them. Without it: only what contradicts the Profile now. */
const fixItems = (m, all) => [...shownBullets(m).filter((x) => (all ? needsCheck(x.b) : factIssues(x.b).length)).map(({ b, e }) => ({ b, e })), ...skillIssues(m).map(({ l, x }) => ({ l, x }))];
const fixWhere = (it) => (it.b ? String(it.e.title || 'Resume').split(',')[0] : 'Technical Skills');
const fixIds = (b) => String((b && b.src) || '').split(',').map((x) => x.trim()).filter(Boolean);
const fixText = (it) => (it.b ? it.b.text : it.l.value);
/* The check's findings as one plain sentence. */
function fixWhy(it) {
  if (it.x) return `Your Profile does not list ${it.x}.`;
  const iss = factIssues(it.b), i = iss[0];
  if (!i) return fixIds(it.b).some((x) => pointText(x) !== null) ? 'Claude was not sure this matches your Profile.' : 'No fact in your Profile is linked to this line.';
  if (i === 'No Profile fact is cited') return 'The fact behind this line is no longer in your Profile.';
  const nums = iss.map((x) => /^(?:Number|Year)s? (.+) not in the cited facts$/.exec(x)).filter(Boolean).map((x) => x[1]).join(', ');
  if (nums) return `Your Profile does not show ${/,/.test(nums) ? 'the numbers' : 'the number'} ${nums} here.`;
  const no = /^(.+) is on your Do-not-claim list$/.exec(i); if (no) return `${no[1]} is on your “do not claim” list.`;
  const t = i.replace(/ \(it may belong to another experience\)$/, '').replace(/^(.+) (?:is|are) not in (?:the cited facts|your Profile)$/, 'Your Profile does not show $1 here').replace(/claims more than the cited facts$/, 'says more than your Profile does');
  return t.replace(/\.?$/, '.');
}
/* The words the finding is about, marked in the line. */
function fixMark(it) {
  const t = fixText(it), terms = [];
  if (it.x) terms.push(it.x);
  else for (const i of factIssues(it.b)) {
    const n = /^(?:Number|Year)s? (.+) not in/.exec(i), q = /“([^”]+)”/.exec(i), w = /^([^“]+?) (?:is|are) (?:not in|on your)/.exec(i), g = /, not (\S+), for this count$/.exec(i);
    if (n) terms.push(...n[1].split(', ')); else if (q) terms.push(q[1]); else if (w) terms.push(...w[1].split(', ')); else if (g) terms.push(g[1]);
  }
  const re = terms.filter(Boolean).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/^(\d)(\d{3})$/, '$1,?$2')).join('|');
  if (!re) return esc(t);
  let out = '', at = 0;
  for (const m of t.matchAll(new RegExp(`(?<![A-Za-z0-9.,])(?:${re})(?![A-Za-z0-9])`, 'gi'))) { out += esc(t.slice(at, m.index)) + `<mark class="fx-q">${esc(m[0])}</mark>`; at = m.index + m[0].length; }
  return out + esc(t.slice(at));
}
/* A new wording with the words that differ from the old one marked (longest common run of words). */
function fixDiff(was, now) {
  const a = was.split(/\s+/), b = now.split(/\s+/), k = (w) => w.toLowerCase().replace(/[.,;:]$/, '');
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = k(a[i]) === k(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const run = []; let i = 0, j = 0;
  while (j < b.length) { if (i < a.length && k(a[i]) === k(b[j])) { run.push([0, b[j]]); i++; j++; } else if (i < a.length && L[i + 1][j] >= L[i][j + 1]) i++; else { run.push([1, b[j]]); j++; } }
  /* Most words changed: it is a new sentence, and marking all of it says nothing. */
  if (run.filter((x) => x[0]).length > b.length * 0.6) return esc(now);
  let out = '', on = false; run.forEach(([n, w], x) => { if (on && !n) { out += '</ins>'; on = false; } out += x ? ' ' : ''; if (n && !on) { out += '<ins>'; on = true; } out += esc(w); });
  return out + (on ? '</ins>' : '');
}
/* The facts a correction may use: the ones the line cites, or, when those are gone, the entry's nearest resume points. */
function fixFacts(it) {
  const own = fixIds(it.b).filter((x) => pointText(x) !== null); if (own.length) return { ids: own, own: true };
  const pe = profileEntryOf(it.e), W = (t) => new Set(String(t).toLowerCase().match(/[a-z]{4,}|\d+/g) || []), w = W(it.b.text);
  const near = ((pe && pe.points) || []).filter((x) => x.kind === 'bullet' && !x.confirm && x.text).map((x) => ({ x, n: [...W(x.text)].filter((y) => w.has(y)).length })).sort((p, q) => q.n - p.n).filter((p) => p.n > 1).slice(0, 2);
  return { ids: near.map((p) => p.x.id), own: false };
}
async function fixOpen(ref, all) {
  const i = ref.indexOf(':'), kind = ref.slice(0, i), id = ref.slice(i + 1), f = { kind, id, at: 0, n: 0, changed: false, saved: false };
  if (kind === 'base') {
    const d = tbDoc(id); if (!d) return;
    Object.assign(f, { name: `${I.TRACK_NAME[id] || id} starting resume`, model: I.clone(d.current), notes: d.notes, meta: { key: 'base:' + id, company: 'Starting resume', role: I.TRACK_NAME[id] || id, url: '', location: '' } });
  } else {
    const jid = I.jobIdForKey(id), J = jid && resolveJob(jid); if (!J) return I.toast('This job is no longer in your list.');
    const here = JOB && JOB.key === J.key && ST.model;
    try { await flushJob(J, 'resume'); if (!here) await loadJob(J); } catch (e) { return I.toast(e.message); }
    const st = JOBS.get(J.key) || {}; if (!st.resume || !st.resume.current) return I.toast(st.error || 'There is no resume for this job yet.');
    Object.assign(f, { J, name: `${J.company} resume`, model: I.clone(here ? ST.model : st.resume.current), notes: here ? ST.notes : st.resume.notes, meta: meta(J), keywords: ((st.job && st.job.analysis && st.job.analysis.keywords) || []).map((k) => k.term) });
  }
  normResume(f.model); f.before = I.clone(f.model); f.items = fixItems(f.model, all);
  for (const k of Object.keys(FX)) delete FX[k]; Object.assign(FX, f);
  I.openDialog('', 'fx', () => { if (FX.changed) I.render(); });
  fixDraw(); fixAsk();
}
/* One short call for the line on screen. An answer that the free check does not pass is never offered. */
async function fixAsk() {
  const it = FX.items[FX.at]; if (!it || !it.b || it.sug || !ready('rewrite')) return;
  const facts = fixFacts(it); it.facts = facts;
  if (!facts.ids.length) { it.sug = { opts: [] }; return fixDraw(); }
  const pe = profileEntryOf(it.e), src = facts.ids.join(','), same = (x, y) => C.nk(x).replace(/[.\s]+$/, '') === C.nk(y).replace(/[.\s]+$/, '');
  it.sug = { busy: true }; fixDraw();
  try {
    const r = await api('POST', 'api/ai/rewrite', Object.assign({}, FX.meta, { bullet: it.b.text, sources: [...facts.ids.map(pointText), pe ? entryFacts(pe) : ''].filter(Boolean), keywords: FX.keywords || [], context: [it.e.title, it.e.subtitle, it.e.date].filter(Boolean).join(' | '),
      instruction: `Correct this bullet so the source facts support all of it. Found: ${factIssues(it.b).slice(0, 2).join('; ').slice(0, 130) || 'not sure it matches'}. Change only that; keep the other words and the length. If the facts already say the same in other words, return it unchanged.` }));
    AI.status = r.status;
    const all = (r.result.options || []).map((o) => String(o.text || '').trim().replace(/\.$/, '')).filter(Boolean);
    it.sug = { opts: all.filter((t, n) => !same(t, it.b.text) && all.indexOf(t) === n && !factIssues({ text: t, src }).length), same: !!all[0] && same(all[0], it.b.text), i: 0, src };
  } catch (e) { it.sug = { opts: [], err: e.message }; }
  if (FX.items[FX.at] === it) fixDraw();
}
const fixCan = (it) => !factIssues(it.b).some((x) => /Do-not-claim/.test(x));
function fixDraw() {
  if (!I.dlg.open || !I.dlg.classList.contains('fx')) return;
  const y = I.dlg.scrollTop; I.dlg.innerHTML = fixSheet(); I.dlg.scrollTop = y;
  const el = I.dlg.querySelector('#fxText') || I.dlg.querySelector('[data-fx].primary') || I.dlg.querySelector('[data-close]'); if (el) el.focus({ preventScroll: true });
}
function fixSheet() {
  const it = FX.items[FX.at], n = FX.items.length, head = (sub) => `<div><h2 id="dlgTitle">${esc(FX.name)}</h2><p class="sub">${sub}</p></div>`;
  const undo = FX.last ? '<button class="btn ghost" type="button" data-fx="undo">Undo last</button>' : '';
  if (!it) {
    const left = fixItems(FX.model).length, over = FX.pages > 1;
    return `<div class="mbody">${head(!n ? 'Every line matches your Profile.' : left ? `${linesText(left)} left.` : 'Every line matches your Profile now.')}
      ${FX.pages ? `<p class="fx-fit${over ? ' over' : ''}">${over ? `The page runs to ${FX.pages} pages now. Open it to shorten a line.` : 'It still fits one page.'}</p>` : ''}
      <div class="mfoot">${undo}<span class="spacer"></span>${FX.J ? `<button class="btn${over ? ' primary' : ''}" type="button" data-fx="open">Open the resume</button>` : ''}<button class="btn${over ? '' : ' primary'}" type="button" data-close>Done</button></div></div>`;
  }
  const skip = n > 1 ? '<button class="btn ghost" type="button" data-fx="skip">Skip</button>' : '', sub = `${n > 1 ? `Line ${FX.at + 1} of ${n} · ` : ''}${esc(fixWhere(it))}`;
  const now = `<section class="fx-b"><h3>Your resume says</h3><p>${it.x ? `${esc(it.l.label)}: ` : ''}${fixMark(it)}</p><p class="fx-why">${esc(fixWhy(it))}</p></section>`;
  if (it.x) return `<div class="mbody">${head(sub)}${now}<div class="mfoot"><button class="btn ghost" type="button" data-goto="sec:skills" data-close>I have it: add it to my Profile</button>${undo}<span class="spacer"></span>${skip}<button class="btn primary" type="button" data-fx="off">Take ${esc(it.x)} off</button></div></div>`;
  const F = it.facts || (it.facts = fixFacts(it)), s = it.sug || {}, opt = s.opts && s.opts[s.i];
  const facts = `<section class="fx-b"><h3>${F.own ? 'Your Profile says' : 'Nearest in your Profile'}</h3>${F.ids.length ? F.ids.map((x) => `<p>${esc(pointText(x))}</p>`).join('') : '<p class="sub">Nothing about this work.</p>'}</section>`;
  if (it.edit !== undefined) return `<div class="mbody">${head(sub)}${facts}<label class="field"><span>Your wording</span><textarea id="fxText" rows="3">${esc(it.edit)}</textarea><span class="hint" id="fxLive" role="status">${fixLive(it)}</span></label>
    <div class="mfoot"><button class="btn ghost" type="button" data-fx="back">Back</button><span class="spacer"></span><button class="btn primary" type="button" data-fx="save">Save line</button></div></div>`;
  const sugg = !ready('rewrite') ? `<p class="sub">${esc(notReadyTip('rewrite'))} to get a suggestion here.</p>`
    : s.busy || !it.sug ? '<p class="sub fx-busy"><span class="an-spin" aria-hidden="true"></span>Writing a correction…</p>'
      : opt ? `<p>${fixDiff(it.b.text, opt)}</p>` : s.same ? '<p>Keep it. Your Profile says the same thing in other words.</p>'
        : `<p class="sub">${s.err ? esc(s.err) : 'No wording here is backed by your Profile. Edit the line, or add the missing fact to your Profile first.'}</p>`;
  const keep = fixCan(it), main = opt ? '<button class="btn primary" type="button" data-fx="use">Use this line</button>' : s.same && keep ? '<button class="btn primary" type="button" data-fx="keep">Keep my line</button>' : '';
  return `<div class="mbody">${head(sub)}${now}${facts}
    <section class="fx-b fx-s" role="status"><h3>Claude suggests <small>${fixCost()}</small></h3>${sugg}
      ${opt ? `<div class="fx-n"><span>Checked: your Profile backs every number and tool in it.</span>${s.opts.length > 1 ? `<button class="linkbtn" type="button" data-fx="next">Other wording (${s.i + 1} of ${s.opts.length})</button>` : ''}</div>` : ''}</section>
    <div class="mfoot">${keep && !(s.same && !opt) ? '<button class="btn ghost" type="button" data-fx="keep" title="The line is true. It is not flagged again unless you change it or its fact">It’s true, keep mine</button>' : ''}${undo}<span class="spacer"></span>${skip}<button class="btn${main || s.busy ? '' : ' primary'}" type="button" data-fx="edit">Edit</button>${main}</div></div>`;
}
/* A correction costs a fraction of a cent: "about $0.000" would read as an error. */
const fixCost = () => { const c = est('rewrite', 700, 260); return c !== null && c < 0.001 && !usesPro('rewrite') ? `${esc(modelName('rewrite'))} · less than $0.001` : costLabel('rewrite', c); };
const fixLive = (it) => { const t = String(it.edit || '').trim(), i = t ? factIssues({ text: t, src: it.facts.ids.join(',') }) : []; return !t ? 'Write the line first.' : i.length ? esc(fixWhy({ b: { text: t, src: it.facts.ids.join(',') } })) : 'Backed by your Profile.'; };
/* Save, keep the page as it was before this sheet as a version, and refresh the lists that count these lines. */
async function fixSave() {
  const m = FX.model; FX.changed = true;
  if (FX.kind === 'base') {
    if (!FX.saved) await tbSave(FX.id, FX.before, 'Before fixing lines', 'you', FX.notes);
    await tbSave(FX.id, m, '', 'you', FX.notes); FX.saved = true; return true;
  }
  if (!FX.saved) await putDoc('resume', FX.J, FX.before, { label: 'Before fixing lines', by: 'you', keepCurrent: true, notes: FX.notes || {} });
  const doc = await putDoc('resume', FX.J, m, { notes: FX.notes || {} }); FX.saved = true;
  if (JSON.stringify(doc.current) !== JSON.stringify(m)) { I.dlg.close(); return false; } // another tab saved first: putDoc said so and kept both
  adopt('resume', FX.J, doc);
  for (const L of [TODO.list, DOCS.list]) for (const r of L || []) if (r.key === FX.J.key && r.resume) r.resume.current = doc.current;
  TODO.at = 0; DOCS.list = null; I.loadKit(); return true;
}
async function fixDo(act) {
  const it = FX.items[FX.at], go = async (change, back) => {
    const o = it.b || it.l, was = Object.assign({}, o); change(o);
    try { if (!await fixSave()) return; } catch (e) { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, was); return I.toast(`Not saved: ${e.message}`); }
    FX.last = back || { o, was, at: FX.at }; delete it.edit; return fixNext();
  };
  if (act === 'open') { I.dlg.close(); location.hash = jobHref(FX.J.id, 'resume'); return; }
  if (act === 'undo') {
    const { o, was, at } = FX.last, now = Object.assign({}, o); for (const k of Object.keys(o)) delete o[k]; Object.assign(o, was);
    try { if (!await fixSave()) return; } catch (e) { Object.assign(o, now); return I.toast(`Not saved: ${e.message}`); }
    FX.last = null; FX.at = at; FX.pages = 0; fixDraw(); return fixAsk();
  }
  if (!it) return;
  if (act === 'skip') return fixNext();
  if (act === 'next') { it.sug.i = (it.sug.i + 1) % it.sug.opts.length; return fixDraw(); }
  if (act === 'edit') { it.edit = (it.sug && it.sug.opts && it.sug.opts[it.sug.i]) || it.b.text; return fixDraw(); }
  if (act === 'back') { delete it.edit; return fixDraw(); }
  if (act === 'use') return go((b) => { b.text = it.sug.opts[it.sug.i]; b.src = it.sug.src; b.unverified = false; delete b.ok; });
  if (act === 'keep') return go((b) => { b.unverified = false; b.ok = okStamp(b); });
  if (act === 'save') { const t = it.edit.trim().replace(/\.$/, ''); if (!t) return I.toast('Write the line first.'); return go((b) => { b.text = t; b.unverified = false; delete b.ok; if (it.facts.ids.length) b.src = it.facts.ids.join(','); }); }
  if (act === 'off') return go((l) => { l.value = fixWithout(l.value, it.x); });
}
/* "SQL (T-SQL, Oracle), Java" without "Oracle" is "SQL (T-SQL), Java"; an emptied bracket goes too. */
const fixWithout = (value, x) => { const q = String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return String(value).replace(new RegExp(`(^|[,(;/])\\s*${q}\\s*(?=$|[,();/])`, 'i'), (m, a) => (a === '(' ? '(' : a ? '\u0000' : '')).replace(/\u0000/g, '').replace(/\(\s*[,;/]\s*/g, '(').replace(/\s*\(\s*\)/g, '').replace(/^\s*[,;/]\s*/, '').trim(); };
async function fixNext() {
  FX.at++; fixDraw();
  if (FX.at < FX.items.length) return fixAsk();
  if (!FX.changed) return;
  try { const f = await api('POST', 'api/resume/fit', { resume: FX.model }); FX.pages = f.pages; fixDraw(); } catch (_) { /* the page says so itself when it is opened */ }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fix]'); if (b) { e.preventDefault(); const all = /:all$/.test(b.dataset.fix); return fixOpen(b.dataset.fix.replace(/:all$/, ''), all); }
  const a = e.target.closest('[data-fx]'); if (a) { e.preventDefault(); fixDo(a.dataset.fx); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'fxText') { const it = FX.items[FX.at]; it.edit = e.target.value; $('#fxLive').innerHTML = fixLive(it); } });
