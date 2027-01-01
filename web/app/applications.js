/* Internship Tracker page · Applications: board and list, and what needs attention.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- shared by the Dashboard and Applications ---------- */
/* true / false only when the tracker holds a resume for the job; unknown otherwise (many early resumes were made outside it). */
/* The studio index stores the resume kind as text: 'ai' (tailored by Claude for this posting) or 'base' (master). */
const tailoredOf = (a) => { if (Store.mode !== 'file') return null; const k = kitOf(a); return k && k.resume ? k.resume === 'ai' : null; };
function attentionItems() {
  const items = [];
  for (const a of S.apps) {
    if (CLOSED.includes(a.status)) continue;
    if (a.status === 'saved' && a.deadline) { const n = daysFrom(a.deadline); if (n !== null && n <= 7) items.push({ a, kind: n < 0 ? 'Missed?' : 'Deadline', n, text: (n < 0 ? 'Deadline passed ' : 'Apply by ') + fmt(a.deadline), missed: n < 0 }); }
    if (a.nextText && a.nextDate) { const n = daysFrom(a.nextDate); if (n !== null && n <= 7) items.push({ a, kind: 'Next step', n, text: a.nextText }); }
    for (const c of a.contacts || []) { const n = c.followUp ? daysFrom(c.followUp) : null; if (n !== null && n <= 3) items.push({ a, kind: 'Contact', n, thank: c.talk && !c.talk.sent ? c : null, text: c.talk && !c.talk.sent ? `Say thank you: you talked ${ago(c.talk.d)}` : `Follow up with ${c.name || 'your contact'}${c.title ? ' (' + c.title + ')' : ''}` }); }
    for (const r of upcomingRounds(a)) { const n = daysFrom(r.date); if (n <= 7) items.push({ a, kind: 'Interview', n: n > 0 ? n : n - 0.1, d: n, text: `Interview: ${r.kind}${r.time ? ' at ' + r.time : ''}${r.with ? ' with ' + r.with : ''}` }); }
    for (const r of a.rounds || []) { const n = daysFrom(r.date); if (n !== null && n < 0 && n >= -3 && !String(r.notes || '').trim()) items.push({ a, kind: 'Debrief', n: 0.4, text: `How did the ${r.kind || 'interview'} go? Note the questions while you remember them`, debrief: true }); }
  }
  const ssd = +S.settings.savedStaleDays || 7;
  for (const a of savedApps()) {
    if (snoozed(a) || siteDown(a)) continue; /* nothing to decide while its site is down */ const d = savedDays(a);
    if (d >= ssd && !items.some((i) => i.a === a)) items.push({ a, kind: 'Saved', n: 0.6, text: `Saved ${d} days ago, not applied yet`, saved: true });
  }
  for (const p of S.people || []) { const n = p.followUp ? daysFrom(p.followUp) : null; if (n !== null && n <= 3) items.push({ p, a: null, kind: 'Contact', n, thank: p.talk && !p.talk.sent ? p : null, text: p.talk && !p.talk.sent ? `Say thank you: you talked ${ago(p.talk.d)}` : `Follow up with ${p.name || 'your contact'}${p.title ? ' (' + p.title + ')' : ''}` }); }
  fuGroups().forEach((G, i) => items.push({ a: G.g[0], G, kind: G.close ? 'Close' : 'Follow up', n: 0.45 - G.q / 1e5, fu: true, fuRank: i,
    text: `No reply for ${G.q} days${G.followed ? ' after your follow-up' : ''}${G.g.length > 1 ? ` · ${G.g.length} roles` : ''}${G.c && G.c.name ? ' · ' + G.c.name : ''}` }));
  for (const a of staleApps()) items.push({ a, kind: 'No reply', n: 0.5, text: `Silent for ${quietDays(a)} days`, stale: true });
  return items.sort((x, y) => x.n - y.n);
}

function urgency(a) {
  if (CLOSED.includes(a.status)) return '';
  let n = null;
  if (a.status === 'saved' && a.deadline) n = daysFrom(a.deadline);
  for (const d of [a.nextText ? a.nextDate : '', ...upcomingRounds(a).map((r) => r.date)]) { const m = daysFrom(d); if (m !== null && (n === null || m < n)) n = m; }
  if (n !== null && n < 0) return 'u-hot';
  if (n !== null && n <= 3) return 'u-soon';
  if (followUps().includes(a) || staleApps().includes(a)) return 'u-soon';
  return '';
}
function card(a) {
  let meta = '';
  if (a.status === 'saved') { const old = savedDays(a) >= (+S.settings.savedStaleDays || 7); meta = (a.deadline ? `<span class="due ${dueCls(daysFrom(a.deadline))}">Deadline ${fmt(a.deadline)}</span>` : '') + `<span class="${old ? 'due soon' : ''}">Saved ${savedAgo(a)}</span>`; }
  else if (a.applied) meta = `<span>Applied ${ago(a.applied)}</span>`;
  if (a.status === 'applied' && quietDays(a) >= (+S.settings.followUpDays || 14)) meta += `<span class="due soon">No reply for ${quietDays(a)} days</span>`;
  if (followText(a) && !CLOSED.includes(a.status)) meta += `<span class="fu-done">✓ ${followText(a)}</span>`;
  const r = !CLOSED.includes(a.status) && upcomingRounds(a)[0];
  if (r) meta += `<span class="rd">◆ ${esc(r.kind)} · ${fmt(r.date)}${r.time ? ' ' + esc(r.time) : ''}</span>`;
  if (a.nextText) meta += `<span class="next">→ ${esc(a.nextText)}${a.nextDate ? ' · ' + fmt(a.nextDate) : ''}</span>`;
  if (payOf(a) && ['interview', 'offer'].includes(a.status)) meta = payHtml(payOf(a), a.pay ? 'Pay you entered' : 'From the posting') + meta;
  return `<li class="card ${urgency(a)}${peekCls('a:' + a.id)}" draggable="true" data-id="${a.id}" data-open="${a.id}" data-ref="a:${a.id}" tabindex="0" aria-label="${esc(a.company + ', ' + a.role + ', ' + LABEL[a.status])}">
    <div class="card-top"><strong title="${esc(a.company)}">${esc(a.company)}</strong>${cardScore(a)}</div>
    <div class="role" title="${esc(a.role)}">${esc(a.role)}</div>
    <div class="chips">${a.track ? `<span class="trk">${esc(TRACK_NAME[a.track] || a.track)}</span>` : ''}${+a.priority === 3 ? '<span class="chip tag hi" title="You marked this high priority">High priority</span>' : ''}${a.sponsor !== 'unknown' ? spChip(a.sponsor) : ''}${CLOSED.includes(a.status) ? stChip(a.status) : ''}</div>
    <div class="meta">${meta}</div>
    ${a.status === 'saved' ? `<div class="qacts">${primaryFor('a:' + a.id, 'btn sm').replace('btn sm tint', 'btn sm plain')}${moreBtn('a:' + a.id, a.company)}</div>` : ''}
    <select class="move" data-status-for="${a.id}" aria-label="Move ${esc(a.company)} to stage">${opts(STAGES, a.status)}</select></li>`;
}
const COL_LIMIT = 6;
/* What the order of a column is, in words, since a board has no column titles to sort by. */
const COL_ORDER = { saved: 'Soonest deadline first', applied: 'Newest first', closed: 'Last closed first' };
function colSort(s) {
  if (s === 'saved') return (x, y) => (x.deadline || '9').localeCompare(y.deadline || '9') || y.priority - x.priority;
  if (s === 'applied') return (x, y) => (y.applied || lastDate(y) || '').localeCompare(x.applied || lastDate(x) || '') || y.priority - x.priority; // newest first; follow-ups are flagged on the card and in Needs attention
  if (s === 'closed') return (x, y) => (lastDate(y) || '').localeCompare(lastDate(x) || '');
  const nxt = (a) => [a.nextDate, ...upcomingRounds(a).map((r) => r.date)].filter(Boolean).sort()[0] || '9';
  return (x, y) => nxt(x).localeCompare(nxt(y)) || (lastDate(y) || '').localeCompare(lastDate(x) || '') || y.priority - x.priority;
}
/* A phone opens the list: a board of six columns cuts every name there. Choosing Board on the phone is remembered apart. */
const onPhone = () => matchMedia('(max-width:720px)').matches;
const appsView = () => ((onPhone() ? S.ui.layoutPhone : S.ui.layout) === 'board' ? 'board' : 'table');
const layoutCtl = (v) => `<div class="segctl" role="group" aria-label="Layout"><a href="#board" data-layout="board" ${v === 'board' ? 'aria-current="true"' : ''}>Board</a><a href="#table" data-layout="table" ${v === 'table' ? 'aria-current="true"' : ''}>List</a></div>`;
R.board = () => {
  const A = filtered(); const cols = ['saved', 'applied', 'oa', 'interview', 'offer', 'closed'];
  if (!S.apps.length) return emptyState();
  const nA = A.filter((a) => !CLOSED.includes(a.status)).length;
  return `<div class="toolbar" style="margin-bottom:10px"><span class="grow">${plural(nA, 'open application')}</span>${layoutCtl('board')}</div><div class="board">${cols.map((s) => {
    const items = A.filter((a) => s === 'closed' ? CLOSED.includes(a.status) : a.status === s).sort(colSort(s));
    const name = s === 'closed' ? 'Closed' : LABEL[s];
    if (s === 'closed' && !S.ui.closedOpen) return `<section class="col collapsed s-closed" data-drop="closed" aria-label="Closed, ${items.length} applications, collapsed"><h2><span class="dot"></span>Closed<span class="count">${items.length}</span></h2><button class="colbtn" type="button" data-action="closed-toggle">Show</button></section>`;
    const lim = UI.limits['col-' + s] || COL_LIMIT, vis = items.slice(0, lim);
    return `<section class="col s-${s}${items.length ? '' : ' is-empty'}" data-drop="${s}" aria-label="${name}, ${items.length} applications"><h2><span class="dot"></span>${name}<span class="count">${items.length}</span></h2>${items.length > 1 ? `<p class="col-s">${COL_ORDER[s] || 'Next date first'}</p>` : ''}${items.length ? `<ul class="cards">${vis.map(card).join('')}</ul>` : '<p class="empty">None</p>'}${items.length > lim ? `<button class="colbtn" type="button" data-more="col-${s}">Show ${items.length - lim} more</button>` : ''}${s === 'closed' ? '<button class="colbtn" type="button" data-action="closed-toggle">Hide closed</button>' : ''}</section>`;
  }).join('')}</div>`;
};
function emptyState() {
  return `<div class="panel" style="align-items:flex-start"><h2>No applications yet</h2><p class="empty">Add one with <span class="kbd">N</span>, save a listing from New listings, or import a file in Settings.</p>
    <div class="row"><a class="btn tint" href="#inbox">Browse new listings</a><button class="btn" type="button" data-action="add">Add one by hand</button><a class="btn ghost" href="#settings/data">Import</a></div></div>`;
}

/* One computed "what happens next" per application. r is the order of the list (lower = higher up): a dated step or interview within
   a week, or overdue; an offer; a stage with no next step; then follow-ups and silent ones, the longest wait first; then the rest by
   date. Before, an interview in three days stood below every follow-up. */
const soonR = (n) => (n <= 7 ? n - 4000 : n);
function nextAction(a) {
  const fu = +S.settings.followUpDays || 14, sd = +S.settings.staleDays || 45;
  if (CLOSED.includes(a.status)) return { t: LABEL[a.status], s: fmt(lastDate(a)), c: 'mut', r: 1e5 };
  const r = upcomingRounds(a)[0], rn = r ? daysFrom(r.date) : null;
  const step = a.nextText && a.nextDate ? daysFrom(a.nextDate) : null;
  if (r && (step === null || rn <= step)) return { t: `Interview: ${r.kind}`, s: `${fmt(r.date)}${r.time ? ' ' + r.time : ''} · ${dueText(rn)}`, c: rn <= 3 ? 'soon' : '', r: soonR(rn) };
  if (step !== null) return { t: a.nextText, s: `${fmt(a.nextDate)} · ${dueText(step)}`, c: step < 0 ? 'hot' : step <= 3 ? 'soon' : '', r: soonR(step) };
  if (a.status === 'saved') {
    if (a.deadline) { const n = daysFrom(a.deadline); return n < 0 ? { t: 'Deadline passed', s: `${fmt(a.deadline)} · mark missed?`, c: 'hot', r: n } : { t: 'Apply by ' + fmt(a.deadline), s: dueText(n), c: n <= 3 ? 'hot' : n <= 7 ? 'soon' : '', r: n }; }
    return { t: 'Apply', s: 'no deadline listed', c: '', r: 30 };
  }
  if (a.status === 'applied') {
    const q = quietDays(a), snz = snoozed(a);
    if (!snz && q >= sd) return { t: 'No reply · close?', s: `silent ${q} days`, c: 'soon', r: -500 - q };
    if (!snz && q >= fu) return { t: 'Follow up', s: `no reply for ${plural(q, 'day')}`, c: 'soon', r: -1500 - q };
    const base = snz ? a.snoozeUntil : (() => { const d = parse(maxDate(lastDate(a), a.followedUp)) || new Date(TODAY); d.setDate(d.getDate() + fu); return iso(d); })();
    return { t: a.followedUp ? `Followed up ${fmt(a.followedUp)}` : 'Waiting for reply', s: `follow up ${fmt(base)}`, c: '', r: 60 + (daysFrom(base) || 0) };
  }
  if (a.status === 'offer') return { t: 'Respond to offer', s: 'add the reply deadline as next step', c: 'soon', r: -3000 };
  return { t: 'Add the next step', s: `${LABEL[a.status]} · ${ago(lastDate(a))}`, c: 'soon', r: -2500 };
}
/* Applications › List: separate sections, because Saved and Applied rows need different columns. */
const TSEC = {
  todo: { title: 'To apply', hint: 'saved, not submitted yet', filter: (a) => a.status === 'saved', def: { key: 'deadline', dir: 1 },
    cols: [['company', 'Company · Role'], ['score', 'Match'], ['deadline', 'Deadline'], ['saved', 'Saved'], ['resume', 'Resume'], ['', ' ']],
    empty: 'Nothing saved. Press Save on a listing in New listings or the dashboard queue.' },
  active: { title: 'In progress', hint: 'Applied, Assessment, Interview or Offer', filter: (a) => ['applied', 'oa', 'interview', 'offer'].includes(a.status), def: { key: 'action', dir: 1 },
    cols: [['company', 'Company · Role'], ['score', 'Match'], ['status', 'Status'], ['applied', 'Applied'], ['action', 'Next action'], ['resume', 'Resume'], ['sponsor', 'Visa']],
    empty: 'No applications in progress yet.' },
  closed: { title: 'Closed', hint: 'rejected, withdrawn, no response, posting closed', filter: (a) => CLOSED.includes(a.status), def: { key: 'closed', dir: -1 },
    cols: [['company', 'Company · Role'], ['score', 'Match'], ['status', 'Status'], ['applied', 'Applied'], ['closed', 'Closed on'], ['resume', 'Resume']],
    empty: 'Nothing closed.' } };
const STAGE_SECS = { open: ['todo', 'active'], todo: ['todo'], active: ['active'], closed: ['closed'], all: ['todo', 'active', 'closed'] };
function sortVal(a, key) {
  switch (key) {
    case 'status': return ORDER[a.status]; case 'action': return nextAction(a).r * 10 - a.priority; case 'sponsor': return ({ yes: 0, no: 1, unknown: 2 })[a.sponsor];
    case 'score': return appScore(a) ? -appScore(a).n : ''; case 'deadline': return a.deadline || ''; case 'saved': return savedOn(a);
    case 'closed': return lastDate(a) || ''; case 'applied': return sentOn(a) || ''; case 'resume': return resumeWord(a).toLowerCase(); default: return String(a[key] || '').toLowerCase();
  }
}
function sortRows(rows, { key, dir }) {
  return rows.sort((x, y) => {
    const a = sortVal(x, key), b = sortVal(y, key); if (a === '' && b !== '') return 1; if (b === '' && a !== '') return -1;
    const c = (a > b ? 1 : a < b ? -1 : 0) * dir; return c || (((appScore(y) || {}).n ?? -1) - ((appScore(x) || {}).n ?? -1)) || savedOn(x).localeCompare(savedOn(y));
  });
}
const appliedCell = (a) => { const d = sentOn(a); if (!d) return '<span class="na-s">—</span>'; const n = -daysFrom(d); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 60 ? `${n} days ago` : fmt(d); };
/* What resume this application has, from the job page (not a file name you once typed). */
const resumeMade = (a) => { const k = kitOf(a); return k && k.resume ? (k.resumeSubmitted ? 'Submitted' : k.resume === 'ai' ? 'Tailored' : 'Starting resume') + (k.resumeEditedSinceSubmit ? ' · edited since' : !k.resumeSubmitted && k.resumeExported ? ' · exported' : '') : ''; };
/* "Your_Name_Resume_Company.docx": the part every file shares goes, or a narrow column shows the same words in every row. */
const fileTail = (f) => f.replace(/^.*?_(?:Resume|CV)_(?=.)/i, '');
const resumeWord = (a) => resumeMade(a) || a.resume || '';
const resumeCell = (a) => {
  const k = kitOf(a), st = resumeMade(a);
  return `<td class="rs" title="${esc(st ? 'Made here, on the job page' : a.resume ? a.resume : 'No resume made here for this job')}">${st ? `<span class="${k.resumeEditedSinceSubmit ? 'warn-t' : ''}">${esc(st)}</span>` : a.resume ? esc(fileTail(a.resume)) : '<span class="na-s">—</span>'}</td>`;
};
const coCell = (a) => `<td class="co ${urgency(a)}"><button type="button" data-peek="a:${a.id}" aria-controls="peek" aria-expanded="${UI.peek === 'a:' + a.id}" title="${esc(a.company + ', ' + a.role)}">${esc(a.company)}</button><span class="sub2">${esc(a.role)}${a.track ? `<span class="trk"> · ${esc(TRACK_NAME[a.track] || a.track)}</span>` : ''}${payOf(a) ? ` · ${payHtml(payOf(a), a.pay ? 'Pay you entered' : 'From the posting')}` : ''}</span>${empTags(a.company).length ? `<span class="emp-tags">${empTagsHtml(a.company)}</span>` : ''}</td>`;
const stCell = (a) => `<td><span class="stwrap s-${a.status}"><span class="dot" aria-hidden="true"></span><select class="stsel" data-status-for="${a.id}" aria-label="Status for ${esc(a.company)}">${opts(STAGES, a.status)}</select></span></td>`;
/* Each cell carries its column name, so a phone can show a row as a card ("Deadline  Dec 23") instead of a clipped table.
   The first cell (company and role) and the actions cell need no label. */
function cellLabels(tr, cols) {
  let i = -1;
  return tr.replace(/<td(?=[\s>])/g, (m) => { i++; const c = cols[i]; return i && c && c[0] ? `<td data-label="${c[1]}" data-col="${c[0]}"` : m; });
}
/* Fit after Claude has analyzed the posting; before that, the listing estimate, labelled "Est." so the two never read
   as the same number. Shown on board cards and in every List section (Jobscan shows a match rate on each card). */
const scoreCell = (a) => { const sc = appScore(a); return `<td class="sc-c">${sc ? ring(sc.n, sc.kind, a.id) : '<span class="na-s" title="Not analyzed yet">—</span>'}</td>`; };
function cardScore(a) {
  const v = eligOf(a); if (v && v.verdict === 'blocked') return '<span class="cscore blocked" title="Not eligible"><span class="cs-x" aria-hidden="true">✕</span><small>Not eligible</small></span>';
  const sc = appScore(a); if (!sc) return '';
  return `<span class="cscore">${ring(sc.n, sc.kind, a.id)}</span>`;
}
function rowFor(k, a) {
  if (k === 'todo') {
    const n = daysFrom(a.deadline), d = savedDays(a), old = d >= (+S.settings.savedStaleDays || 7);
    return `<tr data-open="${a.id}" data-ref="a:${a.id}" class="${peekCls('a:' + a.id).trim()}">${coCell(a)}
      ${scoreCell(a)}
      <td class="dt" title="${esc(fullDate(a.deadline))}">${n === null ? '<span class="na-s no-dl" title="The posting lists no deadline">—</span>' : `<span class="${n <= 0 ? 'due hot' : n <= 7 ? 'due soon' : ''}">${fmt(a.deadline)}</span><span class="na-s">${n < 0 ? 'passed' : dueText(n).toLowerCase()}</span>`}</td>
      <td class="dt" title="${esc(fullDate(savedOn(a)))}">${`<span class="${old ? 'due soon' : ''}">${d === 0 ? 'Today' : d === 1 ? 'Yesterday' : d + ' days ago'}</span>`}</td>
      ${resumeCell(a)}
      <td class="acts-c"><div class="lacts">${primaryFor('a:' + a.id)}${moreBtn('a:' + a.id, a.company)}</div></td></tr>`;
  }
  if (k === 'active') {
    const na = nextAction(a);
    return `<tr data-open="${a.id}" data-ref="a:${a.id}" class="${peekCls('a:' + a.id).trim()}">${coCell(a)}${scoreCell(a)}${stCell(a)}<td class="dt" title="${esc(fullDate(sentOn(a)))}">${appliedCell(a)}</td>
      <td class="na"><span class="na-t ${na.c}">${esc(na.t)}</span><span class="na-s">${esc(na.s)}</span></td>${resumeCell(a)}<td class="vi">${visIcon(a.sponsor)}</td></tr>`;
  }
  return `<tr data-open="${a.id}" data-ref="a:${a.id}" class="closed${peekCls('a:' + a.id)}">${coCell(a)}${scoreCell(a)}${stCell(a)}<td class="dt" title="${esc(fullDate(sentOn(a)))}">${sentOn(a) ? fmt(sentOn(a)) : '<span class="na-s">—</span>'}</td><td class="dt" title="${esc(fullDate(lastDate(a)))}">${fmt(lastDate(a))}</td>${resumeCell(a)}</tr>`;
}
/* Columns: right-click a column header to show or hide columns, as in Finder's list view (Company · Role always shows). */
const HIDEABLE = [['score', 'Match'], ['status', 'Status'], ['deadline', 'Deadline'], ['saved', 'Saved'], ['applied', 'Applied'], ['action', 'Next action'], ['closed', 'Closed on'], ['resume', 'Resume'], ['sponsor', 'Visa']];
function applyColHide() {
  let st = document.getElementById('colHide');
  if (!st) { st = document.createElement('style'); st.id = 'colHide'; document.head.appendChild(st); }
  const h = (S.ui.hideCols || []).filter((k) => HIDEABLE.some(([c]) => c === k));
  st.textContent = h.length ? h.map((k) => `.tsec [data-col="${k}"]`).join(',') + '{display:none}' : '';
}
function columnsMenu(x, y) {
  const h = new Set(S.ui.hideCols || []);
  showMenu(x, y, 'Columns', HIDEABLE.map(([k, l]) => ({ value: k, label: l, hint: h.has(k) ? 'hidden' : 'shown' })), (k) => {
    const n = new Set(S.ui.hideCols || []); n.has(k) ? n.delete(k) : n.add(k); S.ui.hideCols = [...n]; save(); applyColHide();
    toast(`${HIDEABLE.find(([c]) => c === k)[1]} ${n.has(k) ? 'hidden' : 'shown'} · right-click a column title to change`);
  });
}
/* Closed holds five different endings; one press shows one of them. Only when there are at least two kinds. */
function closedWhy(L) {
  const n = {}; L.forEach((a) => { n[a.status] = (n[a.status] || 0) + 1; });
  const has = CLOSE_REASONS.filter(([k]) => n[k]); if (has.length < 2) return null;
  const on = n[UI.closedWhy] ? UI.closedWhy : '';
  return { on, html: `<div class="why-bar"><div class="stagef" role="group" aria-label="How it ended">${[['', 'All'], ...has].map(([k, l]) => `<button type="button" data-cwhy="${k}" aria-pressed="${k === on}">${l}<span class="c">${k ? n[k] : L.length}</span></button>`).join('')}</div></div>` };
}
R.table = () => {
  if (!S.apps.length) return emptyState();
  applyColHide();
  const all = filtered(), stage = STAGE_F[S.ui.stage] ? S.ui.stage : 'open';
  const bar = `<div class="toolbar" style="margin-bottom:12px"><div class="stagef" role="group" aria-label="Show stage">${Object.entries(STAGE_F).map(([k, [l, f, tip]]) => `<button type="button" data-stage="${k}" aria-pressed="${k === stage}" title="${tip}">${l}<span class="c">${all.filter(f).length}</span></button>`).join('')}</div>
    <span class="grow"></span><button class="btn sm ghost" type="button" data-action="export-csv">Export CSV</button>${layoutCtl('table')}</div>`;
  const secs = STAGE_SECS[stage], single = secs.length === 1;
  return bar + `<div class="tsecs">${secs.map((k) => {
    const T = TSEC[k], sort = (S.ui.sorts || {})[k] || T.def, whole = all.filter(T.filter), why = k === 'closed' ? closedWhy(whole) : null, rows = sortRows(why && why.on ? whole.filter((a) => a.status === why.on) : whole, sort);
    /* The Visa column only when at least one row says something: a column of dashes is noise. */
    const noVisa = k === 'active' && !rows.some((a) => a.sponsor === 'yes' || a.sponsor === 'no'), cols = noVisa ? T.cols.filter((c) => c[0] !== 'sponsor') : T.cols;
    const open = single || ((S.ui.tsec || {})[k] !== undefined ? S.ui.tsec[k] : k !== 'closed' || stage === 'all'), lim = UI.limits['tsec-' + k] || 25, shown = rows.slice(0, lim);
    /* One standard for list sections (DESIGN.md §25): a card whose top row holds the title, count, explanation, the
       section's action and the fold arrow, exactly like New listings. With one section shown there is nothing to fold. */
    const ab = k === 'todo' && open ? analyzeAppsBtn(rows) : '';
    const inner = `<span>${T.title}</span> <span class="cnt">${whole.length}</span><span class="hint">${k === 'active' && sort.key === 'action' && sort.dir > 0 ? 'interviews and dated steps first, then follow-ups, longest wait first' : T.hint}</span>`;
    const head = single ? `<div class="lsec-h">${inner}</div>` : `<button class="lsec-h" type="button" data-tsec="${k}" aria-expanded="${open}">${inner}<span class="car" aria-hidden="true">›</span></button>`;
    const hrow = `<div class="lsec-hrow${ab ? ' has-ab' : ''}${single ? ' single' : ''}">${head}${ab}</div>${k === 'todo' && open ? needsYou(rows) : ''}${why && open ? why.html : ''}`;
    if (!open) return `<section class="tsec lsec s-${k}" aria-label="${T.title}">${hrow}</section>`;
    const table = rows.length ? `<div class="tablewrap"><table class="t-${k}"><thead><tr>${cols.map(([c, l]) => c ? `<th scope="col" data-col="${c}" aria-sort="${sort.key === c ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${k}:${c}">${l} ${sort.key === c ? `<span class="arr" aria-hidden="true">${sort.dir > 0 ? '↑' : '↓'}</span>` : ''}</button></th>` : `<th scope="col"><span class="sr">Actions</span></th>`).join('')}</tr></thead>
      <tbody>${shown.map((a) => cellLabels(noVisa ? rowFor(k, a).replace(/<td class="vi">[\s\S]*?<\/td>/, '') : rowFor(k, a), cols)).join('')}</tbody></table>${rows.length > lim ? `<button class="more" type="button" data-more="tsec-${k}" style="display:block;width:100%;box-sizing:border-box">Show ${Math.min(25, rows.length - lim)} more of ${rows.length - lim}</button>` : ''}</div>`
      : `<p class="empty tsec-empty">${filtersOn() ? 'Nothing here with these filters.' : T.empty}</p>`;
    return `<section class="tsec lsec s-${k}" aria-label="${T.title}">${hrow}${table}</section>`;
  }).join('')}</div>`;
};

const h1bLabel = () => (F.fetch && F.fetch.h1b) || 'FY2023';
/* Employer sponsorship records, newest first: DOL filings in the last 12 months, then USCIS approvals. */
function sponsorRecords(l) {
  const out = [], has = (v) => typeof v === 'number';
  if (has(l.lca)) out.push(`${plural(l.lca, 'work-visa filing')} for tech jobs in the last year (U.S. Department of Labor)${l.lcaApprox ? ', name may differ' : ''}`);
  if (has(l.h1b)) out.push(`${plural(l.h1b, 'visa')} approved in ${h1bLabel()} (USCIS)${l.h1bApprox ? ', name may differ' : ''}`);
  if (out.length && l.legalName) out.push(`as ${l.legalName}`);
  return out;
}
function evidence(l) {
  const rec = sponsorRecords(l);
  const h = rec.length ? rec.join(' · ') : (l.source === 'simplify' ? 'No visa record found for this employer' : '');
  const NOF = ['No sponsorship', 'CPT/OPT not accepted', 'No future sponsorship'];
  const fl = (l.flags || []).map((f) => `<span class="chip ${f === 'CPT/OPT friendly' ? 'v-yes' : NOF.includes(f) ? 'v-no' : / open at /.test(f) ? 'v-unknown' : 'tag'}"${/ open at /.test(f) ? ' title="You already have open applications at this company. Many employers consider only 2-3 per candidate at a time; apply to the best fit."' : f === 'No future sponsorship' ? ' title="Workable on CPT; a screening and return-offer risk"' : ''}>${esc(f)}</span>`).join('');
  const stale = typeof l.h1b === 'number' && typeof l.lca !== 'number' ? ' title="USCIS stopped publishing yearly employer files after FY2023. Settings › Visa sponsorship imports the Department of Labor’s newer H-1B filings."' : '';
  return h || fl ? `<div class="ev"><span${stale}>${esc(h)}</span>${fl}</div>` : '';
}
function skillLine(l) {
  const m = l.matched || [], x = l.missing || [];
  if (!m.length && !x.length) return l.source === 'simplify' ? `<div class="sk empty">${l.textRead ? 'No specific tools named in the posting' : 'Posting text could not be read; your usual skills match is used'}</div>` : '';
  return `${x.length ? `<p class="add-if">Could add if true: <b>${x.slice(0, 6).map(esc).join(', ')}</b>. Add them to your resume only if you really have them.</p>` : ''}<div class="sk"><span class="sk-l">Skills ${m.length}/${m.length + x.length}</span>${m.map((s) => `<span class="chip v-yes">${esc(s)}</span>`).join('')}${x.map((s) => `<span class="chip miss" title="Not in your Profile">${esc(s)}</span>`).join('')}</div>`;
}
function refreshMessage(f) {
  if (!f) return '';
  if (f.error) return 'Refresh failed: ' + f.error;
  return `Refreshed: ${f.matched} listings, ${f.new || 0} new${f.removed ? `, ${f.removed} closed removed` : ''}`;
}
function fetchSummary() {
  const P = UI.fetchProg, f = F.fetch;
  if (refreshing && P && P.running) return `<span class="fetch-now">Refreshing… ${esc((P.step || '').toLowerCase())}${P.total ? ` ${P.done}/${P.total}` : ''}</span>`;
  if (F.notice) return `<span class="due hot">${esc(F.notice)}</span>`;
  if (!f) return Store.mode === 'file' ? 'Not refreshed yet' : 'Example listings only (the local server refreshes from SimplifyJobs)';
  return fetchSummaryDone(f) + (f.usingCache && !f.error ? ' · <span class="feedwarn" title="SimplifyJobs could not be reached after 3 tries, so the last downloaded feed is shown. Refresh to try again.">Feed offline, showing the last copy</span>' : '');
}
function fetchSummaryDone(f) {
  const at = new Date(f.at), hrs = +S.settings.fetchHours || 2, next = new Date(at.getTime() + hrs * 3600e3);
  const t = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  /* Short on the page; the details (removed listings, the next refresh) in the tooltip. */
  return `<span title="${esc(`Refreshed ${t(at)}${f.removed ? ` · ${f.removed} closed or expired removed` : ''} · next refresh about ${t(next)}`)}">Updated ${t(at)}${at.toDateString() !== new Date().toDateString() ? ' ' + fmt(iso(at)) : ''}</span>${f.new ? ` · ${f.new} new` : ''}${f.error ? ` · <span class="due hot">last refresh failed: ${esc(f.error)}</span>` : ''}`;
}
let refreshing = false;
/* Open applications matching the listing filters. Saved jobs leave New listings, so without this a filter such as
   "Sponsors visa" would look empty while matching jobs sit in Applications. */
function appsMatchingFilters() {
  if (!filtersOn()) return [];
  const toks = qTokens((S.ui.q || '').toLowerCase().trim());
  return S.apps.filter((a) => !CLOSED.includes(a.status)
    && (!S.ui.sponsor || (a.sponsor || 'unknown') === S.ui.sponsor)
    && (!S.ui.track || a.track === S.ui.track)
    && (!toks.length || qMatch(sNorm([a.company, a.role, a.location, a.track, TRACK_NAME[a.track], a.notes, a.sponsor === 'yes' ? 'sponsors visa sponsorship' : a.sponsor === 'no' ? 'no sponsorship' : ''].join(' ')), toks)))
    .sort((x, y) => FLOW.indexOf(x.status) - FLOW.indexOf(y.status) || (x.company || '').localeCompare(y.company || ''));
}
