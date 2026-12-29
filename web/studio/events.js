/* Internship Tracker studio · Event handlers for the job page and editors.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- events ---------- */
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.ltP && LT.model) {
    setPath(LT.model, t.dataset.ltP, t.dataset.ltT === 'lines' ? lines(t.value) : t.value);
    if (t.classList.contains('auto')) autosize(t);
    clearTimeout(LT.liveT); LT.liveT = setTimeout(() => { const ck = $('#ltChecks'); if (ck) ck.innerHTML = checksBox(letterChecks(LT.model, LT.fit, JOB.company), 'Cover letter checklist'); }, 200);
    letterSave(); letterFit(); return;
  }
  if (t.id === 'ltWhy') { autosize(t); LT.form.why = t.value; if (JOB) { setMyWhy(JOB, t.value); clearTimeout(WA.t); WA.t = setTimeout(() => { if (JOB && JOB.app) I.save(); }, 600); } return; }
  if (t.dataset.pf) {
    const v = t.dataset.pft === 'lines' ? lines(t.value) : t.dataset.pft === 'num' ? (t.value === '' ? '' : +t.value) : t.dataset.pft === 'bool' ? t.checked : t.dataset.pft === 'inv' ? !t.checked : t.value;
    setPath(P.data, t.dataset.pf, v); saveProfile(); if (t.classList.contains('auto')) autosize(t); return;
  }
  if (t.dataset.rs && ST.model) {
    const v = t.dataset.rst === 'lines' ? lines(t.value) : t.dataset.rst === 'num' ? +t.value : t.dataset.rst === 'bool' ? t.checked : t.value;
    setPath(ST.model, t.dataset.rs, v);
    if (t.classList.contains('auto')) autosize(t);
    clearTimeout(ST.liveT); ST.liveT = setTimeout(() => { const kw = $('#rsKw'); if (kw) kw.innerHTML = kwPanel(); }, 150); scheduleSave(); scheduleFit();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.pfIn) { const cur = new Set(getPath(P.data, t.dataset.pfIn) || []); t.checked ? cur.add(t.value) : cur.delete(t.value); setPath(P.data, t.dataset.pfIn, [...cur]); saveProfile(); return; }
  if (t.dataset.pf && (t.tagName === 'SELECT' || t.type === 'checkbox')) { setPath(P.data, t.dataset.pf, t.dataset.pft === 'bool' ? t.checked : t.dataset.pft === 'inv' ? !t.checked : t.dataset.pft === 'tri' ? (t.value === 'yes' ? true : t.value === 'no' ? false : null) : t.value); saveProfile(); if (I.route() === 'profile') rerenderKeepFocus(); return; }
  if (I.route() === 'profile' && (t.dataset.target || t.dataset.skill || t.id === 'p-places')) { setTimeout(rerenderKeepFocus, 0); return; }
  if (t.dataset.rs && t.tagName === 'SELECT' && ST.model) { setPath(ST.model, t.dataset.rs, t.dataset.rst === 'num' ? +t.value : t.value); scheduleSave(); scheduleFit(); updateLive(); return; }
  if (t.id === 'ltVer' && t.value) {
    const doc = JOBS.get(JOB.key).letter, v = doc.versions.find((x) => x.id === t.value); if (!v) return;
    (async () => {
      await letterVersion('Before restoring a version', 'you'); LT.model = I.clone(v.resume);
      LT.notes = v.notes && Object.keys(v.notes).length ? I.clone(v.notes) : v.by === 'ai' ? { model: v.label.replace(/^Claude · /, '').split(' · ')[0] } : null;
      try { await putDoc('letter', JOB, LT.model, { notes: LT.notes || {} }); I.loadKit(); } catch (_) { letterSave(); }
      letterFit(); I.render(); I.toast(`Restored: ${v.label}`);
    })();
    return;
  }
  if (t.dataset.ltP && t.tagName === 'SELECT' && LT.model) { setPath(LT.model, t.dataset.ltP, t.value); letterSave(); letterFit(); return; }
  if (t.id === 'rsVer' && t.value) {
    const doc = JOBS.get(JOB.key).resume, v = doc.versions.find((x) => x.id === t.value); if (!v) return;
    (async () => {
      await saveVersion('Before restoring a version', 'you'); ST.model = I.clone(v.resume);
      ST.notes = v.notes && Object.keys(v.notes).length ? I.clone(v.notes) : v.by === 'ai' ? { model: v.label.replace(/^Claude · /, '').split(' · ')[0] } : null; ST.trimmed = null;
      try { await putDoc('resume', JOB, ST.model, { notes: ST.notes || {} }); I.loadKit(); } catch (_) { scheduleSave(); }
      scheduleFit(); I.render(); I.toast(`Restored: ${v.label}`);
    })();
    return;
  }
  if (t.id === 'pfFile' && t.files && t.files[0]) {
    t.files[0].text().then((txt) => { const d = JSON.parse(txt); if (!d || !d.basics) throw new Error('bad'); P.data = normProfile(d); saveProfile(true); I.render(); I.toast('Profile imported (the previous one is in data/backups/profile)'); }).catch(() => I.toast('That is not a profile JSON file.'));
    return;
  }
  if (t.dataset.aiModel) return aiConfig({ models: { [t.dataset.aiModel]: t.value } }, 'Model saved');
  if (t.hasAttribute('data-ai-budget')) return aiConfig({ monthlyBudget: +t.value || 0 }, 'Budget saved');
  if (t.hasAttribute('data-ai-post')) return aiConfig({ includePosting: t.checked }, 'Saved');
  if (t.dataset.aiProv) return aiConfig({ providers: { [t.dataset.aiProv]: t.value } }, t.value === 'pro' ? 'This task now runs on your Claude Pro plan' : 'This task now runs on the API');
  if (t.hasAttribute('data-auto-an')) { I.S.settings.autoAnalyze = t.checked; AUTO.triedThisVisit = false; I.save(); I.render(); return I.toast(t.checked ? `Auto-analysis on: up to ${autoLimit()} listings a day` : 'Auto-analysis off'); }
  if (t.hasAttribute('data-auto-n')) { I.S.settings.autoAnalyzePerDay = Math.max(1, Math.min(20, Math.round(+t.value || 5))); I.save(); return; }
  if (t.hasAttribute('data-ai-fallback')) return aiConfig({ fallback: t.checked }, t.checked ? 'API fallback on' : 'API fallback off');
  if ((t.id === 'h1bFile' || t.id === 'lcaFile') && t.files && t.files[0]) return importData(t.id === 'lcaFile' ? 'lca' : 'h1b', t.files[0]);
  if (t.dataset.fitw) { I.S.settings.fitWeights = Object.assign({}, C.FIT_WEIGHTS, I.S.settings.fitWeights || {}, { [t.dataset.fitw]: Math.max(0, Math.min(100, +t.value || 0)) }); I.settingChanged('Match weights saved', false); }
});
/* Importing a DOL quarter or a USCIS file takes up to a minute. While it runs, the field shows a disabled button with
   a running timer (and blocks a second import); the result or the error stays in the field until the next import. */
const IMP = { kind: '', name: '', t0: 0, timer: 0, done: null, err: null };
function importData(kind, f) {
  if (IMP.kind) return I.toast('An import is already running. Wait for it to finish.');
  Object.assign(IMP, { kind, name: f.name, t0: Date.now(), done: null, err: null });
  IMP.timer = setInterval(() => { const el = document.getElementById('impClock'); if (el) el.textContent = impClock(); }, 1000);
  I.render();
  fetch(kind === 'lca' ? 'api/lca' : 'api/h1b', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(f.name) }, body: f })
    .then(async (r) => { let d = {}; try { d = await r.json(); } catch (e) { /* not JSON */ }
      if (!r.ok) throw new Error(d.error || `Import failed (HTTP ${r.status}).`);
      AI.status = d.status; await I.refreshFeed();
      const n = (x) => Number(x || 0).toLocaleString('en-US');
      IMP.done = { kind, text: kind === 'lca' ? `Imported ${f.name}: now ${d.lca.label}, ${n(d.lca.techFilings)} tech H-1B filings. Listings re-scored.` : `Imported ${f.name}: ${d.h1b.label}, ${n(d.h1b.employers)} employers. Listings re-scored.` };
      I.toast(kind === 'lca' ? 'DOL filings imported' : 'USCIS data imported'); })
    .catch((e) => { IMP.err = { kind, text: e.message === 'Failed to fetch' ? 'The local server did not answer. Is it still running?' : e.message }; I.toast('Import failed'); })
    .finally(() => { clearInterval(IMP.timer); IMP.kind = ''; I.render(); });
}
const impClock = () => { const s2 = Math.floor((Date.now() - IMP.t0) / 1000); return `${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, '0')}`; };
/* The field's button and its status line, shared by both imports. */
function importControls(kind, label, cls) {
  const busy = IMP.kind === kind, other = IMP.kind && !busy;
  const btn = busy ? `<button class="btn sm busy" type="button" disabled><span class="an-spin" aria-hidden="true"></span>Reading ${esc(IMP.name)}… <span id="impClock" class="mono">${impClock()}</span></button>`
    : `<button class="btn sm${cls ? ' ' + cls : ''}" type="button" data-ai="${kind}pick"${other ? ' disabled' : ''}>${label}</button>`;
  const msg = busy ? `<span class="sub imp-st">${kind === 'lca' ? 'A full quarter takes about a minute. Keep this window open; you can use other pages meanwhile.' : 'This takes a few seconds.'}</span>`
    : IMP.err && IMP.err.kind === kind ? `<span class="imp-st imp-err">${esc(IMP.err.text)} <button class="btn xs" type="button" data-ai="${kind}pick">Try again</button></span>`
    : IMP.done && IMP.done.kind === kind ? `<span class="imp-st imp-ok">${esc(IMP.done.text)}</span>` : '';
  return { btn, msg: `<div class="imp-row" role="status" aria-live="polite">${msg}</div>` };
}
window.addEventListener('beforeunload', (e) => { if (IMP.kind) { e.preventDefault(); e.returnValue = ''; } });
async function aiConfig(patch, msg) { try { AI.status = await api('POST', 'api/ai/config', patch); I.toast(msg); I.render(); } catch (e) { I.toast(e.message); } }
document.addEventListener('click', async (e) => {
  const t = e.target;
  const pfa = t.closest('[data-pfa]'); if (pfa) { e.preventDefault(); return profileAction(pfa.dataset.pfa, pfa); }
  const toc = t.closest('[data-pftoc]'); if (toc) { e.preventDefault(); history.replaceState(history.state, '', '#profile/' + toc.dataset.pftoc); rProfile.scrolled = true; I.render(); window.scrollTo(0, 0); const h = document.querySelector('#s-' + toc.dataset.pftoc + ' h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } return; }
  const jb = t.closest('[data-jb]'); if (jb) { e.preventDefault(); return jobAction(jb.dataset.jb); }
  const wl = t.closest('[data-wa-len]'); if (wl && JOB) { e.preventDefault(); const [id, v] = wl.dataset.waLen.split(':'), x = waList(JOB).find((y) => y.id === id); if (x) { x.len = +v; waSave(JOB); } return I.render(); }
  const wa = t.closest('[data-wa-act]'); if (wa && JOB) { e.preventDefault(); return waAction(JOB, wa.dataset.waAct, wa.dataset.id); }
  const mg = t.closest('[data-merge]');
  if (mg) { e.preventDefault(); const [k, d] = mg.dataset.merge.split('|').map((id) => I.S.apps.find((a) => a.id === id)); if (k && d) { I.checkpoint(); mergeDouble(k, d); UI.scoredRev++; I.save(true); render(); I.toast(`${k.company}: one record kept`, true); } return; }
  const fz = t.closest('[data-freeze]'); if (fz) { e.preventDefault(); const r = (DOCS.list || []).find((x) => x.key === fz.dataset.freeze); try { await api('POST', 'api/submitted', { key: fz.dataset.freeze, company: r ? r.company : '', role: r ? r.role : '' }); DOCS.list = null; await loadDocs(); I.toast('Recorded as the version you submitted'); I.render(); } catch (err) { I.toast(err.message); } return; }
  const sd = t.closest('[data-subdl]'); if (sd) { e.preventDefault(); return subDownload(sd.dataset.subdl); }
  const sc2 = t.closest('[data-subcmp]'); if (sc2) { e.preventDefault(); const v = submittedOf((JOBS.get(JOB.key) || {}).resume); if (v) I.openDialog(diffDialog(v), 'wide'); return; }
  const pt = t.closest('[data-rspane]'); if (pt) { setPane(pt.dataset.rspane, pt.closest('.rs-flag') ? 'review' : ''); return; }
  const zt = t.closest('[data-rszoom]'); if (zt) { ST.zoom = zt.dataset.rszoom; const cv = $('.rs-canvas'); if (cv) cv.classList.toggle('actual', ST.zoom === 'actual'); $$('[data-rszoom]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rszoom === ST.zoom || (ST.zoom !== 'actual' && b.dataset.rszoom === 'fit')))); fitPaper(); return; }
  const vd = t.closest('[data-vdiff]'); if (vd) { e.preventDefault(); const v = ((JOBS.get(JOB.key) || {}).resume.versions || []).find((x) => x.id === vd.dataset.vdiff); if (v) I.dlg.innerHTML = diffDialog(v); return; }
  const vr = t.closest('[data-vrestore]'); if (vr) { e.preventDefault(); const sel = $('#rsVer'); I.dlg.close(); if (sel) { sel.value = vr.dataset.vrestore; sel.dispatchEvent(new Event('change', { bubbles: true })); } return; }
  const gt = t.closest('[data-goto]'); if (gt) { e.preventDefault(); if (gt.hasAttribute('data-close') && I.dlg && I.dlg.open) I.dlg.close(); return goTo(gt.dataset.goto); }
  const jr = t.closest('[data-ans]'), jc = t.closest('[data-jcopy]') || (jr && !String(getSelection()) ? jr.querySelector('[data-jcopy]') : null);
  if (jc) {
    e.preventDefault(); const was = jc.dataset.was || (jc.dataset.was = jc.innerHTML);
    return I.copyText(jc.dataset.jcopy).then(() => { jc.textContent = 'Copied'; clearTimeout(jc._t); jc._t = setTimeout(() => { jc.innerHTML = was; }, 1400); }, () => I.toast('Copy failed'));
  }
  const at = t.closest('[data-anstab]'); if (at) { ST.ansTab = at.dataset.anstab; I.render(); const b = $(`[data-anstab="${ST.ansTab}"]`); if (b) b.focus(); return; }
  const rsa = t.closest('[data-rsa]'); if (rsa) { e.preventDefault(); return rsAction(rsa.dataset.rsa, rsa); }
  const lt = t.closest('[data-lt]'); if (lt) { e.preventDefault(); return letterAction(lt.dataset.lt, lt); }
  const sum = t.closest('.pf-entry > summary'); if (sum) { const d = sum.parentElement; P.open = Object.assign({}, P.open, { [d.dataset.eid]: !d.open }); return; }
  const ro = t.closest('[data-rsopen]'); if (ro) { for (const s of ST.model.sections) ST.sec[s.id] = ro.dataset.rsopen === 'all'; I.render(); const b = $('[data-rsopen]'); if (b) b.focus(); return; }
  const rsum = t.closest('.rs-sec > summary'); if (rsum) { const d = rsum.parentElement; ST.sec[d.dataset.sid] = !d.open; return; }
  const ai = t.closest('[data-ai]');
  if (ai) {
    const k = ai.dataset.ai;
    try {
      if (k === 'save') { const v = $('#aiKey').value.trim(); if (!v) return I.toast('Paste your API key first.'); AI.status = await api('POST', 'api/ai/key', { key: v }); I.render(); return I.toast('API key saved on your Mac'); }
      if (k === 'remove') {
        // Not undoable: ask for a second click, because the undo step does not hold it.
        if (!ai.dataset.armed) { ai.dataset.armed = '1'; ai.textContent = 'Click again to remove'; setTimeout(() => { if (ai.isConnected) { delete ai.dataset.armed; ai.textContent = 'Remove'; } }, 3000); return; }
        AI.status = await api('POST', 'api/ai/key', { key: '' }); I.render(); return I.toast('API key removed');
      }
      if (k === 'cccheck') { ai.disabled = true; AI.status = await api('POST', 'api/ai/claude-check', {}); I.render(); return I.toast(ccOK() ? 'Claude Code is ready with your Claude plan' : 'Claude Code is not ready yet'); }
      if (k === 'h1bpick') { const fi = $('#h1bFile'); fi.value = ''; return fi.click(); }
      if ((k === 'lcapick' || k === 'h1bpick') && IMP.kind) return I.toast('An import is already running. Wait for it to finish.');
      if (k === 'lcapick') { const fi = $('#lcaFile'); if (!fi) { location.hash = '#settings/sponsor'; return; } fi.value = ''; return fi.click(); }
      if (k === 'verify') { ai.disabled = true; const r = await api('POST', 'api/ai/verify', {}); const want = Object.values(AI.status.config.models); const miss = want.filter((m) => !r.models.includes(m)); return I.toast(miss.length ? `Key works, but these models are not available to it: ${miss.join(', ')}` : `Key works · ${r.models.length} models available`); }
    } catch (err) { I.toast(err.message); } finally { ai.disabled = false; }
  }
});
let rzPaper; window.addEventListener('resize', () => { clearTimeout(rzPaper); rzPaper = setTimeout(fitPaper, 100); });
