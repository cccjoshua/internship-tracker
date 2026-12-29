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
const SECTIONS = [['search', 'New listings', 'Every day'], ['goals', 'Goals'], ['calendar', 'Notifications'], ['appearance', 'Appearance'], ['claude', 'Claude', 'Advanced'], ['scoring', 'Scoring'], ['sponsor', 'Sponsorship data'], ['data', 'Your data', 'Data'], ['health', 'Data check'], ['about', 'About']];
/* Settings › About: which version this is, whether a newer one is out (asked only on a press), and where to write when
   something is wrong. The report opens on GitHub with the version filled in; you see and send it yourself. */
const ABOUT = { d: null, up: null, busy: false };
async function loadAbout() {
  if (ABOUT.d || Store.mode !== 'file') return;
  try { const r = await fetch('api/about', { cache: 'no-store' }); if (r.ok) { ABOUT.d = await r.json(); redrawAbout(); } } catch (_) { /* the pane says it could not be read */ }
}
function redrawAbout() { const el = $('#s-about'); if (!el) return; const hid = el.hidden, f = document.activeElement && document.activeElement.id; el.outerHTML = aboutPanel(); $('#s-about').hidden = hid; if (f && document.getElementById(f)) document.getElementById(f).focus(); }
async function checkUpdate() {
  if (ABOUT.busy) return; ABOUT.busy = true; redrawAbout();
  try { const r = await fetch('api/update-check', { method: 'POST' }); ABOUT.up = await r.json(); } catch (_) { ABOUT.up = { error: 'Could not reach the tracker. Is it running?' }; }
  ABOUT.busy = false; redrawAbout();
}
function aboutPanel() {
  const d = ABOUT.d, u = ABOUT.up, gh = 'https://github.com/' + ((d && d.repo) || 'cccjoshua/internship-tracker');
  const body = d ? `What happened:\n\n\nWhat you expected:\n\n\nSteps to see it again:\n1. \n\nInternship Tracker ${d.version} · ${d.system} · Python ${d.python}\n(Please leave out names, emails and anything private.)` : '';
  const say = !u ? 'Asks GitHub for the newest version. Nothing about you is sent.' : u.error ? u.error : u.newer ? `Version ${u.latest} is out.${u.git ? ' To update, run git pull in the tracker folder; it restarts by itself.' : ' Download it, then move your data folder into the new copy.'}` : 'You have the newest version.';
  return `<section class="panel" id="s-about"><h2>About</h2>
    <p><b>Internship Tracker${d ? ' ' + esc(d.version) : ''}</b><br><span class="sub">${d ? `${esc(d.system)} · Python ${esc(d.python)}` : Store.mode === 'file' ? 'Reading the version…' : 'Runs in this browser only'}</span></p>
    <div class="field"><span>Updates</span><div class="row"><button class="btn" type="button" id="updCheck" data-action="check-update"${ABOUT.busy ? ' aria-disabled="true"' : ''}>${ABOUT.busy ? 'Checking…' : 'Check for updates'}</button>${u && u.newer ? link(u.url, 'See what is new ↗', 'btn ghost') : ''}</div><span class="hint" role="status">${esc(say)}</span></div>
    <div class="field"><span>Help</span><div class="row">${link(gh + '/issues/new?title=&body=' + encodeURIComponent(body), 'Report a problem ↗', 'btn')}${link(gh + '/blob/main/docs/SETUP.md', 'Setup guide ↗', 'btn ghost')}</div><span class="hint">Opens a form on GitHub with the version filled in. You read it and send it yourself.</span></div>
    <div class="field"><span>Privacy</span><span class="hint">Your data stays on this computer, in ${d ? esc(d.data) : 'the data folder'}. There is no account, no tracking and no server of ours. Text goes to Claude only when you ask Claude for something.</span><div class="row">${link(gh + '/blob/main/PRIVACY.md', 'Privacy policy ↗', 'btn ghost')}${link(gh + '/blob/main/LICENSE', 'License (MIT) ↗', 'btn ghost')}</div></div></section>`;
}
const MOVED_TO_PROFILE = { workauth: 'auth', resumes: 'rules' };
const numField = (id, label, key, min, max, hint, step) => `<label class="field"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" step="${step || 1}" data-setting="${key}" data-min="${min}" data-max="${max}" value="${esc(S.settings[key])}">${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
R.settings = () => {
  const st = S.settings;
  let tot = 0; for (const k of C.WEIGHT_KEYS) tot += Math.max(0, +st.weights[k] || 0);
  const where = Store.mode === 'file' ? 'Kept on your computer in <b>data/tracker.json</b>, with automatic backups.' : 'Saved in <b>this browser only</b>. Clearing site data erases it, so export a backup regularly, or run the local server to save to a file.';
  const calUrl = location.origin + '/calendar.ics';
  const notifState = !('Notification' in window) ? 'This browser does not support notifications.' : Notification.permission === 'denied' ? 'Blocked in the browser’s site settings. Allow notifications for this page there, then switch this on.' : st.notify && Notification.permission === 'granted' ? 'On. Reminders appear while a tracker tab is open (it can be in the background).' : 'Off.';
  const pane = settingsPaneNow();
  return `<div class="settings" data-pane="${pane}">
  <nav class="stoc" aria-label="Settings sections">${SECTIONS.map(([k, l, gap]) => `${gap ? `<span class="stoc-g" aria-hidden="true">${gap}</span>` : ''}<a href="#settings/${k}" data-stoc="${k}"${k === pane ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  <div class="sbody">
  <section class="panel" id="s-search"><h2>New listings</h2>
    <div class="notice"><span><b>Looking for:</b> ${st.targets.length ? st.targets.map((t) => TRACK_NAME[t] || t).join(', ') : 'no roles chosen'} · ${st.places.length ? esc(st.places.join(', ')) : 'any place'} · ${(() => { const ps = profileSkills(); return `${plural((ps || st.mySkills).length, 'skill')} ${ps ? 'from your Profile' : 'ticked at setup'}`; })()}.</span><a class="btn sm" href="#profile/prefs">Edit in Profile</a></div>
    <label class="switch"><input type="checkbox" id="p-hide" ${st.hideNoSponsor ? 'checked' : ''}> Hide listings that say they do not sponsor visas ${eff(true)}</label>
    <div class="grid2">${numField('p-window', `Show listings posted in the last (days) ${eff(false)}`, 'windowDays', 1, 60)}
      ${numField('p-hours', 'Refresh listings every (hours) <span class="eff later">applies within 5 min</span>', 'fetchHours', 1, 24)}</div>
    <div class="row"><span class="empty fetch-line">${fetchSummary()}</span><button class="btn sm" type="button" data-action="refresh" ${refreshing ? 'disabled' : ''}>${refreshing ? 'Refreshing…' : 'Refresh now'}</button></div>
    <p class="empty">Free. Runs while this computer is awake.</p>
    ${HOOKS.postingChecks ? HOOKS.postingChecks() : ''}</section>

  <section class="panel" id="s-scoring"><h2>Scoring ${eff(true)}</h2>
    <div class="field"><span>What matters most to you <span class="hint">a higher number counts more</span></span>
    <div class="weights">${C.WEIGHT_KEYS.map((k) => { const sh = tot ? (Math.max(0, +st.weights[k] || 0) / tot * 100) : 0; return `<label for="w-${k}">${WEIGHT_LABEL[k]} <span class="hint">· ${WEIGHT_HINT[k]}</span></label><input id="w-${k}" type="number" min="0" max="100" step="5" data-weight="${k}" value="${st.weights[k]}"><span class="share" aria-label="${Math.round(sh)} percent"><span class="prog"><span style="width:${sh}%"></span></span>${Math.round(sh)}%</span>`; }).join('')}</div></div>
    ${more('score-cut', 'Limits and deductions', '', `<div class="grid2">
      ${numField('p-tshare', 'Best matches: top % of listings', 'topShare', 1, 50, '')}
      ${numField('p-lshare', 'Weaker matches: bottom % of listings', 'lowShare', 0, 50, 'Grouped together, never hidden.')}
      ${numField('p-top', 'Strong match from (analyzed jobs)', 'topScore', 1, 100, '')}
      ${numField('p-min', 'Weak match below (analyzed jobs)', 'minScore', 0, 99, '')}
      ${numField('p-pen', 'Points taken off when they do not sponsor', 'noSponsorPenalty', 0, 100, '')}
      ${numField('p-hl', 'Newness points drop by half after (days)', 'recencyHalfLife', 1, 30, '')}
    </div>`)}
    ${more('score-fit', 'Match on the job page', 'after Claude has read the posting', HOOKS.fitWeights ? HOOKS.fitWeights() : '')}
    ${more('score-out', 'Scores compared with results', '', calibration())}
    <div class="row"><button class="btn sm plain" type="button" data-action="scoring-reset" title="Undo is available">Reset scoring to defaults</button></div>
    <div class="field"><span>Your ranking now <span class="hint">arrows show what your changes moved</span></span>${previewList()}</div></section>

  <section class="panel" id="s-goals"><h2>Goals</h2>
    <div class="grid2">${numField('p-dgoal', 'Applications a day', 'dailyGoal', 1, 20)}${numField('p-wgoal', 'Applications a week, at least', 'weeklyGoal', 1, 60)}${numField('p-wmax', 'Applications a week, up to', 'weeklyMax', 0, 80, 'Leave 0 if your goal is one number.')}
      ${(() => { const d = +S.settings.dailyGoal || 3, w = +S.settings.weeklyGoal || 10; return !(d * 5 >= w && d * 5 <= Math.max(w, +S.settings.weeklyMax || 0)) ? `<p class="sub goal-sync" style="grid-column:1/-1">${d} a day on weekdays is ${d * 5} a week, not ${goalText()}. <button type="button" class="linkbtn" data-action="sync-goals">Set the weekly goal to ${d * 5}</button></p>` : ''; })()}
      ${numField('p-minpay', 'Lowest pay you’d take ($ per hour, 0 = none)', 'minHourly', 0, 300, 'Lower pay is marked, never hidden.', 0.5)}${numField('p-fu', 'Suggest a follow-up after (days without a reply)', 'followUpDays', 3, 60)}</div>
    ${more('goal-old', 'Old jobs', 'when to remind you and when to close them', `<div class="grid2">${numField('p-stale', 'Offer to close as “No response” after (days)', 'staleDays', 15, 120)}
      ${numField('p-maxage', 'Close a saved job when its posting is older than (days)', 'maxPostAge', 7, 120, 'Moved to Closed, never deleted.')}
      <label class="switch"><input type="checkbox" id="p-autoclose" ${st.autoCloseOld === true ? 'checked' : ''}> Close them without asking me</label>
      ${numField('p-sstale', 'Remind me about a saved application after (days)', 'savedStaleDays', 2, 30)}${numField('p-slimit', 'Most saved jobs at once', 'savedLimit', 3, 60, '')}</div>`)}
</section>

  ${HOOKS.settings ? HOOKS.settings() : ''}
  ${HOOKS.sponsorData ? HOOKS.sponsorData() : ''}
  ${HOOKS.dataCheck ? HOOKS.dataCheck() : ''}


  <section class="panel" id="s-calendar"><h2>Notifications</h2>
    <div class="field"><span>New listings</span><label class="switch"><input type="checkbox" id="p-notify" ${st.notifyNew !== false ? 'checked' : ''}> <span>Tell me on this Mac when there are new strong matches</span></label></div>
    <div class="field"><span>Reminders</span>${IS_MAC ? `<label class="switch"><input type="checkbox" id="p-remind" ${st.remindDue !== false ? 'checked' : ''}> Remind me on this Mac each morning about deadlines, interviews, next steps and follow-ups</label>
      <span class="hint">One a day, after 8:00, only when something is due.</span>` : `<label class="switch"><input type="checkbox" id="p-remind-web" ${st.notify && 'Notification' in window && Notification.permission === 'granted' ? 'checked' : ''} ${'Notification' in window ? '' : 'disabled'}> Remind me about deadlines, interviews, follow-ups and new strong matches</label>
      <span class="hint">${notifState}</span>${st.notify && 'Notification' in window && Notification.permission === 'granted' ? '<div class="row"><button class="btn sm" type="button" data-action="notify-test">Send a test notification</button></div>' : ''}`}</div>
    <h3 class="sub-h">Calendar</h3>
    ${Store.mode === 'file' ? `<p class="empty">See deadlines and interviews in your calendar app. It updates by itself.</p>
    <div class="field"><span>Subscription address</span><div class="copy"><input id="calUrl" type="text" readonly value="${esc(calUrl)}" aria-label="Calendar subscription address"><button class="btn" type="button" data-action="copy-cal">Copy</button></div>
    <span class="hint">Apple Calendar: File › New Calendar Subscription, paste the address. Google Calendar cannot reach your Mac, so download the file and import it instead.</span></div>
    <div class="row"><a class="btn" href="calendar.ics?download=1" download="internship-tracker.ics">Download .ics file</a></div>`
      : '<p class="empty">The calendar is served by the local server. Start it with <span class="kbd">python3 server.py</span> to subscribe or download.</p>'}</section>

  <section class="panel" id="s-data"><h2>Your data <small>${plural(S.apps.length, 'application')} · ${plural(F.listings.length + S.manualListings.length, 'listing')}</small></h2>
    <p class="empty">${where}</p>
    ${Store.mode === 'file' ? `<div class="field"><span>Full backup</span><div class="row"><button class="btn" type="button" data-action="full-backup">Download full backup</button><button class="btn ghost" type="button" data-action="pick-full">Restore…</button></div>
      <span class="hint">Applications, Profile, resumes, letters and analyses in one .zip, without your API key. Keep it off this computer. ${S.settings.fullBackupAt ? `Last one: ${esc(fmt(S.settings.fullBackupAt))}.` : 'None made yet.'}</span><input type="file" id="fileFull" accept=".zip,application/zip" hidden></div>` : ''}
    <div class="row"><button class="btn" type="button" data-action="export">Applications as .json</button><button class="btn" type="button" data-action="pick-import">Import file…</button><button class="btn" type="button" data-action="pick-restore">Restore applications…</button><button class="btn ghost" type="button" data-action="export-csv">Export CSV</button></div>
    <p class="empty"><b>Import</b> adds rows from a .csv or .json file and skips duplicates. <b>Restore</b> replaces everything; you can undo it.</p>
    <input type="file" id="fileImport" accept=".json,.csv,application/json,text/csv" hidden><input type="file" id="fileRestore" accept=".json,application/json" hidden>
    <details class="why"><summary>Paste text instead</summary><div class="field" style="margin-top:8px"><textarea id="io" rows="5" aria-label="Paste JSON or CSV" placeholder="Paste a JSON backup, or CSV with a header row"></textarea>
      <div class="row"><button class="btn sm" type="button" data-action="import">Import pasted</button><button class="btn sm" type="button" data-action="restore">Restore pasted</button><button class="btn sm ghost" type="button" data-action="copy-data">Copy current data</button></div></div></details>
    <div class="row" style="border-top:1px solid var(--line);padding-top:12px">${S.apps.some((a) => !a.sample) ? '' : '<button class="btn ghost" type="button" data-action="load-samples">Load example data</button>'}<span style="margin-left:auto"></span><button class="btn ghost danger" type="button" data-action="clear-all">Clear all applications…</button></div>
    ${S.dismissed.length ? `<div class="row"><span class="empty">${plural(S.dismissed.length, 'dismissed listing')} stay hidden.</span><button class="btn sm ghost" type="button" data-action="undismiss">Show them again</button></div>` : ''}
    ${Store.mode === 'file' ? `<div class="field"><span>Chrome extension</span><ul class="snaps" id="extList"><li class="empty">Loading…</li></ul></div>` : ''}
    ${Store.mode === 'file' ? `<div class="field"><span>Backups on your computer</span><ul class="snaps" id="bkList"><li class="empty">Loading…</li></ul></div>`
      : snapshots().length ? `<div class="field"><span>Daily snapshots in this browser</span><ul class="snaps">${snapshots().map((k) => `<li><span class="mono">${k.slice(-10)}</span><button class="btn sm ghost" type="button" data-snap="${esc(k)}">Restore</button></li>`).join('')}</ul></div>` : ''}
  </section>

  <section class="panel" id="s-appearance"><h2>Appearance</h2>
    <label class="field" style="max-width:240px"><span>Theme</span><select id="p-theme">${opts([['system', 'Match the system'], ['light', 'Light'], ['dark', 'Dark']], themeNow())}</select></label>
    <div class="row"><button class="btn sm" type="button" data-action="tour">Take the tour</button><button class="btn sm ghost" type="button" data-action="onboarding">Run the setup guide again</button></div></section>

  ${aboutPanel()}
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
  return `<p class="empty">Did a higher match get more replies? Percentages appear once a group has 5 applications.</p>
    <table class="calib" tabindex="0"><thead><tr><th scope="col">Match when saved</th><th scope="col">Applied</th><th scope="col">Reply rate</th><th scope="col">Interview rate</th></tr></thead><tbody>${rows}</tbody></table>
    ${rlist.length ? `<div class="field"><span>Why you dismissed listings</span><div class="ev">${rlist.map(([r, sc]) => { const nums = sc.filter((x) => typeof x === 'number'); return `<span class="chip tag">${esc(DISMISS_LABEL[r] || 'No reason given')} · ${sc.length}${nums.length ? ` · avg score ${Math.round(nums.reduce((a, b) => a + b, 0) / nums.length)}` : ''}</span>`; }).join('')}</div>
    <span class="hint">If one reason keeps coming up, change it in Profile, for example the places you want.</span></div>` : '<p class="empty">Dismiss reasons will appear here once you dismiss listings.</p>'}`;
}
async function loadBackups() {
  loadExtensions();
  const el = $('#bkList'); if (!el) return;
  try {
    const r = await fetch('api/backups', { cache: 'no-store' }); const list = await r.json();
    el.innerHTML = list.length ? list.slice(0, 12).map((b) => `<li><span class="mono">${esc(b.label)}</span><button class="btn sm ghost" type="button" data-bk="${esc(b.name)}">Restore</button></li>`).join('') + (list.length > 12 ? `<li class="empty">${list.length - 12} older backups in data/backups</li>` : '') : '<li class="empty">No backups yet. One is made after your first change.</li>';
  } catch (e) { el.innerHTML = '<li class="empty">Could not list backups.</li>'; }
}
