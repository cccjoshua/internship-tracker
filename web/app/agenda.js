/* Internship Tracker page · Coming up (three weeks of dates) and Progress (today, this week, open applications), for the Dashboard.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* Every date the tracker already knows, from tomorrow on; today's and overdue items are under Needs attention.
   A mark is a shape and a color, so it reads the same without color. */
const AG_KIND = { interview: ['Interview', 'Interviews'], deadline: ['Application closes', 'Deadlines'], step: ['Next step', 'Next steps'], follow: ['Follow up if quiet', 'Follow-ups'], closes: ['Closes, not saved yet', 'Closing, not saved'] };
const agMark = (k) => `<i class="ag-m m-${k}" aria-hidden="true"></i>`;
function agendaItems(days) {
  const out = [], add = (d, kind, co, ref, text) => { const n = daysFrom(d); if (n !== null && n >= 1 && n <= days) out.push({ d: iso(parse(d)), n, kind, co, ref, text: text || AG_KIND[kind][0] }); };
  const fu = +S.settings.followUpDays || 14, plus = (d, n) => { const x = parse(d); if (!x) return ''; x.setDate(x.getDate() + n); return iso(x); };
  for (const a of S.apps) {
    if (CLOSED.includes(a.status)) continue;
    const ref = 'a:' + a.id;
    if (a.status === 'saved' && a.deadline) add(a.deadline, 'deadline', a.company, ref);
    if (a.nextText && a.nextDate) add(a.nextDate, 'step', a.company, ref, a.nextText);
    for (const r of upcomingRounds(a)) add(r.date, 'interview', a.company, ref, `${r.kind}${r.time ? ' at ' + r.time : ''}`);
    for (const c of a.contacts || []) if (c.followUp) add(c.followUp, 'step', a.company, ref, `Write to ${c.name || 'your contact'}`);
    /* The day a follow-up is due: quiet long enough, or the end of a snooze, whichever is later. */
    if (a.status === 'applied') add(maxDate(plus(maxDate(lastDate(a), a.followedUp), fu), a.snoozeUntil), 'follow', a.company, ref, (a.followLog || []).length ? 'Still quiet? Close it' : '');
  }
  for (const p of S.people || []) if (p.followUp) add(p.followUp, 'step', p.company || p.name || 'Contact', '', `Write to ${p.name || 'your contact'}`);
  for (const x of queueList()) if (x.l && x.l.deadline) add(x.l.deadline, 'closes', x.l.company, 'l:' + x.l.id);
  const rank = Object.keys(AG_KIND);
  return out.sort((x, y) => x.d.localeCompare(y.d) || rank.indexOf(x.kind) - rank.indexOf(y.kind));
}
const AG_ROWS = 4;
function agendaPanel() {
  const from = weekStart(), last = new Date(from); last.setDate(last.getDate() + 20);
  const L = agendaItems(Math.round((last - TODAY) / 864e5)), byDay = new Map();
  for (const x of L) { if (!byDay.has(x.d)) byDay.set(x.d, []); byDay.get(x.d).push(x); }
  if (UI.agDay && !byDay.has(UI.agDay)) UI.agDay = '';
  const sel = UI.agDay, today = iso(TODAY), wd = (d, o) => d.toLocaleDateString('en-US', o);
  let cells = '';
  for (let i = 0; i < 21; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i); const k = iso(d), E = byDay.get(k) || [], kinds = [...new Set(E.map((x) => x.kind))];
    const cls = `ag-c${k < today ? ' past' : ''}${k === today ? ' today' : ''}${k === sel ? ' on' : ''}`;
    /* The first cell and the first of a month name the month, so "4" is never a guess. */
    const inner = `<span class="ag-n">${i === 0 || d.getDate() === 1 ? `<small>${wd(d, { month: 'short' })}</small> ` : ''}${d.getDate()}</span><span class="ag-ms">${kinds.slice(0, 3).map(agMark).join('')}</span>`;
    cells += E.length ? `<button class="${cls}" type="button" data-ag-day="${k}" aria-pressed="${k === sel}" aria-label="${esc(wd(d, { weekday: 'long', month: 'long', day: 'numeric' }) + ': ' + kinds.map((x) => `${E.filter((y) => y.kind === x).length} ${AG_KIND[x][1].toLowerCase()}`).join(', '))}">${inner}</button>`
      : `<span class="${cls}"${k === today ? ' aria-current="date"' : ''}>${inner}</span>`;
  }
  /* One row per day and kind ("Mon, Dec 28 · Follow up · three companies"); a chosen day lists each job. */
  const rows = [];
  for (const x of sel ? byDay.get(sel) : L) { const g = !sel && rows.find((r) => r.d === x.d && r.kind === x.kind && r.text === x.text); if (g) g.cos.push(x.co); else rows.push(Object.assign({ cos: [x.co] }, x)); }
  const row = (r) => { const cos = [...new Set(r.cos)], many = r.cos.length > 1, when = r.n === 1 ? 'Tomorrow' : wd(parse(r.d), { weekday: 'short', month: 'short', day: 'numeric' });
    const body = `<span class="ag-w">${when}</span>${agMark(r.kind)}<span class="ag-t"><b>${esc(cos.slice(0, 3).join(', '))}${cos.length > 3 ? ` +${cos.length - 3}` : ''}</b><span>${esc(r.text)}${many ? ` · ${r.cos.length} jobs` : ''}</span></span>`;
    return `<li>${many ? `<button type="button" data-ag-day="${r.d}">${body}</button>` : r.ref ? `<button type="button" data-peek="${esc(r.ref)}" aria-controls="peek">${body}</button>` : `<a href="#contacts">${body}</a>`}</li>`; };
  /* Short list: fixed dates (interviews, deadlines, next steps) come before follow-ups, which can move; then in date order. */
  const short = rows.filter((r) => r.kind !== 'follow').concat(rows.filter((r) => r.kind === 'follow')).slice(0, AG_ROWS);
  const shown = UI.agAll || sel ? rows : rows.filter((r) => short.includes(r)), kindsAll = Object.keys(AG_KIND).filter((k) => L.some((x) => x.kind === k));
  return `<section class="panel ag"><h2>Coming up <small>${sel ? esc(wd(parse(sel), { weekday: 'long', month: 'long', day: 'numeric' })) : 'three weeks'}</small></h2>
    <div class="ag-cal" role="group" aria-label="Three weeks of dates"><div class="ag-wd" aria-hidden="true">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div><div class="ag-g">${cells}</div></div>
    ${kindsAll.length > 1 ? `<p class="ag-key">${kindsAll.map((k) => `<span>${agMark(k)}${AG_KIND[k][1]}</span>`).join('')}</p>` : ''}
    ${rows.length ? `<ul class="ag-l">${shown.map(row).join('')}</ul>${sel ? '<div class="panel-foot"><button class="btn sm plain" type="button" data-ag-day="">All dates</button></div>' : rows.length > AG_ROWS ? `<div class="panel-foot"><button class="btn sm plain" type="button" data-action="ag-all" aria-expanded="${!!UI.agAll}">${UI.agAll ? 'Show fewer' : `${plural(rows.length - AG_ROWS, 'more date')}`}</button></div>` : ''}`
      : '<p class="empty">No dates yet. Deadlines, interviews and follow-ups land here by themselves.</p>'}</section>`;
}
/* Progress, first thing on the page: today, this week, and where the open applications are. One mark is one application
   in both of the first two, so an empty mark always means "still to send". */
const PG_CELLS = 8; // above this many a day, marks are too small to count and a column is drawn instead
function progressBand(goalBtn, goalForm) {
  const from = weekStart(), dG = Math.max(1, +S.settings.dailyGoal || 3), wG = Math.max(1, +S.settings.weeklyGoal || 10), done = appliedThisWeek(), today = iso(TODAY), sent = appliedOn(today);
  const D = Array.from({ length: 7 }, (_, i) => { const d = new Date(from); d.setDate(d.getDate() + i); return { d, k: iso(d), c: appliedOn(iso(d)) }; });
  const ahead = D.filter((x) => x.k > today).length, reach = done + Math.max(0, dG - sent) + dG * ahead;
  /* One pace, the daily goal you set: where it takes you by Sunday. Never a second, higher number to chase. */
  const pace = done >= wG ? 'Weekly goal met' : reach >= wG ? `On pace at ${dG} a day` : `${dG} a day reaches ${reach} by Sunday`;
  const cells = (c, n, cls = '') => Array.from({ length: n }, (_, i) => `<i class="${i < c ? 'on' : ''}${cls}"></i>`).join('');
  const long = (d) => d.toLocaleDateString('en-US', { weekday: 'long' }), top = Math.max(dG, ...D.map((x) => x.c));
  const col = (x) => top <= PG_CELLS ? `<span class="pg-u">${cells(x.c, Math.max(dG, x.c))}</span>` : `<span class="pg-u solid"><i style="--v:${(x.c / top).toFixed(3)}"></i></span>`;
  const week = `<div class="pg-wk" role="img" aria-label="Sent each day this week: ${D.filter((x) => x.k <= today).map((x) => `${long(x.d)} ${x.c}`).join(', ')}. Daily goal ${dG}.">${D.map((x) => `<span class="pg-d${x.k === today ? ' now' : x.k > today ? ' next' : ''}" title="${long(x.d)}: ${x.k > today ? 'ahead' : x.c + ' sent'}">${col(x)}<small>${x.d.toLocaleDateString('en-US', { weekday: 'narrow' })}</small></span>`).join('')}</div>`;
  /* Where open applications stand. "Waiting" is the plain word for sent with no news; Offer shows once there is one. */
  const n = (k) => S.apps.filter((a) => a.status === k).length, st = [['To apply', n('saved')], ['Waiting', n('applied')], ['Assessment', n('oa')], ['Interview', n('interview')]]; if (n('offer')) st.push(['Offer', n('offer')]);
  return `<section class="panel pg" aria-label="Progress">
    <div class="pg-c pg-day"><h2>Sent today</h2>${UI.editGoal === 'daily' ? goalForm('daily', dG, 20) : `<div class="pg-n">${goalBtn('daily', sent, dG)}</div>${dG <= 10 ? `<span class="pg-row" aria-hidden="true">${cells(sent, Math.max(dG, Math.min(sent, 10)))}</span>` : ''}`}</div>
    <div class="pg-c pg-week"><div class="pg-t"><h2>This week</h2>${UI.editGoal === 'weekly' ? goalForm('weekly', wG, 60) : `<div class="pg-n">${goalBtn('weekly', done, wG)}</div><p>${pace}</p>`}</div>${UI.editGoal === 'weekly' ? '' : week}</div>
    <div class="pg-c pg-st"><h2><a href="#board">Open applications <span aria-hidden="true">›</span></a></h2><dl>${st.map(([l, c]) => `<div class="${c ? '' : 'zero'}"><dd>${c}</dd><dt>${l}</dt></div>`).join('')}</dl></div>
  </section>`;
}
