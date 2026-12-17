/* Internship Tracker page · Insights, the degree-level spot check and data cleanup.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- Insights (DESIGN.md §14, rebuilt §20) ----------
   Read the way an analyst would read a funnel with slow, censored outcomes:
   - Every sent application has one current outcome: reached an assessment or interview (progress), rejected,
     no reply after 30 days (or closed without one), or too early to tell (sent under 30 days ago, no reply yet).
   - Rates use decided applications only (everything except "too early"), so a burst of recent applications does
     not pull them down, and each rate shows its 95% range (Wilson), which is what a sample this size can tell you.
   - A rejection is a reply but not progress, so progress is the headline, never "replied".
   - Reply timing leaves out dates that were estimated (imported records), and says how many it left out. */
const REPLY_S = ['oa', 'interview', 'offer', 'rejected'], ADV_S = ['oa', 'interview', 'offer'];
const stageDate = (a, st) => { const h = (a.history || []).filter((x) => x.s === st).map((x) => x.d).sort()[0]; return h || (st === 'applied' ? a.applied || '' : ''); };
const sentOn = (a) => stageDate(a, 'applied');
const firstReply = (a) => REPLY_S.map((st) => stageDate(a, st)).filter(Boolean).sort()[0] || '';
const median = (xs) => { if (!xs.length) return null; const v = xs.slice().sort((x, y) => x - y), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const MATURE = 30; // when an application's result counts (Insights); giving up comes later, at quietLimit()
const sentAge = (a) => -daysFrom(sentOn(a) || iso(TODAY));
/* An imported reply date is a placeholder: marked est, or a Notion record whose reply falls on the day it was sent. */
const estReply = (a) => { const f = firstReply(a); return !!f && ((a.history || []).some((h) => h.d === f && h.est && REPLY_S.includes(h.s)) || (a.source === 'notion' && f === sentOn(a))); };
function outcomeOf(a) {
  if (ADV_S.some((st) => reached(a, st))) return 'adv';
  if (reached(a, 'rejected')) return 'rej';
  if (a.status === 'applied' && sentAge(a) < MATURE) return 'early';
  return 'none';
}
/* Outcomes (DESIGN.md §27): the one outcome you want is the only hue; a rejection is information, not an error, so it is dark
   gray, not red; "too early" is a hatch because it is not an outcome yet. Third field: CSS background; fourth: SVG fill. */
const HATCH_CSS = 'repeating-linear-gradient(135deg,var(--tertiary) 0 1.5px,var(--surface) 1.5px 4.5px);box-shadow:inset 0 0 0 1px var(--tertiary)';
const OUTCOMES = [['adv', 'Assessment or interview', 'var(--st-oa)', 'var(--st-oa)'], ['rej', 'Rejected', 'var(--ch-rej)', 'var(--ch-rej)'],
  ['none', `No reply after ${MATURE} days`, 'var(--ch-none)', 'var(--ch-none)'], ['early', `Too early: sent under ${MATURE} days ago`, HATCH_CSS, 'url(#iat-hatch)']];
const INS_PERIODS = [['30', '30 days'], ['90', '90 days'], ['all', 'Season']];
function insPeriod() { const k = (S.ui && S.ui.insP) || 'all'; return INS_PERIODS.some(([x]) => x === k) ? k : 'all'; }
function insStats(A) {
  const g = { adv: 0, rej: 0, none: 0, early: 0 }; for (const a of A) g[outcomeOf(a)]++;
  const dec = g.adv + g.rej + g.none;
  const waits = A.filter((a) => firstReply(a) && !estReply(a)).map((a) => { const d0 = parse(sentOn(a)), d1 = parse(firstReply(a)); return d0 && d1 ? Math.max(0, Math.round((d1 - d0) / 864e5)) : null; }).filter((x) => x !== null);
  return Object.assign(g, { n: A.length, dec, advR: dec ? g.adv / dec : null, rejR: dec ? g.rej / dec : null,
    oa: A.filter((a) => reached(a, 'oa')).length, iv: A.filter((a) => reached(a, 'interview') || reached(a, 'offer')).length, off: A.filter((a) => reached(a, 'offer')).length,
    med: median(waits), nWaits: waits.length, est: A.filter(estReply).length, waiting: A.filter((a) => a.status === 'applied').length });
}
function insRange(k) {
  if (k === 'all') return { from: '', to: iso(TODAY), prevFrom: null, prevTo: null };
  const N = +k, d = (n) => { const x = new Date(TODAY); x.setDate(x.getDate() - n); return iso(x); };
  return { from: d(N - 1), to: iso(TODAY), prevFrom: d(2 * N - 1), prevTo: d(N) };
}
const inRange = (a, f, t) => { const d = sentOn(a); return d && (!f || d >= f) && d <= t; };
function insDelta(cur, prev, kind) {
  if (cur === null || prev === null || prev === undefined) return '';
  const diff = kind === 'rate' ? Math.round((cur - prev) * 100) : kind === 'days' ? Math.round(cur - prev) : cur - prev;
  if (!diff) return '<span class="dl0">same as before</span>';
  const up = diff > 0, unit = kind === 'rate' ? ' pts' : kind === 'days' ? (Math.abs(diff) === 1 ? ' day' : ' days') : '';
  return `<span class="dl0"><span aria-hidden="true">${up ? '↑' : '↓'}</span><span class="sr">${up ? 'up' : 'down'}</span> ${Math.abs(diff)}${unit} vs. previous</span>`;
}
const pct0 = (x) => x === null ? '—' : Math.round(x * 100) + '%';
/* A rate is shown only from this many decided applications; below it the honest answer is "too few to tell" (DESIGN.md §27). */
const RATE_MIN_N = 10;
/* A typical reply time needs at least this many replies; with fewer, one fast or slow reply is the whole answer. */
const MED_MIN_N = 5;
/* "0 of 37": with no successes the honest statement is an upper bound (the 95% Wilson upper limit). */
function rateLine(k, n) {
  return n ? `${k} of ${n} decided` : 'No decided applications yet';
}
R.insights = () => {
  const A = S.apps, appliedA = A.filter((a) => reached(a, 'applied')), applied = appliedA.length;
  if (!applied) return `<div class="panel"><p class="empty">Insights appear after your first application. Mark one as applied from Applications or a job page.</p></div>`;
  const k = insPeriod(), R0 = insRange(k), label = (INS_PERIODS.find(([x]) => x === k) || [])[1];
  const cur = appliedA.filter((a) => inRange(a, R0.from, R0.to)), prev = R0.prevFrom ? appliedA.filter((a) => inRange(a, R0.prevFrom, R0.prevTo)) : null;
  const c = insStats(cur), p = prev ? insStats(prev) : null, season = insStats(appliedA);
  const seeSeason = k !== 'all' && season.dec >= RATE_MIN_N ? '<button type="button" class="linkbtn see-season" data-insp="all">See the season ›</button>' : '';
  const seg = `<div class="segctl ins-seg" role="group" aria-label="Period">${INS_PERIODS.map(([x, l]) => `<button type="button" data-insp="${x}" aria-pressed="${x === k}">${l}</button>`).join('')}</div>`;
  const tile = (v, l, d, tip, cls) => `<div role="listitem" title="${esc(tip)}"${cls ? ` class="${cls}"` : ''}><b class="mono">${v}</b><span>${l}</span>${d ? `<small>${d}</small>` : ''}</div>`;
  /* One bar, four parts: the whole period at a glance, with the counts in the legend. */
  /* When most of the period is still "too early", a bar of hatching says nothing: draw only what has a result, and say the rest in words. */
  const mostlyEarly = c.n && c.early > c.n / 2, decN = c.n - c.early, barO = OUTCOMES.filter(([o]) => !(mostlyEarly && o === 'early'));
  /* A bar of shares needs enough applications behind it: one rejection drawn full width reads as "everything fails". */
  const barN = mostlyEarly ? decN : c.n, showBar = barN >= RATE_MIN_N;
  const mix = c.n ? `${showBar ? `<div class="omix" role="img" aria-label="${barO.map(([o, l]) => `${l}: ${c[o]}`).join(', ')}">${barO.map(([o, l, col]) => c[o] ? `<span style="flex:${c[o]};background:${col}" title="${esc(l)}: ${c[o]}"></span>` : '').join('')}</div>` : ''}
    ${mostlyEarly && decN && showBar ? `<p class="omix-note">The bar shows the ${plural(decN, 'application')} with a result; the other ${c.early} are too early to tell.</p>` : !showBar && c.n ? `<p class="omix-note">${decN ? `${plural(decN, 'application has', 'applications have')} a result so far` : 'No results yet'}${c.early ? `; ${c.early} ${c.early === 1 ? 'is' : 'are'} too early to tell` : ''}. The share bar appears from ${RATE_MIN_N}.</p>` : ''}
    <div class="legend omix-l">${OUTCOMES.map(([o, l, col]) => `<span><i style="background:${col}"></i>${esc(l)} <b class="mono">${c[o]}</b></span>`).join('')}</div>` : '';
  const kpis = `<div class="outcomes ins-kpi" role="list">
    ${tile(c.n, 'sent', p ? insDelta(c.n, p.n) : '', 'Applications marked applied in this period')}
    ${c.dec >= RATE_MIN_N ? tile(pct0(c.advR), 'advanced', rateLine(c.adv, c.dec) + (p && p.dec >= RATE_MIN_N ? ' · ' + insDelta(c.advR, p.advR, 'rate').replace(/<[^>]+>/g, '') : ''), `Advanced = reached an online assessment or an interview. Of the ${c.dec} decided applications (sent ${MATURE}+ days ago or already answered). The range is the 95% interval for a sample this size.`, c.adv ? 'pos' : '')
      : tile(c.dec ? c.adv : '—', 'advanced', (c.dec ? `of ${c.dec} decided · rate from ${RATE_MIN_N}` : 'none decided yet') + seeSeason, `Advanced = reached an online assessment or an interview. A rate appears from ${RATE_MIN_N} decided applications (sent ${MATURE}+ days ago or already answered). With fewer, one reply moves it by ${c.dec ? Math.round(100 / c.dec) : 100} points.`)}
    ${c.dec >= RATE_MIN_N ? tile(pct0(c.rejR), 'rejected', `${c.rej} of ${c.dec} decided`, 'A reply, but not progress')
      : tile(c.dec ? c.rej : '—', 'rejected', (c.dec ? `of ${c.dec} decided · rate from ${RATE_MIN_N}` : 'none decided yet') + seeSeason, `A rate appears from ${RATE_MIN_N} decided applications.`)}
    ${tile(c.med === null || c.nWaits < MED_MIN_N ? '—' : Math.round(c.med) + (Math.round(c.med) === 1 ? ' day' : ' days'), 'to a reply, typically', c.nWaits && c.nWaits < MED_MIN_N ? `${plural(c.nWaits, 'reply', 'replies')} so far · too few to tell` : c.nWaits ? `median of ${plural(c.nWaits, 'reply', 'replies')}${c.est ? ` · ${c.est} estimated left out` : ''}` : c.est ? `${c.est} estimated dates left out` : '', 'Median days from applying to the first reply (assessment, interview or rejection). Imported dates that were estimated are left out.')}
    ${tile(c.early, 'too early to tell', c.early ? `sent under ${MATURE} days ago` : '', `Applied under ${MATURE} days ago and no reply yet. They join the rates once they are ${MATURE} days old or get a reply.`)}</div>
    ${mix}`;
  /* Funnel of progress only (a rejection is not a stage), each step from the one before. */
  /* Each stage in its own stage colour (docs/DESIGN.md › Color), the same as the board, the list and the weekly chart. */
  const st = [['Sent', c.n, 'var(--st-applied)'], ['Assessment or further', c.adv, 'var(--st-oa)'], ['Interview', c.iv, 'var(--st-interview)'], ['Offer', c.off, 'var(--st-offer)']];
  let worst = null;
  const frows = st.map(([l, v, col], i) => {
    const fromPrev = i ? (st[i - 1][1] ? v / st[i - 1][1] : null) : null;
    if (i && st[i - 1][1] >= 3 && fromPrev !== null && (!worst || fromPrev < worst.r)) worst = { r: fromPrev, a: st[i - 1][0], b: l };
    return `<div class="frow${v ? '' : ' zero'}"><span>${l}</span><div class="fbar" aria-hidden="true">${v ? `<span style="width:${Math.max(3, c.n ? v / c.n * 100 : 0)}%;background:${col}"></span>` : ''}</div><span class="num"><b>${v}</b>${i && c.n ? ` · ${pct0(v / c.n)} of sent` : ''}</span><span class="num conv">${i > 1 ? (fromPrev === null ? '—' : pct0(fromPrev) + ' from ' + st[i - 1][0].toLowerCase().replace(' or further', '')) : ''}</span></div>`;
  }).join('');
  const advice = (w) => w.a === 'Sent' ? 'This is the resume screen: aim at stronger fits, tailor to the required skills, apply in the first week, and look for referrals.' : w.b === 'Interview' ? 'Assessments are where they stop: practice timed problems for your tracks.' : w.b === 'Offer' ? 'Interviews are where they stop: a mock interview for your track may help.' : '';
  const funnel = `<section class="panel"><h2>Where applications stop <small>${label.toLowerCase()} · ${plural(c.n, 'application')} sent</small></h2>
    ${c.n ? `<div class="funnel ins-funnel">${frows}</div>${worst && worst.r < 1 ? `<p class="ins-call"><b>Biggest drop: ${esc(worst.a)} → ${esc(worst.b)}</b> · ${pct0(1 - worst.r)} do not move on${c.early && worst.a === 'Sent' ? ` (${c.early} still too early to tell)` : ''}. ${advice(worst)}</p>` : ''}` : '<p class="empty">No applications sent in this period.</p>'}</section>`;
  /* Cohorts: each week's applications, coloured by what has happened to them since. Pace and results in one chart. */
  const W = 12, start = weekStart(); start.setDate(start.getDate() - 7 * (W - 1));
  const wk = Array.from({ length: W }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + 7 * i); return { d, c: 0, seg: { adv: 0, rej: 0, none: 0, early: 0 } }; });
  const wi = (s) => { const d = parse(s); if (!d) return -1; const i = Math.floor((d - start) / (7 * 864e5)); return i >= 0 && i < W ? i : -1; };
  for (const a of appliedA) { const i = wi(sentOn(a)); if (i >= 0) { wk[i].c++; wk[i].seg[outcomeOf(a)]++; (wk[i].apps = wk[i].apps || []).push(a); } }
  /* Changes worth comparing before and after: each day a base resume was saved (Documents). */
  const marks = []; for (const ev of (HOOKS.changeEvents ? HOOKS.changeEvents() : [])) { const i = wi(ev.d); if (i < 0) continue; const m = marks.find((x) => x.i === i); if (m) { if (!m.what.includes(ev.what)) m.what.push(ev.what); } else marks.push({ i, d: ev.d, what: [ev.what] }); }
  const selKey = UI.insWeek && wk.some((w) => iso(w.d) === UI.insWeek && w.c) ? UI.insWeek : '';
  UI.week = { wk, goalW: Math.max(0, +S.settings.weeklyGoal || 0), stacked: true, marks, sel: selKey };
  const last4 = wk.slice(-4).reduce((t, w) => t + w.c, 0), prev4 = wk.slice(-8, -4).reduce((t, w) => t + w.c, 0);
  const activity = `<section class="panel chart"><h2>Applications by week sent <small>last 12 weeks · ${last4} in the last 4 weeks${prev4 || last4 ? ` (${prev4} in the 4 before)` : ''}</small></h2>
    <div id="weekChart" class="chartbox">${weekSvg(880)}</div>
    <div class="legend">${OUTCOMES.filter(([o]) => wk.some((w) => w.seg[o])).map(([, l, col]) => `<span><i style="background:${col}"></i>${esc(l)}</span>`).join('')}${UI.week.goalW ? (UI.week.goalW <= Math.max(...wk.map((w) => w.c)) * 1.25 ? `<span><i class="dash"></i>Goal ${UI.week.goalW}/week</span>` : `<span class="sub">Goal ${UI.week.goalW}/week, above this scale</span>`) : ''}${marks.length ? '<span><i class="mk" aria-hidden="true"></i>Base resume changed</span>' : ''}</div>
    ${selKey ? weekDetail(wk.find((w) => iso(w.d) === selKey)) : `<details class="why chart-why"><summary>How to read this chart</summary><p>Each bar is one week’s applications, colored by what has happened to them since; select a bar to see them. The heights are exact counts. The colors are not final until an application is ${MATURE} days old, so recent weeks are mostly hatched “too early”: read results from the older weeks${marks.length ? '. A ▼ marks a base resume change; weeks before and after it differ in more than the resume (season, which roles), so treat a difference as a hint, not proof' : ''}.</p></details>`}</section>`;
  /* Waiting for a reply, by age: what to follow up on and what to close. */
  const fu = +S.settings.followUpDays || 14, waitA = appliedA.filter((a) => a.status === 'applied');
  const age = (a) => sentAge(a);
  /* Buckets cut at your own marks: follow up after followUpDays, close as No response after staleDays. */
  const ql = quietLimit(), fuD = Math.min(fu, ql - 1);
  const buckets = [['0–7 days', 0, 7], [`8–${fuD} days`, 8, fuD], [`${fuD + 1}–${ql - 1} days`, fuD + 1, ql - 1], [`${ql}+ days`, ql, 1e9]].filter(([, lo, hi]) => hi >= lo).map(([l, lo, hi]) => ({ l, lo, hi, n: waitA.filter((a) => age(a) >= lo && age(a) <= hi).length }));
  const wmax = Math.max(1, ...buckets.map((b) => b.n)), dueFu = waitA.filter((a) => age(a) >= fu && !(a.followLog || []).length).length, old = waitA.filter((a) => age(a) >= quietLimit()).length;
  const all = insStats(appliedA);
  const waiting = `<section class="panel"><h2>Waiting for a reply <small>${plural(waitA.length, 'open application')} · by days since you applied${all.med !== null ? ` · replies usually come within ${Math.round(all.med)} days` : ''}</small></h2>
    ${waitA.length ? `<div class="ins-age">${buckets.map((b) => `<div class="ag${b.lo >= ql ? ' old' : b.lo > fuD ? ' due' : ''}" title="${b.lo >= ql ? 'Past your close-as-No-response mark' : b.lo > fuD ? 'Past your follow-up mark' : ''}"><span class="ag-l">${b.l}</span><div class="fbar" aria-hidden="true">${b.n ? `<span style="width:${Math.max(4, b.n / wmax * 100)}%"></span>` : ''}</div><b class="mono">${b.n}</b></div>`).join('')}</div>
    <div class="row ins-acts">${dueFu ? `<span class="sub">${plural(dueFu, 'application')} past your ${fu}-day follow-up mark with no follow-up logged.</span><a class="btn sm" href="#dashboard">Follow up on the Dashboard</a>` : '<span class="sub">Nothing past your follow-up mark.</span>'}${old ? `<button type="button" class="btn sm ghost" data-action="cleanup">Close ${old} quiet ${old === 1 ? 'one' : 'ones'}…</button>` : ''}</div>`
    : '<p class="empty">Nothing waiting: every application has a reply or is closed.</p>'}</section>`;
  return `<div class="ins-page">
    <div class="ins-head">${seg}<span class="sub">${k === 'all' ? 'All applications this season' : `Applications sent ${fmt(R0.from)} – ${fmt(R0.to)}, compared with the ${k} days before`}</span><span class="grow"></span><button type="button" class="btn sm" data-action="ins-print" title="Print or save as PDF, for a career advisor or mentor">Export PDF</button></div>
    <p class="print-only ins-print-h">Internship Tracker · Insights · ${esc(label)} · ${fmt(iso(TODAY))}</p>
    ${offerCompare()}
    <section class="panel"><h2>Results <small>${label.toLowerCase()} · rates count applications sent ${MATURE}+ days ago or already answered</small></h2>${kpis}</section>
    ${activity}
    ${waiting}
    ${planPanel(appliedA)}
    ${st.slice(1).some(([, v]) => v) ? funnel : ''}
    <details class="panel ins-about"><summary><h2>About these numbers <small>data gaps and the raw data for your own analysis</small></h2></summary>
      <div class="ins-about-b">${dataQualityPanel(appliedA)}
      <section class="panel ins-raw"><h2>Raw data <small>one row per sent application, the fields these charts use</small></h2>
        <p class="sub">For your own analysis in Python, R or a spreadsheet: outcome, dates, days to the first reply, track, source, referral, tailoring and Fit. Dates you did not record stay empty; estimated reply dates are flagged.</p>
        <div class="row"><button type="button" class="btn sm" data-action="ins-csv">Download data (.csv)</button></div></section></div></details>
  </div>`;
};
/* One week's applications, opened from its bar: what each became, with what you sent. */
function weekDetail(w) {
  if (!w || !w.apps) return '';
  const end = new Date(w.d); end.setDate(end.getDate() + 6);
  const oc = Object.fromEntries(OUTCOMES.map(([o, l, col]) => [o, [l, col]]));
  const short = { adv: 'Assessment or interview', rej: 'Rejected', none: 'No reply', early: 'Too early' };
  const rows = w.apps.slice().sort((x, y) => sentOn(x).localeCompare(sentOn(y))).map((a) => { const o = outcomeOf(a), v = eligOf(a), t = tailoredOf(a);
    return `<tr><td class="co"><button type="button" data-open="${a.id}" title="Open ${esc(a.company)}">${esc(a.company)}</button><span class="sub2">${esc(a.role)}</span></td>
      <td>${a.track ? `<span class="chip tag">${esc(a.track)}</span>` : '<span class="na-s">—</span>'}</td>
      <td>${v && v.total !== null ? `<span class="mono">${v.total}</span>` : '<span class="na-s" title="Not analyzed">—</span>'}</td>
      <td>${t === true ? 'Tailored' : t === false ? 'Base' : '<span class="na-s">—</span>'}</td>
      <td class="dt">${fmt(sentOn(a))}</td>
      <td><span class="oc-t"><i style="background:${oc[o][1]}" aria-hidden="true"></i>${short[o]}</span></td></tr>`; }).join('');
  return `<div class="wk-detail" id="wkDetail"><div class="wk-h"><b>Week of ${fmt(iso(w.d))}</b><span class="sub">${plural(w.c, 'application')} sent ${fmt(iso(w.d))} – ${fmt(iso(end))}</span><span class="grow"></span><button type="button" class="btn sm ghost" data-wk-close>Done</button></div>
    <div class="tscroll"><table class="calib wk-t"><thead><tr><th scope="col">Company · Role</th><th scope="col">Track</th><th scope="col">Fit</th><th scope="col">Resume</th><th scope="col">Sent</th><th scope="col">Outcome</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
/* Plan: what the current pace and rate add up to over the next four weeks, and how much the rate can be trusted. */
function planPanel(appliedA) {
  const s = insStats(appliedA); if (s.n < 5) return '';
  const start = weekStart(); start.setDate(start.getDate() - 21);
  const last4 = appliedA.filter((a) => { const d = parse(sentOn(a)); return d && d >= start; }).length, pace = Math.round(last4 / 4 * 10) / 10;
  const goalW = +S.settings.weeklyGoal || 0, next = Math.round(pace * 4);
  const expect = (n, r) => Math.round(n * r);
  const line1 = `You sent <b>${pace}</b> a week over the last 4 weeks${goalW ? ` (goal ${goalW})` : ''}. At that pace: about <b>${next}</b> more in the next 4 weeks${s.early ? `, plus ${s.early} still too early to tell` : ''}.`;
  const line2 = !s.dec ? 'Your first results arrive about a month after you start applying.'
    : s.dec < RATE_MIN_N ? `${plural(s.dec, 'application has', 'applications have')} been decided so far (${s.adv} reached an assessment or interview). A projection appears from ${RATE_MIN_N}, when one reply no longer swings the rate.`
    : s.adv ? `At your season rate (${pct0(s.advR)}), those ${next + s.early} would bring about <b>${expect(next + s.early, s.advR)}</b> assessments or interviews. With ${s.dec} decided applications, treat that as a rough guide.`
    : `Across the season, none of ${s.dec} decided applications has reached an assessment yet. Sending more of the same alone is unlikely to change that: aim at stronger fits, tailor to the required skills and look for referrals.`;
  const need = s.dec >= RATE_MIN_N && s.adv && s.advR ? Math.ceil(3 / s.advR) : null;
  return `<section class="panel ins-plan"><h2>Plan <small>next 4 weeks · pace from the last 4 weeks, rate from the whole season (${plural(s.dec, 'decided application')})</small></h2>
    <p>${line1}</p><p>${line2}</p>${need ? `<p class="hint">For 3 interviews at your current rate you would need about ${need} decided applications in total.</p>` : ''}</section>`;
}
/* Data check: the gaps that make the numbers above less accurate, each with a way to fix it. */
function dataQualityPanel(appliedA) {
  const rows = [
    [appliedA.filter(estReply).length, 'reply dates were estimated on import', 'They are left out of reply timing. Set the real date in the application’s history if you know it.'],
    [appliedA.filter((a) => !a.posted).length, 'have no posting date', 'Without it the “When you applied” comparison cannot use them.'],
    [appliedA.filter((a) => !a.track).length, 'have no track', 'Set a track so they count in the track comparison.'],
    [Store.mode === 'file' ? appliedA.filter((a) => tailoredOf(a) === null).length : 0, 'have no resume recorded in the tracker', 'The tailored vs. not comparison only counts resumes made or attached here.'],
  ].filter(([n]) => n);
  if (!rows.length) return '';
  return `<section class="panel ins-dq"><h2>Data quality <small>${plural(appliedA.length, 'sent application')} · gaps that make these numbers less accurate</small></h2>
    <ul class="dq-l">${rows.map(([n, l, t]) => `<li><b class="mono">${n}</b><span>${esc(l)}<span class="sub">${esc(t)}</span></span></li>`).join('')}</ul></section>`;
}
/* ---------- listings left out for degree level: a spot check ----------
   The degree tags come from the feed (Simplify) and can be wrong ("Bachelor's" on a posting that says "Bachelor's or
   higher"), so every hidden listing can be opened, shown in New listings, or saved anyway. */
function degreeHiddenAll() {
  const seen = new Set(), out = [];
  for (const l of [...(UI.degreeHiddenList || []), ...(F.degreeHidden || [])]) {
    const k = listingKey(l); if (seen.has(k) || findDup(l.company, l.role, l.url)) continue; seen.add(k);
    out.push(Object.assign({ inFeed: (UI.degreeHiddenList || []).includes(l) }, l));
  }
  return out.sort((a, b) => (b.posted || '').localeCompare(a.posted || ''));
}
function showDegreeHidden() {
  const L = degreeHiddenAll(), deg = HOOKS.degreePursuing ? HOOKS.degreePursuing() : '';
  const row = (l, i) => `<li class="dh-row"><div class="dh-main"><b>${esc(l.company)}</b> <span>${esc(l.role)}</span>
      <div class="sub">${(C.degreesOf(l) || []).map((d) => `<span class="chip tag">${esc(d)}</span>`).join(' ')}${[l.location || (l.locations || [])[0] || '', l.posted ? ago(l.posted) : ''].filter(Boolean).map((x) => ' · ' + esc(x)).join('')}</div></div>
    <div class="dh-acts">${l.url ? `<a class="btn sm ghost" href="${esc(l.url)}" target="_blank" rel="noopener">Posting ↗</a>` : ''}${l.inFeed ? `<button class="btn sm" type="button" data-dh-show="${i}">Show in listings</button>` : `<button class="btn sm" type="button" data-dh-save="${i}">Save anyway</button>`}</div></li>`;
  openDialog(`<div class="mbody"><h2 id="dlgTitle">Hidden for degree level <small class="sub">${L.length}</small></h2>
    <p class="sub">These name only degree levels other than ${deg ? `the ${esc(deg)}'s you are pursuing` : 'yours'} (for example Bachelor's only), so they are left out of New listings. The tags come from the job feed and can be wrong: open a few postings, and if one also accepts ${deg ? esc(deg) + "'s" : 'your degree'} students, show or save it.</p>
    ${L.length ? `<ul class="dh-list">${L.map(row).join('')}</ul>` : '<p class="empty">Nothing is hidden right now.</p>'}
    <div class="mfoot"><button class="btn primary" type="button" data-close>Done</button></div></div>`, 'tbd');
  UI.dhList = L;
  const first = $('#dlg [data-close]'); if (first) first.focus();
}
document.addEventListener('click', (e) => {
  const sh = e.target.closest('#dlg [data-dh-show]'), sv = e.target.closest('#dlg [data-dh-save]');
  if (!sh && !sv) return;
  const l = (UI.dhList || [])[+(sh || sv).dataset[sh ? 'dhShow' : 'dhSave']]; if (!l) return;
  checkpoint(true);
  if (sh) { S.settings.degreeAllow = [...new Set([...(S.settings.degreeAllow || []), listingKey(l)])]; UI.scoredRev++; save(); $('#dlg').close(); render(); return toast(`${l.company} is back in New listings`, true); }
  const a = blankApp({ company: l.company, role: l.role, track: inferTrack(l.role), location: l.location || '', url: safeUrl(l.url), posted: l.posted || '', source: 'simplify',
    notes: `Saved although the feed lists it for ${(C.degreesOf(l) || []).join(' / ')} students; check that the posting accepts your degree.`, history: [{ s: 'saved', d: iso(TODAY) }] });
  S.apps.push(a); UI.scoredRev++; save(); $('#dlg').close(); render(); toast(`${l.company} saved to Applications`, true);
});
/* ---------- data cleanup: keep the counts honest ----------
   1) Applied with no reply for 30+ days (and not snoozed): close as "No response" in one step, with Undo.
   2) Open applications without any score: no posting text was saved, so they cannot be scored; link to their job page. */
/* "Quiet" means the same everywhere: no reply for staleDays (Settings › Goals and reminders, default 45). */
const quietLimit = () => Math.max(14, +S.settings.staleDays || 45);
function cleanupLists() {
  const REPLY = ['oa', 'interview', 'offer', 'rejected'];
  /* Counted from the day you applied (a follow-up is your move, not a reply), as on the Insights page. */
  const since = (a) => { const h = a.history.find((x) => x.s === 'applied'); const d = h ? h.d : a.applied; return d ? -daysFrom(d) : 0; };
  const quiet = S.apps.filter((a) => a.status === 'applied' && !REPLY.some((r) => reached(a, r)) && since(a) >= quietLimit()).sort((a, b) => since(b) - since(a));
  const unscored = S.apps.filter((a) => !CLOSED.includes(a.status) && !appScore(a));
  return { quiet, unscored, since };
}
function showCleanup() {
  const { quiet, unscored, since } = cleanupLists();
  const q = quiet.map((a) => `<li class="dh-row"><label class="dh-main cl-pick"><input type="checkbox" data-cl="${esc(a.id)}" ${snoozed(a) ? '' : 'checked'}> <span><b>${esc(a.company)}</b> <span>${esc(a.role)}</span><span class="sub"> · applied ${since(a)} days ago${(a.followLog || []).length ? ` · followed up ${esc(fmt(a.followedUp))}` : ''}${snoozed(a) ? ` · you chose to keep it until ${esc(fmt(a.snoozeUntil))}` : ''}</span></span></label></li>`).join('');
  const u = unscored.map((a) => `<li class="dh-row"><div class="dh-main"><b>${esc(a.company)}</b> <span>${esc(a.role)}</span><div class="sub">${esc(LABEL[a.status])}${a.source === 'notion' ? ' · imported from Notion' : ''}</div></div>
      <div class="dh-acts"><a class="btn sm" href="${jobHref(a.id)}" data-close-dlg>Add the description</a></div></li>`).join('');
  openDialog(`<div class="mbody"><h2 id="dlgTitle">Clean up your data</h2>
    <p class="sub">Rates on the Insights page count every open application. Long-quiet ones and ones with no posting saved make them less reliable. Nothing changes until you press a button, and Undo works.</p>
    ${(() => { const st = staleSaved(); return st.length ? `<section><h3>Saved, never sent, posted ${maxPostAge()}+ days ago <small class="sub">${st.length}</small></h3>
      <p class="sub">Close them as “Missed deadline”. They stay in Closed; reopen one from its ⋯ menu if you still want it.</p>
      <ul class="dh-list">${st.map(({ a, n }) => `<li class="dh-row"><label class="dh-main cl-pick"><input type="checkbox" data-co="${esc(a.id)}" checked> <span><b>${esc(a.company)}</b> <span>${esc(a.role)}</span><span class="sub"> · posted ${n} days ago</span></span></label></li>`).join('')}</ul>
      <div class="row"><button class="btn primary sm" type="button" data-co-close>Close ${st.length === 1 ? 'it' : 'selected'}</button></div></section>` : ''; })()}
    <section><h3>No reply for ${quietLimit()}+ days <small class="sub">${quiet.length}</small></h3>
      ${quiet.length ? `<p class="sub">Close them as “No response”. Most employers that have not answered in a month will not. They stay in Closed and still count in your rates; reopen one any time from its ⋯ menu.</p>
      <ul class="dh-list">${q}</ul><div class="row"><button class="btn sm" type="button" data-cl-all>Select all</button><button class="btn sm" type="button" data-cl-none>Select none</button><button class="btn primary sm" type="button" data-cl-close>Close selected as No response</button></div>` : '<p class="empty">None.</p>'}</section>
    <section><h3>Open, with no score <small class="sub">${unscored.length}</small></h3>
      ${unscored.length ? `<p class="sub">No posting text is saved for these, so neither a priority nor a Fit can be computed. Open each and paste the description (or analyze it if the link still works).</p><ul class="dh-list">${u}</ul>` : '<p class="empty">None: every open application has a score.</p>'}</section>
    <div class="mfoot"><button class="btn" type="button" data-close>Done</button></div></div>`, 'tbd');
  const f = $('#dlg [data-close]'); if (f) f.focus();
}
document.addEventListener('click', (e) => {
  const t = e.target; if (!t.closest || !t.closest('#dlg')) return;
  if (t.closest('[data-close-dlg]')) { $('#dlg').close(); return; }
  if (t.closest('[data-cl-all]') || t.closest('[data-cl-none]')) { const on = !!t.closest('[data-cl-all]'); $$('#dlg [data-cl]').forEach((c) => { c.checked = on; }); return; }
  if (t.closest('[data-co-close]')) {
    const ids = $$('#dlg [data-co]').filter((c) => c.checked).map((c) => c.dataset.co); if (!ids.length) return toast('Nothing selected');
    checkpoint(); let n = 0;
    for (const a of S.apps) if (ids.includes(a.id) && a.status === 'saved') { setStatus(a, 'missed'); n++; }
    save(); $('#dlg').close(); render(); return toast(`${plural(n, 'saved job')} closed as Missed deadline`, true);
  }
  if (t.closest('[data-cl-close]')) {
    const ids = $$('#dlg [data-cl]').filter((c) => c.checked).map((c) => c.dataset.cl); if (!ids.length) return toast('Nothing selected');
    checkpoint(); let n = 0;
    for (const a of S.apps) if (ids.includes(a.id) && a.status === 'applied') { setStatus(a, 'ghosted'); n++; }
    save(); $('#dlg').close(); render(); toast(`${plural(n, 'application')} closed as No response`, true);
  }
});
