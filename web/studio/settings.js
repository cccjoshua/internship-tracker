/* Internship Tracker studio · Settings sections for Data check, LCA filings and Claude.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- Data check: wrong or stale data, each with its fix ---------- */
function dataChecks() {
  const S = I.S, F = I.F, out = [], today = new Date().toISOString().slice(0, 10), add = (sev, area, text, fix) => out.push({ sev, area, text, fix });
  const open = (a) => `<button class="btn xs" type="button" data-open="${esc(a.id)}">Edit application</button>`;
  // Applications
  const seen = new Map();
  for (const a of S.apps) {
    const h = a.history || [], ds = h.map((x) => x.d);
    if (['applied', 'oa', 'interview', 'offer', 'rejected', 'ghosted'].includes(a.status) && !h.some((x) => x.s === 'applied')) add('err', 'Applications', `${a.company}: ${I.LABEL[a.status]} but no applied date, so follow-ups and weekly counts miss it`, open(a));
    if (ds.some((d, i) => i && d < ds[i - 1])) add('warn', 'Applications', `${a.company}: status history dates are out of order`, open(a));
    if (a.status === 'saved' && a.deadline && a.deadline < today) add('warn', 'Applications', `${a.company}: still saved, but the deadline was ${I.fmt(a.deadline)}`, open(a));
    if (h.some((x) => x.d > today)) add('warn', 'Applications', `${a.company}: a status date is in the future`, open(a));
    const k = I.listingKey(a); if (seen.has(k)) add('err', 'Applications', `${a.company} · ${a.role}: tracked twice`, open(a)); else seen.set(k, a);
  }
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
    if (c.quiet.length) add('warn', 'Applications', `${plural(c.quiet.length, 'application')} applied with no reply for 30+ days: close them as No response so your rates stay honest`, '<button class="btn xs" type="button" data-action="cleanup">Clean up…</button>');
    if (c.unscored.length) add('info', 'Applications', `${plural(c.unscored.length, 'open application')} with no posting text saved, so no score`, '<button class="btn xs" type="button" data-action="cleanup">Review…</button>');
  }
  // Profile
  if (P.data) {
    const n = toConfirm(P.data).length; if (n) add('warn', 'Profile', `${plural(n, 'point')} not confirmed: Claude can’t use them`, '<button class="btn xs" type="button" data-goto="sec:basics">Review them</button>');
    const Sk = C.skillSet(P.data, {}), no = new Set((P.data.notYet || []).flatMap(C.splitTerms).map(C.nk));
    const manual = S.settings.skillsSource === 'manual'; // with Profile skills, the scorer and the Profile cannot disagree
    const bad = manual ? (S.settings.mySkills || []).filter((x) => no.has(C.nk(x))) : [];
    if (bad.length) add('err', 'Profile', `Ticked for listing scores but on your Do not claim list: ${bad.join(', ')}`, '<a class="btn xs" href="#profile/skills">Open Skills</a>');
    const unshown = manual ? (S.settings.mySkills || []).filter((x) => !C.claimable(x, Sk)) : [];
    if (unshown.length) add('info', 'Profile', `Ticked for listing scores but not in any Profile skill line or job: ${unshown.join(', ')}. Add them to a skill line if true, or untick them`, '<a class="btn xs" href="#profile/skills">Open Skills</a>');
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
    if (unread) add('info', 'Listings', `${plural(unread, 'listing')} could not be read (the career site blocked it), so skills, deadline and sponsorship come from the feed only`, '');
  }
  return out;
}
function dataCheckPanel() {
  if (!DOCS.list && !DOCS.loading) loadDocs();
  const L = dataChecks(), SEV = { err: ['bad', 'Fix'], warn: ['warn', 'Check'], info: ['', 'Note'] };
  const errs = L.filter((x) => x.sev === 'err').length, warns = L.filter((x) => x.sev === 'warn').length;
  return `<section class="panel" id="s-health"><h2>Data check <small>${L.length ? `${errs ? plural(errs, 'problem') : ''}${errs && warns ? ' · ' : ''}${warns ? plural(warns, 'thing') + ' to check' : ''}${!errs && !warns ? 'notes only' : ''}` : 'everything looks right'}</small></h2>
    <p class="sub">Checks your applications, resumes, Profile and listings for missing, contradictory or stale data. Runs every time you open this page; nothing is changed until you press a button.</p>
    ${L.length ? `<ul class="fixlist dcheck">${L.map((x) => `<li><span class="fix-w"><b><span class="dc-sev ${SEV[x.sev][0]}">${SEV[x.sev][1]}</span> ${esc(x.area)}</b><span class="fix-t">${esc(x.text)}</span></span><span class="fix-a">${x.fix}</span></li>`).join('')}</ul>` : '<p class="pos">No missing, contradictory or stale data found.</p>'}</section>`;
}
/* ---------- settings: DOL LCA filings (current sponsorship signal) ---------- */
function lcaField(m) {
  const n = (x) => Number(x || 0).toLocaleString('en-US'), lc = importControls('lca', 'Import a DOL quarter…');
  return `<div class="field" id="s-lca"><span>Recent H-1B filings <span class="hint">U.S. Department of Labor · the current signal that an employer sponsors software and data roles</span></span>
    <div class="row">${m.to ? `<span class="chip v-yes">${esc(m.label)}</span><span class="sub">${n(m.techFilings)} tech filings (SOC 15-) of ${n(m.filings)} certified H-1B filings · ${n(m.employers)} employers · ${esc((m.files || []).join(', ').replace(/_/g, ' '))}</span>` : '<span class="chip tag">Not imported</span><span class="sub">Listings use USCIS approvals only</span>'}
      ${lc.btn}<input type="file" id="lcaFile" accept=".xlsx,.csv" hidden></div>${lc.msg}
    <details class="why"><summary>How to import and what the number means</summary><ol class="jb-ul">
      <li>Open DOL’s <a href="https://www.dol.gov/agencies/eta/foreign-labor/performance" target="_blank" rel="noopener noreferrer">OFLC performance data</a> page, Disclosure Data, LCA Programs (H-1B, H-1B1, E-3).</li>
      <li>Download the newest quarter (for example LCA_Disclosure_Data_FY2026_Q4.xlsx). Files are large; import as many quarters as you like, a case is counted once.</li>
      <li>Import it here. Reading takes about a minute; every listing updates right away.</li></ol>
      <p class="sub">Counted: certified H-1B Labor Condition Applications in computer and math occupations (software, data, analytics: SOC 15-xxxx) in the 12 months up to the newest decision date. An LCA is filed before every H-1B petition, so it shows an employer sponsoring these roles now. It is not an approved visa and includes transfers and extensions, and a posting’s own words about sponsorship always override it.</p></details></div>`;
}
/* ---------- settings: Claude API ---------- */
function autoField(u) {
  const a = (u.byTask || {}).analyze, each = a && a.calls ? a.cost / a.calls : 0.002, lim = autoLimit(), L = autoLog(), on = !!I.S.settings.autoAnalyze;
  return `<div class="field"><span>Analyze top new listings automatically <span class="hint">off by default · ${prov('analyze') === 'pro' ? 'runs on Claude Pro (no API cost, shares your Pro limits, about a minute each)' : 'uses the API (analysis task)'}</span></span>
    <label class="switch"><input type="checkbox" data-auto-an ${on ? 'checked' : ''}> Each day, analyze the highest-ranked new listings that are not analyzed yet</label>
    <label class="field auto-n"><span>Listings per day <span class="hint">1–20</span></span><input type="number" min="1" max="20" step="1" data-auto-n value="${lim}"></label>
    <span class="hint">${prov('analyze') === 'pro' ? '' : `About ${money(each)} each${a && a.calls ? ` (your average over ${a.calls} analyses)` : ''}, so at most about ${money(each * lim * 30)} a month; the monthly budget above still applies to every call. `}Why: listing priority sees only the title and a few signals and often disagrees with Fit (see Insights), so the jobs at the top are worth reading in full. Skips listings with a hard block, unreadable text, or already analyzed.${on && L.keys.length ? ` Today: ${L.keys.length} of ${lim} done (${money(L.cost || 0)}).` : ''}</span></div>`;
}
function rSettings() {
  const st = AI.status;
  if (!st) return `<section class="panel" id="s-claude"><h2>Claude API</h2><p class="empty">Start the local server (python3 server.py) to use Claude features.</p></section>`;
  const c = st.config, u = st.usage, budget = c.monthlyBudget, pct = budget ? Math.min(100, u.spend / budget * 100) : 0;
  const models = Object.keys(st.prices);
  const sel = (task) => { const cur = c.models[task]; const all = models.includes(cur) ? models : [...models, cur]; return `<select data-ai-model="${task}">${all.map((m) => { const p = st.prices[m]; return `<option value="${m}" ${m === cur ? 'selected' : ''}>${esc(st.modelLabels[m] || m)}${p ? ` · $${p[0]} in / $${p[1]} out per M` : ''}</option>`; }).join('')}</select>`; };
  const cc = st.claudeCode || {}, ok = ccOK();
  const ccLine = !cc.found ? `<span class="chip v-no">Not installed</span><span class="sub">Install Claude Code, then sign in with your Pro account, to write resumes and letters on your plan.</span>`
    : !cc.loggedIn ? `<span class="chip v-no">Not signed in</span><span class="sub">Open Terminal, run <span class="kbd">claude</span> and sign in with your Claude Pro account.</span>`
      : !cc.subscription ? `<span class="chip v-no">${esc(cc.method)}</span><span class="sub">Signed in for API billing, not your plan. Run <span class="kbd">claude auth login</span> and choose your Claude account.</span>`
        : `<span class="chip v-yes">Ready</span><span class="sub">Claude Code ${esc(cc.version)} · ${esc(cc.method)}</span>`;
  const PROV = [['analyze', 'Job analysis', 'API recommended: ~$0.001, fast, guaranteed format'], ['tailor', 'Resume tailoring', 'Pro saves ~$0.04 each'], ['cover', 'Cover letters', 'Pro saves ~$0.03 each'], ['rewrite', 'Bullet and paragraph rewrites', 'API recommended: under $0.001 and faster']];
  const provSel = (k) => `<select data-ai-prov="${k}" aria-label="Who runs ${esc(k)}"><option value="api" ${c.providers[k] !== 'pro' ? 'selected' : ''}>Claude API · billed per token</option><option value="pro" ${c.providers[k] === 'pro' ? 'selected' : ''}>Claude Pro · via Claude Code, no API cost</option></select>`;
  return `<section class="panel" id="s-claude"><h2>Claude <small>who writes, API key, models and usage</small></h2>
    <div class="field"><span>Claude Pro through Claude Code</span><div class="row">${ccLine}<button class="btn sm ghost" type="button" data-ai="cccheck">Check again</button></div>
      <span class="hint">Runs on this Mac with your own Pro plan: no API charges, but it shares your Pro usage limits with claude.ai and takes about a minute. For your own use only.</span></div>
    <div class="field"><span>Who runs each task</span><div class="prov">${PROV.map(([k, l, hint]) => `<label class="field"><span>${l} <span class="hint">${hint}</span></span>${provSel(k)}</label>`).join('')}</div>
      <label class="switch"><input type="checkbox" data-ai-fallback ${c.fallback ? 'checked' : ''}> If Claude Pro is unavailable or at its usage limit, use the API instead (billed per token; off until you turn it on)</label>
      ${!ok && Object.values(c.providers).includes('pro') ? `<span class="hint warn-t">Claude Pro isn’t ready, so ${c.fallback && st.configured ? 'those tasks use the API for now' : 'those tasks are paused'}.</span>` : ''}</div>
    <div class="field"><span>API key</span>${st.configured ? `<div class="row"><span class="chip v-yes">Connected</span><span class="mono sub">sk-ant-…${esc(st.keyEnds)}${st.keySource === 'environment' ? ' · from ANTHROPIC_API_KEY' : st.keySource === 'keychain' ? ' · stored in your Mac’s Keychain' : ' · stored in data/secrets.json'}</span><button class="btn sm" type="button" data-ai="verify">Test (free)</button>${st.keySource === 'file' || st.keySource === 'keychain' ? '<button class="btn sm ghost danger" type="button" data-ai="remove">Remove</button>' : ''}</div>` : ''}
      <div class="copy"><input id="aiKey" type="password" autocomplete="off" placeholder="${st.configured ? 'Replace with a new key' : 'sk-ant-…'}" aria-label="Anthropic API key"><button class="btn" type="button" data-ai="save">Save key</button></div>
      <span class="hint">Create a key at console.anthropic.com. It stays on your Mac (in the Keychain; elsewhere in data/secrets.json, file mode 600, git-ignored) and is never sent to this page or anywhere except api.anthropic.com.</span></div>
    <div class="grid2"><label class="field"><span>Job analysis model</span>${sel('analyze')}<span class="hint">extraction is simple: the cheapest model is enough</span></label>
      <label class="field"><span>Resume tailoring model</span>${sel('tailor')}<span class="hint">writing quality matters most here</span></label>
      <label class="field"><span>Cover letter model</span>${sel('cover')}<span class="hint">about $0.03 per letter on Sonnet</span></label>
      <label class="field"><span>Bullet and paragraph rewrite model</span>${sel('rewrite')}</label>
      <label class="field"><span>Monthly budget (USD)</span><input type="number" min="0" max="1000" step="1" data-ai-budget value="${budget}"><span class="hint">checked before every API call: this month’s recorded cost + calls in progress + the new call’s worst case (full output limit) must fit. This app’s own limit, not an Anthropic billing cap; costs are estimates from the price table. 0 means no limit.</span></label></div>
    ${autoField(u)}
    <label class="switch"><input type="checkbox" data-ai-post ${c.includePosting ? 'checked' : ''}> Send a trimmed posting excerpt when tailoring (better wording, ~1.5K more input tokens)</label>
    <div class="field"><span>This month <span class="hint">${esc(u.month)} · estimated from token counts and list prices</span></span>
      <div class="share"><span class="prog ${pct >= 90 ? '' : 'done'}"><span style="width:${pct}%"></span></span>${money(u.spend)} of ${budget ? money(budget) : 'no limit'}</div>
      <table class="calib" tabindex="0"><thead><tr><th>Task</th><th>Calls</th><th>Via Pro</th><th>Input</th><th>Cached</th><th>Output</th><th>API cost</th><th>Saved by Pro</th></tr></thead><tbody>${Object.entries(u.byTask).map(([k, b]) => `<tr><td>${esc(st.taskLabels[k] || k)}</td><td class="n">${b.calls}</td><td class="n">${b.proCalls || 0}</td><td class="n">${(b.in + b.cacheWrite).toLocaleString('en-US')}</td><td class="n">${b.cacheRead.toLocaleString('en-US')}</td><td class="n">${b.out.toLocaleString('en-US')}</td><td class="n">${money(b.cost)}</td><td class="n">${b.saved ? money(b.saved) : '—'}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No calls yet this month.</td></tr>'}</tbody></table>
      ${u.recent.length ? `<details class="why"><summary>Last ${u.recent.length} calls · ${money(u.allTime)} all time</summary><ul class="snaps">${u.recent.map((r) => `<li><span class="mono">${esc(r.at.slice(5, 16).replace('T', ' '))}</span><span>${esc(st.taskLabels[r.task] || r.task)} · ${esc(r.target)}</span><span class="mono" style="margin-left:auto">${money(r.cost)}</span></li>`).join('')}</ul></details>` : ''}</div>
    <p class="empty">How tokens are saved: analysis uses the cheapest model on boilerplate-trimmed text and is cached per job; tailoring caches your profile (re-tailoring within 5 minutes reads it at a tenth of the price) and only sends confirmed points; rewrites send one bullet and its source facts; match and keyword scores run here without any call.</p></section>`;
}

/* ---------- settings: data the scores rely on, each in the pane about what it affects ---------- */
/* Sponsorship data: DOL filings (current) and USCIS approvals (past), the two records behind every H-1B count. */
function sponsorPanel() {
  const st = AI.status;
  if (!st) return `<section class="panel" id="s-sponsor"><h2>Sponsorship data</h2><p class="empty">Start the local server (python3 server.py) to import sponsorship data.</p></section>`;
  const h = st.h1b || {}, hc = importControls('h1b', 'Import a USCIS file…', 'ghost');
  return `<section class="panel" id="s-sponsor"><h2>Sponsorship data <small>the records behind every “H-1B filings” and “H-1B approvals” count</small></h2>
    <p class="sub">Two public records show whether an employer has sponsored software and data roles. Listing scores use the stronger of the two; neither is a promise for your role. Nothing here is downloaded on its own: import a new file when one is published (Data check tells you when yours is out of date).</p>
    ${lcaField(st.lca || {})}
    <div class="field"><span>USCIS H-1B approvals <span class="hint">past outcomes; the stronger of the two records counts in listing scores</span></span>
      <div class="row"><span class="chip ${h.label && h.label !== 'FY2023' ? 'v-yes' : 'tag'}">${esc(h.label || 'FY2023')}</span><span class="sub">${h.employers ? `${Number(h.employers).toLocaleString('en-US')} employers · imported ${esc((h.importedAt || '').slice(0, 10))}` : 'USCIS archive file: the last year USCIS published as a file'}</span>
        ${hc.btn}<input type="file" id="h1bFile" accept=".csv,.xlsx,.txt,text/csv" hidden></div>${hc.msg}
      <span class="hint">USCIS has not published an employer file after FY2023. If the <a href="https://www.uscis.gov/tools/reports-and-studies/h-1b-employer-data-hub" target="_blank" rel="noopener noreferrer">Employer Data Hub</a> offers a newer year as a full download (all employers, Excel or CSV), import it here.</span></div>
  </section>`;
}
/* Listings feed › Posting change checks (no Claude call) */
function postingChecksField() {
  const st = AI.status; if (!st) return '';
  const ch = st.changes || {};
  return `<div class="field"><span>Posting change checks <span class="hint">free · once a day, analyzed postings are re-read (no Claude call)</span></span>
      <span class="sub">${ch.lastRun ? `Last run ${esc(ch.lastRun)}: ${ch.checked} read, ${ch.changed} changed, ${ch.closed} closed.` : 'Runs after the next listings refresh.'}</span></div>`;
}
/* Scoring › Fit score weights (the job page’s match breakdown) */
function fitWeightsField() {
  const fw = Object.assign({}, C.FIT_WEIGHTS, I.S.settings.fitWeights || {});
  return `<div class="field"><span>Fit score weights ${I.eff(true)} <span class="hint">relative; the job page’s match breakdown</span></span><div class="weights" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr) 70px);max-width:720px">${C.FIT_KEYS.map((k) => `<label for="fw-${k}">${C.FIT_LABEL[k]}</label><input id="fw-${k}" type="number" min="0" max="100" step="5" data-fitw="${k}" value="${fw[k]}">`).join('')}</div></div>`;
}
