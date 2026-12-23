/* Internship Tracker page · Employer checks, the watchlist and the Dashboard.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- employer checks (E-Verify you confirmed on USCIS's search; H-1B cap) ---------- */
const EV_SEARCH = 'https://bigdataanalyticspub-sb.uscis.dhs.gov/views/E-VerifyEmployerSearch_17259895596010/Dashboard?:embed=y&:showVizHome=no&:toolbar=bottom';
const empOf = (company) => C.employerFacts(S.settings, company);
const pathFor = (l) => C.pathOf(l, empOf(l && l.company));
/* "A path to stay" strategy: listings you could intern at but not stay after leave today's queue and Top priority. */
const stayOnly = () => S.settings.strategy === 'stay';
const staysOk = (l) => { const p = pathFor(l); return !p || !['unlikely', 'blocked'].includes(p.level); };
/* Short facts for rows and the job page: only what changes a decision (enrolled, not found, cap-exempt). */
/* ---------- Watchlist (DESIGN.md §15) ----------
   Companies whose internships you want the moment they open (Simplify's open alerts, Trackr's opening dates). Stored
   in settings.watch by employer key, so it merges per field like the other employer facts and undoes with ⌘Z. A
   company counts as open when the feed has a listing from it that is not already in your Applications. */
const watchOf = () => S.settings.watch || {};
const watchKeyOf = (company) => C.employerKey(company);
const watched = (company) => { const k = watchKeyOf(company); return !!(k && watchOf()[k]); };
function watchOpen(key) { return visibleListings().filter((l) => !l.dup && watchKeyOf(l.company) === key); }
function watchRows() {
  return Object.entries(watchOf()).map(([k, w]) => { const open = watchOpen(k), n = w.opens ? daysFrom(w.opens) : null; return { k, w, open, n }; })
    .sort((x, y) => (y.open.length > 0) - (x.open.length > 0) || (x.n ?? 1e9) - (y.n ?? 1e9) || x.w.name.localeCompare(y.w.name));
}
function setWatch(name, patch) {
  const k = watchKeyOf(name); if (!k) return;
  checkpoint(true);
  const m = Object.assign({}, watchOf());
  if (patch === null) delete m[k]; else m[k] = Object.assign({ name, added: iso(TODAY) }, m[k] || {}, patch, { name: (patch && patch.name) || (m[k] && m[k].name) || name });
  S.settings.watch = m; save(); render();
}
function watchDialog(name) {
  const k = name ? watchKeyOf(name) : '', w = (k && watchOf()[k]) || {};
  openDialog(`<form class="mbody" id="watchForm" method="dialog" novalidate><h2 id="dlgTitle">${w.name ? 'Edit watched company' : 'Watch a company'}</h2>
    <p class="sub">When the listings feed has a new internship from this company, the Dashboard and New listings say it is open. Most large tech companies open Summer internships between July and September, so apply in the first week.</p>
    <div class="dgrid"><label class="field full"><span>Company</span><input id="wName" type="text" required autocomplete="off" value="${esc(w.name || name || '')}" placeholder="e.g. Northwind Robotics"></label>
      <label class="field"><span>Usually opens <span class="hint">optional</span></span><input id="wOpens" type="date" value="${esc(w.opens || '')}"></label>
      <label class="field"><span>Careers page <span class="hint">optional</span></span><input id="wUrl" type="url" value="${esc(w.url || '')}" placeholder="https://"></label>
      <label class="field full"><span>Note <span class="hint">optional</span></span><textarea id="wNote" class="one" rows="1" placeholder="e.g. STEP program; ask Priya for a referral">${esc(w.note || '')}</textarea></label></div>
    <div id="wErr" class="err" hidden role="alert"></div>
    <div class="mfoot">${w.name ? '<button class="btn ghost danger" type="button" data-watch-rm>Stop watching</button>' : ''}<span class="spacer"></span><button class="btn ghost" type="button" data-close-dlg>Cancel</button><button class="btn primary" type="submit">${w.name ? 'Save' : 'Watch'}</button></div></form>`);
  const f = $('#watchForm');
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nm = $('#wName').value.trim(), url = safeUrl($('#wUrl').value.trim());
    if (!nm) { const e2 = $('#wErr'); e2.textContent = 'Enter the company name.'; e2.hidden = false; $('#wName').setAttribute('aria-invalid', 'true'); return $('#wName').focus(); }
    if ($('#wUrl').value.trim() && !url) { const e2 = $('#wErr'); e2.textContent = 'The careers page needs to be a full web address (https://…).'; e2.hidden = false; return $('#wUrl').focus(); }
    if (k && watchKeyOf(nm) !== k) setWatch(w.name, null);
    S.ui.sec = Object.assign({}, S.ui.sec, { watch: true });
    setWatch(nm, { name: nm, opens: $('#wOpens').value, url: url || '', note: $('#wNote').value.trim() });
    dlg.close(); toast(`Watching ${nm}`, true);
  });
  const rm = f.querySelector('[data-watch-rm]'); if (rm) rm.addEventListener('click', () => { setWatch(w.name, null); dlg.close(); toast(`Stopped watching ${w.name}`, true); });
  setTimeout(() => $(name ? '#wOpens' : '#wName').focus(), 0);
}
function watchSection() {
  const rows = watchRows(); if (!rows.length) return '';
  const nOpen = rows.filter((r) => r.open.length).length, isOpen = (S.ui.sec || {}).watch !== undefined ? S.ui.sec.watch : false;
  const status = (r) => r.open.length ? `<b class="pos">Open now</b> · ${plural(r.open.length, 'listing')}`
    : r.n === null ? '<span class="sub">Not open yet</span>'
      : r.n > 0 ? `<span class="${r.n <= 7 ? 'due soon' : 'sub'}">Usually opens ${fmt(r.w.opens)}${r.n <= 30 ? ` · in ${plural(r.n, 'day')}` : ''}</span>`
        : `<span class="due soon">Expected since ${fmt(r.w.opens)} · check the careers page</span>`;
  return `<section class="lsec watch-sec" aria-label="Watchlist"><div class="lsec-hrow"><button class="lsec-h" type="button" data-sec="watch" aria-expanded="${isOpen}">Watchlist <span class="cnt">${rows.length}</span><span class="hint">${nOpen ? `${nOpen} open now` : 'companies you want the moment they open'}</span><span class="car" aria-hidden="true">›</span></button></div>
    ${isOpen ? `<ul class="watch-l">${rows.map((r) => `<li><span class="w-main"><b>${esc(r.w.name)}</b>${r.w.note ? `<span class="sub">${esc(r.w.note)}</span>` : ''}</span><span class="w-st">${status(r)}</span>
      <span class="w-acts">${r.open.length ? `<button class="btn sm" type="button" data-watch-show="${esc(r.w.name)}">Show listings</button>` : ''}${safeUrl(r.w.url) ? `<a class="btn sm plain" href="${esc(safeUrl(r.w.url))}" target="_blank" rel="noopener">Careers page ↗</a>` : ''}<button class="btn sm ghost icon more-btn" type="button" data-watch-edit="${esc(r.w.name)}" aria-label="Edit ${esc(r.w.name)}" title="Edit"><svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.4"></circle><circle cx="8" cy="8" r="1.4"></circle><circle cx="12.5" cy="8" r="1.4"></circle></svg></button></span></li>`).join('')}</ul>
      <div class="w-foot"><button class="btn sm plain" type="button" data-action="watch-add">+ Watch a company</button></div>` : ''}</section>`;
}
/* Dashboard: one line per watched company that has opened, or whose usual opening date is within a week or passed. */
function watchTidy() {
  const out = [];
  for (const r of watchRows()) {
    if (r.open.length) out.push({ tone: 'ok', html: `<b>${esc(r.w.name)}</b> is open: ${plural(r.open.length, 'new listing')} in the feed.`, btn: `<button class="btn sm" type="button" data-watch-show="${esc(r.w.name)}">Show listings</button>` });
    else if (r.n !== null && r.n <= 7 && r.n >= -21) out.push({ tone: 'info', html: `<b>${esc(r.w.name)}</b> ${r.n >= 0 ? `usually opens ${r.n === 0 ? 'today' : 'in ' + plural(r.n, 'day')}` : `was expected to open ${fmt(r.w.opens)}`}; nothing in the feed yet.`, btn: safeUrl(r.w.url) ? `<a class="btn sm" href="${esc(safeUrl(r.w.url))}" target="_blank" rel="noopener">Careers page ↗</a>` : `<button class="btn sm" type="button" data-watch-edit="${esc(r.w.name)}">Add careers page</button>` });
  }
  return out;
}
function empTags(company) {
  const f = empOf(company), t = [];
  if (f.everify === 'yes') t.push(['pos', 'E-Verify', `Enrolled in E-Verify (you checked ${fmt(f.everifyAt)}): eligible for the STEM OPT extension`]);
  else if (f.everify === 'no') t.push(['warn', 'Not in E-Verify', `Not found in USCIS's E-Verify search (you checked ${fmt(f.everifyAt)}): the STEM OPT extension needs an enrolled employer`]);
  if (f.cap === 'exempt') t.push(['pos', 'Cap-exempt', 'H-1B petitions outside the lottery (you confirmed)']);
  else if (f.cap === 'likely') t.push(['pos', 'Likely cap-exempt', 'A university or college files H-1B petitions outside the lottery. For-profit schools are not exempt: confirm with the employer']);
  if (watched(company)) t.push(['watch', 'Watching', 'On your Watchlist (New listings)']);
  return t;
}
const empTagsHtml = (company) => empTags(company).map(([c, l, tip]) => `<span class="emp-tag ${c}" title="${esc(tip)}">${esc(l)}</span>`).join('');
const legalRecords = (sp) => [typeof sp.h1b === 'number' ? `${sp.h1b.toLocaleString('en-US')} H-1B approvals` : 'no H-1B approvals found', typeof sp.lca === 'number' ? `${sp.lca.toLocaleString('en-US')} tech H-1B filings` : ''].filter(Boolean).join(' · ');
function setEmployer(company, patch) {
  const k = C.employerKey(company); if (!k) return;
  checkpoint(true);
  const m = Object.assign({}, S.settings.employers || {}), cur = Object.assign({}, m[k] || {}, { name: company });
  for (const [f, v] of Object.entries(patch)) { if (v) cur[f] = v; else delete cur[f]; }
  if (Object.keys(cur).some((x) => x !== 'name')) m[k] = cur; else delete m[k];
  S.settings.employers = m; UI.scoredRev = (UI.scoredRev || 0) + 1; save(); render();
}
function employerChecks(company, item) {
  if (!company) return '';
  const p = item ? C.pathOf(item, empOf(company)) : null;
  const f = empOf(company), co = esc(company), set = (v, label, cls) => `<button class="btn xs ${cls || 'plain'}" type="button" data-emp="${co}" data-emp-set="${v}">${label}</button>`;
  const ev = f.everify === 'yes' ? '<b class="pos">Enrolled</b>' : f.everify === 'no' ? '<b class="warn">Not found</b>' : '<span class="sub">Not checked</span>';
  const cap = f.cap === 'exempt' ? '<b class="pos">Cap-exempt</b> <span class="sub">· you confirmed</span>'
    : f.cap === 'subject' ? 'Lottery (cap-subject) <span class="sub">· you confirmed</span>'
    : f.cap === 'likely' ? '<b class="pos">Likely cap-exempt</b> <span class="sub">· from the name; for-profit schools are not exempt</span>'
    : '<span class="sub">Lottery, unless it is a university, an affiliated nonprofit or a nonprofit research organization</span>';
  const lv = item && C.wageLevelSummary(item.lcaLevels);
  return `<details class="pk-sec emp-ck"${UI.authOpen ? ' open' : ''}><summary><h3>Work authorization</h3><span class="sub">${p ? esc(p.label) : 'E-Verify, H-1B cap, legal name'}</span></summary>${p ? `<div class="path-line path-${p.level}"><b>After the internship: ${esc(p.label)}</b><span class="sub">${esc(p.reasons.join(' · '))}</span></div>` : ''}
    <div class="emp-row"><span class="emp-l" title="The name the employer files under. H-1B, LCA and E-Verify records use it">Legal name</span><span class="emp-v">${f.legal ? `${esc(f.legal)}${f.sp ? `<span class="sub"> · ${esc(legalRecords(f.sp))}</span>` : ''}` : '<span class="sub">Same as listed</span>'}</span>
      <span class="emp-a"><form class="emp-legal" data-legal-for="${co}" hidden><input type="text" name="legal" value="${esc(f.legal || '')}" placeholder="e.g. Lucid USA, Inc." aria-label="Legal name of ${co}" autocomplete="off"><button class="btn xs primary" type="submit">Look up</button><button class="btn xs plain" type="button" data-legal-cancel>Cancel</button></form><button class="btn xs plain" type="button" data-legal-edit>${f.legal ? 'Change' : 'Set legal name'}</button>${f.legal ? set('legal:', 'Clear') : ''}</span></div>
    <div class="emp-row"><span class="emp-l" title="The 24-month STEM OPT extension needs an employer enrolled in E-Verify">E-Verify</span><span class="emp-v">${ev}${f.everifyAt ? `<span class="sub"> · checked ${esc(fmt(f.everifyAt))}</span>` : ''}</span>
      <span class="emp-a"><button class="btn xs" type="button" data-evcheck="${esc(f.legal || company)}">Check on USCIS ↗</button>${f.everify !== 'yes' ? set('everify:yes', 'Enrolled') : ''}${f.everify !== 'no' ? set('everify:no', 'Not found') : ''}${f.everify ? set('everify:', 'Clear') : ''}</span></div>
    <div class="emp-row"><span class="emp-l" title="Universities, their affiliated nonprofits and nonprofit research organizations file H-1B petitions outside the lottery">H-1B cap</span><span class="emp-v">${cap}</span>
      <span class="emp-a">${f.cap !== 'exempt' ? set('cap:exempt', 'Exempt') : ''}${f.cap !== 'subject' ? set('cap:subject', 'Lottery') : ''}${f.capSource === 'you' ? set('cap:', 'Clear') : ''}</span></div>
    <details class="why"><summary>How to check E-Verify</summary><p class="hint">In the USCIS search, type the name first, then set Date Enrolled to Last 40 years. Employers enroll under their legal name, so “not found” is not proof until you have tried it.</p></details>${lv ? `<p class="hint">${esc(lv.text)}</p>` : ''}<p class="hint">Saved for every job at ${co}.</p></details>`;
}
document.addEventListener('toggle', (e) => { if (e.target && e.target.classList && e.target.classList.contains('emp-ck')) UI.authOpen = e.target.open; }, true);
const visIcon = (s) => s === 'yes' ? '<span class="vis yes" title="Sponsors visa / CPT-OPT friendly" aria-label="Sponsors visa">✓</span>' : s === 'no' ? '<span class="vis no" title="No sponsorship" aria-label="No sponsorship">✕</span>' : '<span class="na-s" title="The posting does not say" aria-label="Unknown">—</span>';

/* The goal is on the chart when it is within twice the tallest week; further up it would squash the bars, so the sentence
   under the chart names it instead. */
const goalShown = (tallest, goal) => !!goal && goal <= Math.max(tallest * 2, 2);
/* Weekly chart drawn at the box's real pixel width, so labels stay 14px on any screen. */
function weekSvg(width) {
  const { wk, goalW } = UI.week || { wk: [], goalW: 0 }; if (!wk.length) return '';
  let nums = '';
  const N = wk.length, last = N - 1, hasR = wk.some((w) => 'r' in w);
    const dmx = Math.max(...wk.map((w) => Math.max(w.c, w.r || 0))), fits = goalShown(dmx, goalW), gTop = Math.max(goalW, UI.week.goalMax || 0), mx = fits ? Math.max(gTop, dmx) : dmx;
  /* A round top with room above the tallest bar for its number: steps of 1, 2, 5 or 10 (three gridlines). */
  const need = Math.max(dmx * 1.12, mx), step = [1, 2, 5, 10, 15, 20, 25, 50].find((s) => s * 2 >= need) || Math.ceil(need / 2 / 50) * 50, /* only a bar needs headroom, for its number */ top = Math.max(2, step * 2), goalIn = fits && gTop <= top;
  const W = Math.max(280, Math.round(width)), H = 170, L = 28, B = 24, T = 16, Rp = 6, pw = W - L - Rp, ph = H - B - T, bw = pw / N, y = (v) => T + ph - (v / top) * ph, narrow = bw < 62;
  const desc = `Applications sent per week over the last ${N} weeks: ${wk.map((w) => w.c).join(', ')}` + (UI.week.stacked ? `. Reached an assessment or interview: ${wk.map((w) => w.seg.adv).join(', ')}` : '') + (hasR ? `. Reached an assessment or interview: ${wk.map((w) => w.r).join(', ')}` : '');
  /* With selectable weeks the chart is a group of buttons, not a picture (an image cannot hold controls). */
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="${UI.week.stacked ? 'group' : 'img'}" aria-label="${desc}">`
    + '<defs><pattern id="iat-hatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="4.5" style="fill:var(--surface)"/><rect width="1.5" height="4.5" style="fill:var(--tertiary)"/></pattern>'
    + '<pattern id="iat-hatch-now" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="4.5" style="fill:var(--surface)"/><rect width="1.5" height="4.5" style="fill:var(--tint)"/></pattern></defs>';
  for (const g of [0, top / 2, top]) svg += `<line class="gl" x1="${L}" x2="${W - Rp}" y1="${y(g)}" y2="${y(g)}"/><text x="${L - 8}" y="${y(g) + 4}" text-anchor="end">${g}</text>`;
  if (goalIn && gTop > goalW) svg += `<rect class="goalband" x="${L}" y="${y(gTop)}" width="${pw}" height="${y(goalW) - y(gTop)}"/>`;
  const cx = (i) => L + bw * i + bw / 2;
  const stacked = UI.week && UI.week.stacked;
  wk.forEach((w, i) => {
    const bwid = Math.min(40, bw * 0.56), x = cx(i) - bwid / 2, h = ph * (w.c / top);
    if (stacked && w.c) {
      /* One week's applications, stacked by what has happened to them since (DESIGN.md §20). */
      let y0 = T + ph;
      const tip = `${w.c} sent the week of ${w.d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ` + OUTCOMES.filter(([o]) => w.seg[o]).map(([o, l]) => `${w.seg[o]} ${l.toLowerCase()}`).join(', ');
      const on = UI.week.sel === iso(w.d);
      svg += `<g class="stk${UI.week.sel && !on ? ' dim' : ''}${on ? ' on' : ''}" data-wk="${iso(w.d)}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${esc(tip)}. Show these applications."><title>${tip}</title><rect class="hit" x="${cx(i) - bw / 2 + 2}" y="${T}" width="${bw - 4}" height="${ph}" rx="4"/>`;
      for (const [o, , , fill] of OUTCOMES) { const n = w.seg[o]; if (!n) continue; const hh = ph * (n / top); y0 -= hh; svg += `<rect class="seg-${o}" x="${x}" y="${y0}" width="${bwid}" height="${Math.max(0, hh - 2)}" style="fill:${fill}"/>`; }
      svg += '</g>';
    } else svg += `<rect class="bar${i === last ? ' now' : ''}" x="${x}" y="${T + ph - h}" width="${bwid}" height="${h}" rx="2"><title>${w.c} sent${hasR ? ` · ${w.r} reached an assessment or interview` : ''}</title></rect>`;
    if (!w.c && i < last && stacked) nums += `<text class="val zero" x="${cx(i)}" y="${T + ph - 5}" text-anchor="middle">0</text>`; // a week without applications is a fact, not a gap in the data
    if (w.c) nums += `<text class="val" x="${cx(i)}" y="${T + ph - h - 5}" text-anchor="middle">${w.c}</text>`;
    if (bw >= 44 || (last - i) % 2 === 0) svg += `<text x="${cx(i)}" y="${H - 6}" text-anchor="middle">${i === last ? (narrow ? 'Now' : 'This week') : narrow ? `${w.d.getMonth() + 1}/${w.d.getDate()}` : w.d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</text>`;
  });
  if (hasR) {
    svg += `<polyline class="prog" fill="none" points="${wk.map((w, i) => `${cx(i)},${y(w.r)}`).join(' ')}"/>`;
    wk.forEach((w, i) => { if (w.r) svg += `<circle class="prog-d" cx="${cx(i)}" cy="${y(w.r)}" r="3"/>`; });
  }
  for (const m of (UI.week.marks || [])) { const x = cx(m.i) - bw / 2; svg += `<g class="mark"><title>${fmt(m.d)}: ${m.what.join(', ')} changed</title><line x1="${x}" x2="${x}" y1="${T - 4}" y2="${T + ph}"/><path d="M${x - 4} ${T - 10}h8l-4 6z"/></g>`; }
  if (goalIn) svg += `<line class="goal" x1="${L}" x2="${W - Rp}" y1="${y(goalW)}" y2="${y(goalW)}"/>`; // its label is in the legend, so it never sits on a bar's number
  return svg + nums + '</svg>'; // numbers last, with a halo in the card color, so the goal line never runs through one
}
function fitChart() {
  const box = $('#weekChart'); if (!box || !box.clientWidth) return;
  /* Redrawn at the real width: keep keyboard focus on the same week's bar. */
  const ae = document.activeElement, keep = ae && box.contains(ae) && ae.dataset ? ae.dataset.wk : UI.wkFocus || '';
  box.innerHTML = weekSvg(box.clientWidth); UI.wkFocus = '';
  if (keep) { const g = box.querySelector(`[data-wk="${keep}"]`); if (g) g.focus(); }
}

/* Get started: five steps to a first application. Each is done when the data says so, never when it was only opened. */
function startSteps() {
  const p = HOOKS.setup ? HOOKS.setup() : {}, sv = S.apps.length, an = S.apps.some((a) => (kitOf(a) || {}).analyzed), rs = S.apps.some((a) => (kitOf(a) || {}).resume);
  const first = savedApps()[0], job = first ? jobHref(first.id, 'analyze') : '#inbox';
  return [
    [!!p.who, 'Say who you are', 'Degree, graduation and work status decide which jobs are open to you.', '#profile/prefs', 'Add them'],
    [!!p.facts, 'Add your experience', 'Resumes and letters use only what is in your Profile.', '#profile/experience', 'Open Profile'],
    [sv > 0, 'Save a job', 'New listings are ranked for the roles you chose.', '#inbox', 'Browse listings'],
    [an && rs, 'Analyze it and build the resume', 'See what the posting asks for, with quotes, then tailor the resume.', job, first ? 'Open ' + first.company : 'Save a job first'],
    [false, 'Apply and mark it Applied', 'From then on the tracker counts your pace and tells you when to follow up.', job, first ? 'Open ' + first.company : 'Save a job first'],
  ];
}
function startList() {
  const L = startSteps(), done = L.filter((x) => x[0]).length, now = L.findIndex((x) => !x[0]);
  return `<section class="panel start"><h2>Get started <small>${done} of ${L.length} done</small></h2><span class="meter" aria-hidden="true"><i style="width:${done / L.length * 100}%"></i></span>
    <ol class="start-l">${L.map(([d, t, why, href, label], i) => `<li class="${d ? 'done' : i === now ? 'now' : ''}"${i === now ? ' aria-current="step"' : ''}><span class="st-n" aria-hidden="true">${d ? '✓' : i + 1}</span><div><b>${t}</b>${d ? '<span class="sr"> (done)</span>' : ''}${i === now ? `<p>${why}</p><a class="btn sm" href="${esc(href)}">${esc(label)}</a>` : ''}</div></li>`).join('')}</ol></section>`;
}
R.dashboard = () => {
  const A = S.apps, appliedA = A.filter((a) => reached(a, 'applied')), applied = appliedA.length;
  const replied = appliedA.filter((a) => ['oa', 'interview', 'offer', 'rejected'].some((s) => reached(a, s))).length;
  const intv = A.filter((a) => reached(a, 'interview')).length, offers = A.filter((a) => reached(a, 'offer')).length;
  const toApply = savedApps().length;
  const SMALL = 20, small = applied > 0 && applied < SMALL;
  const pct = (n, d) => d ? Math.round(n / d * 100) + '%' : '—';
  const smallNote = small ? ` · <span class="small" title="With fewer than ${SMALL} applications one reply moves this by ${Math.round(100 / applied)} points">small sample</span>` : '';
  const items = attentionItems();
  const urg = (i) => i.missed || (i.n < 0 && !i.fu) ? 'u-hot' : (i.fu || i.saved || i.n <= 3) ? 'u-soon' : '';
  /* Follow-ups: one visible action (copy the email); "Followed up" and "Snooze" sit in the row's ··· menu. */
  /* One action per follow-up, chosen by the situation: close it, write to the person you know, or find someone. */
  const me0 = HOOKS.profileIntro ? HOOKS.profileIntro() : null;
  const fuMain = (G) => G.close ? `<button class="btn sm" type="button" data-fu="close" data-id="${G.g[0].id}" title="Quiet for ${G.q} days${G.followed ? ' after a follow-up' : ''}: a message now rarely helps. Moves to Closed (No response); Undo is available">Close as no response</button>`
    : G.c && G.c.email ? `<button class="btn sm" type="button" data-fu="preview" data-id="${G.g[0].id}" title="Review the message to ${esc(G.c.email)}, then open it in Mail">Email ${esc((G.c.name || G.c.email).split(/[\s@]/)[0])}</button>`
    : `<a class="btn sm" href="${esc(`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(G.g[0].company + ' recruiter' + (me0 && me0.school ? ' ' + me0.school : ''))}`)}" target="_blank" rel="noopener noreferrer" title="LinkedIn people search: recruiters at ${esc(G.g[0].company)}${me0 && me0.school ? ' who went to ' + esc(me0.school) : ''}. Add the person as a contact, then email them from here">Find a recruiter ↗</a>`;
  const attActs = (i) => i.fu ? `<span class="mini">${fuMain(i.G)}<button class="btn sm ghost more" type="button" data-fu="more" data-id="${i.a.id}" aria-label="More for ${esc(i.a.company)}" aria-haspopup="menu"><svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><circle cx="3.5" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="12.5" cy="8" r="1.4"/></svg></button></span>`
    : i.debrief ? `<span class="mini"><button class="btn sm" type="button" data-open="${i.a.id}">Add notes</button></span>`
    : i.missed ? `<span class="mini"><span class="due hot">${dueText(i.n)}</span><button class="btn sm" type="button" data-missed="${i.a.id}">Mark missed</button></span>`
      : i.saved ? `<span class="mini">${appliedBtn(i.a)}<button class="btn sm" type="button" data-skip-app="${i.a.id}" title="You decided not to apply: moves to Closed (Withdrawn); Undo is available">Not applying</button><button class="btn sm ghost" type="button" data-fu="snooze" data-id="${i.a.id}">Keep 7d</button></span>`
        : i.stale ? `<span class="mini"><button class="btn sm" type="button" data-ghost="${i.a.id}">Close as no response</button><button class="btn sm ghost" type="button" data-fu="snooze" data-id="${i.a.id}">Keep</button></span>`
          : `<span class="due ${dueCls(i.n)}">${dueText(i.n)}</span>`;
  /* Today's three most useful follow-ups; the rest wait behind Show all. */
  const shown = UI.attnAll ? items : items.filter((i) => !i.fu || i.fuRank < 3).slice(0, 5);
  const todo = items.length ? `<ul class="todo">${shown.map((i) => `<li class="${urg(i)}${i.fu ? ' nokind' : ''}">${i.fu ? `<span class="sr">${i.kind}: </span>` : `<span class="kind">${i.kind}</span>`}${i.p ? `<button class="what" type="button" data-person-edit="${esc(i.p.id)}"><b>${esc(i.p.company || i.p.name || 'Contact')}</b><span>${esc(i.text)}</span></button>` : `<button class="what" type="button" data-peek="a:${i.a.id}" aria-controls="peek"><b>${esc(i.a.company)}</b><span>${esc(i.text)}${i.G && i.G.g.length > 1 ? '' : ' · ' + esc(i.a.role)}</span></button>`}${attActs(i)}</li>`).join('')}</ul>
    ${(() => { const nf = items.filter((i) => i.fu).length; const hid = items.length > shown.length || UI.attnAll; return hid || nf > 1 ? `<div class="panel-foot">${hid ? `<button class="btn sm ghost" type="button" data-action="attn-all">${UI.attnAll ? 'Show fewer' : `Show all ${items.length}`}</button>` : ''}${(() => { const G = fuGroups(), op = G.filter((x) => !x.close).flatMap((x) => x.g), cl = G.filter((x) => x.close).flatMap((x) => x.g); return `<span class="grow"></span>${cl.length > 1 || op.length > 1 ? `<button class="btn sm ghost" type="button" data-action="fu-bulk" aria-haspopup="menu">Do several at once ${CHEV_DOWN}</button>` : ''}`; })()}</div>` : ''; })()}` : `<p class="empty">Nothing due in the next 7 days.</p>`;
  const topS = +S.settings.topScore || 75;
  const best = visibleListings().filter((l) => !l.dup && action(l)[0] === 'now');
  const picks = queueList(), moreSaved = qMoreSaved(picks);
  /* Role on its own line (may be cut); the deadline and any warning on a line of their own, never cut. */
  const fitWarn = (x) => { const v = eligOf(x); return !v ? '' : v.verdict === 'blocked' ? '<span class="q-warn">Not eligible</span>' : v.total === null ? '<span class="q-note" title="The posting gives too few details to score your fit">Fit unknown</span>' : v.total < (+S.settings.minScore || 55) ? `<span class="q-note" title="Fit below your minimum in Settings › Scoring">Weak fit ${v.total}</span>` : ''; };
  const meta = (bits) => { const b = bits.filter(Boolean); return b.length ? `<span class="q-meta">${b.join('<span aria-hidden="true"> · </span>')}</span>` : ''; };
  const qli = (x) => x.kind === 'app'
    ? `<li class="qsaved${peekCls('a:' + x.a.id)}" data-ref="a:${x.a.id}">${savedBadge(x.a)}<button class="what" type="button" data-peek="a:${x.a.id}" aria-controls="peek" aria-expanded="${UI.peek === 'a:' + x.a.id}"><b>${esc(x.a.company)}<span class="sr">, saved</span></b><span>${esc(x.a.role)}</span>${meta([x.a.deadline ? `<span class="due ${dueCls(daysFrom(x.a.deadline))}">Apply by ${fmt(x.a.deadline)}</span>` : `Saved ${savedAgo(x.a)}`, fitWarn(x.a)])}</button>${acts(primaryFor('a:' + x.a.id), 'a:' + x.a.id, x.a.company)}</li>`
    : `<li class="${peekCls('l:' + x.l.id)}" data-ref="l:${esc(x.l.id)}">${ring(x.l.total, x.l.kind)}<button class="what" type="button" data-peek="l:${esc(x.l.id)}" aria-controls="peek" aria-expanded="${UI.peek === 'l:' + x.l.id}"><b>${esc(x.l.company)}</b><span>${esc(x.l.role)}</span>${meta([x.l.isNew ? '<span class="new-t">New</span>' : '', x.l.deadline ? dlTag(x.l.deadline) : '', x.l.permit ? `<span class="q-warn">Needs a ${esc(x.l.abroad.join(' / '))} work permit</span>` : '', !x.l.deadline && !x.l.permit ? esc(firstLoc(x.l.location) || '') : ''])}</button>${x.l.alsoAt ? `<button class="linkbtn q-also" type="button" data-watch-show="${esc(x.l.company)}">${x.l.alsoAt} more at ${esc(x.l.company)} ›</button>` : ''}${acts(primaryFor('l:' + x.l.id), 'l:' + x.l.id, x.l.company)}</li>`;
  const QMAX = 8, shownQ = picks.slice(0, QMAX);
  /* Row actions are never filled (DESIGN.md §6); the queue order already puts the next action first. */
  /* The first pick, larger, with the reason it is first (the same order savedQueue() and listingPicks() sort by) and the
     page's one filled button: "what do I do now?" answered without reading the list. */
  const why = (x) => {
    const y = x.a || x.l, n = daysFrom(y.deadline);
    if (!x.soon) return `First because it closes ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}.`;
    if (x.a) { const s = appScore(x.a), nSv = savedQueue().length;
      return s && nSv > 1 ? `First because it scores highest of your ${nSv} current saved jobs.` : nSv > 1 ? `First because it has waited longest of your ${nSv} current saved jobs (${savedDays(x.a)} days).` : 'First because you saved it. Finish this one before saving more.'; }
    return x.l.kind === 'fit' ? 'First because it is the best measured fit among new listings.' : 'First because it is the best estimate among new listings. Save it to analyze the posting.';
  };
  const what = (x) => { if (x.l) return ''; const k = kitOf(x.a) || {}; const st = [['Analyze', !!k.analyzed], ['Resume', !!k.resume], ['Contact', !needsPerson(x.a)], ['Apply', false]], at = st.findIndex(([, d]) => !d);
    return `<ol class="nx-steps" aria-label="Steps for this job">${st.map(([l, d], i) => `<li class="${d ? 'done' : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}>${l}${d ? '<span class="sr"> done</span>' : ''}</li>`).join('')}</ol>`; };
  const nextUp = (x) => { const y = x.a || x.l, ref = (x.a ? 'a:' : 'l:') + x.id;
    return `<div class="nx-wrap"><span class="nx-tab">Do this next</span><div class="nextup${peekCls(ref)}" data-ref="${esc(ref)}"><div class="nx-top">${x.a ? savedBadge(x.a) : ring(x.l.total, x.l.kind)}
      <button class="what" type="button" data-peek="${esc(ref)}" aria-controls="peek" aria-expanded="${UI.peek === ref}"><b>${esc(y.company)}</b><span>${esc(y.role)}</span></button></div>
      <p class="nx-why">${esc(why(x))} ${x.a ? fitWarn(x.a) : ''}</p>${what(x)}
      <div class="nx-acts">${primaryFor(ref, 'btn primary')}${moreBtn(ref, y.company)}${HOOKS.prepare && !HOOKS.prepare.running() && picks.length > 1 ? '<span class="grow"></span><button class="btn ghost" type="button" data-prep-open title="Claude writes a tailored draft for each job you choose; you review every one">Prepare several…</button>' : ''}</div></div></div>`; };
  const topPanel = picks.length ? `${nextUp(shownQ[0])}${shownQ.length > 1 ? `<h3 class="att-h nx-then">Then</h3><ul class="tmatch">${shownQ.slice(1).map((x) => qli(x)).join('')}</ul>` : ''}
    <div class="panel-foot">${picks.length > QMAX ? `<a class="btn sm plain" href="#inbox">${picks.length - QMAX} more in the queue ›</a>` : ''}${moreSaved ? `<button class="btn sm plain" type="button" data-action="show-saved">${moreSaved} more saved ›</button>` : ''}<a class="btn sm plain" href="#inbox">All new listings · ${best.length} top priority ›</a></div>`
    : !F.listings.length ? `<p class="empty">No listings yet. The first load reads public internship lists and takes a minute or two; you can keep working.</p><div class="row"><button class="btn primary" type="button" data-action="refresh" ${refreshing ? 'disabled' : ''}>${refreshing ? 'Loading listings…' : 'Load new listings'}</button><span class="empty fetch-line">${refreshing ? fetchSummary() : ''}</span></div>`
    : `<p class="empty">You are caught up: nothing saved is waiting, and no new listing stands out today.</p><div class="row"><a class="btn" href="#inbox">Browse all listings</a></div>`;
  const fst = [['applied', 'Sent'], ['oa', 'Assessment'], ['interview', 'Interview'], ['offer', 'Offer']];
  const fc = fst.map(([s]) => A.filter((a) => reached(a, s)).length), base = Math.max(fc[0], 1);
  const funnel = fst.map(([s, l], i) => `<div class="frow${fc[i] ? '' : ' zero'}"><span>${l}</span><div class="fbar" aria-hidden="true">${fc[i] ? `<span style="width:${Math.max(3, fc[i] / base * 100)}%"></span>` : ''}</div><span class="num"><b>${fc[i]}</b>${i && fc[i] ? ` · ${Math.round(fc[i] / base * 100)}%` : ''}</span></div>`).join('');
  const start = weekStart(); start.setDate(start.getDate() - 49);
  const wk = Array.from({ length: 8 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + 7 * i); return { d, c: 0 }; });
  for (const a of A) { const h = a.history.find((x) => x.s === 'applied'); const d = parse(h ? h.d : a.applied); if (!d) continue; const i = Math.floor((d - start) / (7 * 864e5)); if (i >= 0 && i < 8) wk[i].c++; }
  const goalW = Math.max(0, +S.settings.weeklyGoal || 0);
  UI.week = { wk, goalW };
  const segs = [['saved', 'Saved'], ['active', 'In progress'], ['closed', 'Closed']];
  const tcol = { saved: 'var(--line-strong)', active: 'var(--tint)', closed: 'var(--fill-2)' };
  const tmax = Math.max(1, ...TRACKS.map((t) => A.filter((a) => a.track === t).length));
  const trows = TRACKS.map((t) => {
    const at = A.filter((a) => a.track === t); const c = { saved: at.filter((a) => a.status === 'saved').length, active: at.filter((a) => ['applied', 'oa', 'interview', 'offer'].includes(a.status)).length, closed: at.filter((a) => CLOSED.includes(a.status)).length };
    return `<div class="trow" role="img" aria-label="${t}: ${c.saved} saved, ${c.active} in progress, ${c.closed} closed"><b>${t}</b><div class="seg" style="width:${Math.max(at.length ? 8 : 0, at.length / tmax * 100)}%">${segs.map(([k]) => c[k] ? `<span style="flex:${c[k]};background:${tcol[k]}"></span>` : '').join('')}</div><span class="num">${at.length}</span></div>`;
  }).join('');
  const dG = +S.settings.dailyGoal || 3, dDone = appliedOn(iso(TODAY));
  const wDone = appliedThisWeek(), wG = goalW || 10;
  const goalForm = (k, v, max) => `<form data-goalform="${k}"><label class="sr" for="g-${k}">${k === 'daily' ? 'Daily' : 'Weekly'} goal</label><input id="g-${k}" type="number" min="1" max="${max}" value="${v}" class="mono">${k === 'weekly' ? `<span aria-hidden="true">–</span><label class="sr" for="g-weeklyMax">Up to (optional)</label><input id="g-weeklyMax" type="number" min="0" max="80" value="${goalTop() > v ? goalTop() : ''}" placeholder="up to" class="mono">` : ''}<button class="btn sm tint" type="submit">Save</button><button class="btn sm ghost" type="button" data-action="goal-cancel">Cancel</button></form>`;
  const goalBtn = (k, n, g) => `<button class="sv mono" type="button" data-goal="${k}" title="Edit your ${k} goal" aria-label="${n}/${k === 'weekly' ? goalText() : g}, edit your ${k} goal">${n}<span>/${k === 'weekly' ? goalText() : g}</span></button>`;
  const meter = (n, g) => `<span class="meter${n >= g ? ' done' : ''}" aria-hidden="true"><i style="width:${Math.min(100, n / g * 100)}%"></i></span>`;
  /* One quiet status line instead of hero tiles: today's pace, the week, what needs you, what you saved. */
  const strip = `<div class="strip" role="group" aria-label="Today">
    <div class="si"><span class="sk">Today</span>${UI.editGoal === 'daily' ? goalForm('daily', dG, 20) : `${goalBtn('daily', dDone, dG)}${meter(dDone, dG)}<span class="ss">${dDone >= dG ? 'Daily goal met' : 'applied'}</span>`}</div>
    <div class="si"><span class="sk">This week</span>${UI.editGoal === 'weekly' ? goalForm('weekly', wG, 60) : `${goalBtn('weekly', wDone, wG)}${meter(wDone, wG)}<span class="ss">${wDone >= wG ? 'Weekly goal met' : `${wG - wDone} to go`}</span>`}</div>
    <div class="si"><span class="sk">To apply</span>${toApply ? `<button class="sv mono" type="button" data-action="show-saved" aria-label="${toApply} saved to apply, review">${toApply}</button><span class="ss">saved</span>` : '<span class="sv mono is-zero">0</span><span class="ss">saved</span>'}</div>
  </div>${(() => { const n = toApply, lim = +S.settings.savedLimit || 15; return n > lim ? `<div class="notice warn"><span><b>${n} saved applications</b>, more than your limit of ${lim}. Apply to or drop a few before saving more.</span><button class="btn sm" type="button" data-action="show-saved">Review saved</button></div>` : ''; })()}${UI.tidied ? `<div class="notice"><span class="grow">Closed today because the posting is over ${maxPostAge()} days old: <b>${UI.tidied.slice(0, 4).map(esc).join(', ')}${UI.tidied.length > 4 ? ` and ${UI.tidied.length - 4} more` : ''}</b>. Reopen one from Applications › Closed, or change this in Settings › Goals.</span><button class="btn sm ghost" type="button" data-action="tidied-ok">OK</button></div>` : ''}${UI.closedNotice ? `<div class="notice"><span class="grow">Closed since the last refresh: <b>${UI.closedNotice.map(esc).join(', ')}</b> moved from Saved to Closed.</span><button class="btn sm ghost" type="button" data-action="notice-ok">OK</button></div>` : ''}`;
  const showTrack = replied >= 5;
  const rates = applied ? `<span class="rates"><span title="Share of applications that got any reply: an assessment, interview, offer or rejection.">Replies <b class="mono">${pct(replied, applied)}</b>${(() => { const rj = appliedA.filter((a) => a.history.some((h) => h.s === 'rejected')).length; return rj ? ` <small>(${rj} rejection${rj > 1 ? 's' : ''})</small>` : ''; })()}</span><span title="Share of applications that reached an interview.">Interview <b class="mono">${pct(intv, applied)}</b></span>${small ? `<span class="small" title="With fewer than ${SMALL} applications one reply moves a rate by ${Math.round(100 / applied)} points">small sample</span>` : ''}</span>` : '';
  /* Housekeeping that keeps the numbers and documents honest: shown with the dated items, one action each. */
  const tidy = [...watchTidy(), ...(HOOKS.todo ? HOOKS.todo() : [])];
  { const st = staleSaved(); if (st.length) tidy.unshift({ tone: 'info', text: `${plural(st.length, 'saved job')} posted over ${maxPostAge()} days ago and not sent yet. Late applications rarely get a reply: apply this week or close them.`, action: 'stale-saved', label: 'Review' }); }
  const staleKeys = Object.keys(KIT).filter((k) => KIT[k].stale);
  if (staleKeys.length) {
    /* One link per job, named by company and the start of the role ("Qualcomm · Deep Learning…") so repeats are told apart. */
    const who = staleKeys.map((k) => { const a = S.apps.find((x) => listingKey(x) === k), l = !a && scored().find((x) => listingKey(x) === k), id = a ? a.id : l ? (l.dup ? l.dup.id : l.id) : null, x = a || l;
      if (!id) return ''; const same = staleKeys.filter((k2) => { const y = S.apps.find((z) => listingKey(z) === k2) || scored().find((z) => listingKey(z) === k2); return y && y.company === x.company; }).length;
      const role = String(x.role || '').replace(/^(FY\d+\s*)?Intern(ship)?\s*[-–]\s*/i, '');
      return `<a href="${jobHref(id, 'analyze')}">${esc(x.company)}${same > 1 ? ' · ' + esc(role.length > 22 ? role.slice(0, 21) + '…' : role) : ''}</a>`; }).filter(Boolean);
    tidy.push({ tone: 'warn', html: `${plural(staleKeys.length, 'analysis', 'analyses')} out of date: the posting text changed (${who.slice(0, 4).join(', ')}${who.length > 4 ? ` +${who.length - 4}` : ''}).`,
      btn: HOOKS.analyzeListings && HOOKS.aiReady && HOOKS.aiReady() ? `<button class="btn sm" type="button" data-reanalyze="${esc(staleKeys.join('\n'))}" ${UI.analyzing ? 'disabled' : ''}>${UI.analyzing ? 'Analyzing…' : `Re-analyze ${staleKeys.length > 1 ? 'all' : ''} · about $${(staleKeys.length * 0.002).toFixed(3)}`}</button>` : '' });
  }
  for (const [c, t] of waPlan().alerts) tidy.push({ tone: c === 'bad' ? 'bad' : 'warn', text: t, href: '#profile/auth', label: 'Timeline' });
  { const bd = backupDue(); if (bd) tidy.push(bd); }
  const quietN = cleanupLists().quiet.length;
  if (quietN) tidy.push({ tone: 'info', text: `${plural(quietN, 'application')} quiet for ${quietLimit()}+ days. Closing the ones you have given up on keeps your rates honest.`, action: 'cleanup', label: 'Clean up' });
  /* Housekeeping never competes with today's work: one line, opened when you want it. Something wrong opens it by itself. */
  const tidyOpen = UI.tidyOpen !== undefined ? UI.tidyOpen : tidy.some((t) => t.tone === 'bad') || !items.length;
  const tidyList = tidy.length ? `<details class="tidy"${tidyOpen ? ' open' : ''}><summary>To tidy up <span class="cnt">${tidy.length}</span></summary><ul class="todo-l">${tidy.map((t) => `<li class="${t.tone}"><span>${t.html || esc(t.text)}</span>${t.btn || (t.href ? `<a class="btn sm" href="${t.href}">${esc(t.label)}</a>` : t.action ? `<button class="btn sm" type="button" data-action="${t.action}">${esc(t.label)}</button>` : '')}</li>`).join('')}</ul></details>` : '';
  const attPanel = items.length || tidy.length ? `<section class="panel a-att" id="attn"><h2>Needs attention <small>${items.length ? 'next 7 days' : 'nothing due in the next 7 days'}</small></h2>${items.length ? todo : ''}${tidyList}</section>`
    : `<section class="panel a-att quiet" id="attn"><h2>Needs attention <small>nothing due in the next 7 days</small></h2><p class="empty">Deadlines, interviews and next steps show here a week ahead; a follow-up shows ${S.settings.followUpDays || 14} quiet days after you apply.</p></section>`;
  /* Until the first application is sent: a checklist read from what is really there, so a finished step ticks itself. */
  if (!applied) return `<div class="dashwrap">${strip}<div class="dash v2">
    <section class="panel a-top"><h2>Today’s queue</h2>${topPanel}</section>
    <div class="a-att stackd">${startList()}${items.length || tidy.length ? attPanel : ''}</div></div></div>`;
  return `<div class="dashwrap">
  ${strip}
  ${HOOKS.prepare ? HOOKS.prepare.panel() : ''}
  <div class="dash v2">
    <section class="panel a-top"><h2>Today’s queue <small title="Deadlines first, then saved jobs, then new listings. A ring is your Fit, measured by analysis; “~62” is an estimate from the listing alone.">${plural(picks.length, 'job')}</small></h2>${topPanel}</section>
    ${attPanel}
  </div></div>`;
};
/* Insights: the charts and analysis that used to sit under the dashboard, so the dashboard is only "what to do today". */
/* Offers side by side (only when there is at least one): pay, place, what the employer means for staying after
   the internship, and when you have to answer. Select a company to edit it. */
function offerCompare() {
  const O = S.apps.filter((a) => a.status === 'offer');
  if (!O.length) return '';
  const path = (a) => { const p = C.pathOf ? C.pathOf(a, empOf(a.company)) : null; return p ? `<span class="path-t path-${p.level}" title="${esc(p.reasons.join(' · '))}">${esc(p.label)}</span>` : '<span class="na-s">—</span>'; };
  const ans = (a) => a.nextDate ? `<span class="${dueCls(daysFrom(a.nextDate)) ? 'due ' + dueCls(daysFrom(a.nextDate)) : ''}">${fmt(a.nextDate)}</span><span class="na-s">${esc(a.nextText || '')}</span>` : '<span class="na-s">Add a next step with the reply date</span>';
  return `<section class="panel offers"><h2>Offers <small>${plural(O.length, 'offer')} · side by side</small></h2>
    <div class="tscroll"><table class="calib offer-t"><thead><tr><th scope="col">Company · Role</th><th scope="col">Pay</th><th scope="col">Location</th><th scope="col">After the internship</th><th scope="col">Answer by</th></tr></thead>
    <tbody>${O.map((a) => `<tr data-open="${a.id}"><td class="co"><button type="button" data-open="${a.id}">${esc(a.company)}</button><span class="sub2">${esc(a.role)}</span></td>
      <td>${payOf(a) ? `<b>${payHtml(payOf(a), a.pay ? 'Pay you entered' : 'From the posting')}</b>${a.pay ? '' : '<span class="na-s">from the posting</span>'}` : `<button type="button" class="linkbtn" data-open="${a.id}">Add pay</button>`}${a.expectedPay ? `<span class="na-s">you asked ${esc(a.expectedPay)}</span>` : ''}</td>
      <td>${esc(a.location) || '<span class="na-s">—</span>'}</td><td>${path(a)}</td><td class="dt">${ans(a)}</td></tr>`).join('')}</tbody></table></div></section>`;
}
