/* Internship Tracker page · New listings and the preview panel.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
R.inbox = () => {
  UI.abarShown = false;
  const t = (S.ui.q || '').toLowerCase().trim();
  let L = scored();
  const hidden = S.settings.hideNoSponsor ? L.filter((l) => l.sponsor === 'no').length : 0;
  if (S.settings.hideNoSponsor) L = L.filter((l) => l.sponsor !== 'no');
  /* United States and Abroad are two views of one list; a search looks through both. */
  const away = !t && abroadView(), usN = L.filter((l) => !awayHidden(l) && !l.dup).length, awayL = L.filter(awayHidden), byCountry = new Map();
  for (const l of awayL) if (!l.dup) for (const c of outsideUS(l) || []) byCountry.set(c, (byCountry.get(c) || 0) + 1);
  if (away && S.ui.country && !byCountry.has(S.ui.country)) S.ui.country = '';
  if (!t) L = away ? awayL.filter((l) => !S.ui.country || (outsideUS(l) || []).includes(S.ui.country)) : L.filter((l) => !awayHidden(l));
  if (S.ui.sponsor) L = L.filter((l) => l.sponsor === S.ui.sponsor);
  if (S.ui.track) L = L.filter((l) => l.t === S.ui.track);
  if (t) {
    const toks = qTokens(t), ph = sNorm(t), rel = (l) => { const cr = sNorm(l.company + ' ' + l.role); return cr.includes(ph) ? 3 : qMatch(cr, toks) ? 2 : qMatch(sNorm(l.company + ' ' + l.role + ' ' + l.location), toks) ? 1 : 0; };
    L = L.filter((l) => qMatch(listingHay(l), toks)); L.forEach((l) => { l._rel = rel(l); });
  }
  /* A listing you just saved stays in place (now marked Saved, with its next step) until you leave the page,
     so it does not vanish from under the pointer. */
  const gone = (l) => !!l.dup && !UI.justSaved.has(l.id);
  const relCmp = (a, b) => t ? (b._rel || 0) - (a._rel || 0) : 0;
  L = L.slice().sort((a, b) => (gone(a) - gone(b)) || relCmp(a, b) || byPriority(a, b));
  if (S.ui.lsort === 'newest') L.sort((a, b) => (gone(a) - gone(b)) || relCmp(a, b) || (b.posted || '').localeCompare(a.posted || '') || byPriority(a, b));
  if (S.ui.lsort === 'deadline') L.sort((a, b) => (gone(a) - gone(b)) || relCmp(a, b) || dlCmp(a, b) || byPriority(a, b));
  /* The same count as the United States and Abroad tabs: listings you have already saved are in Applications. */
  const nNew = t ? L.length : L.filter((l) => !l.dup).length;
  const ex = F.fetch && F.fetch.excluded ? Object.entries(F.fetch.excluded).sort((a, b) => b[1] - a[1]) : [];
  const exN = ex.reduce((s, e) => s + e[1], 0);
  /* One status line: count · refresh state · a quiet refresh button, and a single View menu for sort, filters and selection. */
  const places = UI.awayN && !t ? `<div class="place-bar"><div class="segctl ins-seg" role="group" aria-label="Where">${[['us', 'United States', usN], ['abroad', 'Abroad', UI.awayN]].map(([k, l, n]) => `<button type="button" data-action="place" data-place="${k}" aria-pressed="${(k === 'abroad') === away}">${l} <span class="cnt">${n}</span></button>`).join('')}</div>${away && byCountry.size > 1 ? `<select id="fCountry" aria-label="Filter by country"><option value="">All countries</option>${[...byCountry].sort((a, b) => b[1] - a[1]).map(([c, n]) => `<option value="${esc(c)}" ${S.ui.country === c ? 'selected' : ''}>${esc(c)} (${n})</option>`).join('')}</select>` : ''}${away ? '<span class="sub">CPT and OPT cover U.S. work only. Each of these needs a local work permit.</span>' : ''}</div>` : '';
  const head = places + `<div class="inbox-head" role="group" aria-label="Listings">
    <div class="ih-l"><span class="g g1"><b>${nNew.toLocaleString('en-US')}</b> listing${nNew === 1 ? '' : 's'}</span><span class="g g2">${hidden ? `<span class="sg">${hidden} without sponsorship hidden</span>` : ''}${degreeHiddenAll().length ? `<span class="sg"><button type="button" class="linkbtn" data-action="degree-hidden" title="Listings that name degree levels other than the one you are pursuing (e.g. Bachelor's only) are left out. Check them here.">${degreeHiddenAll().length} hidden, other degrees</button></span>` : ''}${exN ? `<span class="sg"><details class="why exl"><summary>${exN.toLocaleString('en-US')} filtered out</summary><div class="parts">${ex.map(([k, n]) => `<span>${esc(k)} <b>${n.toLocaleString('en-US')}</b></span>`).join('')}<p class="sub">Search them with ${MOD} K, then “Search hidden listings”.</p></div></details></span>` : ''}</span><span class="g g3"><span class="sub fetch-line">${fetchSummary()}</span>
      <button class="btn icon sm plain" type="button" data-action="refresh" ${refreshing ? 'disabled' : ''} aria-label="${refreshing ? 'Refreshing' : 'Refresh listings now'}" title="${refreshing ? 'Refreshing…' : 'Refresh now'}"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true" class="${refreshing ? 'spin' : ''}"><path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M13 2.5V5h-2.5"/></svg></button></span></div>
    <span class="ring-key" title="Match compares the full posting with your Profile. An estimated match uses only the posting’s wording: press Analyze to measure it."><i aria-hidden="true"></i>Match <i class="est" aria-hidden="true"></i>Estimate, not analyzed</span>
    ${UI.select ? '' : `<button class="btn sm" type="button" data-action="view-menu" aria-haspopup="menu">View: ${S.ui.lsort === 'newest' ? 'Newest' : S.ui.lsort === 'deadline' ? 'Deadline' : 'Best match'}${S.settings.hideNoSponsor ? ' · sponsorship only' : ''}${CHEV_DOWN}</button>`}</div>`;
  const A = appsMatchingFilters();
  const appsSec = A.length ? `<section class="lsec" aria-label="Matching applications"><div class="lsec-h"><span>In your Applications</span> <span class="cnt">${A.length}</span><span class="hint">saved or in progress · they no longer appear as new listings</span><a class="btn sm ghost" href="#table" style="margin-left:auto">Open Applications ›</a></div>${A.slice(0, 10).map(srow).join('')}${A.length > 10 ? `<a class="more" href="#table">See all ${A.length} in Applications</a>` : ''}</section>` : '';
  if (!L.length && A.length) return head + `<div style="margin-top:12px">${appsSec}<p class="empty" style="margin:12px 4px">No new listings match. Only the applications above do.</p></div>`;
  if (!L.length) return head + `<div class="panel" style="margin-top:12px"><p class="empty">${filtersOn() ? `Nothing matches${S.ui.q ? ` “${esc(S.ui.q.trim())}”` : ''}. Search looks at company, role, location, track, skills and sponsorship; every word has to match.` : 'No listings yet. Refresh now, or widen the window in Settings › Listings feed.'}</p>${filtersOn() ? '<div class="row"><button class="btn sm" type="button" data-action="clear-filters">Clear search and filters</button></div>' : '<div class="row"><button class="btn sm tint" type="button" data-action="refresh">Refresh now</button><a class="btn sm" href="#settings/search">Listings feed settings</a></div>'}</div>`;
  const topS = +S.settings.topScore || 75, minS = +S.settings.minScore || 55, open = S.ui.sec || {};
  const rest = L;
  const fOn = filtersOn();
  /* The groups follow the order you chose: Best match groups by match, Newest by when it was posted, Deadline by when it closes.
     Before, "Newest first" still kept the match groups, so the newest listing was not first. */
  const weak = ['low', 'Weaker matches', UI.cut ? `bottom ${+S.settings.lowShare || 25}% today, not eligible, or a weak match` : `below ${minS}`, rest.filter((l) => !gone(l) && ['low', 'blocked'].includes(action(l)[0])), false];
  const fair = rest.filter((l) => !gone(l) && !['low', 'blocked'].includes(action(l)[0])), age = (l) => { const n = daysFrom(l.posted); return n === null ? 1e9 : -n; };
  const byDate = S.ui.lsort === 'newest' ? [
    ['d-today', 'Posted today', '', fair.filter((l) => age(l) <= 0), true],
    ['d-week', 'Last 7 days', 'newest first', fair.filter((l) => age(l) > 0 && age(l) <= 7), true],
    ['d-old', 'Earlier', 'newest first', fair.filter((l) => age(l) > 7), true],
  ] : S.ui.lsort === 'deadline' ? [
    ['c-week', 'Closing within 7 days', 'soonest first', fair.filter((l) => dlKey(l) <= 7), true],
    ['c-later', 'Closing later', 'soonest first', fair.filter((l) => dlKey(l) > 7 && dlKey(l) !== Infinity), true],
    ['c-none', 'No deadline listed', 'best match first', fair.filter((l) => dlKey(l) === Infinity), false],
  ] : null;
  const groups = fOn ? [['results', 'Results', [S.ui.q ? `“${S.ui.q.trim()}”` : '', S.ui.track ? TRACK_NAME[S.ui.track] || S.ui.track : '', S.ui.sponsor ? SPONSOR[S.ui.sponsor] : ''].filter(Boolean).join(' · '), L, true]] : away ? [
    ['new', 'New since the last refresh', '', rest.filter((l) => !gone(l) && l.isNew), true],
    ['abroad', 'Open now', 'best match first', rest.filter((l) => !gone(l) && !l.isNew), true],
  ].filter((g) => g[3].length) : byDate ? [...byDate, weak].filter((g) => g[3].length) : [
    ['new', 'New since the last refresh', '', rest.filter((l) => !gone(l) && l.isNew && !['low', 'blocked'].includes(action(l)[0])), true],
    ['top', 'Best matches', UI.cut ? `top ${+S.settings.topShare || 15}% today, or a strong match` : `match ${topS}+`, rest.filter((l) => !gone(l) && !l.isNew && action(l)[0] === 'now' && (!stayOnly() || staysOk(l))), true],
    ['more', 'Worth a look', '', rest.filter((l) => !gone(l) && !l.isNew && action(l)[0] === 'tailor'), false],
    weak,
  ].filter((g) => g[3].length);
  const vis = [];
  const ws = fOn ? '' : watchSection();
  /* Sites that cannot be read go last in their group, under a line that says so: what is analyzed is then simply the rows
     from the top, in the order you see them. */
  if (!fOn && !away && !byDate) for (const g of groups) if (g[0] !== 'low') { const at = [[], [], []]; for (const l of g[3]) at[canPaste(l) ? 2 : canAnalyze(l) && textMissing(l) ? 1 : 0].push(l); g[3] = at.flat(); }
  const cut = (items) => { const i = items.findIndex(canPaste); return !fOn && !away && !byDate && i > 0 && items.slice(i).every(canPaste) ? items[i] : null; };
  const rowsOf = (k, items) => { const at = k === 'low' ? null : cut(items); return (l) => (l === at ? `<p class="lsec-cut"><b>${plural(items.length - items.indexOf(l), 'posting')} to open in Chrome</b> <span>Open one and press the Internship Tracker button there. The match comes back to its row.</span></p>` : '') + lrow(l); };
  const body = `<div style="margin-top:12px">${appsSec}${A.length ? '<div style="height:12px"></div>' : ''}${groups.map(([k, title, hint, items, def]) => {
    const isOpen = k === 'results' || (open[k] !== undefined ? open[k] : def), lim = UI.limits['sec-' + k] || (k === 'results' ? 50 : 25);
    if (isOpen) vis.push(...items.slice(0, lim).filter((l) => !gone(l)));
    if (k === 'results') return `<section class="lsec" aria-label="Search results"><div class="lsec-h"><span>${plural(items.length, 'result')}</span><span class="hint">${esc(hint)}${items.some((l) => l.dup) ? ' · already-tracked jobs last' : ''}</span><button class="btn sm ghost" type="button" data-action="clear-filters" style="margin-left:auto">Clear search</button></div>
      ${items.slice(0, lim).map(lrow).join('')}${items.length > lim ? `<button class="more" type="button" data-more="sec-${k}">Show ${Math.min(50, items.length - lim)} more of ${items.length - lim}</button>` : ''}</section>`;
    const ab = k !== 'low' && k !== 'abroad' ? analyzeBar(items) : '';
    return `<section class="lsec" aria-label="${esc(title)}"><div class="lsec-hrow${ab ? ' has-ab' : ''}"><button class="lsec-h" type="button" data-sec="${k}" aria-expanded="${isOpen}">${esc(title)} <span class="cnt">${items.length}</span>${hint ? `<span class="hint">${esc(hint)}</span>` : ''}<span class="car" aria-hidden="true">›</span></button>${ab}</div>
      ${isOpen ? items.slice(0, lim).map(rowsOf(k, items)).join('') + (items.length > lim ? `<button class="more" type="button" data-more="sec-${k}">Show ${Math.min(25, items.length - lim)} more of ${items.length - lim}</button>` : '') : ''}</section>`;
  }).join('')}${ws ? '<div style="height:12px"></div>' + ws : ''}</div>`;
  UI.visibleIds = vis.map((l) => l.id);
  const n = UI.selected.size;
  const nv = (UI.visibleIds || []).length;
  const selbar = UI.select ? `<div class="selbar" role="region" aria-label="Bulk actions"><span class="grow"><b>${n ? plural(n, 'listing') + ' selected' : 'Select listings'}</b><span class="hint">${n ? 'Shift+click selects a range' : 'Click rows or checkboxes · Shift+click for a range · Esc to finish'}</span></span>
    <button class="btn sm ghost" type="button" data-action="sel-all" ${nv && n < nv ? '' : 'disabled'}>Select all ${nv} shown</button><button class="btn sm ghost" type="button" data-action="sel-none" ${n ? '' : 'disabled'}>Clear</button>
    <span class="selsep" aria-hidden="true"></span>
    <button class="btn sm tint" type="button" data-action="sel-track" ${n ? '' : 'disabled'}>Save${n ? ' ' + n : ''}</button><button class="btn sm" type="button" data-action="sel-dismiss" ${n ? '' : 'disabled'}>Not interested…</button><button class="btn sm ghost" type="button" data-action="select-mode">Done</button></div>` : '';
  const nTracked = fOn ? 0 : rest.filter((l) => gone(l)).length;
  const trackedNote = nTracked ? `<p class="tracked-note">${plural(nTracked, 'listing is', 'listings are')} already in your Applications and not shown here. <a href="#${appsView()}">Open Applications ›</a></p>` : '';
  return head + body + trackedNote + selbar;
};
/* Rows share one shape: title / next step / facts on the left; on the right exactly one primary action
   and a "More" menu with everything else. Clicking the row opens the preview panel (no hover-only buttons). */
const jobHref = (id, step) => `#job/${esc(encodeURIComponent(id))}${step && step !== 'overview' ? '/' + step : ''}`;
const moreBtn = (ref, name) => `<button class="btn sm ghost icon more-btn" type="button" data-rowmenu="${esc(ref)}" aria-haspopup="menu" aria-label="More actions for ${esc(name)}" title="More actions"><svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="12.5" cy="8" r="1.4"/></svg></button>`;
/* Copy to the clipboard. The async Clipboard API can be refused (no permission, an embedded browser, a page without
   focus); then a hidden textarea and the older copy command do it. Resolves on success, rejects if both fail. */
function copyText(text) {
  const legacy = () => new Promise((ok, no) => {
    const t = document.createElement('textarea'); t.value = String(text); t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    const back = document.activeElement; document.body.appendChild(t); t.select();
    let done = false; try { done = document.execCommand('copy'); } catch (_) { done = false; }
    t.remove(); if (back && back.focus) back.focus({ preventScroll: true });
    if (done) ok(); else no(new Error('copy refused'));
  });
  return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(String(text)).catch(legacy) : legacy();
}
const acts = (primary, ref, name) => `<span class="lacts"><span class="s-main">${primary}</span>${moreBtn(ref, name)}</span>`;
/* The one main action for a row or the preview panel. */
function primaryFor(ref, cls = 'btn sm') {
  const [k, id] = ref.split(':');
  if (k === 'l') return `<button class="${cls}" type="button" data-trackl="${esc(id)}" title="Save to your applications. Undo is available.">Save</button>`;
  const a = S.apps.find((x) => x.id === id); if (!a) return '';
  if (a.status === 'saved') { const [nl, step, tip] = nextStep(a); return `<a class="${cls}" href="${jobHref(a.id, step)}" title="${esc(tip)}">${nl}</a>`; }
  return `<a class="${cls}" href="${jobHref(a.id)}" title="Job page: analysis, resume and cover letter">Open</a>`;
}
const peekCls = (ref) => UI.peek === ref ? ' peeking' : '';
/* List rows (DESIGN.md §6): company · role, then at most two facts that change what you do.
   Everything else (resume version, skills, H-1B, kit progress, "add if true") lives in the preview pane. */
const firstLoc = (s) => { const locs = (s || '').split('; ').filter(Boolean); return locs.length ? locs[0] + (locs.length > 1 ? ` +${locs.length - 1}` : '') : ''; };
/* U.S. or not, with the same rules as fetcher.is_us (display only; the refresh filter is unchanged). */
const US_STATE = /,\s*(A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/;
const NON_US = /\b(Canada|Ontario|Toronto|Vancouver|Montreal|Quebec|UK|United Kingdom|London|England|Ireland|Dublin|Germany|Berlin|Munich|France|Paris|India|Bangalore|Bengaluru|Hyderabad|China|Shanghai|Beijing|Japan|Tokyo|Singapore|Taiwan|Taipei|Israel|Tel Aviv|Mexico|Brazil|Australia|Sydney|Netherlands|Amsterdam|Spain|Poland|Switzerland|Zurich|Korea|Seoul|Hong Kong)\b/;
const isUSLoc = (x) => US_STATE.test(x) || !NON_US.test(x);
const locsOf = (l) => (Array.isArray(l.locations) && l.locations.length ? l.locations : (l.location || '').split('; ')).filter(Boolean);
const usFirst = (l) => { const ls = locsOf(l); return ls.slice().sort((a, b) => isUSLoc(b) - isUSLoc(a)).join('; '); };
/* Every place is in another country (C.foreignOnly, the rule the priority and Fit use): the countries, else null. */
const outsideUS = (l) => l.abroad !== undefined ? l.abroad : C.foreignOnly(locsOf(l));
/* A saved or in-progress application shown among listings (search results). */
function srow(a) {
  const ref = 'a:' + a.id;
  const facts = [a.status === 'saved' ? `Saved ${savedAgo(a)}` : esc(LABEL[a.status]), a.deadline && daysFrom(a.deadline) !== null && daysFrom(a.deadline) <= 7 ? dlTag(a.deadline) : esc(firstLoc(a.location))].filter(Boolean);
  return `<article class="lrow qsaved${UI.select ? ' sel' : ''}${peekCls(ref)}" data-ref="${ref}" aria-label="${esc(a.company + ', ' + a.role + ', ' + LABEL[a.status])}">
    ${UI.select ? '<span></span>' : ''}${savedBadge(a)}
    <button class="lmain" type="button" data-peek="${ref}" aria-controls="peek" aria-expanded="${UI.peek === ref}">
      <span class="l1"><b>${esc(a.company)}</b><span class="role">${esc(a.role)}</span></span>
      <span class="l2">${facts.join('<span class="dot" aria-hidden="true">·</span>')}</span>
    </button>
    ${acts(primaryFor(ref), ref, a.company)}
  </article>`;
}
/* Decision columns (New listings): fit and work authorization, the two things that decide "apply or skip" for a
   student who needs CPT now and sponsorship later. Display only: the listing score and filters are unchanged. */
function fitCol(l) {
  const m = (l.matched || []).length, n = m + (l.missing || []).length, tr = l.t || l.track || 'Other';
  /* Not read: a busy site is tried again at the next refresh; a site that cannot be read needs the description pasted. */
  const unread = textMissing(l);
  const mute = l.kind !== 'fit' && (kitOf(l) || {}).analyzed; // read by Claude, and the posting says too little to measure: the estimate stays, and says why
  const sk = unread ? 'Skills not read' : n ? `${m} of ${n} skills` : l.kind === 'fit' ? 'Analyzed' : 'No skills named';
  /* One block per skill the posting names, filled for the ones you have: read at a glance down the column. */
  const seg = Math.min(n, 12), on = n ? Math.round(m / n * seg) : 0, role = TRACK_NAME[tr] || tr;
  const meter = seg && !unread ? `<span class="skm" aria-hidden="true">${Array.from({ length: seg }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
  const top = `<span class="lc1" title="${esc(role)}">${meter}<b>${esc(sk)}</b></span>`;
  const d = Array.isArray(l.degrees) ? l.degrees : [];
  /* Second line: what decides it. A degree warning when there is one (listings for other degrees are hidden, so
     "Master's listed" said nothing); otherwise the skills you lack, or the ones you have. */
  const deg = !d.length || d.includes("Master's") ? null : d.includes("Bachelor's") ? ['warn', "Bachelor's only"] : ['warn', d.join(', ') + ' only'];
  const miss = l.missing || [], has = l.matched || [];
  const line2 = deg || (miss.length ? ['', 'Missing: ' + miss.slice(0, 3).join(', ') + (miss.length > 3 ? ` +${miss.length - 3}` : '')] : has.length ? ['', 'Has: ' + has.slice(0, 3).join(', ') + (has.length > 3 ? ` +${has.length - 3}` : '')] : null);
  if (mute) return `<span class="lc lc-fit">${top}<span class="lc2" title="The posting names no skills to compare with yours. Everything else counts as usual, and your usual skills match stands in.">Analyzed, still an estimate</span></span>`;
  if (unread) return `<span class="lc lc-fit">${top}${needsText(l)
    ? '<span class="lc2" title="This site does not show its postings to other programs. Open it in Chrome and press the Internship Tracker button, or paste the description from the ⋯ menu.">Open it in Chrome</span>'
    : '<span class="lc2" title="The site was busy or did not answer. The next refresh tries again, up to 3 times a day.">Retrying at the next refresh</span>'}</span>`;
  return `<span class="lc lc-fit">${top}${line2 ? `<span class="lc2${line2[0] ? ' ' + line2[0] : ''}" title="${esc(line2[1])}">${esc(line2[1])}</span>` : ''}</span>`;
}
function visaCol(l) {
  const n = typeof l.h1b === 'number' ? l.h1b : null, lca = typeof l.lca === 'number' ? l.lca : null;
  const ab = outsideUS(l), where = ab ? ab.join(' / ').replace('United Kingdom', 'UK') : '';
  const say = ab ? (l.permit === false ? ['pos', `Can work in ${where}`, 'Profile lists this country as one where you can already work']
      : ['warn', `${where} work permit`, 'Outside the U.S.: CPT and OPT do not apply. If you can already work there, add the country in Profile › Work authorization'])
    : l.sponsor === 'no' && l.optExcluded ? ['neg', 'CPT/OPT not accepted', 'The posting turns away CPT/OPT candidates']
      : l.sponsor === 'no' && l.hardBlock === false ? ['warn', 'No future sponsorship', 'Workable on CPT for the internship; a screening and return-offer risk']
      : l.sponsor === 'no' ? ['neg', 'No sponsorship', 'The posting says it does not sponsor']
      : l.sponsor === 'yes' ? ['pos', 'CPT/OPT friendly', 'The posting welcomes CPT/OPT or offers sponsorship']
        : null; // the posting says nothing about sponsorship: no line (it was the same on almost every row)
  const rec = ab ? null /* U.S. visa records say nothing about a job abroad */ : lca ? [plural(lca, 'visa filing'), `${lca.toLocaleString('en-US')} H-1B work-visa filings · U.S. Department of Labor, ${(F.fetch && F.fetch.lca) || 'last 12 months'}`]
    : n ? [`${plural(n, 'visa')} approved`, `${n.toLocaleString('en-US')} H-1B work visas approved · USCIS H-1B Employer Data Hub, ${h1bLabel()}, the latest year USCIS published. Settings › Sponsorship data imports newer DOL filings.`] : l.source === 'simplify' ? ['No visa record', 'No H-1B work-visa filings or approvals under this name in the U.S. government files. A new or small employer may still sponsor, and some file under another legal name'] : null;
  const approx = l.h1bApprox || l.lcaApprox ? ' (approximate name match)' : '';
  const et = empTags(l.company), etx = et.map(([c, t]) => `<span class="${c}">${t}</span>`).join('<span class="dot">·</span>');
  /* Two short lines: the posting's own wording (or the record count) first, then the rest; tags wrap instead of being cut. */
  const tip = esc([rec ? rec[1] + approx : '', ...et.map((x) => x[2])].filter(Boolean).join(' · '));
  const recT = rec ? esc(rec[0]) + (approx ? ' (name may differ)' : '') : '';
  const dot = '<span class="dot">·</span>';
  if (say) return `<span class="lc lc-visa"><span class="lc1 ${say[0]}" title="${esc(say[2])}">${say[1]}</span>${rec || et.length ? `<span class="lc2" title="${tip}">${recT}${rec && et.length ? dot : ''}${etx}</span>` : ''}</span>`;
  if (!rec && !et.length) return '<span class="lc lc-visa"></span>';
  return `<span class="lc lc-visa">${rec ? `<span class="lc1 quiet" title="${tip}">${recT}</span>` : ''}${et.length ? `<span class="${rec ? 'lc2' : 'lc1'} tags" title="${tip}">${etx}</span>` : ''}</span>`;
}
/* The one fact that most changes the decision for a listing, if any. */
function decisive(l) {
  const [ak] = action(l);
  if (l.dup) return UI.justSaved.has(l.id) ? `<span class="saved-t">✓ ${l.dup.status === 'saved' ? 'Saved' : esc(LABEL[l.dup.status])} · in Applications</span>` : `<span>Tracking · ${esc(LABEL[l.dup.status])}</span>`;
  if (ak === 'blocked') return `<span class="neg" title="${esc(((eligOf(l) || {}).blockers || []).join('; '))}">Not eligible</span>`;
  const n = daysFrom(l.deadline);
  if (n !== null && n <= 7) return n < 0 ? dlTag(l.deadline) : `<span class="dl ${n ? 'soon' : 'hot'}" title="Application deadline: ${esc(fmt(l.deadline))}">Closes ${dueText(n).toLowerCase()}</span>`;
  return '';
}
/* Listing priority sees only the listing and agrees only loosely with Fit (Insights), so the top of a group is worth
   reading in full. One click analyzes the unanalyzed ones (about $0.002 each through the API). */
const canAnalyze = (l) => !l.dup && l.kind !== 'fit' && l.url && !l.permit && !(kitOf(l) || {}).analyzed && !needsText(l);
/* The posting's own text is missing; needsText: and trying again will not bring it, so its row offers Paste where the others offer Analyze. */
const textMissing = (l) => l.source === 'simplify' && !l.textRead && l.kind !== 'fit' && !(kitOf(l) || {}).analyzed;
const needsText = (l) => (textMissing(l) && (l.textTries || 0) >= 3) || UI.anFailed.has(l.id);
/* No match, not even an estimate, stands on its row: nothing of the posting was read. */
const unreadable = (l) => !l.dup && textMissing(l);
const canPaste = (l) => !l.dup && !l.permit && l.kind !== 'fit' && !(kitOf(l) || {}).analyzed && needsText(l);
/* Applications › To apply: the same one-click analysis for saved jobs not read yet (DESIGN.md §24). */
const canAnalyzeApp = (a) => a.status === 'saved' && !!a.url && !(kitOf(a) || {}).analyzed;
/* The one place that counts: how many are read, a fill that grows with them, and Stop. */
const anRun = () => { const { done, total } = UI.anProg; return `<span class="lsec-abs an-runw"><span class="an-run" role="progressbar" aria-label="Analyzing postings" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="transform:scaleX(${done / total})"></i><span class="an-run-t">${UI.anStop ? 'Finishing…' : `Analyzing ${done} of ${total}`}</span></span><button class="btn sm ghost an-stop" type="button" data-an-stop ${UI.anStop ? 'disabled' : ''} title="Stop after the postings being read now">Stop</button></span>`; };
function analyzeAppsBtn(rows) {
  if (!HOOKS.analyzeListings || !(HOOKS.aiReady && HOOKS.aiReady())) return '';
  if (UI.analyzing && UI.anProg && rows.some((a) => UI.anIds && UI.anIds.has(a.id))) return anRun();
  const todo = rows.filter((a) => canAnalyzeApp(a) && !UI.anFailed.has(a.id)).slice(0, 8); if (!todo.length) return '';
  return `<button class="btn sm lsec-ab" type="button" data-analyze-apps="${esc(todo.map((a) => a.id).join(','))}" ${UI.analyzing ? 'disabled' : ''} title="Read the full posting${todo.length === 1 ? '' : 's'} against your Profile: match, eligibility and gaps.">${UI.analyzing ? 'Analyzing…' : `Analyze ${todo.length}`}<span class="cost">$${(todo.length * 0.002).toFixed(3)}</span></button>`;
}
/* Analyses that could not run need something from you: say which job, why, and the one thing that fixes it. Stays until
   the job is analyzed or closed, instead of a toast that is gone before it is read. */
function needsYou(rows) {
  const xs = rows.filter((a) => UI.anFailed.has(a.id) && !(kitOf(a) || {}).analyzed); if (!xs.length) return '';
  return `<div class="an-need" role="status"><span class="an-need-i" aria-hidden="true"><svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/></svg></span>
    <div class="an-need-b"><b>${xs.length === 1 ? 'One job needs' : xs.length + ' jobs need'} the description pasted before it can be analyzed</b>
    <ul>${xs.map((a) => `<li><span><span class="an-need-t"><b>${esc(a.company)}</b> · ${esc(a.role)}</span><span class="sub">${esc(UI.anWhy[a.id] || 'The posting page could not be read.')}</span></span><a class="btn sm" href="#job/${esc(encodeURIComponent(a.id))}/paste">Paste the description</a></li>`).join('')}</ul></div></div>`;
}
function runAnalyzeApps(ids) { return analyzeRun(ids.map((id) => S.apps.find((a) => a.id === id)).filter(Boolean)); }
const ANALYZE_ALL_MAX = 60; // one click spends at most about $0.12
function analyzeBar(items) {
  if (!HOOKS.analyzeListings || !(HOOKS.aiReady && HOOKS.aiReady())) return '';
  if (UI.analyzing && UI.anProg && items.some((l) => UI.anIds && UI.anIds.has(l.id))) return anRun();
  const all = items.filter((l) => canAnalyze(l) && !textMissing(l)).slice(0, ANALYZE_ALL_MAX), todo = all.slice(0, 8); if (!todo.length) return '';
  const out = items.filter((l) => canPaste(l) || (canAnalyze(l) && textMissing(l))).length; // why the number is smaller than the section's
  /* The top 8 by default (about 30 s, under two cents); "All N" for clearing a section in one go. Same progress either way. */
  const cost = (n) => `$${(n * 0.002).toFixed(3)}`, ids = (xs) => esc(xs.map((l) => l.id).join(','));
  const tip = 'From the top of this list: read the full postings against your Profile for a measured match (solid ring). A dashed ring is an estimate from the listing alone.' + (out ? ` Left out: ${out} whose text could not be read; paste those on their rows.` : '');
  return all.length > todo.length
    ? `<span class="lsec-abs"><button class="btn sm lsec-ab" type="button" data-analyze-many="${ids(todo)}" title="${tip}">Analyze next 8<span class="cost">${cost(8)}</span></button><button class="btn sm ghost lsec-all" type="button" data-analyze-many="${ids(all)}" title="Analyze all ${all.length} in this section, three at a time">All ${all.length}<span class="cost">${cost(all.length)}</span></button></span>`
    : `<button class="btn sm lsec-ab" type="button" data-analyze-many="${ids(todo)}" title="${tip}">Analyze ${todo.length}${out ? ` of ${todo.length + out}` : ''}<span class="cost">${cost(todo.length)}</span></button>`;
}
function lrow(l) {
  const sel = UI.select && !l.dup, picked = sel && UI.selected.has(l.id), ref = l.dup ? 'a:' + l.dup.id : 'l:' + l.id;
  const facts = [l.isNew && !l.dup ? '<span class="new-t">New</span>' : '', decisive(l), `<span>${esc(firstLoc(usFirst(l)))}</span>`, Array.isArray(l.months) && l.months[0] > 4 ? `<span title="Longer than a summer: it runs into the fall semester">${l.months[0] === l.months[1] ? l.months[0] : l.months.join('–')} months</span>` : '', (kitOf(l) || {}).pay ? payHtml(kitOf(l).pay) : '', l.posted ? `<span title="Posted ${esc(fullDate(l.posted))}">${ago(l.posted)}</span>` : '', (() => { const n = dlKey(l); return n === Infinity || (n <= 7 && !l.dup && action(l)[0] !== 'blocked') ? '' : `<span class="${n <= 7 ? 'due soon' : 'due'}">due ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : esc(new Date(l.deadline + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}</span>`; })()].filter(Boolean).slice(0, 6);
  return `<article class="lrow${UI.select ? ' sel' : ''}${picked ? ' picked' : ''}${peekCls(ref)}" data-ref="${esc(ref)}" aria-label="${esc(l.company + ', ' + l.role + (unreadable(l) ? ', not read' : ', match ' + l.total))}">
    ${UI.select ? (sel ? `<input type="checkbox" data-pick="${esc(l.id)}" ${picked ? 'checked' : ''} aria-label="Select ${esc(l.company)}">` : '<span></span>') : ''}
    ${lring(l, l.id)}
    <button class="lmain" type="button" ${sel ? `data-picktoggle="${esc(l.id)}" aria-pressed="${picked}"` : `data-peek="${esc(ref)}" aria-controls="peek" aria-expanded="${UI.peek === ref}"`}>
      <span class="lc lc-job"><span class="l1" title="${esc(l.company + ' · ' + l.role)}"><b>${esc(l.company)}</b><span class="role">${esc(l.role)}</span></span>
      <span class="l2">${facts.join('<span class="dot" aria-hidden="true">·</span>')}</span></span>${fitCol(l)}${visaCol(l)}
    </button>
    ${acts((!l.dup && canAnalyze(l) && HOOKS.aiReady && HOOKS.aiReady() ? `${UI.anIds && UI.anIds.has(l.id) ? '' : `<button class="btn sm ghost an-btn" type="button" data-analyze-many="${esc(l.id)}" title="Read the full posting and measure your match (about $0.002)">Analyze</button>`}` : canPaste(l) ? `<a class="btn sm ghost an-btn" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener" title="${esc(UI.anWhy[l.id] || 'Opens the posting. Press the Internship Tracker button in Chrome there, then “Analyze this posting”.')}" aria-label="Open the posting of ${esc(l.role)}">Open ↗</a>` : '') + (l.dup ? primaryFor(ref) : primaryFor('l:' + l.id)), l.dup ? ref : 'l:' + l.id, l.company)}
  </article>`;
}
/* "More" menus: the same choices for a row and for the preview panel. */
/* Row menus (macOS style): the decision first, then ways to look at the job, then edits, then the way out.
   Groups are split by a divider; short hints only where the label alone is ambiguous. */
function menuFor(ref) {
  const [k, id] = ref.split(':');
  if (k === 'l') {
    const l = scored().find((x) => x.id === id) || {};
    return [
      { value: 'save', label: 'Save to Applications' },
      { value: 'applied', label: 'Mark as applied today' },
      ...(canAnalyze(l) && HOOKS.aiReady && HOOKS.aiReady() ? [{ value: 'analyze', label: 'Analyze the posting', hint: 'about $0.002' }] : canPaste(l) ? [{ value: 'paste', label: 'Paste the description', hint: 'to analyze it' }] : []),
      { value: 'peek', label: 'Quick view', sep: true },
      { value: 'job', label: 'Open job page', hint: 'match · resume · letter' },
      ...(safeUrl(l.url) ? [{ value: 'posting', label: 'Open original posting', ext: true }, { value: 'copy', label: 'Copy link' }] : []),
      { value: 'watch', label: watched(l.company) ? `Edit ${l.company} on the Watchlist…` : `Watch ${l.company}…`, hint: 'tell me when it posts', sep: true },
      { value: 'dismiss', label: 'Not interested', more: true, sep: true, quiet: true }];
  }
  const a = S.apps.find((x) => x.id === id); if (!a) return [];
  const closed = CLOSED.includes(a.status), url = safeUrl(a.url);
  const it = [];
  if (a.status === 'saved') { const [nl] = nextStep(a); it.push({ value: 'next', label: nl }, { value: 'applied-app', label: 'Mark as applied today' }); }
  else if (!closed) { it.push({ value: 'stage', label: 'Move to stage', more: true }); it.push({ value: 'followup', label: 'Log a follow-up today', hint: (a.followLog || []).length ? `${a.followLog.length} so far` : '' }); if (a.status === 'applied') it.push({ value: 'fu-email', label: 'Copy follow-up email', hint: 'from your Profile' }); }
  else it.push({ value: 'reopen', label: 'Reopen', hint: 'back to ' + (reached(a, 'applied') ? 'Applied' : 'Saved') });
  it.push({ value: 'peek', label: 'Quick view', sep: true }, { value: 'job', label: 'Open job page', hint: 'match · resume · letter' });
  if (url) it.push({ value: 'posting', label: 'Open original posting', ext: true }, { value: 'copy', label: 'Copy link' });
  it.push({ value: 'edit', label: 'Edit details…', hint: 'dates, notes, contacts', sep: true });
  const fromListing = a.listingId || scored().some((l) => l.dup && l.dup.id === a.id);
  if (a.status === 'saved' && fromListing) it.push({ value: 'unsave', label: 'Unsave', hint: 'back to New listings', sep: true, quiet: true });
  if (a.status === 'saved') it.push({ value: 'skip', label: 'Not applying', hint: 'moves to Closed', sep: !fromListing, quiet: true });
  else if (!closed) it.push({ value: 'close', label: 'Close', more: true, sep: true, quiet: true });
  return it;
}
function runMenu(ref, v, anchor) {
  const [k, id] = ref.split(':'), a = k === 'a' ? S.apps.find((x) => x.id === id) : null, l = k === 'l' ? scored().find((x) => x.id === id) : null;
  const url = safeUrl(a ? a.url : l ? l.url : '');
  if (v === 'peek') return openPeek(ref);
  if (v === 'job') { location.hash = jobHref(a ? a.id : id).slice(1); return; }
  if (v === 'posting') { if (url) { noteOpened(url); window.open(url, '_blank', 'noopener'); } return; }
  if (v === 'applied') return trackListings([id], 'applied');
  if (v === 'save') return trackListings([id], 'saved');
  if (v === 'analyze') return runAnalyze([id]);
  if (v === 'paste') { location.hash = '#job/' + encodeURIComponent(id) + '/paste'; return; }
  if (v === 'watch') return watchDialog((l || a || {}).company);
  if (v === 'copy') { if (url) copyText(url).then(() => toast('Link copied'), () => toast('Could not copy the link')); return; }
  if (v === 'dismiss') return menuAt(anchor, 'Why not interested?', dismissItems(), (r) => dismissListings([id], r), { align: 'right' });
  if (!a) return;
  if (v === 'fu-email') return copyFollowUp(a);
  if (v === 'applied-app') { checkpoint(); setStatus(a, 'applied'); a.snoozeUntil = ''; save(); render(); const n = appliedOn(iso(TODAY)), g = +S.settings.dailyGoal || 3; return toast(`${a.company} marked Applied · ${n}/${g} today`, true); }
  if (v === 'edit') return openDrawer(a.id);
  if (v === 'next') { const [, step] = nextStep(a); location.hash = jobHref(a.id, step).slice(1); return; }
  if (v === 'followup') { checkpoint(); logFollowUp(a, iso(TODAY)); save(); render(); return toast(`${a.company}: follow-up logged`, true); }
  if (v === 'stage') return menuAt(anchor, 'Move to', FLOW.filter((s2) => s2 !== a.status && s2 !== 'saved').map((s2) => ({ value: s2, label: LABEL[s2] })), (s2) => { checkpoint(); moveToStage(a, s2); save(); render(); toast(`${a.company} → ${LABEL[s2]}`, true); }, { align: 'right' });
  if (v === 'close') return menuAt(anchor, 'Close as', CLOSE_REASONS.filter(([c]) => c !== 'missed').map(([c, l, h]) => ({ value: c, label: l, hint: h })), (c) => { checkpoint(); setStatus(a, c); save(); render(); toast(`${a.company} closed · ${LABEL[c]}`, true); }, { align: 'right' });
  if (v === 'reopen') { checkpoint(); setStatus(a, reached(a, 'applied') ? 'applied' : 'saved'); save(); render(); return toast(`${a.company} reopened`, true); }
  if (v === 'unsave') return unsave(a);
  if (v === 'skip') { checkpoint(); setStatus(a, 'withdrawn'); a.notes = ((a.notes || '') + ` Decided not to apply on ${fmt(iso(TODAY))}.`).trim(); save(); render(); return toast(`${a.company}: not applying · moved to Closed`, true); }
}
/* Saved by mistake: remove the application so the listing shows again in New listings. */
function unsave(a) {
  const src = scored().find((l) => (a.listingId && l.id === a.listingId) || (l.dup && l.dup.id === a.id));
  checkpoint(); S.apps = S.apps.filter((x) => x.id !== a.id); if (UI.peek === 'a:' + a.id) UI.peek = src ? 'l:' + src.id : null;
  UI.scoredRev++; save(true); render(); toast(`${a.company} unsaved · back in New listings`, true);
}

/* ---------- preview panel: decide from the list without losing your place ---------- */
const PK = { cache: new Map() };
const APPS_PEEK = () => ['table', 'board'].includes(route());
/* Board cards have no [data-peek] button, so stepping with J and K also walks the cards in board order. */
const peekRefs = () => (route() === 'board' ? $$('.card[data-ref]').map((c) => c.dataset.ref) : $$('[data-peek]').map((b) => b.dataset.peek)).filter((r, i, arr) => arr.indexOf(r) === i);
function openPeek(ref) { const was = UI.peek; UI.peek = ref; render(); const h = $('#pkTitle'); if (h && was !== ref) h.focus(); }
function closePeek(restore = true) {
  if (!UI.peek) return; const ref = UI.peek; UI.peek = null; renderPeek(); $$('.peeking').forEach((r) => r.classList.remove('peeking'));
  $$('[data-peek][aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  if (restore) { const b = $(`[data-peek="${CSS.escape(ref)}"]`); if (b) b.focus(); }
}
/* Click outside the preview closes it (as with a macOS popover). Clicks that open or switch the preview, and clicks in
   menus, dialogs, the edit drawer or a toast, leave it to their own handlers. */
document.addEventListener('pointerdown', (e) => {
  if (!UI.peek || e.button !== 0) return;
  const t = e.target;
  if (!(t instanceof Element) || !document.contains(t)) return;
  if (t.closest('#peek, .lrow, [data-peek], [data-open], dialog, #drawer, #scrim, .toast, .menu, [role="menu"], .selbar')) return;
  if (docked()) return; // beside the list (a split view) the preview stays open, as in Mail
  /* On a button or link, let its click happen first: closing now would move the layout under the pointer, so the
     click would miss and the button would need a second press. */
  const ctl = t.closest('button, a[href], input, select, summary, label, [role="button"]');
  if (ctl) { ctl.addEventListener('click', () => setTimeout(() => { if (UI.peek) closePeek(false); }, 0), { once: true }); return; }
  closePeek(false);
}, true);
function peekStep(dir) {
  const refs = peekRefs(); if (!refs.length) return;
  const i = refs.indexOf(UI.peek), n = refs[i < 0 ? 0 : Math.max(0, Math.min(refs.length - 1, i + dir))];
  if (n === UI.peek) return; openPeek(n); const row = $(`[data-ref="${CSS.escape(n)}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
}
function peekItem() {
  if (!UI.peek) return null; const [k, id] = UI.peek.split(':');
  if (k === 'l') { const l = scored().find((x) => x.id === id); if (!l) return null; if (l.dup) { UI.peek = 'a:' + l.dup.id; return peekItem(); } return { l }; }
  const a = S.apps.find((x) => x.id === id); if (!a) return null;
  const l = scored().find((x) => (a.listingId && x.id === a.listingId) || (x.dup && x.dup.id === a.id)) || null;
  return { a, l };
}
function peekAnalysis(key) {
  if (Store.mode !== 'file') return null;
  const c = PK.cache.get(key); if (c) return c;
  PK.cache.set(key, { loading: true });
  fetch('api/job?key=' + encodeURIComponent(key), { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((d) => { PK.cache.set(key, { job: d && d.job }); if (UI.peek) renderPeek(); }).catch(() => PK.cache.set(key, {}));
  return PK.cache.get(key);
}
/* On New listings with a wide window the preview is a docked pane (like Mail): always there, empty until you pick a row. */
const DOCK_MIN = 1100;
const docked = () => route() === 'inbox' && window.innerWidth >= DOCK_MIN && !UI.select;
/* What changes often, edited in place and saved as you go (Undo with ⌘Z); company, role, link and the rest stay in
   Edit details. Each field saves on change, the way Reminders and Contacts do. */
function pkEdit(a) {
  const f = (id, label, html, wide) => `<label class="field${wide ? ' wide' : ''}" for="pkf-${id}"><span>${label}</span>${html}</label>`;
  const d = (k) => `<input type="date" id="pkf-${k}" data-pkf="${k}" value="${esc(a[k] || '')}">`;
  return `<section class="pk-sec pk-edit" aria-label="Edit ${esc(a.company)}"><h3>Status and next step <span class="sub">saved as you go</span></h3>
    <div class="pk-grid">
      ${f('status', 'Status', `<select id="pkf-status" data-pkf="status">${opts(STAGES, a.status)}</select>`)}
      ${f('deadline', 'Deadline', d('deadline'))}
      ${f('nextText', 'Next step', `<input type="text" id="pkf-nextText" data-pkf="nextText" placeholder="e.g. Send thank-you note" value="${esc(a.nextText || '')}">`)}
      ${f('nextDate', 'Next step date', d('nextDate'))}
      ${a.status !== 'saved' ? f('applied', 'Date applied', d('applied')) : ''}
      ${f('notes', 'Notes', `<textarea id="pkf-notes" data-pkf="notes" rows="3" class="auto" placeholder="Anything to remember about this application">${esc(a.notes || '')}</textarea>`, true)}
    </div></section>`;
}
function renderPeek() {
  const el = $('#peek'), it = peekItem(), dock = docked();
  document.body.classList.toggle('peek-open', !!it && !dock);
  document.body.classList.toggle('dock', dock && !!it); // the pane docks only while a listing is selected
  if (!it) {
    if (UI.peek) UI.peek = null;
    document.body.classList.remove('dock'); el.hidden = true; el.innerHTML = ''; return;
  }
  const { a, l } = it, x = a || l, ref = UI.peek, key = listingKey({ url: x.url, company: x.company, role: x.role }), k = KIT[key] || {};
  const dl = x.deadline, sp = (a ? a.sponsor : l.sponsor), id = a ? a.id : l.id;
  const meta = [x.track || (l && l.t) ? `<span class="chip tag">${esc(TRACK_NAME[x.track || l.t] || x.track || l.t)}</span>` : '', x.location ? `<span>${esc(x.location.split('; ').slice(0, 2).join('; '))}${x.location.split('; ').length > 2 ? ' +' + (x.location.split('; ').length - 2) : ''}</span>` : '',
    x.posted ? `<span>Posted ${ago(x.posted)}</span>` : '', dl ? dlTag(dl) : '', a ? stChip(a.status) : ''].filter(Boolean).join('');
  const secondary = a ? (a.status === 'saved' ? `<button class="btn" type="button" data-applied-app="${a.id}">Mark applied</button>` : `<button class="btn" type="button" data-pkm="edit">Edit details</button>`)
    : `<button class="btn" type="button" data-appliedl="${esc(l.id)}" title="Adds it as Applied today">I already applied</button>`;
  const an = k.analyzed ? peekAnalysis(key) : null, A = an && an.job && an.job.analysis;
  const ai = !k.analyzed ? `<p class="sub">Not analyzed yet. The job page reads the posting with Claude: who it is for, sponsorship, keywords and your match.</p>`
    : !A ? `<p class="sub">${an && an.loading ? 'Loading…' : 'Analysis not available.'}</p>`
      : `<p>${esc(A.summary || '')}</p><dl class="pk-dl">${(A.audience && (A.audience.degreeLevels || []).length) ? `<dt>Who it is for</dt><dd>${esc(A.audience.degreeLevels.join(', '))}${A.audience.gradText ? ' · ' + esc(A.audience.gradText) : ''}</dd>` : ''}
        <dt>Sponsorship</dt><dd>${esc(C.AUTH_TEXT[C.authStatus(A.sponsorship)] || 'Not stated')}</dd>
        ${A.timing && (A.timing.term || A.timing.deadline) ? `<dt>Timing</dt><dd>${esc([A.timing.term, C.deadlineOf(A).date ? 'apply by ' + fmt(C.deadlineOf(A).date) : ''].filter(Boolean).join(' · '))}</dd>` : ''}
        ${(A.requiredSkills || []).length ? `<dt>Required</dt><dd>${esc(A.requiredSkills.slice(0, 8).join(', '))}</dd>` : ''}</dl>`;
  el.innerHTML = `<div class="pk-head"><div class="pk-t"><h2 id="pkTitle" tabindex="-1">${esc(x.company)}</h2><p>${esc(x.role)}</p></div>
      <button class="btn icon ghost" type="button" data-pkclose aria-label="Close preview" title="Close (Esc)"><svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 3l6 6M9 3L3 9"/></svg></button></div>
    <div class="pk-meta">${meta}</div>
    <div class="pk-acts">${primaryFor(ref, 'btn')}${secondary}${safeUrl(x.url) ? link(x.url, 'Posting ↗', 'btn ghost') : ''}${moreBtn(ref, x.company).replace('btn sm ghost icon', 'btn ghost icon')}</div>
    <a class="pk-open" href="${jobHref(id)}"><span><b>Open the job page</b><span class="sub">Analyze the posting, tailor the resume, write the cover letter, apply</span></span><span aria-hidden="true">›</span></a>
    ${a ? pkEdit(a) : ''}
    ${peekMatch(a, l)}${employerChecks((l || a || {}).company, l || a)}
    <section class="pk-sec"><h3>Claude’s analysis</h3>${ai}</section>
    <p class="pk-keys"><span class="kbd">J</span> <span class="kbd">K</span> next / previous${l && route() === 'inbox' ? ' · <span class="kbd">S</span> save · <span class="kbd">X</span> not interested' : ''} · <span class="kbd">Esc</span> close</p>`;
  el.hidden = false;
}

/* The match in the preview: the number, how sure it is, and where its points come from. */
function peekMatch(a, l) {
  const v = a ? eligOf(a) : l.fit, m = a ? appScore(a) : { n: l.total, kind: l.kind }, facts = a ? freeFacts(a) : null;
  const sc = v && v.total !== null ? null : l ? l : facts ? estimateOf(factsListing(a, facts)) : null, f = v && v.total !== null ? v : sc ? sc.fit : null;
  if (!m || !f) return `<section class="pk-sec"><h3>Match</h3><p class="sub">No posting text saved yet, so there is nothing to compare. Analyze the job, or paste the description on its page.</p></section>`;
  if (l && unreadable(l)) return '<section class="pk-sec"><h3>Match</h3><p class="sub">Not read yet, so there is no match to show. Open the posting in Chrome and press the Internship Tracker button, or paste the description on the job page.</p></section>';
  const b = matchBars(f, (p) => (p.k === 'skills' && p.v !== null ? '' : p.note)), was = l && m.kind === 'fit' && typeof l.est === 'number' ? `estimated ${l.est} before` : '';
  const x = sc || {}, sl = l || Object.assign({ source: 'extension' }, facts || {}, sc ? { matched: sc.matched, missing: sc.missing, flags: sc.flags } : { matched: [...f.skills.reqHit, ...f.skills.optHit], missing: [...f.skills.reqMiss, ...f.skills.optMiss], flags: [] });
  const cap = f.total !== null && f.total < b.sum ? `<p class="sub">${b.sum} points, limited to ${f.total}: ${capWhy(f)}.</p>` : m.kind === 'est' ? shiftNote(b.sum, m.n) : '';
  return `<section class="pk-sec pk-match"><h3>${m.kind === 'fit' ? 'Match' : 'Estimated match'} ${m.n} <small>${m.kind === 'fit' ? was : estRange(m.n)}</small></h3>${b.html}${cap}${evidence(sl)}${skillLine(sl)}${m.kind === 'fit' ? '' : '<p class="sub">From the posting’s wording alone. Analyze it to measure the match.</p>'}</section>`;
}

/* Esc closes the list of what was filtered out, like any popover, and gives the focus back to its button. */
document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; const d = document.querySelector('.exl[open]'); if (!d) return; d.open = false; const b = d.querySelector('summary'); if (b) b.focus(); });
