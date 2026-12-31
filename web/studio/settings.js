/* Internship Tracker studio · Settings sections for Data check, LCA filings and Claude.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- Data check: wrong or stale data, each with its fix ---------- */
function dataChecks() {
  const S = I.S, F = I.F, out = [], today = I.iso(new Date()), add = (sev, area, text, fix) => out.push({ sev, area, text, fix });
  const open = (a) => `<button class="btn xs" type="button" data-open="${esc(a.id)}">Edit application</button>`;
  // Applications
  const seen = new Map();
  for (const a of S.apps) {
    const h = a.history || [], ds = h.map((x) => x.d);
    if (['applied', 'oa', 'interview', 'offer', 'rejected', 'ghosted'].includes(a.status) && !h.some((x) => x.s === 'applied')) add('err', 'Applications', `${a.company}: ${I.LABEL[a.status]} but no applied date, so follow-ups and weekly counts miss it`, open(a));
    if (ds.some((d, i) => i && d < ds[i - 1])) add('warn', 'Applications', `${a.company}: status history dates are out of order`, open(a));
    if (a.status === 'saved' && a.deadline && a.deadline < today) add('warn', 'Applications', `${a.company}: still saved, but the deadline was ${I.fmt(a.deadline)}`, open(a));
    if (h.some((x) => x.d > today)) add('warn', 'Applications', `${a.company}: a status date is in the future`, open(a));
    const k = I.listingKey(a); if (seen.has(k) && !C.jobRef(a.url)) add('err', 'Applications', `${a.company} · ${a.role}: tracked twice`, open(a)); else seen.set(k, a);
  }
  for (const [keep, drop] of doubles()) add('err', 'Applications', `${keep.company} · ${keep.role}: the same job is tracked twice (also as “${drop.company}”), so totals count it twice`, `<button class="btn xs" type="button" data-merge="${esc(keep.id)}|${esc(drop.id)}" title="Keeps the ${esc(I.LABEL[keep.status] || keep.status)} record and moves over anything only the other one has">Keep one</button>`);
  // Documents
  if (DOCS.list) for (const r of DOCS.list) {
    const app = I.appForKey(r.key), d = r.resume;
    if (!d) continue;
    if (app && ['applied', 'oa', 'interview', 'offer'].includes(app.status) && !d.submittedAt) add('warn', 'Resumes', `${r.company}: applied, but no “Submitted” resume is recorded, so you can’t tell what the employer has`, `<button class="btn xs" type="button" data-freeze="${esc(r.key)}" title="Only if the current page is what you sent">Current page is what I sent</button>`);
    if (d.editedSinceSubmit && app && ['oa', 'interview'].includes(app.status)) add('warn', 'Resumes', `${r.company}: you have an ${app.status === 'oa' ? 'assessment' : 'interview'}, and the resume changed after you sent it. Prepare from the submitted version`, `<button class="btn xs" type="button" data-dl="resumesent:pdf:${esc(r.key)}">Download sent .pdf</button>`);
  }
  // Cleanup: long-quiet applications and open ones that cannot be scored
  if (I.cleanupLists) {
    const c = I.cleanupLists();
    if (c.quiet.length) add('warn', 'Applications', `${plural(c.quiet.length, 'application')} without a reply for ${quietLimit()}+ days: close the ones you have given up on`, '<button class="btn xs" type="button" data-action="cleanup">Clean up…</button>');
    if (c.unscored.length) add('info', 'Applications', `${plural(c.unscored.length, 'open application')} with no posting text saved, so no score`, '<button class="btn xs" type="button" data-action="cleanup">Review…</button>');
  }
  // Profile
  if (P.data) {
    const n = toConfirm(P.data).length; if (n) add('warn', 'Profile', `${plural(n, 'point')} not confirmed: Claude can’t use them`, '<button class="btn xs" type="button" data-goto="sec:basics">Review them</button>');
        const left = unfiledSkills();
    if (left.length) add('info', 'Profile', `Ticked in an older skill list but not in your Profile, so not counted: ${left.join(', ')}`, '<a class="btn xs" href="#profile/skills">Add or drop</a>');
  }
  // Listings feed
  const f = F.fetch;
  if (!f) add('warn', 'Listings', 'Listings have never been refreshed', '');
  else {
    const age = (Date.now() - new Date(f.at).getTime()) / 36e5;
    if (f.error) add('err', 'Listings', `The last refresh failed: ${f.error}`, '<a class="btn xs" href="#settings/search">Refresh settings</a>');
    else if (age > 26) add('warn', 'Listings', `Listings were last refreshed ${Math.round(age)} hours ago (the Mac may have been asleep or offline)`, '<a class="btn xs" href="#settings/search">Refresh now</a>');
    if (f.usingCache) add('warn', 'Listings', 'SimplifyJobs could not be reached at the last refresh, so an older copy of the feed was used', '');
    /* USCIS stopped publishing yearly employer files after FY2023, so an old USCIS year is not something you can fix.
       Current sponsorship comes from DOL's quarterly LCA files: ask for one when none is loaded or the newest is
       more than two quarters behind (DOL publishes about six weeks after each quarter ends). */
    const lm = (AI.status && AI.status.lca) || {}, DOL = '<a class="btn xs" href="https://www.dol.gov/agencies/eta/foreign-labor/performance" target="_blank" rel="noopener">Open DOL data ↗</a><button class="btn xs" type="button" data-ai="lcapick">Import file…</button>';
    const lagDays = lm.to ? (Date.now() - new Date(lm.to + 'T12:00:00').getTime()) / 864e5 : 0;
    if (AI.status && !lm.to) add('warn', 'Listings', `Sponsorship counts use USCIS approvals from ${f.h1b || 'FY2023'}, the last year USCIS published. Import DOL’s latest quarterly LCA file to see which employers filed for software and data H-1Bs in the last 12 months`, DOL);
    else if (lagDays > 200) add('warn', 'Listings', `The newest DOL filing data ends ${I.fmt(lm.to)}. A newer quarter is out; import it`, DOL);
    else if (lm.partial) add('info', 'Listings', `DOL filing counts cover ${lm.label}, less than 12 months. Import the earlier quarters of the same year for full-year counts`, DOL);
    const unread = F.listings.filter((l) => l.source === 'simplify' && !l.textRead).length;
    if (unread) add('info', 'Listings', `${plural(unread, 'listing')} could not be read (their sites do not show postings to other programs), so skills, deadline and sponsorship come from the feed only`, '');
  }
  return out;
}
const dataCheckCount = () => dataChecks().filter((x) => x.sev !== 'info').length;
function dataCheckPanel() {
  if (!DOCS.list && !DOCS.loading) loadDocs();
  const L = dataChecks(), SEV = { err: ['bad', 'Fix'], warn: ['warn', 'Check'], info: ['', 'Note'] };
  const errs = L.filter((x) => x.sev === 'err').length, warns = L.filter((x) => x.sev === 'warn').length;
  return `<section class="panel" id="s-health"><h2>Data check <small>${L.length ? `${errs ? plural(errs, 'problem') : ''}${errs && warns ? ' · ' : ''}${warns ? plural(warns, 'thing') + ' to check' : ''}${!errs && !warns ? 'notes only' : ''}` : 'everything looks right'}</small></h2>
    <p class="sub">Looks for missing or out-of-date information. Nothing changes until you press a button.</p>
    ${L.length ? `<ul class="fixlist dcheck">${L.map((x) => `<li><span class="fix-w"><b><span class="dc-sev ${SEV[x.sev][0]}">${SEV[x.sev][1]}</span> ${esc(x.area)}</b><span class="fix-t">${esc(x.text)}</span></span><span class="fix-a">${x.fix}</span></li>`).join('')}</ul>` : '<p class="pos">No missing, contradictory or stale data found.</p>'}</section>`;
}
/* ---------- settings: DOL LCA filings (current sponsorship signal) ---------- */
function lcaField(m) {
  const n = (x) => Number(x || 0).toLocaleString('en-US'), lc = importControls('lca', 'Import a Labor Department file…');
  return `<div class="field" id="s-lca"><span>Recent H-1B filings <span class="hint">last 12 months, U.S. Department of Labor</span></span>
    <div class="row">${m.to ? `<span class="chip v-yes">${esc(m.label)}</span><span class="sub">${n(m.techFilings)} tech filings (SOC 15-) of ${n(m.filings)} certified H-1B filings · ${n(m.employers)} employers · ${esc((m.files || []).join(', ').replace(/_/g, ' '))}</span>` : '<span class="chip tag">Not imported</span><span class="sub">Listings use the USCIS numbers below</span>'}
      ${lc.btn}<input type="file" id="lcaFile" accept=".xlsx,.csv" hidden></div>${lc.msg}
    <details class="why"><summary>How to import and what the number means</summary><ol class="jb-ul">
      <li>Open DOL’s <a href="https://www.dol.gov/agencies/eta/foreign-labor/performance" target="_blank" rel="noopener noreferrer">OFLC performance data ↗</a> page, Disclosure Data, LCA Programs (H-1B, H-1B1, E-3).</li>
      <li>Download the newest quarter (for example LCA_Disclosure_Data_FY2026_Q4.xlsx). Files are large; import as many quarters as you like, a case is counted once.</li>
      <li>Import it here. Reading takes about a minute; every listing updates right away.</li></ol>
      <p class="sub">Counted: certified H-1B Labor Condition Applications in computer and math occupations (software, data, analytics: SOC 15-xxxx) in the 12 months up to the newest decision date. An LCA is filed before every H-1B petition, so it shows an employer sponsoring these roles now. It is not an approved visa and includes transfers and extensions, and a posting’s own words about sponsorship always override it.</p></details></div>`;
}
/* ---------- settings: Claude API ---------- */
function autoField(u) {
  const a = (u.byTask || {}).analyze, each = a && a.calls ? a.cost / a.calls : 0.002, lim = autoLimit(), L = autoLog(), on = !!I.S.settings.autoAnalyze;
  return `<div class="field"><label class="switch"><input type="checkbox" data-auto-an ${on ? 'checked' : ''}> Each day, analyze the highest-ranked new listings that are not analyzed yet</label>
    <label class="field auto-n"><span>Listings per day <span class="hint">1–20</span></span><input type="number" min="1" max="20" step="1" data-auto-n value="${lim}"></label>
    <span class="hint">${prov('analyze') === 'pro' ? '' : `About ${money(each)} each${a && a.calls ? ` (your average over ${a.calls} analyses)` : ''}, at most ${money(each * lim * 30)} a month, within your limit. `}${on && L.keys.length ? ` Today: ${L.keys.length} of ${lim} done (${money(L.cost || 0)}).` : ''}</span></div>`;
}
function rSettings() {
  const st = AI.status;
  if (!st) return `<section class="panel" id="s-claude"><h2>Claude API</h2><p class="empty">Start the local server (python3 server.py) to use Claude features.</p></section>`;
  const c = st.config, u = st.usage, budget = c.monthlyBudget, pct = budget ? Math.min(100, u.spend / budget * 100) : 0;
  const models = Object.keys(st.prices);
  const sel = (task) => { const cur = c.models[task]; const all = models.includes(cur) ? models : [...models, cur]; return `<select data-ai-model="${task}">${all.map((m) => { const p = st.prices[m]; return `<option value="${m}" ${m === cur ? 'selected' : ''}>${esc(st.modelLabels[m] || m)}${p ? ` · $${p[0]} in / $${p[1]} out per M` : ''}</option>`; }).join('')}</select>`; };
  const cc = st.claudeCode || {}, ok = ccOK();
  const ccLine = !cc.found ? `<span class="chip tag">Not installed</span><span class="sub">Install Claude Code, then sign in.</span>`
    : !cc.loggedIn ? `<span class="chip tag">Not signed in</span><span class="sub">Run <span class="kbd">claude</span> in Terminal and sign in.</span>`
      : !cc.subscription ? `<span class="chip v-no">${esc(cc.method)}</span><span class="sub">Signed in for API billing, not your plan. Run <span class="kbd">claude auth login</span> and choose your Claude account.</span>`
        : `<span class="chip v-yes">Ready</span><span class="sub">Claude Code ${esc(cc.version)} · ${esc(cc.method)}</span>`;
  const PROV = [['analyze', 'Job analysis', 'API recommended: ~$0.001, fast, guaranteed format'], ['tailor', 'Resume tailoring', 'Pro saves ~$0.04 each'], ['cover', 'Cover letters', 'Pro saves ~$0.03 each'], ['rewrite', 'Bullet and paragraph rewrites', 'API recommended: under $0.001 and faster']];
  const provSel = (k) => `<select data-ai-prov="${k}" aria-label="Who runs ${esc(k)}"><option value="api" ${c.providers[k] !== 'pro' ? 'selected' : ''}>Claude API · billed per token</option><option value="pro" ${c.providers[k] === 'pro' ? 'selected' : ''}>Claude Pro · via Claude Code, no API cost</option></select>`;
  const pro = `<div class="field"><span>Claude Pro</span><div class="row">${ccLine}<button class="btn sm ghost" type="button" data-ai="cccheck">Check again</button></div>
      <span class="hint">Uses your own plan through Claude Code: no extra cost, about a minute per task.</span></div>`;
  return `<section class="panel" id="s-claude"><h2>Claude</h2><p class="sub">Claude reads postings and drafts resumes and letters. Connect either one; everything else works without it.</p>
    ${pro}
    <div class="field"><span>API key</span>${st.configured ? `<div class="row"><span class="chip v-yes">Connected</span><span class="mono sub">sk-ant-…${esc(st.keyEnds)}${st.keySource === 'environment' ? ' · from ANTHROPIC_API_KEY' : st.keySource === 'keychain' ? ' · stored in your Mac’s Keychain' : ' · stored in data/secrets.json'}</span><button class="btn sm" type="button" data-ai="verify">Test (free)</button>${st.keySource === 'file' || st.keySource === 'keychain' ? '<button class="btn sm ghost danger" type="button" data-ai="remove">Remove</button>' : ''}</div>` : ''}
      <div class="copy"><input id="aiKey" type="password" autocomplete="off" placeholder="${st.configured ? 'Replace with a new key' : 'sk-ant-…'}" aria-label="Anthropic API key"><button class="btn" type="button" data-ai="save">Save key</button></div>
      <span class="hint">Create one at console.anthropic.com. Kept on this computer, sent only to Anthropic.</span></div>
    <div class="field"><span>This month <span class="hint">${new Date(u.month + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span></span>
      <div class="share"><span class="prog ${pct >= 90 ? '' : 'done'}"><span style="width:${pct}%"></span></span>${money(u.spend)} of ${budget ? money(budget) : 'no limit'}</div></div>
    <label class="field"><span>Monthly limit (USD)</span><input type="number" min="0" max="1000" step="1" data-ai-budget value="${budget}"><span class="hint">Claude stops before you go over it. 0 means no limit.</span></label>
    ${more('ai-who', 'Which account does what', '', `    <div class="field"><span>Each task</span><div class="prov">${PROV.map(([k, l, hint]) => `<label class="field"><span>${l} <span class="hint">${hint}</span></span>${provSel(k)}</label>`).join('')}</div>
      <label class="switch"><input type="checkbox" data-ai-fallback ${c.fallback ? 'checked' : ''}> If Claude Pro is unavailable or at its usage limit, use the API instead (billed per use)</label>
      ${!ok && Object.values(c.providers).includes('pro') ? `<span class="hint warn-t">Claude Pro isn’t ready, so ${c.fallback && st.configured ? 'those tasks use the API for now' : 'those tasks are paused'}.</span>` : ''}</div>
`)}
    ${more('ai-model', 'Models', '', `<div class="grid2"><label class="field"><span>Job analysis</span>${sel('analyze')}</label><label class="field"><span>Resume tailoring</span>${sel('tailor')}</label>
      <label class="field"><span>Cover letters</span>${sel('cover')}</label><label class="field"><span>Rewrites</span>${sel('rewrite')}</label></div>
      <label class="switch"><input type="checkbox" data-ai-post ${c.includePosting ? 'checked' : ''}> Include the posting’s own words when tailoring (better wording, slightly higher cost)</label>`)}
    ${more('ai-auto', 'Analyze top listings automatically', I.S.settings.autoAnalyze ? 'on' : 'off', autoField(u))}
    ${more('ai-use', 'Usage in detail', '', `<div class="field"><table class="calib" tabindex="0"><thead><tr><th>Task</th><th>Calls</th><th>Via Pro</th><th>Input</th><th>Cached</th><th>Output</th><th>API cost</th><th>Saved by Pro</th></tr></thead><tbody>${Object.entries(u.byTask).map(([k, b]) => `<tr><td>${esc(st.taskLabels[k] || k)}</td><td class="n">${b.calls}</td><td class="n">${b.proCalls || 0}</td><td class="n">${(b.in + b.cacheWrite).toLocaleString('en-US')}</td><td class="n">${b.cacheRead.toLocaleString('en-US')}</td><td class="n">${b.out.toLocaleString('en-US')}</td><td class="n">${money(b.cost)}</td><td class="n">${b.saved ? money(b.saved) : '—'}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No calls yet this month.</td></tr>'}</tbody></table>
      ${u.recent.length ? `<details class="why"><summary>Last ${u.recent.length} calls · ${money(u.allTime)} all time</summary><ul class="snaps">${u.recent.map((r) => `<li><span class="mono">${esc(r.at.slice(5, 16).replace('T', ' '))}</span><span>${esc(st.taskLabels[r.task] || r.task)} · ${esc(r.target)}</span><span class="mono" style="margin-left:auto">${money(r.cost)}</span></li>`).join('')}</ul></details>` : ''}</div>`)}</section>`;
}

/* ---------- settings: data the scores rely on, each in the pane about what it affects ---------- */
/* Visa sponsorship: what a listing that does not sponsor costs, then DOL filings (current) and USCIS approvals (past), the two records behind every H-1B count. */
function sponsorPanel(rules) {
  const st = AI.status;
  if (!st) return `<section class="panel" id="s-sponsor"><h2>Visa sponsorship</h2>${rules}<p class="empty">Start the local server (python3 server.py) to import sponsorship data.</p></section>`;
  const h = st.h1b || {}, hc = importControls('h1b', 'Import a USCIS file…', 'ghost');
  return `<section class="panel" id="s-sponsor"><h2>Visa sponsorship</h2>
    ${rules}
    <h3 class="sub-h">Past sponsorship</h3>
    <p class="sub">Which employers have sponsored tech roles before, from two public records. Past sponsorship is a hint, not a promise. Data check tells you when a newer file is worth importing.</p>
    ${lcaField(st.lca || {})}
    <div class="field"><span>USCIS H-1B approvals <span class="hint">past years, USCIS</span></span>
      <div class="row"><span class="chip ${h.label && h.label !== 'FY2023' ? 'v-yes' : 'tag'}">${esc(h.label || 'FY2023')}</span><span class="sub">${h.employers ? `${Number(h.employers).toLocaleString('en-US')} employers · imported ${esc((h.importedAt || '').slice(0, 10))}` : 'USCIS archive file: the last year USCIS published as a file'}</span>
        ${hc.btn}<input type="file" id="h1bFile" accept=".csv,.xlsx,.txt,text/csv" hidden></div>${hc.msg}
      <span class="hint">USCIS has not published an employer file after FY2023. If the <a href="https://www.uscis.gov/tools/reports-and-studies/h-1b-employer-data-hub" target="_blank" rel="noopener noreferrer">Employer Data Hub ↗</a> offers a newer year as a full download (all employers, Excel or CSV), import it here.</span></div>
  </section>`;
}
/* Listings feed › Posting change checks (no Claude call) */
function postingChecksField() {
  const st = AI.status; if (!st) return '';
  const ch = st.changes || {};
  return `<div class="field"><span>Check saved postings for changes <span class="hint">free, once a day</span></span>
      <span class="sub">${ch.lastRun ? `Last run ${esc(ch.lastRun)}: ${ch.checked} read, ${ch.changed} changed, ${ch.closed} closed.` : 'Runs after the next listings refresh.'}</span></div>`;
}
/* Scoring › Fit score weights (the job page’s match breakdown) */
function fitWeightsField() {
  const fw = Object.assign({}, C.FIT_WEIGHTS, I.S.settings.fitWeights || {});
  return `<div class="field"><span>What counts in your match</span><div class="weights" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr) 70px);max-width:720px">${C.FIT_KEYS.map((k) => `<label for="fw-${k}">${C.FIT_LABEL[k]}</label><input id="fw-${k}" type="number" min="0" max="100" step="5" data-fitw="${k}" value="${fw[k]}">`).join('')}</div></div>`;
}
