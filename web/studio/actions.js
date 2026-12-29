/* Internship Tracker studio · Actions: Claude calls, exports and edits.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- actions ---------- */
async function analyze(pasted, refetch) {
  if (ST.busy === 'analyze') return I.toast('Already analyzing this posting…');
  const J = JOB; ST.busy = 'analyze'; ST.err = null; I.render();
  try {
    const r = await api('POST', 'api/ai/analyze', Object.assign(meta(J), { text: pasted || undefined, refetch: !!refetch }));
    const st = JOBS.get(J.key); if (st) st.job = r.job; AI.status = r.status; if ((JOB && JOB.key === J.key)) { ST.paste = false; ST.pasteText = ""; }
    if (J.app && r.job.analysis) syncApp(J.app, r.job.analysis);
    I.loadKit();
    I.toast(`Analyzed · ${usedText(r.usage)} · ${r.usage.in + r.usage.cacheRead + r.usage.cacheWrite} in / ${r.usage.out} out tokens`);
  } catch (e) {
    if (e.status === 422) ST.paste = true;
    ST.err = { task: 'analyze', key: J.key, msg: e.message || 'The local server did not answer.' }; // stays on the page until you retry
    I.toast(e.message);
  } finally { ST.busy = ''; busyDone('analyze:'); I.render(); }
}
/* Fill empty application fields from the analysis (never overwrite what you entered). */
function syncApp(app, a) {
  let ch = false;
  /* The analysis's reading (corrected for "legally authorized to work in the U.S.", which CPT/OPT meets). A value the
     analysis set is kept in step with it; a value you chose yourself is never overwritten. */
  const sp = C.authStatus(a.sponsorship || {});
  const want = ['sponsors', 'cpt_opt_ok'].includes(sp) ? 'yes' : ['no_sponsorship', 'citizens_only', 'clearance_required'].includes(sp) ? 'no' : 'unknown';
  if ((app.sponsor === 'unknown' || app.sponsorFrom === 'analysis') && app.sponsor !== want && (want !== 'unknown' || app.sponsorFrom === 'analysis')) { app.sponsor = want; app.sponsorFrom = 'analysis'; ch = true; }
  // Set to "no" by the old misreading of the plain authorization sentence (before the analysis value was tracked).
  if (app.sponsor === 'no' && !app.sponsorFrom && sp === 'auth_required') { app.sponsor = 'unknown'; app.sponsorFrom = 'analysis'; ch = true; }
  const dl = C.deadlineOf(a);
  if (dl.doubt && app.deadline === dl.stated) { app.deadline = ''; ch = true; }
  if (!app.deadline && dl.date) { app.deadline = dl.date; ch = true; }
  if (ch) I.save();
}
/* What the server did to the posting before writing (fresh_posting), for the toast: " · posting changed, re-analyzed". */
function postingNote(p) {
  if (!p) return '';
  if (p.note) return ''; // shown on the page until the next update, not in a message that disappears
  return p.changed ? ' · the posting changed: re-read and re-analyzed' : p.analyzed ? ' · posting analyzed first' : p.reread ? ' · posting re-read, unchanged' : '';
}
/* One Claude call that writes or revises the resume for job J. revise: apply one request to the current draft and keep the rest. */
/* Once a page exists (this job's draft, or a Claude-tailored base for the track), tailoring UPDATES that page: Claude keeps
   its sections, entries and wording and changes only what this posting needs. fresh: rebuild from the Profile instead. */
const hasPage = (J, track) => !!((JOB && JOB.key === J.key && ST.model) || (JOBS.get(J.key) || {}).resume && JOBS.get(J.key).resume.current || tbTailored(track || J.track));
async function runTailor(J, track, instructions, revise, fresh) {
  const st = JOBS.get(J.key);
  ST.busy = revise ? 'revise' : 'tailor'; ST.busyKey = J.key; I.render();
  try {
    const here0 = JOB && JOB.key === J.key;
    const cur = (here0 && ST.model) || (st && st.resume && st.resume.current) || null;
    const before = cur && here0 ? { model: I.clone(ST.model), notes: ST.notes ? I.clone(ST.notes) : null } : null;
    if (cur) await saveVersion(revise ? 'Before revising' : 'Before updating', 'you', J, cur);
    const start = cur || masterFor(track), update = !revise && !fresh && !!(cur || tbTailored(track));
    const baseline = revise || update ? draftText(start) : resumeText(start);
    const r = await api('POST', 'api/ai/tailor', Object.assign(meta(J), { track, instructions, baseline, revise: !!revise, update }));
    AI.status = r.status;
    /* Bound to J: if you opened another job meanwhile, the result is saved to this job and that editor is not touched. */
    /* The server read the posting again if it was old and re-analyzed it if it changed: use that record from here on. */
    if (r.job && st) { st.job = r.job; if (J.app && r.job.analysis) syncApp(J.app, r.job.analysis); }
    const pst = postingNote(r.result.posting);
    if (r.result.posting && (r.result.posting.analyzed || r.result.posting.changed)) I.loadKit();
    const model = fromAI(r.result, P.data);
    if (cur) { model.font = cur.font || model.font; model.size = cur.size || model.size; if (cur.boldKeywords === false) model.boldKeywords = false; if (cur.boldMetrics === false) model.boldMetrics = false; }
    const kws = (st.job && st.job.analysis && st.job.analysis.keywords) || [];
    model.bold = boldTerms(model, kws, r.result.keywordsUsed, (st.job && st.job.analysis && st.job.analysis.requiredSkills) || []);
    const trimmed = await fitOnePage(model, kws);
    const notes = { changes: r.result.changes, questions: r.result.questions, keywordsSkipped: r.result.keywordsSkipped, keywordsUsed: r.result.keywordsUsed, model: (AI.status.modelLabels[r.usage.model] || r.usage.model) + (r.usage.provider === 'pro' ? ' via Claude Pro' : ''), cost: r.usage.cost, track, posting: r.result.posting && r.result.posting.note ? { note: r.result.posting.note, at: String(r.result.posting.textAt || '').slice(0, 10) } : null };
    if (revise) notes.request = instructions.trim();
    await saveVersion(`Claude · ${notes.model}${revise ? ' · revise: ' + instructions.slice(0, 40) : update ? ' · update' + (instructions ? ': ' + instructions.slice(0, 32) : '') : fresh && cur ? ' · rebuilt from Profile' : instructions ? ' · ' + instructions.slice(0, 40) : ''}`, 'ai', J, model, notes);
    const unv = checkCount(model);
    const here = JOB && JOB.key === J.key;
    let look = unv + (notes.questions || []).length; try { look += atsItems(await api('POST', 'api/resume/fit', { resume: model }), model, J).filter((x) => !x.ok).length; } catch (_) { /* the Review tab checks again */ }
    if (here) { ST.model = model; ST.notes = notes; ST.trimmed = trimmed; ST.undo = before ? Object.assign(before, { key: J.key }) : null; ST.revText = revise ? '' : ST.revText; scheduleFit(); }
    if (!PREP.run) I.toast(`${here ? (revise ? 'Revised' : update ? 'Updated for this posting' : 'Tailored') : `Resume for ${J.company} ${revise ? 'revised' : update ? 'updated' : 'tailored'}`}${pst}${look ? ` · ${plural(look, 'thing')} to review` : ' · nothing flagged'}`, false, here ? null : [jobHref(J.id, 'resume'), 'Open']);
    return true;
  } catch (e) { if (!PREP.run) I.toast(e.message); return e.message; }
  finally { ST.busy = ''; ST.busyKey = null; busyDone('tailor:'); busyDone('revise:'); I.render(); }
}
/* Ask Claude for a change in your own words, applied to the current draft. Sits under the resume header once there is a draft. */
const REVISE_IDEAS = ['Use more of the posting’s required skills, where true', 'Stronger numbers and results', 'Shorten every bullet to one line', 'Swap in my most relevant project'];
function revisePanel(J, a, canTailor, why) {
  if (!a) return '';
  const busy = ST.busy === 'revise' && ST.busyKey === J.key, undo = ST.undo && ST.undo.key === J.key;
  const req = ST.notes && ST.notes.request;
  return `<form class="revise" id="rvForm" aria-label="Ask Claude to revise this resume">
    <label for="rvIns" class="rv-l"><b>Ask Claude to revise</b><span class="sub">Describe the change. Claude edits this draft, keeps the rest, and still uses only your Profile’s facts.</span></label>
    <div class="rv-box"><textarea id="rvIns" rows="2" maxlength="1500" placeholder="e.g. Lead with my internship and mention SQL in its first bullet" ${busy ? 'disabled' : ''}>${esc(ST.revText || '')}</textarea>
      <button class="btn primary" type="submit" ${canTailor && !busy ? '' : 'disabled'} title="${esc(why || '')}">${busy ? `Revising… ${usesPro('tailor') ? '1–2 min' : '30–60 s'}` : 'Revise'}</button></div>
    <div class="rv-foot"><div class="rv-ideas" role="group" aria-label="Ideas">${REVISE_IDEAS.map((x) => `<button type="button" class="chip rv-idea" data-rv="${esc(x)}" ${busy ? 'disabled' : ''}>${esc(x)}</button>`).join('')}</div>
      <span class="sub">${why ? esc(why) : `${usesPro('tailor') ? 'Claude Pro · no API cost' : 'costs about as much as writing it'} · ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'}↵ to send`}</span></div>
    ${req || undo ? `<div class="rv-last">${req ? `<span class="sub">Last request: “${esc(req)}”</span>` : ''}${undo ? `<button class="btn sm ghost" type="button" data-jb="rv-undo">Undo last Claude change</button>` : ''}</div>` : ''}
  </form>`;
}
async function tailor() {
  const J = JOB, st = JOBS.get(J.key);
  const trackOpts = TRACKS.map((t) => `<option value="${t}" ${t === J.track ? 'selected' : ''}>${I.TRACK_NAME[t]}</option>`).join('');
  const cfg = AI.status.config, page = hasPage(J, J.track), mine = !!ST.model;
  I.openDialog(`<form class="mbody" id="tlForm" method="dialog"><h2 id="dlgTitle">${page ? 'Update' : 'Tailor'} the resume for ${esc(J.company)}</h2>
    <p class="empty">${page ? `Claude edits ${mine ? 'the page you have now' : `your ${esc(I.TRACK_NAME[J.track] || J.track)} starting resume`}: it keeps the sections, entries and wording, and changes only what makes it fit this posting better (true keywords, a stronger point, skill order). Every change is listed afterwards.` : 'Claude writes from your Profile only (confirmed points), targets this posting’s keywords and follows your resume rules.'} ${mine ? 'Your current page is kept as a version.' : ''}</p>
    <div class="grid2"><label class="field"><span>Role type</span><select id="tlTrack">${trackOpts}</select><span class="hint">sets the lead-with order from your Profile</span></label>
      <label class="field"><span>Model</span><input type="text" readonly value="${esc(modelName('tailor'))}"><span class="hint">change in Settings › Claude</span></label></div>
    <label class="field"><span>Instructions for this version <span class="hint">optional</span></span><textarea id="tlIns" rows="3" placeholder="e.g. Lead with the tracker project; keep the TrailUp project off"></textarea></label>
    <label class="switch"><input type="checkbox" id="tlPost" ${cfg.includePosting ? 'checked' : ''}> Include a trimmed posting excerpt (better wording, about 1.5K more input tokens)</label>
    ${page ? '<label class="switch"><input type="checkbox" id="tlFresh"> Start over: rebuild the page from my Profile instead of editing it</label>' : ''}
    <div class="mfoot"><button class="btn ghost" type="button" data-close>Cancel</button><button class="btn primary" type="submit">${page ? 'Update' : 'Tailor'}</button></div></form>`);
  $('#tlForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const track = $('#tlTrack').value, instructions = $('#tlIns').value, inc = $('#tlPost').checked, fresh = !!($('#tlFresh') && $('#tlFresh').checked);
    I.dlg.close();
    if (inc !== cfg.includePosting) { try { AI.status = await api('POST', 'api/ai/config', { includePosting: inc }); } catch (e) { I.toast('Could not save this choice: ' + e.message + ' Try again.'); } }
    await runTailor(J, track, instructions, false, fresh);
  });
}
async function rewrite(bid) {
  const J = JOB, r = ST.rw, b = findBullet(bid); if (!b) return;
  const st = JOBS.get(J.key), a = st.job && st.job.analysis;
  const ins = { stronger: 'Use a stronger action verb and make the impact clearer', shorter: 'Make it fit on one line (under 120 characters) without losing the key fact', specific: 'Make it more specific using the source facts' }[r.mode] || '';
  const kw = r.mode === 'keyword' ? ($('#rwKw') || {}).value : '';
  const ci = $('#rwCustom'); if (ci) r.custom = ci.value || '';
  const instruction = [ins, kw ? `Work in the keyword "${kw}" only if the source facts truthfully support it` : '', r.custom].filter(Boolean).join('. ');
  const srcs = (b.src || '').split(',').map((x) => pointText(x.trim())).filter(Boolean);
  r.busy = true; rerenderKeepFocus();
  try {
    const res = await api('POST', 'api/ai/rewrite', Object.assign(meta(J), { bullet: b.text, sources: srcs, keywords: a ? a.keywords.map((k) => k.term) : [], instruction, context: b._ctx || '' }));
    AI.status = res.status;
    if (ST.rw !== r || !(JOB && JOB.key === J.key)) return; // closed, or another bullet/job is open now
    r.options = res.result.options || []; r.kw = kw;
  } catch (e) { I.toast(e.message); }
  finally { r.busy = false; rerenderKeepFocus(); }
}
function findBullet(bid) { for (const s of ST.model.sections) for (const e of s.entries || []) for (const b of e.bullets || []) if (b.id === bid) return b; return null; }
async function exportDoc(model, fmt, template, after, kind) {
  const J = JOB, name = (template || 'Resume_[Company]').replace('[Company]', J.company.replace(/[^A-Za-z0-9]+/g, '')) || 'Document';
  kind = kind || 'resume';
  try {
    await flushJob(J, kind); // the export is recorded against the saved content, so save it first
    const r = await fetch('api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resume: model, format: fmt, filename: name, key: J.key, kind }) });
    if (!r.ok) { let m = 'Export failed'; try { m = (await r.json()).error; } catch (_) { /* ignore */ } throw new Error(m); }
    const blob = await r.blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${name}.${fmt}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    if (after) await after(name);
    try { const d = await api('GET', 'api/job?key=' + encodeURIComponent(J.key)); const st = JOBS.get(J.key); if (st) { st.resume = d.resume; st.letter = d.letter; } } catch (_) { I.toast('Exported. The “exported” mark updates after a reload.'); }
    I.loadKit(); if (JOB && JOB.key === J.key) I.render();
    const ab = +(r.headers.get('X-ATS-Issues') ?? -1);
    I.toast(`Downloaded ${name}.${fmt} · a copy is in data/exports${ab === 0 ? ' · ATS check on the file passed' : ab > 0 ? ` · ATS check: ${plural(ab, 'item')} to look at (Review)` : ''}`);
  } catch (e) { I.toast(e.message); }
}
function exportAs(fmt) {
  const J = JOB;
  return exportDoc(ST.model, fmt, P.data.resumeFileName, async (name) => {
    if (J.app && J.app.resume !== `${name}.${fmt}` && (fmt === 'docx' || !J.app.resume)) { I.checkpoint(); J.app.resume = `${name}.${fmt}`; I.save(); }
  }, 'resume');
}
function rerenderKeepFocus() {
  const ae = document.activeElement, key = ae && (ae.dataset.rs || ae.dataset.pf || ae.dataset.ltP || ae.id), sel = ae && 'selectionStart' in ae ? [ae.selectionStart, ae.selectionEnd] : null;
  const y = window.scrollY; I.render(); window.scrollTo(0, y);
  if (!key) return;
  const el = $(`[data-rs="${key}"]`) || $(`[data-pf="${key}"]`) || $(`[data-lt-p="${key}"]`) || document.getElementById(key);
  if (el) { el.focus({ preventScroll: true }); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch (_) { /* ignore */ } }
}
function rsAction(a, el) {
  const [k, ...r] = a.split(':'), m = ST.model, n = r.map(Number);
  const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  if (k === 'rw') { ST.rw = ST.rw && ST.rw.id === r[0] ? null : { id: r[0], mode: 'stronger', options: null }; return rerenderKeepFocus(); }
  if (k === 'rwm') { ST.rw.mode = r[0]; ST.rw.custom = ($('#rwCustom') || {}).value || ''; return rerenderKeepFocus(); }
  if (k === 'rwgo') return rewrite(r[0]);
  if (k === 'rvfix') { const f = (rsScore(ST.model, JOB) || { fixes: [] }).fixes[n[1]]; ST.rw = { id: r[0], mode: 'review', custom: f ? f.text : '', options: null, inReview: true }; return rewrite(r[0]); }
  if (k === 'rvundo') { const lf = ST.lastFix, b = lf && findBullet(lf.id); if (b) b.text = lf.text; ST.lastFix = null; scheduleSave(); scheduleFit(); return rerenderKeepFocus(); }
  if (k === 'okb') { const b = findBullet(r[0]); if (b) b.unverified = false; I.toast('Marked as checked'); }
  else if (k === 'rwuse') { const b = findBullet(r[0]); ST.lastFix = ST.rw.inReview ? { id: b.id, text: b.text } : null; b.text = ST.rw.options[n[1]].text; ST.rw = null; }
  else if (k === 'mvb') mv(m.sections[n[0]].entries[n[1]].bullets, n[2], n[3]);
  else if (k === 'hideb') { const b = m.sections[n[0]].entries[n[1]].bullets[n[2]]; b.hidden = !b.hidden; }
  else if (k === 'delb') m.sections[n[0]].entries[n[1]].bullets.splice(n[2], 1);
  else if (k === 'addb') { const bs = m.sections[n[0]].entries[n[1]].bullets; bs.push({ id: sid(), text: '', src: '' }); setTimeout(() => { const t = $(`[data-rs="sections.${n[0]}.entries.${n[1]}.bullets.${bs.length - 1}.text"]`); if (t) t.focus(); }, 0); }
  else if (k === 'hidee') { const e = m.sections[n[0]].entries[n[1]]; e.hidden = !e.hidden; }
  else if (k === 'mve') mv(m.sections[n[0]].entries, n[1], n[2]);
  else if (k === 'dele') { if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Click again'; return; } m.sections[n[0]].entries.splice(n[1], 1); }
  else if (k === 'hides') m.sections[n[0]].hidden = !m.sections[n[0]].hidden;
  else if (k === 'mvs') mv(m.sections, n[0], n[1]);
  else if (k === 'addl') m.sections[n[0]].lines.push({ label: '', value: '' });
  else if (k === 'dell') m.sections[n[0]].lines.splice(n[1], 1);
  else if (k === 'mvl') mv(m.sections[n[0]].lines, n[1], n[2]);
  else return;
  scheduleSave(); scheduleFit(); rerenderKeepFocus();
}
/* Keep the resume on one page at 10 pt or larger by hiding the least valuable content first, and say what was hidden.
   Order: Leadership & Activities (unless you chose "Always"), then the bullets that match the fewest posting keywords
   (experience keeps 3, projects keep 2), then extra projects, then the summary. Nothing is deleted: each item keeps its eye button. */
const COMFORT_PT = 10.5; // trimming stops once the page fits at this size with normal spacing
async function fitOnePage(m, keywords) {
  const mode = (P.data && P.data.resumeActivities) || 'auto', hidden = [];
  const kws = (keywords || []).map((k) => ({ re: new RegExp('(^|[^a-z0-9])' + String(k.term || k).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])'), w: +k.importance || 1 }));
  const rel = (txt) => { const t = String(txt || '').toLowerCase(); return kws.reduce((n, k) => n + (k.re.test(t) ? k.w : 0), 0); };
  const vis = (arr) => (arr || []).filter((x) => !x.hidden);
  const sec = (k) => m.sections.find((x) => x.key === k && !x.hidden);
  const name = (e) => (e.title || e.subtitle || 'an entry').split(',')[0];
  const trimLeadership = (keepEntries, keepBullets) => {
    const L = sec('leadership'); if (!L) return false;
    const es = vis(L.entries);
    for (let i = es.length - 1; i >= 0; i--) { const bs = vis(es[i].bullets); if (bs.length > keepBullets) { bs[bs.length - 1].hidden = true; hidden.push(`1 bullet in ${name(es[i])} (activity)`); return true; } }
    if (es.length > keepEntries) { es[es.length - 1].hidden = true; hidden.push(`${name(es[es.length - 1])} (activity)`); return true; }
    if (!keepEntries) { L.hidden = true; for (let j = hidden.length - 1; j >= 0; j--) if (hidden[j].endsWith('(activity)')) hidden.splice(j, 1); hidden.push('Leadership & Activities section'); return true; }
    return false;
  };
  /* Value of a bullet: posting relevance first, then evidence (a number is worth about one important keyword),
     then position (Claude and you put the strongest first), with experience kept over projects. Long bullets cost space. */
  const trimBullet = () => {
    let best = null;
    for (const k of ['projects', 'experience']) {
      const S2 = sec(k); if (!S2) continue;
      vis(S2.entries).forEach((e, ei) => {
        const bs = vis(e.bullets), floor = k === 'experience' ? 3 : 2; if (bs.length <= floor) return;
        bs.forEach((b, bi) => { const sc = rel(b.text) * 100 + (/\d/.test(b.text || '') ? 250 : 0) - (b.text || '').length / 10 - ei * 3 - bi * 4 + (bi === 0 ? 200 : 0) + (k === 'experience' ? 40 : 0); /* the first bullet says what the work was: keep it */ if (!best || sc < best.sc) best = { b, e, sc }; });
      });
    }
    if (!best) return false; best.b.hidden = true; hidden.push(`1 bullet in ${name(best.e)}`); return true;
  };
  const trimProject = () => {
    const P2 = sec('projects'), es = P2 ? vis(P2.entries) : []; if (es.length <= 2) return false;
    const worst = es.slice().sort((x, y) => rel(x.title + ' ' + vis(x.bullets).map((b) => b.text).join(' ')) - rel(y.title + ' ' + vis(y.bullets).map((b) => b.text).join(' ')) || es.indexOf(y) - es.indexOf(x))[0];
    worst.hidden = true; hidden.push(`${name(worst)} (project)`); return true;
  };
  const trimSummary = () => { const s2 = m.sections.find((x) => x.kind === 'summary' && !x.hidden); if (!s2) return false; s2.hidden = true; hidden.push('Summary'); return true; };
  const steps = mode === 'always' ? [trimBullet, trimProject, () => trimLeadership(1, 1), trimSummary] : [() => trimLeadership(0, 1), trimBullet, trimProject, trimSummary];
  for (let i = 0; i < 40; i++) {
    let f; try { f = await api('POST', 'api/resume/fit', { resume: m }); } catch (_) { break; }
    ST.fit = f;
    if (f.pages === 1 && f.size >= COMFORT_PT && f.tight >= 1) break;
    if (!steps.some((fn) => fn())) break;
  }
  return hidden;
}
const trimText = (h) => { const c = {}; h.forEach((x) => { c[x] = (c[x] || 0) + 1; }); return Object.entries(c).map(([k, n]) => n > 1 && k.startsWith('1 bullet') ? k.replace('1 bullet', n + ' bullets') : k).join(' · '); };
async function jobAction(k) {
  const J = JOB, st = JOBS.get(J.key);
  if (k === 'analyze') return analyze();
  if (k === 'reanalyze') return analyze(null, true);
  if (k === 'quotes') { I.UI.jbQuotes = !I.UI.jbQuotes; I.render(); const b = $('[data-jb="quotes"]'); if (b) b.focus(); return; }
  if (k === 'paste') { ST.paste = true; I.render(); const t = $('#jbPaste'); if (t) t.focus(); return; }
  if (k === 'paste-cancel') { ST.paste = false; ST.pasteText = ''; return I.render(); }
  if (k === 'analyze-paste') { const t = ($('#jbPaste') || {}).value || ''; if (t.trim().length < 200) return I.toast('Paste the full job description (at least a few paragraphs).'); return analyze(t); }
  if (k === 'tailor') return tailor();
  if (k === 'rv-undo') {
    const u = ST.undo; if (!u || u.key !== J.key) return;
    await saveVersion('Revision undone', 'you'); ST.model = u.model; ST.notes = u.notes; ST.undo = null; ST.trimmed = null;
    try { await putDoc('resume', J, ST.model, { notes: ST.notes || {} }); I.loadKit(); } catch (_) { scheduleSave(); }
    scheduleFit(); I.render(); return I.toast('Revision undone · the revised draft is kept as a version');
  }
  if (k === 'base') {
    if (!P.data || !P.data.basics.name) return I.toast('Fill in your Profile first.');
    if (ST.model) await saveVersion('Before reset to master', 'you');
    const tb = tbTailored(J.track), m = masterFor(J.track), A = st.job && st.job.analysis; if (A) m.bold = boldTerms(m, A.keywords, [], A.requiredSkills); const h = await fitOnePage(m, A && A.keywords); ST.model = m; ST.notes = null; ST.trimmed = h; await saveVersion(tb ? `${I.TRACK_NAME[J.track] || J.track} starting resume` : 'Starting resume', 'base'); I.render();
    return I.toast(`Started from your ${tb ? (I.TRACK_NAME[J.track] || J.track) + ' starting' : 'starting'} resume · free${h.length ? ' · trimmed to fit one page' : ''}`);
  }
  if (k === 'version') { await saveVersion('Saved by you', 'you'); I.render(); return I.toast('Version saved'); }
  if (k === 'compare') {
    const vs = ((st.resume && st.resume.versions) || []).slice().reverse(); if (!vs.length || !ST.model) return;
    const pick = vs.find((v) => v.label.startsWith('Before')) || vs[0];
    I.openDialog(`<div class="mbody"><h2 id="dlgTitle">Compare the current page with…</h2><ul class="vd-pick">${vs.slice(0, 15).map((v) => `<li><button type="button" class="btn sm ${v === pick ? 'primary' : 'ghost'}" data-vdiff="${esc(v.id)}">${esc(new Date(v.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · ${esc(v.label)}</button></li>`).join('')}</ul><div class="mfoot"><span class="spacer"></span><button class="btn ghost" type="button" data-close>Cancel</button></div></div>`, 'wide');
    return;
  }
  if (k === 'review') return markReviewed('resume');
  if (k === 'fit1') { const A = st.job && st.job.analysis; const h = await fitOnePage(ST.model, A && A.keywords); ST.trimmed = h; scheduleSave(); I.render(); return I.toast(h.length ? `Hid ${h.length} item${h.length > 1 ? 's' : ''} so it fits one page at ${COMFORT_PT} pt` : ST.fit && ST.fit.pages > 1 ? 'Still over one page: shorten some bullets by hand' : ST.fit && ST.fit.size < COMFORT_PT ? 'Nothing left to hide safely: shorten a bullet by hand' : 'Already fits one page'); }
  if (k === 'trim-ok') { ST.trimmed = null; return I.render(); }
  if (k === 'docx' || k === 'pdf') return exportAs(k);
  if (k === 'copy') { const t = resumeText(ST.model); return I.copyText(t).then(() => I.toast('Resume text copied'), () => I.toast('Copy failed')); }
  return st;
}
