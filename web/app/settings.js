/* Internship Tracker page · Settings.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- settings ---------- */
/* Grouped the way macOS System Settings groups its sidebar: what you look for, how it is ranked, your routine, the app. */
/* Settings is how the app works for you; facts about you (preferences, work authorization, resume versions) live in
   Profile (DESIGN.md §21). Grouped like System Settings: the feed, ranking, your routine, the app. */
/* Four groups, as in System Settings: your search (feed, scoring), your routine (goals, notifications), Claude, and
   your data (the sponsorship records scores rely on, the data check, backups). Each setting lives in the pane about
   what it changes, so nothing has to be looked for in two places. */
const SECTIONS = [['search', 'Listings feed'], ['scoring', 'Scoring'], ['goals', 'Goals', 1], ['calendar', 'Notifications'], ['claude', 'Claude', 1], ['sponsor', 'Sponsorship data', 1], ['health', 'Data check'], ['data', 'Your data'], ['appearance', 'Appearance', 1]];
const MOVED_TO_PROFILE = { workauth: 'auth', resumes: 'rules' };
const numField = (id, label, key, min, max, hint, step) => `<label class="field"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" step="${step || 1}" data-setting="${key}" data-min="${min}" data-max="${max}" value="${esc(S.settings[key])}">${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
R.settings = () => {
  const st = S.settings;
  let tot = 0; for (const k of C.WEIGHT_KEYS) tot += Math.max(0, +st.weights[k] || 0);
  const mine = new Set(st.mySkills);
  const where = Store.mode === 'file' ? 'Saved to <b>data/tracker.json</b> on your computer. A backup is made at most every 30 minutes and before every delete, import or restore.' : 'Saved in <b>this browser only</b>. Clearing site data erases it, so export a backup regularly, or run the local server to save to a file.';
  const calUrl = location.origin + '/calendar.ics';
  const notifState = !('Notification' in window) ? 'This browser does not support notifications.' : Notification.permission === 'denied' ? 'Blocked in the browser’s site settings. Allow notifications for this page there, then switch this on.' : st.notify && Notification.permission === 'granted' ? 'On. Reminders appear while a tracker tab is open (it can be in the background).' : 'Off.';
  const pane = settingsPaneNow();
  return `<div class="settings" data-pane="${pane}">
  <nav class="stoc" aria-label="Settings sections">${SECTIONS.map(([k, l, gap]) => `${gap ? '<span class="stoc-gap" aria-hidden="true"></span>' : ''}<a href="#settings/${k}" data-stoc="${k}"${k === pane ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  <div class="sbody">
  <section class="panel" id="s-search"><h2>Listings feed <small>which new listings come in, and how often</small></h2>
    <div class="notice"><span><b>What you are looking for lives in your Profile:</b> ${st.targets.length ? st.targets.join(', ') : 'no target tracks'} · ${st.places.length ? esc(st.places.join(', ')) : 'any place'} · ${(() => { const ps = profileSkills(); return ps ? `${plural(ps.length, 'skill')} from your Profile for scoring` : `${plural(mine.size, 'skill')} ticked for scoring`; })()}.</span><a class="btn sm" href="#profile/prefs">Edit in Profile</a></div>
    <label class="switch"><input type="checkbox" id="p-hide" ${st.hideNoSponsor ? 'checked' : ''}> Hide listings that say they do not sponsor visas ${eff(true)}</label>
    <div class="grid2">${numField('p-window', `Show listings posted in the last (days) ${eff(false)}`, 'windowDays', 1, 60)}
      ${numField('p-hours', 'Refresh listings every (hours) <span class="eff later">applies within 5 min</span>', 'fetchHours', 1, 24)}</div>
    <div class="row"><span class="empty fetch-line">${fetchSummary()}</span><button class="btn sm" type="button" data-action="refresh" ${refreshing ? 'disabled' : ''}>${refreshing ? 'Refreshing…' : 'Refresh now'}</button></div>
    <p class="empty">The refresh runs on your Mac with no AI calls. The Mac must be awake; a missed run happens within 5 minutes of waking.</p>
    ${HOOKS.postingChecks ? HOOKS.postingChecks() : ''}</section>

  <section class="panel" id="s-scoring"><h2>Scoring ${eff(true)}</h2>
    <div class="field"><span>Weights <span class="hint">relative, any scale; the share column shows each one’s part of 100 points</span></span>
    <div class="weights">${C.WEIGHT_KEYS.map((k) => { const sh = tot ? (Math.max(0, +st.weights[k] || 0) / tot * 100) : 0; return `<label for="w-${k}">${WEIGHT_LABEL[k]} <span class="hint">· ${WEIGHT_HINT[k]}</span></label><input id="w-${k}" type="number" min="0" max="100" step="5" data-weight="${k}" value="${st.weights[k]}"><span class="share" aria-label="${Math.round(sh)} percent"><span class="prog"><span style="width:${sh}%"></span></span>${Math.round(sh)}%</span>`; }).join('')}</div></div>
    <div class="grid2">
      ${numField('p-tshare', '“Apply now”: top share of listings (%)', 'topShare', 1, 50, 'Relative to today’s eligible listings, because listing priorities bunch together. With fewer than 10 listings the Fit bands below are used.')}
      ${numField('p-lshare', '“Low priority”: bottom share (%)', 'lowShare', 0, 50, 'These go to the collapsed “Lower priority” group. Nothing is hidden.')}
      ${numField('p-top', 'Strong fit from (analyzed jobs)', 'topScore', 1, 100, 'An analyzed job’s Fit at or above this, with nothing to confirm, is “Apply now”.')}
      ${numField('p-min', 'Weak fit below (analyzed jobs)', 'minScore', 0, 99, 'An analyzed job’s Fit below this is “Low priority”.')}
      ${numField('p-pen', 'No-sponsorship penalty (points)', 'noSponsorPenalty', 0, 100, 'Subtracted when a posting says it will not sponsor.')}
      ${numField('p-hl', 'Recency half-life (days)', 'recencyHalfLife', 1, 30, 'The recency points halve every this many days.')}
    </div>
    ${HOOKS.fitWeights ? HOOKS.fitWeights() : ''}
    <div class="row"><button class="btn sm plain" type="button" data-action="scoring-reset" title="Undo is available">Reset scoring to defaults</button></div>
    <div class="field"><span>Preview: top listings now <span class="hint">· arrows show the change since you opened this page</span></span>${previewList()}</div>
    <h3 class="sub-h" id="s-outcomes-h">Score vs. outcomes</h3>${calibration()}</section>

  <section class="panel" id="s-goals"><h2>Goals ${eff(true)} <small>your pace, and when to follow up or close</small></h2>
    <div class="grid2">${numField('p-dgoal', 'Daily goal (applications)', 'dailyGoal', 1, 20)}${numField('p-wgoal', 'Weekly goal (applications)', 'weeklyGoal', 1, 60)}
      ${(() => { const d = +S.settings.dailyGoal || 3, w = +S.settings.weeklyGoal || 10; return d * 5 !== w ? `<p class="sub goal-sync" style="grid-column:1/-1">At ${d} a day, five weekdays make ${d * 5}; your weekly goal is ${w}, so the two tiles on the Dashboard disagree. <button type="button" class="linkbtn" data-action="sync-goals">Set the weekly goal to ${d * 5}</button></p>` : ''; })()}
      ${numField('p-minpay', 'Lowest pay you’d take ($ per hour, 0 = none)', 'minHourly', 0, 300, 'Pay below it is marked in Listings and Applications; nothing is hidden.', 0.5)}${numField('p-fu', 'Suggest a follow-up after (quiet days)', 'followUpDays', 3, 60)}${numField('p-stale', 'Offer to close as “No response” after (days)', 'staleDays', 15, 120)}
      ${numField('p-maxage', 'Close saved jobs not sent once the posting is older than (days)', 'maxPostAge', 7, 120, 'Interview chances fall as a posting ages. Closed as “Missed deadline”, never deleted; a future deadline keeps a job open.')}
      <label class="switch"><input type="checkbox" id="p-autoclose" ${st.autoCloseOld !== false ? 'checked' : ''}> Close them automatically once a day, with Undo (off: the Dashboard asks first)</label>
      ${numField('p-sstale', 'Remind me about a saved application after (days)', 'savedStaleDays', 2, 30)}${numField('p-slimit', 'Saved list limit', 'savedLimit', 3, 60, 'Saved applications lead today’s queue. Past the limit, the dashboard asks you to apply or drop a few first.')}</div>
</section>

  ${HOOKS.settings ? HOOKS.settings() : ''}
  ${HOOKS.sponsorData ? HOOKS.sponsorData() : ''}
  ${HOOKS.dataCheck ? HOOKS.dataCheck() : ''}


  <section class="panel" id="s-calendar"><h2>Notifications <small>what reaches you outside the app</small></h2>
    <div class="field"><span>New listings</span><label class="switch"><input type="checkbox" id="p-notify" ${st.notifyNew !== false ? 'checked' : ''}> <span>Notify me on this Mac when a refresh finds new strong matches <span class="hint">at or above your Top score</span></span></label></div>
    <div class="field"><span>Reminders</span>${IS_MAC ? `<label class="switch"><input type="checkbox" id="p-remind" ${st.remindDue !== false ? 'checked' : ''}> Remind me on this Mac each morning about deadlines, interviews, next steps and follow-ups</label>
      <span class="hint">One notification after 8:00, sent by the tracker on your Mac, so it arrives with the window closed. Nothing is sent on a day with nothing due.</span>` : `<label class="switch"><input type="checkbox" id="p-remind-web" ${st.notify && 'Notification' in window && Notification.permission === 'granted' ? 'checked' : ''} ${'Notification' in window ? '' : 'disabled'}> Remind me about deadlines, interviews, follow-ups and new “Apply now” matches</label>
      <span class="hint">${notifState}</span>${st.notify && 'Notification' in window && Notification.permission === 'granted' ? '<div class="row"><button class="btn sm" type="button" data-action="notify-test">Send a test notification</button></div>' : ''}`}</div>
    <h3 class="sub-h">Calendar</h3>
    ${Store.mode === 'file' ? `<p class="empty">Deadlines of saved applications, next steps and interview rounds, as a calendar your calendar app can subscribe to. It updates on its own while the tracker is running.</p>
    <div class="field"><span>Subscription address</span><div class="copy"><input id="calUrl" type="text" readonly value="${esc(calUrl)}" aria-label="Calendar subscription address"><button class="btn" type="button" data-action="copy-cal">Copy</button></div>
    <span class="hint">Apple Calendar: File › New Calendar Subscription, paste the address. Google Calendar cannot reach your Mac, so download the file and import it instead.</span></div>
    <div class="row"><a class="btn" href="calendar.ics?download=1" download="internship-tracker.ics">Download .ics file</a></div>`
      : '<p class="empty">The calendar is served by the local server. Start it with <span class="kbd">python3 server.py</span> to subscribe or download.</p>'}</section>

  <section class="panel" id="s-data"><h2>Your data <small>${plural(S.apps.length, 'application')} · ${plural(F.listings.length + S.manualListings.length, 'listing')}</small></h2>
    <p class="empty">${where}</p>
    <div class="row"><button class="btn" type="button" data-action="export">Download backup</button><button class="btn" type="button" data-action="pick-import">Import file…</button><button class="btn" type="button" data-action="pick-restore">Restore from file…</button><button class="btn ghost" type="button" data-action="export-csv">Export CSV</button></div>
    <p class="empty">Download saves everything as a .json file. Import adds rows from a .json backup or a .csv (columns like Company, Role, Status, Location, Link, Deadline) and skips duplicates. Restore replaces everything with a .json backup; you can undo it.</p>
    <input type="file" id="fileImport" accept=".json,.csv,application/json,text/csv" hidden><input type="file" id="fileRestore" accept=".json,application/json" hidden>
    <details class="why"><summary>Paste text instead</summary><div class="field" style="margin-top:8px"><textarea id="io" rows="5" aria-label="Paste JSON or CSV" placeholder="Paste a JSON backup, or CSV with a header row"></textarea>
      <div class="row"><button class="btn sm" type="button" data-action="import">Import pasted</button><button class="btn sm" type="button" data-action="restore">Restore pasted</button><button class="btn sm ghost" type="button" data-action="copy-data">Copy current data</button></div></div></details>
    <div class="row" style="border-top:1px solid var(--line);padding-top:12px">${S.apps.some((a) => !a.sample) ? '' : '<button class="btn ghost" type="button" data-action="load-samples">Load example data</button>'}<span style="margin-left:auto"></span><button class="btn ghost danger" type="button" data-action="clear-all">Clear all data</button></div>
    ${S.dismissed.length ? `<div class="row"><span class="empty">${plural(S.dismissed.length, 'dismissed listing')} stay hidden.</span><button class="btn sm ghost" type="button" data-action="undismiss">Show them again</button></div>` : ''}
    ${Store.mode === 'file' ? `<div class="field"><span>Backups on your computer</span><ul class="snaps" id="bkList"><li class="empty">Loading…</li></ul></div>`
      : snapshots().length ? `<div class="field"><span>Daily snapshots in this browser</span><ul class="snaps">${snapshots().map((k) => `<li><span class="mono">${k.slice(-10)}</span><button class="btn sm ghost" type="button" data-snap="${esc(k)}">Restore</button></li>`).join('')}</ul></div>` : ''}
  </section>

  <section class="panel" id="s-appearance"><h2>Appearance</h2>
    <label class="field" style="max-width:240px"><span>Theme</span><select id="p-theme">${opts([['system', 'Match the system'], ['light', 'Light'], ['dark', 'Dark']], themeNow())}</select></label>
    <div class="row"><button class="btn sm" type="button" data-action="tour">Take the tour</button><button class="btn sm ghost" type="button" data-action="onboarding">Run the setup guide again</button></div></section>
  </div></div>`;
};
function rankMap() { const m = new Map(); visibleListings().filter((l) => !l.dup).sort((a, b) => b.total - a.total).forEach((l, i) => m.set(l.id, i)); return m; }
function previewList() {
  const L = visibleListings().filter((l) => !l.dup).sort((a, b) => b.total - a.total).slice(0, 8);
  if (!L.length) return '<p class="empty">No listings yet.</p>';
  if (!UI.baseline) UI.baseline = rankMap();
  return `<ol class="prev">${L.map((l, i) => {
    const was = UI.baseline.get(l.id); const d = was === undefined ? null : was - i;
    const mv = d === null ? '<span class="mv up">new</span>' : d > 0 ? `<span class="mv up">↑${d}</span>` : d < 0 ? `<span class="mv down">↓${-d}</span>` : '<span class="mv same">–</span>';
    return `<li><span class="rk">${i + 1}</span>${ring(l.total, l.kind)}<span><b>${esc(l.company)}</b> <span class="sub" style="display:inline">${esc(l.role)}</span></span>${mv}</li>`;
  }).join('')}</ol>`;
}
function calibration() {
  const top = +S.settings.topScore || 75, min = +S.settings.minScore || 55;
  const bands = [[`${top}+`, (s) => s >= top], [`${min}–${top - 1}`, (s) => s >= min && s < top], [`below ${min}`, (s) => s < min], ['added by hand', null]];
  const rows = bands.map(([label, test]) => {
    const A = S.apps.filter((a) => reached(a, 'applied') && (test ? (typeof a.score === 'number' && test(a.score)) : typeof a.score !== 'number'));
    const rep = A.filter((a) => ['oa', 'interview', 'offer', 'rejected'].some((s) => reached(a, s))).length, iv = A.filter((a) => reached(a, 'interview')).length;
    const rate = (n) => A.length >= 5 ? Math.round(n / A.length * 100) + '%' : '—';
    return `<tr><td>${label}</td><td class="n">${A.length}</td><td class="n">${rate(rep)}</td><td class="n">${rate(iv)}</td></tr>`;
  }).join('');
  const reasons = {}; for (const d of S.dismissLog) { const r = d.reason || 'none'; (reasons[r] = reasons[r] || []).push(d.score); }
  const rlist = Object.entries(reasons).sort((a, b) => b[1].length - a[1].length);
  return `<p class="empty">Applications are grouped by the listing priority they had when you tracked them (descriptive only: it does not predict interviews or offers). Rates show once a group has 5 or more applications; calibrate when each group has about 10.</p>
    <table class="calib" tabindex="0"><thead><tr><th scope="col">Score when tracked</th><th scope="col">Applied</th><th scope="col">Reply rate</th><th scope="col">Interview rate</th></tr></thead><tbody>${rows}</tbody></table>
    ${rlist.length ? `<div class="field"><span>Why you dismissed listings</span><div class="ev">${rlist.map(([r, sc]) => { const nums = sc.filter((x) => typeof x === 'number'); return `<span class="chip tag">${esc(DISMISS_LABEL[r] || 'No reason given')} · ${sc.length}${nums.length ? ` · avg score ${Math.round(nums.reduce((a, b) => a + b, 0) / nums.length)}` : ''}</span>`; }).join('')}</div>
    <span class="hint">Many high-scoring dismissals for one reason suggest a weight to lower or a preference to change (for example locations).</span></div>` : '<p class="empty">Dismiss reasons will appear here once you dismiss listings.</p>'}`;
}
async function loadBackups() {
  const el = $('#bkList'); if (!el) return;
  try {
    const r = await fetch('api/backups', { cache: 'no-store' }); const list = await r.json();
    el.innerHTML = list.length ? list.slice(0, 12).map((b) => `<li><span class="mono">${esc(b.label)}</span><button class="btn sm ghost" type="button" data-bk="${esc(b.name)}">Restore</button></li>`).join('') + (list.length > 12 ? `<li class="empty">${list.length - 12} older backups in data/backups</li>` : '') : '<li class="empty">No backups yet. One is made after your first change.</li>';
  } catch (e) { el.innerHTML = '<li class="empty">Could not list backups.</li>'; }
}
