/* Internship Tracker studio · Prepare several: tailored drafts for a few jobs in one go.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- a week of 25 to 30 applications, still one tailored resume each ----------
   Picks the jobs in the order of Today's queue and, one at a time: saves it, reads the posting, stops if you are not
   eligible (before the expensive call), then writes the tailored draft. Nothing is sent and nothing is marked reviewed:
   every draft waits for you to read it. It runs while this tab is open; Stop ends it after the current job. */
const PREP = { list: null, run: false, stop: false, at: -1 };
const PREP_MAX = 10;
function prepCandidates() {
  const out = [], seen = new Set();
  const push = (x) => { const k = I.listingKey(x.a || x.l); if (seen.has(k)) return; seen.add(k); out.push(x); };
  for (const a of savedQueue()) if (!(kitOf(a) || {}).resume) push({ a, saved: true });
  const co = new Set(out.map((x) => companyKey(x.a.company)));
  for (const l of listingPicks()) { const k = companyKey(l.company); if (co.has(k)) continue; co.add(k); push({ l, saved: false }); if (out.length >= PREP_MAX) break; }
  return out.slice(0, PREP_MAX);
}
/* How many to suggest: what is left of today's goal, two at least, five at most. */
const prepSuggest = (n) => Math.min(n, 5, Math.max(2, (+S.settings.dailyGoal || 3) - appliedOn(iso(TODAY))));
function prepDialog() {
  const L = prepCandidates(), n0 = prepSuggest(L.length), one = (est('analyze', 6000, 1500) || 0) + (est('tailor', 9000, 2600) || 0);
  const cost = (n) => usesPro('tailor') ? `Claude Pro for the resumes · about $${(n * (usesPro('analyze') ? 0 : est('analyze', 6000, 1500) || 0)).toFixed(2)} for reading the postings` : `about $${(n * one).toFixed(2)} in API fees`;
  const can = ready('tailor') && ready('analyze');
  openDialog(`<form class="mbody" id="prepForm" method="dialog"><h2 id="dlgTitle">Write several resumes</h2>
    <ol class="prep-how"><li><b>You choose</b><span>the jobs below</span></li><li><b>Claude drafts</b><span>one tailored resume each, from your Profile only</span></li><li><b>You review</b><span>every draft, then apply yourself</span></li></ol>
    <p class="sub">Nothing is sent. A job you are not eligible for is skipped before its resume is written.</p>
    ${L.length ? `<ul class="prep-l">${L.map((x, i) => { const y = x.a || x.l; return `<li><label><input type="checkbox" data-prep="${i}" ${i < n0 ? 'checked' : ''}><span><b>${esc(y.company)}</b><span class="sub">${esc(y.role)}${x.saved ? '' : ' · new listing, will be saved'}</span></span></label></li>`; }).join('')}</ul>`
      : '<p class="empty">Every saved job already has a resume, and no new listing stands out today.</p>'}
    ${can ? '' : `<div class="notice warn"><span>${esc(notReadyTip(ready('tailor') ? 'analyze' : 'tailor'))}</span><a class="btn sm" href="#settings/claude" data-close>Open Settings</a></div>`}
    <div class="mfoot"><span class="sub" id="prepCost"></span><span class="spacer"></span><button class="btn ghost" type="button" data-close>Cancel</button><button class="btn primary" type="submit" id="prepGo" ${can && L.length ? '' : 'disabled'}></button></div></form>`);
  const f = $('#prepForm'), sync = () => { const n = f.querySelectorAll('[data-prep]:checked').length, m = usesPro('tailor') ? 2 : 1;
    $('#prepGo').textContent = n ? `Write ${plural(n, 'resume')}` : 'Write resumes'; $('#prepGo').disabled = !n || !can; $('#prepCost').textContent = n ? `${cost(n)} · ${n * m}–${n * (m + 1)} min` : 'Choose at least one job'; };
  f.addEventListener('change', sync); sync();
  f.addEventListener('submit', (e) => { e.preventDefault(); const pick = [...f.querySelectorAll('[data-prep]:checked')].map((x) => L[+x.dataset.prep]); dlg.close(); prepRun(pick); });
}
async function prepRun(pick) {
  if (PREP.run || !pick.length) return;
  if (ST.busy) return toast('Claude is still working on another resume. Try again when it is done.');
  PREP.list = pick.map((x) => ({ id: x.a ? x.a.id : '', l: x.l, company: (x.a || x.l).company, role: (x.a || x.l).role, st: 'wait', why: '' }));
  PREP.run = true; PREP.stop = false; I.render();
  for (let i = 0; i < PREP.list.length; i++) {
    const it = PREP.list[i]; PREP.at = i;
    if (PREP.stop) { it.st = 'left'; continue; }
    try { it.st = 'now'; it.why = 'Reading the posting'; I.render(); await prepOne(it); }
    catch (e) { it.st = 'fail'; it.why = e.message || 'The local server did not answer.'; if (e.stop) PREP.stop = true; }
    I.render();
  }
  PREP.run = false; PREP.at = -1; I.loadKit(); I.render();
  const ok = PREP.list.filter((x) => x.st === 'ok').length;
  toast(ok ? `${plural(ok, 'draft')} ready for you to read` : 'No drafts were written. The Dashboard says why.');
}
async function prepOne(it) {
  if (!it.id) { // save the listing first, the same way its Save button does
    const l = it.l; trackListings([l.id]);
    const a = S.apps.find((x) => x.listingId === l.id) || findDup(l.company, l.role, l.url); if (!a) throw new Error('This listing could not be saved.');
    it.id = a.id;
  }
  const J = resolveJob(it.id); if (!J) throw new Error('This job is no longer in your list.');
  if (!JOBS.get(J.key) || !JOBS.get(J.key).job) await loadJob(J);
  const st = JOBS.get(J.key) || {}; if (st.error) throw new Error(st.error);
  if (st.resume && st.resume.current) { it.st = 'ok'; it.why = 'Already had a draft'; return; }
  if (!(st.job && st.job.analysis)) {
    const r = await api('POST', 'api/ai/analyze', meta(J)); st.job = r.job; AI.status = r.status;
    if (J.app && r.job.analysis) syncApp(J.app, r.job.analysis);
  }
  const f = st.job && st.job.analysis ? fitOf(J, st.job.analysis) : null;
  if (f && f.verdict === 'blocked') { it.st = 'skip'; it.why = `Not eligible: ${f.blockers.join('; ')}`; return; }
  if (PREP.stop) { it.st = 'left'; it.why = ''; return; }
  it.why = 'Writing the resume'; I.render();
  const done = await runTailor(J, J.track, '', false, false);
  if (done !== true) throw Object.assign(new Error(done || 'Claude did not finish this one.'), { stop: true }); // a budget or sign-in problem would stop the next one too
  it.st = 'ok'; it.why = f && f.total !== null ? `Match ${f.total}` : '';
}
const PREP_T = { wait: 'In line', now: '', ok: 'Ready to read', skip: 'Skipped', fail: 'Not finished', left: 'Not started' };
/* On the Dashboard: what is being written now, then what to read. */
function prepPanel() {
  const L = PREP.list; if (!L) return '';
  const done = L.filter((x) => !['wait', 'now'].includes(x.st)).length, ok = L.filter((x) => x.st === 'ok').length;
  return `<section class="panel prep" aria-labelledby="prepH" aria-busy="${PREP.run}"><h2 id="prepH">${PREP.run ? 'Writing resumes' : ok ? `${plural(ok, 'draft')} to read` : 'No drafts written'} <small>${done} of ${L.length} done</small><span class="grow"></span>${PREP.run ? `<button class="btn sm" type="button" data-prep-stop ${PREP.stop ? 'disabled' : ''}>${PREP.stop ? 'Stopping after this one…' : 'Stop'}</button>` : '<button class="btn sm ghost" type="button" data-prep-close>Done</button>'}</h2>
    <span class="meter" aria-hidden="true"><i style="width:${done / L.length * 100}%"></i></span>
    <ul class="prep-s">${L.map((x) => `<li class="p-${x.st}"><span class="p-ic" aria-hidden="true">${x.st === 'now' ? '<span class="an-spin"></span>' : x.st === 'ok' ? '✓' : ''}</span><span class="p-w"><b>${esc(x.company)}</b><span class="sub">${esc(x.role)}</span></span><span class="p-t">${esc([PREP_T[x.st], x.why].filter(Boolean).join(' · '))}</span>${x.st === 'ok' ? `<a class="btn sm" href="${jobHref(x.id, 'resume')}">Read it</a>` : x.id && x.st !== 'now' && x.st !== 'wait' ? `<a class="btn sm ghost" href="${jobHref(x.id, 'overview')}">Open</a>` : ''}</li>`).join('')}</ul>
    ${PREP.run ? '<p class="sub">Keep this tab open. You can use the rest of the app meanwhile.</p>' : ''}</section>`;
}
HOOKS.prepare = { panel: prepPanel, open: prepDialog, running: () => PREP.run, count: () => prepCandidates().length };
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-prep-open]')) return prepDialog();
  if (e.target.closest('[data-prep-stop]')) { PREP.stop = true; return I.render(); }
  if (e.target.closest('[data-prep-close]')) { PREP.list = null; return I.render(); }
});
window.addEventListener('beforeunload', (e) => { if (PREP.run) { e.preventDefault(); e.returnValue = ''; } });
