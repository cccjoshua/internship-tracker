/* Internship Tracker page · Insights, the degree-level spot check and data cleanup.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- Insights ----------
   Every sent application is in one group: moved forward (an assessment, interview or offer), rejected, no reply (after 30
   days, or closed without one), or waiting (sent under 30 days ago, no reply yet). Only the first two are answers: silence
   is never called a result. Rates are out of the applications no longer waiting (the first three groups), so a burst of
   recent ones does not pull them down and silence still counts against them. Reply timing leaves out estimated dates. */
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
/* Outcomes (docs/DESIGN.md › Color): the one outcome you want is the only hue; a rejection is information, not an error, so it is dark
   gray, not red; "too early" is a hatch because it is not an outcome yet. Third field: CSS background; fourth: SVG fill. */
const HATCH_CSS = 'repeating-linear-gradient(135deg,var(--tertiary) 0 1.5px,var(--surface) 1.5px 4.5px);box-shadow:inset 0 0 0 1px var(--tertiary)';
const OUTCOMES = [['adv', 'Moved forward', 'var(--good)', 'var(--good)'], ['rej', 'Rejected', 'var(--ch-rej)', 'var(--ch-rej)'],
  ['none', `No reply, ${MATURE}+ days`, 'var(--ch-none)', 'var(--ch-none)'], ['early', `Waiting, under ${MATURE} days`, HATCH_CSS, 'url(#iat-hatch)']];
/* What each outcome means, in one line, for tooltips and the How to read notes. */
const OUTCOME_HINT = { adv: 'reached an assessment, interview or offer', rej: 'rejected after applying', none: `no reply after ${MATURE} days, or closed without one`, early: `sent under ${MATURE} days ago, no reply yet` };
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
const pct0 = (x) => x === null ? '—' : Math.round(x * 100) + '%';
/* A rate is shown only once this many applications are no longer waiting; below it one reply would swing it. */
const RATE_MIN_N = 10;
/* A typical reply time needs at least this many replies; with fewer, one fast or slow reply is the whole answer. */
const MED_MIN_N = 5;
/* ---------- Insights page ----------
   Five cards, in the order a person asks: where do I stand, am I keeping pace, where do applications stop, what do
   they pay, what is waiting. Every outcome has one name and one color everywhere: Moved forward (green), Rejected (dark slate),
   No reply (light gray), Waiting (hatched). Rates appear only from RATE_MIN_N applications no longer waiting. */
R.insights = () => {
  const A = S.apps, appliedA = A.filter((a) => reached(a, 'applied')), applied = appliedA.length;
  if (!applied) return `<div class="panel empty-panel center"><svg class="ep-ic" viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3.5 20.5h17"/><path d="M7 17v-5M12 17V7M17 17v-8"/></svg><h2>No results yet</h2><p class="sub">Your pace, where applications stop and who has not replied appear here after your first application. Mark one as applied from Applications or a job page.</p><a class="btn primary" href="#table">Open Applications</a></div>`;
  const k = insPeriod(), R0 = insRange(k), label = (INS_PERIODS.find(([x]) => x === k) || [])[1];
  const cur = appliedA.filter((a) => inRange(a, R0.from, R0.to)), prev = R0.prevFrom ? appliedA.filter((a) => inRange(a, R0.prevFrom, R0.prevTo)) : null;
  const c = insStats(cur), p = prev ? insStats(prev) : null, season = insStats(appliedA);
  const seg = `<div class="segctl ins-seg" role="group" aria-label="Period">${INS_PERIODS.map(([x, l]) => `<button type="button" data-insp="${x}" aria-pressed="${x === k}">${l}</button>`).join('')}</div>`;
  const col = Object.fromEntries(OUTCOMES.map(([o, , bg]) => [o, bg]));
  const rated = c.dec >= RATE_MIN_N;

  /* Where applications stop: each stage from the one before; the biggest drop (from a stage with 3+) is named once. */
  const st = [['Sent', c.n, 'var(--st-applied)'], ['Assessment', c.adv, 'var(--st-oa)'], ['Interview', c.iv, 'var(--st-interview)'], ['Offer', c.off, 'var(--st-offer)']];
  let worst = null;
  st.forEach(([l, v], i) => { if (!i) return; const pr = i === 1 ? c.dec : st[i - 1][1]; if (pr >= 3) { const r = v / pr; // the first step leaves out the ones still waiting: they have not failed
      if (!worst || r < worst.r) worst = { r, a: st[i - 1][0], b: l, from: pr, on: v }; } });
  /* One sentence from the user's own numbers, then the one thing that helps most at that step. */
  const advice = (w) => { if (!w) return ''; const k = `${w.from - w.on} of ${w.from}`;
    return w.a === 'Sent' ? `${c.rej ? `${c.rej} rejected` : ''}${c.rej && c.none ? ', ' : ''}${c.none ? `${c.none} never answered` : ''}${c.adv ? `, ${c.adv} moved forward` : ', none moved forward yet'}. Before you send the next one, find a person at the company and check that the resume shows the required skills.`
      : w.a === 'Assessment' ? `${k} assessments did not lead to an interview. Note what was asked while you remember it.`
      : `${k} interviews did not lead to an offer. Add a debrief to each one while it is fresh.`; };

  /* 1. Summary: five numbers; the last four add up to the applications sent, and one line on what to do. */
  const cell = (o, n, l, sub) => `<div role="listitem" class="sm-c"><span class="sm-k"><i style="background:${col[o] || 'var(--st-applied)'}" aria-hidden="true"></i>${l}</span><b class="mono">${n}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const ofResult = (n) => rated ? `${pct0(n / c.dec)} of the ${c.dec} no longer waiting` : '';
  const takeaway = !c.n ? 'No applications sent in this period.'
    : worst && worst.r < 1 && c.dec >= 3 ? advice(worst)
    : !c.dec ? `Most answers arrive within ${MATURE} days of applying.`
    : !rated ? `Rates appear once ${RATE_MIN_N} applications are no longer waiting (now ${c.dec}).`
    : c.adv ? `${pct0(c.advR)} of the ${c.dec} no longer waiting moved forward.` : `None of the ${c.dec} no longer waiting has moved forward yet.`;
  const reply = c.nWaits >= MED_MIN_N && c.med !== null ? ` Half of the replies came within ${Math.round(c.med)} days.` : '';
  const summary = `<section class="panel ins-sum" aria-labelledby="insSumH"><h2 id="insSumH">Where you stand <small>${label.toLowerCase()}${p ? ` · ${c.n - p.n === 0 ? 'same as the ' + k + ' days before' : `${Math.abs(c.n - p.n)} ${c.n > p.n ? 'more' : 'fewer'} than the ${k} days before`}` : ''}</small></h2>
    <div class="sm-grid" role="list">
      ${cell('sent', c.n, 'Sent', '')}
      ${cell('adv', c.adv, 'Moved forward', ofResult(c.adv) || 'assessment, interview or offer')}
      ${cell('rej', c.rej, 'Rejected', ofResult(c.rej))}
      ${k === '30' && !c.none ? '' /* nothing sent in the last 30 days can be 30 days old */ : cell('none', c.none, 'No reply', ofResult(c.none) || `${MATURE}+ days since applying`)}
      ${cell('early', c.early, 'Waiting', `under ${MATURE} days, no reply yet`)}
    </div>
    ${c.n >= RATE_MIN_N ? `<div class="omix" role="img" aria-label="${OUTCOMES.map(([o, l]) => `${l}: ${c[o]}`).join(', ')}">${OUTCOMES.map(([o, l, bg]) => c[o] ? `<span style="flex:${c[o]};background:${bg}" title="${esc(l)}: ${c[o]}"></span>` : '').join('')}</div>` : ''}
    <p class="sm-take">${esc(takeaway)}${reply}</p></section>`;

  /* 2. Pace: applications per week, colored by what happened to them, against the weekly goal; then the next 4 weeks. */
  /* The chart covers the period chosen above it, in whole weeks. */
  const firstD = parse(appliedA.map(sentOn).filter(Boolean).sort()[0] || iso(TODAY)) || TODAY, W = k === '30' ? 5 : k === '90' ? 13 : Math.max(5, Math.min(26, Math.floor((weekStart() - firstD) / (7 * 864e5)) + 2)), start = weekStart(); start.setDate(start.getDate() - 7 * (W - 1));
  const wk = Array.from({ length: W }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + 7 * i); return { d, c: 0, seg: { adv: 0, rej: 0, none: 0, early: 0 } }; });
  const wi = (s2) => { const d = parse(s2); if (!d) return -1; const i = Math.floor((d - start) / (7 * 864e5)); return i >= 0 && i < W ? i : -1; };
  for (const a of appliedA) { const i = wi(sentOn(a)); if (i >= 0) { wk[i].c++; wk[i].seg[outcomeOf(a)]++; (wk[i].apps = wk[i].apps || []).push(a); } }
  const marks = []; for (const ev of (HOOKS.changeEvents ? HOOKS.changeEvents() : [])) { const i = wi(ev.d); if (i < 0) continue; const m = marks.find((x) => x.i === i); if (m) { if (!m.what.includes(ev.what)) m.what.push(ev.what); } else marks.push({ i, d: ev.d, what: [ev.what] }); }
  const selKey = UI.insWeek && wk.some((w) => iso(w.d) === UI.insWeek && w.c) ? UI.insWeek : '';
  const goalW = Math.max(0, +S.settings.weeklyGoal || 0);
  UI.week = { wk, goalW, goalMax: goalTop(), stacked: true, marks, sel: selKey };
  const last4 = wk.slice(-4).reduce((t, w) => t + w.c, 0), pace = Math.round(last4 / 4 * 10) / 10, next = Math.round(pace * 4);
  const ahead = season.dec >= RATE_MIN_N && season.adv ? ` At that pace and your ${pct0(season.advR)} success rate so far, the next ${next} applications would bring about <b>${Math.round(next * season.advR)}</b> assessments or interviews.` : '';
  const paceLine = `<b>${pace}</b> a week over the last 4 weeks${goalW ? `, goal ${goalText()}` : ''}.${ahead}`;
  const activity = `<section class="panel chart"><h2>Weekly pace <small>applications sent per week · last ${W} weeks</small></h2>
    <div id="weekChart" class="chartbox">${weekSvg(880)}</div>
    <div class="legend">${OUTCOMES.filter(([o]) => wk.some((w) => w.seg[o])).map(([, l, bg]) => `<span><i style="background:${bg}"></i>${esc(l)}</span>`).join('')}${goalShown(Math.max(...wk.map((w) => w.c)), goalW) ? `<span><i class="dash"></i>Goal ${goalText()} a week</span>` : ''}${marks.length ? '<span><i class="mk" aria-hidden="true"></i>Starting resume changed</span>' : ''}</div>
    <p class="pace">${paceLine}</p>
    ${selKey ? weekDetail(wk.find((w) => iso(w.d) === selKey)) : `<details class="why chart-why"><summary>How to read this chart</summary><p>Each bar is one week’s applications; select a bar to see them. Colors show what happened since: ${OUTCOMES.map(([o, l]) => `${l.toLowerCase()} = ${OUTCOME_HINT[o]}`).join('; ')}. Recent weeks are mostly “waiting”, so read results from the older weeks${marks.length ? '. A ▼ marks a starting resume change; treat a difference before and after it as a hint, not proof' : ''}.</p></details>`}</section>`;

  /* 3. Where applications stop: count and the share of the stage before, one number each. */
  const frows = st.map(([l, v, bg], i) => {
    const pr = i ? st[i - 1][1] : null, r = i && pr ? v / pr : null;
    return `<div class="frow${v ? '' : ' zero'}"><span>${l}</span><div class="fbar" aria-hidden="true">${v ? `<span style="width:${Math.max(3, c.n ? v / c.n * 100 : 0)}%;background:${bg}"></span>` : ''}</div><span class="num"><b>${v}</b>${i ? (r === null ? ' · —' : pr < RATE_MIN_N ? ` of ${pr}` : ` · ${pct0(r)}`) : ''}</span></div>`;
  }).join('');
  const funnel = c.n && st.slice(1).some(([, v]) => v) ? `<section class="panel"><h2>Where applications stop <small>% of the step before</small></h2>
    <div class="funnel ins-funnel">${frows}</div>${worst && worst.r < 1 ? `<p class="ins-call"><b>Biggest drop: ${esc(worst.a)} → ${esc(worst.b)}</b> · ${worst.from < RATE_MIN_N ? `${worst.from - worst.on} of ${worst.from}` : pct0(1 - worst.r)} ${worst.a === 'Sent' ? `of those no longer waiting did not move on${c.early ? `; ${c.early} are still waiting` : ''}` : 'did not move on'}.</p>` : ''}</section>` : '';

  /* 4. Pay: what the sent applications pay, per hour, from the pay you entered or the posting. A range counts at its
     middle. Pay bands come first; a higher- vs lower-pay comparison appears only once enough are no longer waiting and one has moved forward. */
  /* Per hour from any period (C.payLabel). Pay in another currency, and yearly job-code ranges above $100 an hour, are
     left out of the figures and named in the last line, so one full-time salary range cannot become "Highest". */
  const labelled = cur.map((a) => ({ a, L: C.payLabel(payOf(a)) }));
  const paid = labelled.filter((x) => x.L && x.L.currency === 'USD' && !x.L.jobCode).map((x) => ({ a: x.a, h: x.L.mid })).sort((x, y) => x.h - y.h);
  const jobCode = labelled.filter((x) => x.L && x.L.jobCode).length, otherCur = labelled.filter((x) => x.L && x.L.currency !== 'USD').length;
  const noPay = labelled.filter((x) => !x.L).length;
  const hr = (v) => { const x = v >= 100 ? Math.round(v) : Math.round(v * 2) / 2; return '$' + x.toLocaleString('en-US', { minimumFractionDigits: x % 1 ? 2 : 0 }) + '/hr'; };
  const mo = (v) => '≈ $' + (Math.round(v * C.HOURS_YEAR / 12 / 50) * 50).toLocaleString('en-US') + ' a month';
  let payCard = '';
  if (c.n) {
    if (!paid.length) payCard = `<section class="panel ins-pay"><h2>Pay <small>per hour · applications sent</small></h2><p class="empty">None of the applications sent in this period lists pay. Add it in Edit application, or analyze the posting, to see the range you apply to.</p></section>`;
    else {
      const hs = paid.map((x) => x.h), lo = hs[0], hi = hs[hs.length - 1], mid = median(hs);
      let step = [5, 10, 15, 20, 25, 50].find((s2) => Math.ceil(hi / s2) - Math.floor(lo / s2) <= 5) || 50;
      const b0 = Math.floor(lo / step) * step, nb = Math.max(1, Math.ceil((hi + 0.01 - b0) / step));
      const bands = Array.from({ length: nb }, (_, i) => { const f = b0 + i * step, t = f + step, inB = paid.filter((x) => x.h >= f && (x.h < t || (i === nb - 1 && x.h <= t)));
        return { l: `$${f}–${t}`, n: inB.length, adv: inB.filter((x) => outcomeOf(x.a) === 'adv').length }; });
      const bmax = Math.max(1, ...bands.map((b) => b.n));
      const brows = bands.map((b) => `<div class="frow${b.n ? '' : ' zero'}"><span>${b.l}</span><div class="fbar" aria-hidden="true">${b.n ? `<span style="width:${b.n / bmax * 100}%;background:var(--st-applied)"></span>${b.adv ? `<span class="fadv" style="width:${b.adv / bmax * 100}%"></span>` : ''}` : ''}</div><span class="num"><b>${b.n}</b>${b.adv ? ` · ${b.adv} moved forward` : ''}</span></div>`).join('');
      const decided = paid.filter((x) => outcomeOf(x.a) !== 'early'), PAY_MIN = 6;
      let cmp;
      if (decided.length >= PAY_MIN) {
        const up = decided.filter((x) => x.h >= mid), dn = decided.filter((x) => x.h < mid), f = (L) => `${L.filter((x) => outcomeOf(x.a) === 'adv').length} of ${L.length}`;
        cmp = c.adv ? `Roles paying ${hr(mid)} or more moved forward ${f(up)} times; roles paying less, ${f(dn)}.` : 'Nothing has moved forward yet, so pay cannot be compared with results.';
      } else cmp = `A higher- vs lower-pay comparison appears once ${PAY_MIN} applications with pay are no longer waiting (now ${decided.length}).`;
      payCard = `<section class="panel ins-pay" aria-labelledby="insPayH"><h2 id="insPayH">Pay <small>per hour, before tax</small></h2>
        <div class="sm-grid pay-grid" role="list">
          <div role="listitem" class="sm-c"><span class="sm-k">Lowest</span><b class="mono">${hr(lo)}</b><small>${mo(lo)}</small></div>
          <div role="listitem" class="sm-c"><span class="sm-k">Middle</span><b class="mono">${hr(mid)}</b><small>half pay more, half less</small></div>
          <div role="listitem" class="sm-c"><span class="sm-k">Highest</span><b class="mono">${hr(hi)}</b><small>${mo(hi)}</small></div>
        </div>
        ${paid.length >= 2 ? `<div class="funnel ins-funnel pay-bands${bands.some((b) => b.adv) ? ' has-adv' : ''}" role="img" aria-label="${esc(bands.map((b) => `${b.l} an hour: ${b.n} sent, ${b.adv} moved forward`).join('; '))}">${brows}</div>
        ${bands.some((b) => b.adv) ? '<div class="legend"><span><i style="background:var(--st-applied)"></i>Sent</span><span><i style="background:var(--good)"></i>Moved forward</span></div>' : ''}` : ''}
        <p class="sm-take">${esc(cmp)}${[noPay ? `${noPay} without listed pay` : '', jobCode ? `${jobCode} with a yearly job-code range above $100/hr` : '', otherCur ? `${otherCur} paid in another currency` : ''].filter(Boolean).map((t, i, arr) => (i ? (i === arr.length - 1 ? ' and ' : ', ') : ' Left out: ') + t).join('')}${noPay || jobCode || otherCur ? '.' : ''}</p></section>`;
    }
  }

  /* 4. Waiting for a reply, by age, cut at your own follow-up and close marks. */
  const fu = +S.settings.followUpDays || 14, waitA = appliedA.filter((a) => a.status === 'applied');
  const ql = quietLimit(), fuD = Math.min(fu, ql - 1);
  const buckets = [[`0–${Math.min(7, fuD - 1)} days`, 0, Math.min(7, fuD - 1)], [`8–${fuD - 1} days`, 8, fuD - 1], [`${fuD}–${ql - 1} days`, fuD, ql - 1], [`${ql}+ days`, ql, 1e9]].filter(([, lo, hi]) => hi >= lo).map(([l, lo, hi]) => ({ l, lo, hi, n: waitA.filter((a) => sentAge(a) >= lo && sentAge(a) <= hi).length }));
  const wmax = Math.max(1, ...buckets.map((b) => b.n)), pastFu = waitA.filter((a) => sentAge(a) >= fuD), done = pastFu.filter((a) => (a.followLog || []).length || a.followedUp).length, dueFu = pastFu.length - done, silent = waitA.filter((a) => outcomeOf(a) === 'none').length, old = waitA.filter((a) => sentAge(a) >= ql).length;
  const waiting = `<section class="panel"><h2>Applied, no answer yet <small>${waitA.length ? `all ${waitA.length}, whatever the period above${silent ? ` · ${waitA.length - silent} sent under ${MATURE} days ago, ${silent} earlier` : ''}` : 'days since you applied'}</small></h2>
    ${waitA.length ? `<div class="ins-age">${buckets.map((b) => `<div class="ag${b.lo >= ql ? ' old' : b.lo >= fuD ? ' due' : ''}" title="${b.lo >= ql ? 'Past your close-as-No-response mark' : b.lo >= fuD ? 'Past your follow-up mark' : ''}"><span class="ag-l">${b.l}</span><div class="fbar" aria-hidden="true">${b.n ? `<span style="width:${Math.max(4, b.n / wmax * 100)}%"></span>` : ''}</div><b class="mono">${b.n}</b></div>`).join('')}</div>
    <div class="row ins-acts">${dueFu ? `<span class="sub">${pastFu.length} past your ${fuD}-day follow-up mark: ${done ? `${done} followed up, ` : ''}${dueFu} to do.</span><a class="btn sm" href="#dashboard">Follow up</a>` : `<span class="sub">${done ? `All ${done} past your ${fuD}-day mark are followed up.` : 'Nothing past your follow-up mark.'}</span>`}${old ? `<button type="button" class="btn sm ghost" data-action="cleanup">Close ${old} quiet ${old === 1 ? 'one' : 'ones'}…</button>` : ''}</div>`
    : '<p class="empty">Nothing waiting: every application has a reply or is closed.</p>'}</section>`;

  /* 5. With and without a contact: counts from the first application; rates only when both groups are large enough. The
     groups are not a trial (you may write to people about the jobs you want most), so the page never says "because". */
  const grp = (L) => { const x = insStats(L); return { n: L.length, dec: x.dec, adv: x.adv }; };
  const wi1 = grp(cur.filter(reachedOut)), wo = grp(cur.filter((a) => !reachedOut(a))), both = wi1.dec >= RATE_MIN_N && wo.dec >= RATE_MIN_N;
  const crow = (l, g) => `<tr><th scope="row">${l}</th><td class="mono">${g.n}</td><td class="mono">${g.dec}</td><td class="mono"><b>${g.adv}</b>${both ? ` · ${pct0(g.adv / g.dec)}` : ''}</td></tr>`;
  const contactCard = c.n ? `<section class="panel ins-contact"><h2>With and without a contact <small>someone you wrote to, or who referred you</small></h2>
    <table class="calib ct-cmp"><thead><tr><th scope="col"><span class="sr">Group</span></th><th scope="col">Sent</th><th scope="col">No longer waiting</th><th scope="col">Moved forward</th></tr></thead><tbody>${crow('With a contact', wi1)}${crow('Without', wo)}</tbody></table>
    <p class="sm-take">${both ? 'Read it as a hint: you may write to people about the jobs that fit you best.' : !wi1.n ? `None of these ${c.n} applications had a contact. The Apply step now starts with finding one; the comparison appears at ${RATE_MIN_N} in each group.` : `Rates appear once each group has ${RATE_MIN_N} no longer waiting.`}</p></section>` : '';

  return `<div class="ins-page">
    <div class="ins-head">${seg}<span class="sub">${k === 'all' ? 'All applications this season' : `Sent ${fmt(R0.from)} – ${fmt(R0.to)}`}</span><span class="grow"></span><button type="button" class="btn sm" data-action="ins-print" title="Print or save as PDF, for a career advisor or mentor">Export PDF</button></div>
    <p class="print-only ins-print-h">Internship Tracker · Insights · ${esc(label)} · ${fmt(iso(TODAY))}</p>
    ${offerCompare()}
    ${summary}
    ${activity}
    <div class="ins-two">${funnel}${waiting}</div>
    ${contactCard}
    ${payCard}
    <details class="panel ins-about"><summary><h2>About these numbers</h2></summary>
      <div class="ins-about-b">
      <section class="panel ins-def"><h2>Definitions</h2><dl class="def-l">${OUTCOMES.map(([o, l, bg]) => `<dt><i style="background:${bg}" aria-hidden="true"></i>${l}</dt><dd>${OUTCOME_HINT[o]}</dd>`).join('')}
        <dt>Rates</dt><dd>out of the applications no longer waiting, and shown once there are ${RATE_MIN_N}; silence counts, so the rate is not flattered</dd>
        <dt>Reply time</dt><dd>the middle value of days from applying to the first reply, once there are ${MED_MIN_N} replies; estimated dates from imports are left out${season.est ? ` (${season.est} now)` : ''}</dd></dl></section>
      ${dataQualityPanel(appliedA)}
      <section class="panel ins-raw"><h2>Raw data <small>one row per sent application</small></h2>
        <p class="sub">For your own analysis in Python, R or a spreadsheet: outcome, dates, days to the first reply, track, source, referral, tailoring and match. Dates you did not record stay empty; estimated reply dates are flagged.</p>
        <div class="row"><button type="button" class="btn sm" data-action="ins-csv">Download data (.csv)</button></div></section></div></details>
  </div>`;
};
/* One week's applications, opened from its bar: what each became, with what you sent. */
function weekDetail(w) {
  if (!w || !w.apps) return '';
  const end = new Date(w.d); end.setDate(end.getDate() + 6);
  const oc = Object.fromEntries(OUTCOMES.map(([o, l, col]) => [o, [l, col]]));
  const short = { adv: 'Moved forward', rej: 'Rejected', none: 'No reply', early: 'Waiting' };
  const rows = w.apps.slice().sort((x, y) => sentOn(x).localeCompare(sentOn(y))).map((a) => { const o = outcomeOf(a), v = eligOf(a), t = tailoredOf(a);
    return `<tr><td class="co"><button type="button" data-open="${a.id}" title="Open ${esc(a.company)}">${esc(a.company)}</button><span class="sub2">${esc(a.role)}</span></td>
      <td>${a.track ? `<span class="chip tag">${esc(TRACK_NAME[a.track] || a.track)}</span>` : '<span class="na-s">—</span>'}</td>
      <td>${v && v.total !== null ? `<span class="mono">${v.total}</span>` : '<span class="na-s" title="Not analyzed">—</span>'}</td>
      <td>${t === true ? 'Tailored' : t === false ? 'Base' : '<span class="na-s">—</span>'}</td>
      <td class="dt">${fmt(sentOn(a))}</td>
      <td><span class="oc-t"><i style="background:${oc[o][1]}" aria-hidden="true"></i>${short[o]}</span></td></tr>`; }).join('');
  return `<div class="wk-detail" id="wkDetail"><div class="wk-h"><b>Week of ${fmt(iso(w.d))}</b><span class="sub">${plural(w.c, 'application')} sent ${fmt(iso(w.d))} – ${fmt(iso(end))}</span><span class="grow"></span><button type="button" class="btn sm ghost" data-wk-close>Done</button></div>
    <div class="tscroll"><table class="calib wk-t"><thead><tr><th scope="col">Company · Role</th><th scope="col">Role type</th><th scope="col">Match</th><th scope="col">Resume</th><th scope="col">Sent</th><th scope="col">Outcome</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
/* Data check: the gaps that make the numbers above less accurate, each with a way to fix it. */
function dataQualityPanel(appliedA) {
  const rows = [
    [appliedA.filter(estReply).length, 'reply dates were estimated on import', 'They are left out of reply timing. Set the real date in the application’s history if you know it.'],
    [appliedA.filter((a) => !a.posted).length, 'have no posting date', 'Without it the “When you applied” comparison cannot use them.'],
    [appliedA.filter((a) => !a.track).length, 'have no role type', 'Set one so they count in the comparison by role.'],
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
      ${unscored.length ? `<p class="sub">No posting text is saved for these, so no match can be computed. Open each and paste the description (or analyze it if the link still works).</p><ul class="dh-list">${u}</ul>` : '<p class="empty">None: every open application has a score.</p>'}</section>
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
