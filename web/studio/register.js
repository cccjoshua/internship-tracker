/* Internship Tracker studio · Hooks into the page, listing analysis and housekeeping.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- register ---------- */
I.VIEWS.profile = ['Profile', () => 'The facts behind every resume and letter'];
I.VIEWS.docs = ['Documents', () => 'Your resumes and cover letters'];
I.R.docs = rDocs;
I.VIEWS.job = { get 0() { const J = resolveJob(curId()); return J ? J.company : 'Job'; }, 1: () => { const J = resolveJob(curId()); return J ? J.role : ''; },
  2: () => { const J = resolveJob(curId()); return J && J.app ? ['#' + (I.S.ui.layout === 'board' ? 'board' : 'table'), 'Applications'] : ['#inbox', 'New listings']; },
  tab: () => { const J = resolveJob(curId()), k = location.hash.split('/')[2]; return `${J ? J.company : 'Job'}${k && k !== 'overview' ? ' ' + ({ analyze: 'analysis', resume: 'resume', letter: 'cover letter', apply: 'application' }[k] || '') : ''}`.trim(); } };
I.R.profile = rProfile;
I.R.job = rJob;
I.HOOKS.settings = rSettings;
I.HOOKS.dataCheck = dataCheckPanel; I.HOOKS.dataCheckCount = dataCheckCount;
I.HOOKS.sponsorData = sponsorPanel;
I.HOOKS.postingChecks = postingChecksField;
I.HOOKS.profile = () => P.data;
/* Messages: who you are, and the confirmed Profile bullet that shows the most of what the posting asks for. */
/* `full` is the name as on your resume, "Joshua (Chia-Chun) Chang": what a recruiter searches their system for. */
I.HOOKS.profileIntro = () => {
  if (!P.data) return null; const b = P.data.basics || {}, e = (P.data.education || []).find((x) => !x.hidden) || {}, y = (String(e.end || '').match(/20\d\d/g) || []).pop();
  return { name: (b.name || '').replace(/\s*\(.*?\)\s*/, ' ').trim(), full: (b.name || '').trim(), school: e.org || '', degree: e.level ? e.level.replace(/^[MBA](?=[a-z])/, (c) => c.toLowerCase()) + '’s' : e.degree || '', program: e.degree || '',
    until: String(e.end || '').replace(/^\s*(?:expected|exp\.?)\s*/i, '').trim(), grad: !!(y && !/expected/i.test(e.end) && +y < new Date().getFullYear()) };
};
I.HOOKS.me = () => { if (!P.data) return null; const b = P.data.basics || {}; return Object.assign(I.HOOKS.profileIntro(), { email: b.email || '', phone: b.phone || '', linkedin: b.linkedin || '', github: b.github || '', signoff: (P.data.coverLetter || {}).signoff || '', full: (P.data.coverLetter || {}).signature || b.name || '' }); };
I.HOOKS.proofFor = (required, track) => (P.data ? C.proofOf(P.data, required, track).sentence : '');
/* Skills from the catalog you can claim (null until the Profile has loaded). */
I.HOOKS.profileSkills = () => (P.data ? C.profileCatalogSkills(P.data, I.S.settings) : null);
/* Listings for other degree levels (Bachelor's only for a Master's student) are left out of New listings. */
I.HOOKS.workCountries = () => (P.data && P.data.preferences ? P.data.preferences.workCountries || '' : '');
/* First-run checklist and setup (app/dialogs.js): what the Profile already answers, and saving the answers there. */
I.HOOKS.setup = () => { const p = P.data; if (!p) return {}; const pr = p.preferences || {};
  return { degree: pr.degreePursuing || '', graduation: pr.graduation || '', needs: pr.needsSponsorship, cptOpt: pr.cptOpt, citizen: pr.usCitizen,
    who: !!(pr.degreePursuing && pr.graduation && pr.needsSponsorship !== null && pr.needsSponsorship !== undefined), facts: ['experience', 'projects'].some((k) => (p[k] || []).some((e) => (e.points || []).some((x) => (x.text || '').trim()))) }; };
I.HOOKS.saveSetup = (patch) => { if (!P.data) return; Object.assign(P.data.preferences, patch); saveProfile(true); };
/* Skills ticked at setup become the Profile's first skill line; a Profile that has its own lines is left alone. */
I.HOOKS.saveSkills = (list) => {
  const p = P.data; if (!p || !list.length) return;
  const L = (p.skills = p.skills || []), own = L.filter((x) => (x.value || '').trim());
  if (own.length > 1 || (own.length === 1 && own[0].label !== 'Skills')) return;
  p.skills = [{ id: (own[0] || {}).id || sid(), label: 'Skills', value: list.join(', ') }]; saveProfile(true);
};
I.HOOKS.degreePursuing = () => (P.data && P.data.preferences ? P.data.preferences.degreePursuing || '' : '');
/* Eligibility of an analyzed job for the listing rows (computed from your Profile; null when not analyzed). */
I.HOOKS.verdictOf = (x) => {
  const k = I.kitOf(x); if (!k || !k.fitIn || !P.data) return null;
  try { return C.fit(P.data, k.fitIn, { settings: I.S.settings, role: x.role, track: x.track || x.t, skills: I.skillsNow() }); } catch (_) { return null; }
};
I.HOOKS.onApplied = async (a) => {
  const key = I.listingKey(a);
  try {
    const r = await api('POST', 'api/submitted', { key, company: a.company, role: a.role, url: a.url || '' });
    if (r.versions && (r.versions.resume || r.versions.letter)) {
      const st = JOBS.get(key); if (st) { try { const d = await api('GET', 'api/job?key=' + encodeURIComponent(key)); st.resume = d.resume; st.letter = d.letter; } catch (_) { /* shown on next load */ } }
      I.loadKit(); I.toast(`${a.company}: the resume${r.versions.letter ? ' and letter' : ''} you sent are saved as “Submitted”`); I.render();
    }
  } catch (_) { /* no documents for this job yet */ }
};
I.HOOKS.jobNav = () => { const J = resolveJob(curId()); return J && J.app ? 'apps' : 'inbox'; };
I.HOOKS.afterRender.push(() => {
  /* Stub mode (IAT_AI_STUB=1, for tests and the demo) must never be mistaken for real Claude output. */
  const on = !!(AI.status && AI.status.stub); let b = document.getElementById('stubBanner');
  if (on && !b) { b = document.createElement('div'); b.id = 'stubBanner'; b.className = 'stub-banner'; b.setAttribute('role', 'status'); b.textContent = window.IAT_DEMO || 'Demo mode: Claude replies are local stubs, no API cost.'; document.body.prepend(b); }
  if (!on && b) b.remove();
});
I.HOOKS.afterRender.push((v) => {
  const add = $('#addBtn'); if (add) add.hidden = !['dashboard', 'board', 'table', 'inbox'].includes(v);
  if (v === 'job' || v === 'profile') autosizeAll($('#view'));
  if (v !== 'docs' && DOCS.list && !DOCS.loading) DOCS.list = null; // reload fresh next time
  if (v === 'job') { fitPaper(); if (ST.model && !ST.fit) scheduleFit(); if (LT.model && !LT.fit) letterFit(); }
  if (v === 'profile' && P.focus) { const el = $(P.focus); P.focus = null; if (el) el.focus(); }
  if (v === 'profile') { const sub = location.hash.split('/')[1]; if (sub && !rProfile.scrolled) { rProfile.scrolled = true; const el = document.getElementById('s-' + sub); if (el) el.scrollIntoView({ block: 'start' }); } }
  if (v !== 'profile') rProfile.scrolled = false;
  applyGoto();
});
/* ---------- analyze listings from New listings (one or a few, one call each) ---------- */
I.HOOKS.aiReady = () => aiReady();
I.HOOKS.api = api;
/* Up to three postings at a time: each call waits mostly on the posting site and the model, so a batch of five takes about
   as long as two in a row. A billing or offline error stops new calls; the ones already running finish. */
I.HOOKS.analyzeListings = async (ls, progress) => {
  let n = 0, cost = 0, done = 0, next = 0, stop = '';
  const now = new Set(), ok = [], failed = [], failedIds = [], again = [], why = {}, here = () => ['inbox', 'board', 'table'].includes(I.route()), tell = (l) => !here() && I.toast(ls.length > 1 ? `Analyzing ${Math.min(done + 1, ls.length)} of ${ls.length}: ${l.company}…` : `Analyzing ${l.company}…`);
  const one = (l) => api('POST', 'api/ai/analyze', { key: I.listingKey(l), company: l.company, role: l.role, url: l.url, location: l.location || (l.locations || [])[0] || '' })
    .then((r) => { AI.status = r.status; n++; cost += (r.usage && r.usage.cost) || 0; });
  /* A passing failure (rate limit, server hiccup, timeout) is retried once at the end; a page that refuses us is not. */
  const passing = (e) => !e.status || e.status === 429 || e.status >= 500;
  const worker = async () => {
    while (!stop && next < ls.length && !(progress && progress.stopped && progress.stopped())) {
      const l = ls[next++]; tell(l); now.add(l.id); if (progress) progress(done, [], why, now);
      try { await one(l); ok.push(l.id); } catch (e) { if (e.status === 402 || e.offline) stop = e.message; else if (passing(e)) again.push(l); else { failed.push(l.company); failedIds.push(l.id); why[l.id] = e.message; } }
      done++; now.delete(l.id); if (progress) progress(done, failedIds.splice(0), why, now, ok);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, ls.length) }, worker));
  if (again.length && !stop) {
    I.toast(`Retrying ${again.length === 1 ? again[0].company : again.length + ' postings'} in a few seconds…`);
    await new Promise((r) => setTimeout(r, 4000));
    for (const l of again) { try { await one(l); ok.push(l.id); } catch (e) { failed.push(l.company); failedIds.push(l.id); why[l.id] = e.message; } }
    if (progress) progress(done, failedIds.splice(0), why, [], ok);
  }
  await I.loadKit();
  const need = !failed.length ? '' : failed.length > 2 ? `${failed.length} postings could not be read: paste their descriptions` : `${failed.join(' and ')} could not be read: paste the description`;
  I.toast([n ? `Analyzed ${n} for ${money(cost)}. The list is ranked by measured match` : '', need, stop && `Stopped: ${stop}`].filter(Boolean).join('. ') || 'Stopped before anything was read');
};

/* ---------- housekeeping for the dashboard ----------
   Documents and base resumes that state something the Profile does not back now. Read from the server at most every
   two minutes (the Documents page keeps its own fresh copy). */
const TODO = { list: null, loading: false, at: 0 };
/* Days a base resume was saved, for markers on the Insights chart (loaded once, like Documents). */
I.HOOKS.changeEvents = () => {
  if (!TB.docs && !TB.loading && P.server) loadBases();
  const out = [];
  for (const [t, d] of Object.entries(TB.docs || {})) for (const v of (d && d.versions) || []) if (v && v.at) out.push({ d: String(v.at).slice(0, 10), what: `${I.TRACK_NAME[t] || t} starting resume` });
  return out;
};
I.HOOKS.todo = () => {
  if (!P.data || !P.server) return [];
  if (!TODO.loading && (!TODO.list || Date.now() - TODO.at > 120000)) {
    TODO.loading = true;
    api('GET', 'api/studio/docs').then((l) => { TODO.list = l || []; }).catch(() => { TODO.list = TODO.list || []; })
      .finally(() => { TODO.loading = false; TODO.at = Date.now(); if (I.route() === 'dashboard') I.render(); });
  }
  const out = [], L = TODO.list || [];
  const inPlay = (r) => ['oa', 'interview'].includes((I.appForKey(r.key) || {}).status); // only when you may be asked about it soon
  const sent = L.filter((r) => r.resume && r.resume.submittedAt && inPlay(r) && staleCount(r.resume.submittedModel || r.resume.current));
  /* Only a draft you may still send: a saved job, or a listing that is still open. A draft for a job you closed, or one that
     left the feed without being saved, stays in Documents and asks for nothing. */
  const open = new Set(I.scored().map((l) => I.listingKey(l)));
  const toSend = (r) => { const a = I.appForKey(r.key); return a ? a.status === 'saved' : open.has(r.key); };
  const drafts = L.filter((r) => r.resume && !r.resume.submittedAt && toSend(r) && staleCount(r.resume.current));
  const bases = (I.S.settings.targets || I.TRACKS).filter((t) => tbDoc(t) && staleCount(tbDoc(t).current));
  /* Short company names ("TSMC - Taiwan Semiconductor…" → "TSMC"), so a tidy line stays two lines at most. */
  const shortCo = (c) => { const x = String(c || '').split(/\s+[-–(]\s*|,\s*|\s+Inc\.?$/)[0].trim() || String(c || ''); return x.length > 22 ? x.slice(0, 21) + '…' : x; };
  const names = (rs) => rs.slice(0, 3).map((r) => shortCo(r.company)).join(', ') + (rs.length > 3 ? ` +${rs.length - 3}` : '');
  /* A row each, named for the job, with what is wrong in plain words; Fix opens the sheet here instead of a list to search. */
  const check = (ref, name, m, then) => { const L = fixItems(m), n = L.length; out.push({ tone: 'warn', title: `${name}: ${linesText(n)}`, text: then || (n === 1 ? fixWhy(L[0]) : 'Your Profile does not show what they say.'), btn: `<button class="btn sm" type="button" data-fix="${I.esc(ref)}" aria-label="Fix the ${I.esc(name)}">Fix</button>` }); };
  for (const t of bases) check('base:' + t, `${I.TRACK_NAME[t] || t} starting resume`, tbDoc(t).current, 'New resumes for this role start from it.');
  for (const r of drafts.slice(0, 3)) check('job:' + r.key, `${shortCo(r.company)} resume`, r.resume.current);
  if (drafts.length > 3) out.push({ tone: 'warn', title: `${drafts.length - 3} more with lines to check`, text: names(drafts.slice(3)), href: '#docs', label: 'See them' });
  /* Informational, so it can be put away: OK hides it until another sent resume falls behind your Profile. */
  const sig = String(sent.length) + ':' + sent.map((r) => r.key || r.company + '|' + r.role).sort().join('|').split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(36);
  if (sent.length && I.S.settings.sentAck !== sig) out.push({ tone: 'info', title: `${plural(sent.length, 'sent resume')} ${sent.length === 1 ? 'differs' : 'differ'} from your Profile now`, text: `${names(sent)}. Read ${sent.length === 1 ? 'it' : 'them'} again before an interview.`,
    btn: `<span class="mini nowrap"><button class="btn sm ghost" type="button" data-action="sent-ack" data-sig="${sig}">OK</button><a class="btn sm" href="#docs">See which</a></span>` });
  /* Monthly Profile review (DESIGN.md §19): scores, eligibility and every resume come from the Profile, so a Profile
     untouched for 30 days asks for this term's courses, projects and skills. “Still accurate” waits another 30 days. */
  const touched = [P.data && P.data.updatedAt ? String(P.data.updatedAt).slice(0, 10) : '', I.S.settings.profileReviewed || ''].sort().pop();
  const ago = touched ? -I.daysFrom(touched) : null;
  if (ago !== null && ago >= 30) out.push({ tone: 'info', title: `Profile last updated ${ago} days ago`, text: 'Add this term’s courses, projects and skills.',
    btn: '<span class="mini nowrap"><button class="btn sm ghost" type="button" data-action="profile-ok">Still accurate</button><a class="btn sm" href="#profile">Review</a></span>' });
  return out;
};

/* Menus built on <details> (resume More): close when you click elsewhere or press Escape. */
document.addEventListener('click', (e) => { for (const d of document.querySelectorAll('details.rs-more[open]')) if (!d.contains(e.target)) d.open = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') for (const d of document.querySelectorAll('details.rs-more[open]')) { d.open = false; d.querySelector('summary').focus(); } });

/* ---------- optional: analyze the top new listings automatically ----------
   Off unless you turn it on (it spends API money). Once per day and page visit, the highest-ranked listings that are not
   analyzed yet, whose text the tracker could read and that have no hard block, are analyzed one at a time, up to your
   daily limit. The monthly budget is still checked by the server before every call; a budget stop ends the run. */
const AUTO = { running: false, triedThisVisit: false };
const autoLimit = () => Math.max(1, Math.min(20, +I.S.settings.autoAnalyzePerDay || 5));
function autoLog() {
  const today = I.iso(new Date()), L = I.S.settings.autoAnalyzeLog;
  return L && L.d === today ? L : { d: today, keys: [], cost: 0 };
}
function autoCandidates() {
  const done = new Set(autoLog().keys);
  /* Jobs outside the U.S. need a local work permit (CPT/OPT do not apply): skipped unless Profile lists that country. */
  const mine = String((P.data && P.data.preferences && P.data.preferences.workCountries) || '').toLowerCase();
  const reachable = (l) => { const f = C.foreignOnly(l.locations && l.locations.length ? l.locations : [l.location]); return !f || f.some((c) => mine.includes(c.toLowerCase())); };
  return I.visibleListings().filter((l) => l.kind === 'est' && !l.dup && !l.hardBlock && l.textRead !== false && l.url && !done.has(I.listingKey(l)) && !(I.kitOf(l) || {}).analyzed && reachable(l))
    .sort((a, b) => b.total - a.total);
}
async function autoAnalyze() {
  if (AUTO.running || AUTO.triedThisVisit || !I.S || !I.S.settings.autoAnalyze || !aiReady() || I.Store.mode !== 'file') return;
  AUTO.triedThisVisit = true;
  const log = autoLog(), left = autoLimit() - log.keys.length; if (left <= 0) return;
  const todo = autoCandidates().slice(0, left); if (!todo.length) return;
  AUTO.running = true; let n = 0, cost = 0, stop = '';
  for (const l of todo) {
    if (ST.busy) break;                                   // you started something yourself: leave the rest for next visit
    const key = I.listingKey(l);
    log.keys.push(key); I.S.settings.autoAnalyzeLog = log; I.save();
    try {
      const r = await api('POST', 'api/ai/analyze', { key, company: l.company, role: l.role, url: l.url, location: l.location || (l.locations || [])[0] || '' });
      AI.status = r.status; n++; cost += (r.usage && r.usage.cost) || 0;
    } catch (e) { if (e.status === 402 || e.offline) { stop = e.message; break; } /* unreadable posting: counted as tried */ }
  }
  log.cost = +(((log.cost || 0) + cost).toFixed(4)); I.S.settings.autoAnalyzeLog = log; I.save();
  AUTO.running = false;
  if (n) { await I.loadKit(); I.render(); }
  if (n || stop) I.toast(`${n ? `Analyzed ${n} top listing${n > 1 ? 's' : ''} automatically (${money(cost)}). They are ranked by their measured match.` : ''}${stop ? ' Stopped: ' + stop : ''}`);
}
I.HOOKS.afterRender.push((v) => { if (['inbox', 'dashboard'].includes(v) && I.S && I.S.settings.autoAnalyze && !AUTO.triedThisVisit) setTimeout(autoAnalyze, 1500); });

/* Revise box: keep the typed request across re-renders, fill it from an idea, send with the button or ⌘↵ / Ctrl+↵. */
function sendRevise() {
  const J = JOB, i = $('#rvIns'); if (!J || !i) return;
  const text = i.value.trim();
  if (!text) { i.focus(); return I.toast('Write what you want changed first.'); }
  if (ST.busy) return;
  const track = (ST.notes && ST.notes.track) || J.track;
  ST.revText = i.value;
  return runTailor(J, track, text, true);
}
document.addEventListener('input', (e) => { if (e.target.id === 'rvIns') ST.revText = e.target.value; });
document.addEventListener('submit', (e) => { if (e.target.id === 'rvForm') { e.preventDefault(); sendRevise(); } });
document.addEventListener('keydown', (e) => { if (e.target.id === 'rvIns' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendRevise(); } });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rv]'); if (!b) return;
  const i = $('#rvIns'); if (!i) return;
  const v = i.value.trim(), add = b.dataset.rv;
  i.value = v ? (v.replace(/[.;,\s]+$/, '') + '; ' + add.charAt(0).toLowerCase() + add.slice(1)) : add;
  ST.revText = i.value; i.focus(); i.setSelectionRange(i.value.length, i.value.length);
});

window.IATStudio = { boot: async () => { await Promise.all([loadProfile(), refreshStatus()]); loadBases(); }, get P() { return P; }, get ST() { return ST; }, baseResume, fromAI, resumeText };
