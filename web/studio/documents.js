/* Internship Tracker studio · Documents and the base resume for each track.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- Documents: every resume and cover letter, by job ---------- */
const DOCS = { list: null, loading: false, q: '', kind: '', all: new Set() }; // kind '' = not chosen yet: what needs you when there is something, else everything
async function loadDocs() { if (DOCS.loading) return; DOCS.loading = true; try { DOCS.list = await api('GET', 'api/studio/docs'); } catch (_) { DOCS.list = []; } DOCS.loading = false; if (I.route() === 'docs') I.render(); }
const when = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
function rDocs() {
  if (!P.server) return `<div class="panel"><p class="empty">Documents are saved by the local server. Start it with python3 server.py.</p></div>`;
  if (!DOCS.list) { loadDocs(); return '<div class="panel"><p class="empty">Loading…</p></div>'; }
  const q = DOCS.q.toLowerCase().trim();
  /* Needs you: only what you can still act on. The job is saved and its page was never exported, or the job is still
     open and an unsent page states something your Profile no longer backs. A closed job, or a listing that is gone, never needs you. */
  const live = (r) => { const a = I.appForKey(r.key); return !a ? !!I.jobIdForKey(r.key) : ['saved', 'applied', 'oa', 'interview', 'offer'].includes(a.status); };
  const needs = (r) => live(r) && (['resume', 'letter'].some((k) => r[k] && !r[k].submittedAt && !r[k].exported && (I.appForKey(r.key) || {}).status === 'saved') || !!(r.resume && !r.resume.submittedAt && staleCount(r.resume.current)));
  const nN = DOCS.list.filter(needs).length, kind = q ? DOCS.kind || 'all' : DOCS.kind || (nN ? 'needs' : 'all'), LIM = 8;
  const rows = DOCS.list.filter((r) => (kind === 'all' || (kind === 'needs' ? needs(r) : r[kind])) && (!q || (r.company + ' ' + r.role).toLowerCase().includes(q)));
  const nR = DOCS.list.filter((r) => r.resume).length, nL = DOCS.list.filter((r) => r.letter).length;
  const cell = (r, kind) => {
    const d = r[kind]; if (!d) return `<td class="dc-c" data-label="${kind === 'letter' ? 'Cover letter' : 'Resume'}"><span class="na-s">—</span></td>`;
    /* Two short lines: what it is, then when; the download sits beside them. */
    const sc = kind === 'resume' && !d.submittedAt && d.current && r.fit ? rsCheck(d.current, r.fit) : null;
    const is = d.submittedAt ? 'Submitted' : kind === 'resume' ? (d.tailored ? 'Tailored' : 'Master') : d.tailored ? 'Written with Claude' : 'Draft';
    const at = d.submittedAt ? `${when(d.submittedAt)}${d.editedSinceSubmit ? ', new draft since' : ''}` : d.exported ? `Exported ${when(d.exportedAt)}` : `Edited ${when(d.updatedAt)}, ${d.exportedBefore ? 'after your last export' : 'not exported'}`;
    return `<td class="dc-c" data-label="${kind === 'letter' ? 'Cover letter' : 'Resume'}"><div class="dc-in"><div class="dc-st"><span><b>${is}</b>${sc && sc.total !== null ? `<span title="Resume check for this posting: wording, evidence and format">, score ${sc.total}</span>` : ''}${d.reviewed && !d.submittedAt ? ', reviewed' : ''}</span><span>${esc(at)}</span>${kind === 'resume' && !d.submittedAt ? staleTag(d.current, 'job:' + r.key) : ''}</div>${dlMenu(kind, r, !!d.submittedModel)}</div></td>`;
  };
  const trackOf = (r) => { const app = I.appForKey(r.key); if (app && app.track) return app.track; const l = I.scored().find((x) => I.listingKey(x) === r.key); return (l && l.t) || I.inferTrack(r.role) || 'Other'; };
  const row = (r) => {
    const id = I.jobIdForKey(r.key), app = I.appForKey(r.key);
    return `<tr><td class="co"><b>${esc(r.company)}</b><span class="sub2">${esc(r.role)}</span></td><td class="dc-app" data-label="Application">${app ? I.stChip(app.status) : '<span class="na-s">Not saved</span>'}</td>${cell(r, 'resume')}${cell(r, 'letter')}
      <td class="acts-c">${id ? `<a class="btn sm" href="#job/${esc(encodeURIComponent(id))}/resume">Open</a>` : '<span class="na-s" title="The listing is no longer in your feed">Listing gone</span>'}</td></tr>`;
  };
  const groups = {}; rows.forEach((r) => { const t = trackOf(r); (groups[t] = groups[t] || []).push(r); });
  const order = [...I.TRACKS, 'Other'].filter((t) => groups[t]);
  const head = '<colgroup><col class="c-co"><col class="c-app"><col class="c-doc"><col class="c-doc"><col class="c-open"></colgroup><thead><tr><th scope="col">Company · Role</th><th scope="col">Application</th><th scope="col">Resume</th><th scope="col">Cover letter</th><th scope="col"><span class="sr">Open</span></th></tr></thead>';
  const tables = order.map((t) => `<section class="dgrp" aria-label="${esc(t)} documents"><h2 class="dgrp-h">${esc(I.TRACK_NAME[t] || t)}<span class="cnt">${plural(groups[t].length, 'job')}</span></h2>
    <div class="tablewrap"><table class="docs-t">${head}<tbody>${(q || DOCS.all.has(t) ? groups[t] : groups[t].slice(0, LIM)).map(row).join('')}</tbody></table></div>${!q && !DOCS.all.has(t) && groups[t].length > LIM ? `<button class="more" type="button" data-docall="${esc(t)}">Show ${groups[t].length - LIM} more</button>` : ''}</section>`).join('');
  const targets = (I.S.settings.targets || []).filter((t) => I.TRACKS.includes(t));
  /* Base resumes as one grouped list: each row shows the full ordering, so nothing is cut off. */
  const lead = (t) => { const w = ((P.data.tracks || {})[t] || {}).leadWith; return w ? 'Leads with ' + w.split('→').map((x) => x.trim()).filter(Boolean).join(' → ') : 'Same order as your Profile'; };
  if (!TB.docs && !TB.loading) loadBases();
  const tbRow = (t) => {
    const d = tbDoc(t), on = tbTailored(t), busy = TB.busy === t;
    const st = on ? `<span class="sub"${d.notes && d.notes.model ? ` title="Tailored by Claude · ${esc(d.notes.model)}"` : ''}>Updated ${esc(when(d.updatedAt))}</span>${staleTag(d.current, 'base:' + t)}` : `<span class="sub">${esc(lead(t))}</span>`;
    const act = busy ? `<button class="btn sm" type="button" disabled>Tailoring… ${usesPro('tailor') ? '1–2 min' : '30–60 s'}</button>`
      : on ? `<button class="btn sm" type="button" data-tb="open:${t}">Review</button>`
        : `<button class="btn sm" type="button" data-tb="tailor:${t}" ${ready('tailor') && !TB.busy ? '' : 'disabled'} aria-label="Tailor for ${esc(I.TRACK_NAME[t] || t)}" title="${esc(ready('tailor') ? costLabel('tailor', est('tailor', 9000, 2600)).replace(/<[^>]+>/g, '') : notReadyTip('tailor'))}">Tailor</button>`;
    return `<li><span class="dbase-t"><b>${esc(I.TRACK_NAME[t] || t)}</b></span><span class="dbase-o">${st}</span><span class="dbase-a">${act}</span>${dlPair(`base:%:${t}`, (I.TRACK_NAME[t] || t) + ' starting resume')}</li>`;
  };
  const base = P.data && P.data.basics.name && targets.length ? `<section class="panel dbase"><h2>Starting resumes <small>one per role; each job’s resume starts from it</small></h2>
    <ul class="dbase-l">${targets.map(tbRow).join('')}</ul>
    <details class="why tb-why"><summary>How starting resumes work</summary><p class="sub">Without tailoring, a starting resume is your Profile in its lead-with order. Tailor one with Claude and it leads with what that track’s recruiters screen for, worded for the track, from your Profile’s facts only. Every job resume of that role then starts from it.</p></details></section>` : '';
  const seg = [...(nN ? [['needs', `To finish ${nN}`]] : []), ['all', `All ${DOCS.list.length}`], ['resume', `Resumes ${nR}`], ['letter', `Cover letters ${nL}`]];
  return `${base}${DOCS.list.length ? '' : `<div style="height:${base ? 16 : 0}px"></div>`}${!DOCS.list.length ? '' : `<div class="toolbar" style="margin:${base ? '16px' : '0'} 0 12px"><input type="search" id="docQ" placeholder="Search company or role" aria-label="Search documents" value="${esc(DOCS.q)}" style="max-width:280px">
      <div class="stagef" role="group" aria-label="Show">${seg.map(([k, l]) => `<button type="button" data-dockind="${k}" aria-pressed="${kind === k}">${l}</button>`).join('')}</div><span class="grow"></span>
      <a class="btn sm plain" href="#profile/basics">Change file names ›</a></div>`}
    ${DOCS.list.length ? (rows.length ? `<div class="dgrps">${tables}</div>` : '<div class="panel"><p class="empty">Nothing matches.</p></div>')
      : `<div class="panel" style="align-items:flex-start"><h2>No job documents yet</h2><p class="empty">Open a job from New listings or Applications, then build its resume (step 2) or cover letter (step 3). Every draft shows up here, grouped by role, with one-click downloads.</p><div class="row"><a class="btn tint" href="#inbox">Go to New listings</a></div></div>`}`;
}
/* Download pair: one control, both formats equal ("Download  .docx | .pdf"). */
/* ---------- track base resumes: one Claude-tailored starting point per track ---------- */
const TB = { docs: null, loading: false, busy: '', open: null, undo: null, rev: '' };
async function loadBases() {
  TB.loading = true;
  try { TB.docs = (await api('GET', 'api/bases')).bases || {}; } catch (_) { TB.docs = TB.docs || {}; }
  finally { TB.loading = false; I.render(); }
}
const tbDoc = (t) => (TB.docs || {})[t] || null;
const tbTailored = (t) => { const d = tbDoc(t); return !!(d && d.current && d.state && d.state.generated); };
/* The resume a job in this track starts from: the tailored base when there is one, else the Profile in lead-with order. */
function masterFor(track) {
  if (!tbTailored(track)) return baseResume(P.data, track);
  const m = I.clone(tbDoc(track).current);
  m.header = { name: P.data.basics.name, contact: contactLine(P.data.basics) }; // contact details always from the Profile as it is now
  normResume(m); return m;
}
function tbPaper(m) { const keep = ST.fit; ST.fit = null; try { return paper(m); } finally { ST.fit = keep; } }
function tbDialog(t) {
  const d = tbDoc(t), n = (d && d.notes) || {}, busy = TB.busy === t, m = masterFor(t), undo = TB.undo && TB.undo.t === t;
  return `<div class="mbody tb-dlg"><div class="tb-head"><h2 id="dlgTitle">${esc(I.TRACK_NAME[t] || t)} starting resume</h2><span class="sub">${tbTailored(t) ? `Tailored by Claude${n.model ? ' · ' + esc(n.model) : ''} · ${esc(when(d.updatedAt))}` : 'Your Profile in lead-with order'}</span><span class="grow"></span>${dlPair(`base:%:${t}`, (I.TRACK_NAME[t] || t) + ' starting resume')}</div>
    <div class="tb-grid"><div class="tb-paper rs-paper">${tbPaper(m)}</div>
      <div class="tb-side">
        ${(n.changes || []).length ? `<details class="why" open><summary>What Claude did for ${esc(I.TRACK_NAME[t] || t)}</summary><ul class="jb-ul">${n.changes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
        ${(n.questions || []).length ? questionList(n.questions, true) : ''}
        ${(n.keywordsSkipped || []).length ? `<p class="sub">Left out (not supported by your Profile): ${n.keywordsSkipped.map(esc).join(', ')}</p>` : ''}
        <form class="revise" id="tbForm" aria-label="Ask Claude to revise the ${esc(I.TRACK_NAME[t] || t)} starting resume">
          <label for="tbIns" class="rv-l"><b>Ask Claude to revise</b><span class="sub">Claude edits this resume and keeps the rest.</span></label>
          <div class="rv-box"><textarea id="tbIns" rows="3" maxlength="1500" placeholder="e.g. Put the databases course in Education and lead Skills with SQL" ${busy ? 'disabled' : ''}>${esc(TB.rev)}</textarea>
            <button class="btn primary" type="submit" ${busy || !ready('tailor') ? 'disabled' : ''}>${busy ? 'Working…' : 'Revise'}</button></div>
          <span class="sub">${busy ? `Claude is writing. About ${usesPro('tailor') ? '1–2 min' : '30–60 s'}; you can close this and keep working.` : `${usesPro('tailor') ? 'Claude Pro · no API cost' : 'costs about as much as writing it'} · ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'}↵ to send`}</span>
        </form>
        <div class="tb-acts">${undo ? '<button class="btn sm ghost" type="button" data-tb="undo:' + t + '">Undo last change</button>' : ''}
          <button class="btn sm ghost" type="button" data-tb="retailor:${t}" ${busy || !ready('tailor') ? 'disabled' : ''} title="Claude edits this page and keeps the rest">${tbTailored(t) ? 'Update with Claude' : 'Tailor with Claude'}</button>
          ${tbTailored(t) ? `<button class="btn sm ghost" type="button" data-tb="rebuild:${t}" ${busy || !ready('tailor') ? 'disabled' : ''} title="Writes a new page from your Profile">Rebuild from Profile</button>` : ''}
          ${tbTailored(t) ? `<button class="btn sm ghost" type="button" data-tb="reset:${t}" ${busy ? 'disabled' : ''}>Back to Profile order</button>` : ''}</div>
        <p class="sub">Hand edits belong in a job’s resume (step 2). To change the facts themselves, edit your Profile, then update.</p>
      </div></div>
    <div class="mfoot"><span class="spacer"></span><button class="btn primary" type="button" data-close>Done</button></div></div>`;
}
function tbRefresh() { if (TB.open && I.dlg.open && I.dlg.classList.contains('tbd')) { const y = (I.dlg.querySelector('.tb-side') || {}).scrollTop; I.dlg.innerHTML = tbDialog(TB.open); const sd = I.dlg.querySelector('.tb-side'); if (sd && y) sd.scrollTop = y; } I.render(); }
function tbOpen(t) { TB.open = t; TB.rev = ''; I.openDialog(tbDialog(t), 'tbd wide', () => { TB.open = null; }); }
async function tbSave(t, model, label, by, notes) {
  const d = tbDoc(t);
  const r = await api('PUT', 'api/base', { track: t, resume: model, label, by, notes: notes || {}, baseUpdatedAt: d && d.updatedAt });
  TB.docs = Object.assign({}, TB.docs, { [t]: r.resume }); return r.resume;
}
async function tbRun(t, instructions, revise, fresh) {
  if (TB.busy) return;
  TB.busy = t; tbRefresh();
  try {
    const before = tbTailored(t) ? { model: I.clone(tbDoc(t).current), notes: I.clone(tbDoc(t).notes || {}) } : null;
    const cur = masterFor(t);
    const update = !!before && !revise && !fresh;
    const r = await api('POST', 'api/ai/base', { track: t, instructions, baseline: revise || update ? draftText(cur) : resumeText(baseResume(P.data, t)), revise: !!revise, update });
    AI.status = r.status;
    const model = fromAI(r.result, P.data), keep = ST.fit; model.bold = boldTerms(model, [], r.result.keywordsUsed); await fitOnePage(model, []); ST.fit = keep;
    const notes = { changes: r.result.changes, questions: r.result.questions, keywordsSkipped: r.result.keywordsSkipped, keywordsUsed: r.result.keywordsUsed, model: (AI.status.modelLabels[r.usage.model] || r.usage.model) + (r.usage.provider === 'pro' ? ' via Claude Pro' : ''), cost: r.usage.cost };
    if (revise) notes.request = instructions.trim();
    if (before) await tbSave(t, before.model, revise ? 'Before revising' : 'Before re-tailoring', 'you', before.notes);
    await tbSave(t, model, `Claude · ${notes.model}${revise ? ' · revise: ' + instructions.slice(0, 40) : update ? ' · update' : ''}`, 'ai', notes);
    TB.undo = before ? Object.assign(before, { t }) : null; if (revise) TB.rev = '';
    I.toast(`${I.TRACK_NAME[t] || t} starting resume ${revise ? 'revised' : 'tailored'} · ${usedText(r.usage)}${TB.open !== t ? ' · open Documents to review it' : ''}`);
    if (!TB.open && !revise) tbOpen(t);
  } catch (e) { I.toast(e.message); }
  finally { TB.busy = ''; tbRefresh(); }
}
async function tbAction(act, t) {
  if (act === 'open') return tbOpen(t);
  if (act === 'tailor' || act === 'retailor') return tbRun(t, '', false);
  if (act === 'rebuild') return tbRun(t, '', false, true);
  if (act === 'reset') {
    const m = baseResume(P.data, t), keep = ST.fit; await fitOnePage(m, []); ST.fit = keep;
    TB.undo = { t, model: I.clone(tbDoc(t).current), notes: I.clone(tbDoc(t).notes || {}) };
    try { await tbSave(t, m, 'Back to Profile order', 'base', {}); I.toast(`${I.TRACK_NAME[t] || t} starting resume is your Profile order again · the Claude version is kept`); } catch (e) { I.toast(e.message); }
    return tbRefresh();
  }
  if (act === 'undo') {
    const u = TB.undo; if (!u || u.t !== t) return;
    try { await tbSave(t, u.model, 'Change undone', u.notes && u.notes.model ? 'ai' : 'base', u.notes); TB.undo = null; I.toast('Undone'); } catch (e) { I.toast(e.message); }
    return tbRefresh();
  }
}
function tbSend() {
  const i = $('#tbIns'); if (!i || !TB.open) return;
  if (!i.value.trim()) { i.focus(); return I.toast('Write what you want changed first.'); }
  TB.rev = i.value; return tbRun(TB.open, i.value.trim(), true);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-tb]'); if (!b) return; e.preventDefault(); const [act, t] = b.dataset.tb.split(':'); tbAction(act, t); });
document.addEventListener('input', (e) => { if (e.target.id === 'tbIns') TB.rev = e.target.value; });
document.addEventListener('submit', (e) => { if (e.target.id === 'tbForm') { e.preventDefault(); tbSend(); } });
document.addEventListener('keydown', (e) => { if (e.target.id === 'tbIns' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); tbSend(); } });
/* Documents rows: one Download menu per cell instead of up to four links (the version you sent first, when there is one). */
const dlMenu = (kind, r, sent) => {
  const what = kind === 'letter' ? 'cover letter' : 'resume', k = esc(r.key);
  const item = (ref, label, hint) => `<button class="btn sm ghost" type="button" data-dl="${ref}" title="${esc(hint)}">${label}</button>`;
  return `<details class="rs-more dl-menu"><summary class="btn sm ghost" aria-label="Download the ${what} for ${esc(r.company)}">${IC.dl}<span class="dl-w">Download</span></summary><div class="rs-menu" role="group" aria-label="Download ${what}">
    ${sent ? `<span class="dl-h">The version you sent</span>${item(`${kind}sent:docx:${k}`, 'Word (.docx)', 'The exact file you submitted')}${item(`${kind}sent:pdf:${k}`, 'PDF', 'The exact file you submitted')}<span class="dl-h">Current version</span>` : ''}
    ${item(`${kind}:docx:${k}`, 'Word (.docx)', 'For most application forms')}${item(`${kind}:pdf:${k}`, 'PDF', 'For email and portals that prefer it')}</div></details>`;
};
const dlPair = (ref, label) => `<div class="dlpair" role="group" aria-label="Download ${esc(label)}"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-dl="${esc(ref.replace('%', 'docx'))}" title="Word document, for most application forms">.docx</button><button type="button" data-dl="${esc(ref.replace('%', 'pdf'))}" title="PDF, for email and portals that prefer it">.pdf</button></div>`;
async function docDownload(kind, fmt, key) {
  let model, label, suffix = '';
  if (kind === 'base') {
    model = masterFor(key); const keep = ST.fit; await fitOnePage(model, []); ST.fit = keep; label = key;
  } else if (kind.endsWith('sent')) {
    kind = kind.slice(0, -4); const r = (DOCS.list || []).find((x) => x.key === key); if (!r || !r[kind] || !r[kind].submittedModel) return;
    model = kind === 'letter' ? letterExport(r[kind].submittedModel) : r[kind].submittedModel; label = r.company; suffix = '_submitted'; // as on the job page
  } else {
    const r = (DOCS.list || []).find((x) => x.key === key); if (!r || !r[kind]) return;
    model = kind === 'letter' ? letterExport(r[kind].current) : r[kind].current; label = r.company;
    if (kind === 'resume') { model = I.clone(model); normResume(model); }
  }
  const tpl = kind === 'letter' ? (P.data.coverLetterFileName || (P.data.resumeFileName || 'Resume_[Company]').replace(/Resume/, 'Cover_Letter')) : P.data.resumeFileName;
  const name = ((tpl || 'Resume_[Company]').replace('[Company]', label.replace(/[^A-Za-z0-9]+/g, '')) || 'Document') + suffix;
  try {
    const res = await fetch('api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resume: model, format: fmt, filename: name }) });
    if (!res.ok) { let m = 'Export failed'; try { m = (await res.json()).error; } catch (_) { /* ignore */ } throw new Error(m); }
    const blob = await res.blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${name}.${fmt}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    I.toast(`Downloaded ${name}.${fmt}`);
  } catch (e) { I.toast(e.message); }
}
document.addEventListener('click', (e) => {
  const dl = e.target.closest('[data-dl]'); if (dl) { const [kind, fmt, ...k] = dl.dataset.dl.split(':'); return docDownload(kind, fmt, k.join(':')); }
  const dk = e.target.closest('[data-dockind]'); if (dk) { DOCS.kind = dk.dataset.dockind; return I.render(); }
  const da = e.target.closest('[data-docall]'); if (da) { DOCS.all.add(da.dataset.docall); return I.render(); }
});
/* Keep typed-but-unsent text through background re-renders (refresh checks, saves). */
document.addEventListener('input', (e) => { if (e.target.id === 'jbPaste') ST.pasteText = e.target.value; });
/* Edits to a question, a reason or an answer are kept with the application (saved on pause); the word count follows. */
document.addEventListener('input', (e) => {
  const t = e.target; if (!JOB) return;
  const id = t.dataset.waQ || t.dataset.waR || t.dataset.waT; if (!id) return;
  const x = waList(JOB).find((y) => y.id === id); if (!x) return;
  if (t.dataset.waQ) x.q = t.value; else if (t.dataset.waR) { x.reason = t.value; if (id === 'why') setMyWhy(JOB, t.value); }
  else { x.text = t.value; const n = document.querySelector(`[data-wa-n="${id}"]`); if (n) n.textContent = `${waWords(x.text)} words${x.len ? ` · target ${x.len}` : ''}`; }
  clearTimeout(WA.t); WA.t = setTimeout(() => waSave(JOB), 600);
});
document.addEventListener('input', (e) => { if (e.target.id === 'docQ') { DOCS.q = e.target.value; clearTimeout(DOCS.t); DOCS.t = setTimeout(() => { I.render(); const i = $('#docQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 150); } });
