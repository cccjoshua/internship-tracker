/* Internship Tracker page · Settings.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- settings ---------- */
/* Settings is how the app works for you; facts about you (preferences, work authorization, resume versions) live in
   Profile (DESIGN.md §21). Four groups, each named for what is in it, and every setting in the one pane its name promises
   (DESIGN.md, "Settings layout"). A pane never shares its name with a page of the app. */
const SECTIONS = [
  ['search', 'Listings feed', 'Job search'], ['scoring', 'Scoring'], ['sponsor', 'Visa sponsorship'], ['goals', 'Goals'],
  ['claude', 'Claude', 'Connections'], ['extension', 'Chrome extension'], ['calendar', 'Calendar'],
  ['data', 'Backup and export', 'Your data'], ['health', 'Data check'],
  ['notify', 'Notifications', 'App'], ['appearance', 'Appearance'], ['about', 'About'],
];
const PANE_ALIAS = { outcomes: 'scoring', notifications: 'notify', backup: 'data' };
const PANE_ICON = {
  search: '<path d="M2 9.5 4 3h8l2 6.5V13H2z"/><path d="M2 9.5h3.5l1 1.5h3l1-1.5H14"/>',
  scoring: '<path d="M2.4 12a6 6 0 1 1 11.2 0"/><path d="M8 9.8l2.6-3.2"/>',
  sponsor: '<rect x="3" y="1.9" width="10" height="12.2" rx="1.5"/><circle cx="8" cy="6.8" r="2.2"/><path d="M6 11.5h4"/>',
  goals: '<circle cx="8" cy="8" r="5.8"/><circle cx="8" cy="8" r="2.4"/>',
  claude: '<path d="M2.4 3.2h11.2v7.6H7.6L4.9 13.4v-2.6H2.4z"/>',
  extension: '<path d="M6.3 4.4v-.7a1.6 1.6 0 0 1 3.2 0v.7h3.1v3h-.6a1.6 1.6 0 0 0 0 3.2h.6v3H3.4V4.4z"/>',
  calendar: '<rect x="2.3" y="3.2" width="11.4" height="10.5" rx="1.5"/><path d="M2.3 6.6h11.4M5.3 1.8v2.4M10.7 1.8v2.4"/>',
  data: '<ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/>',
  health: '<circle cx="8" cy="8" r="5.8"/><path d="M5.4 8.2 7.2 10l3.4-3.8"/>',
  notify: '<path d="M4 11V7.2a4 4 0 0 1 8 0V11l1.2 1.3H2.8z"/><path d="M6.7 14.2h2.6"/>',
  appearance: '<circle cx="8" cy="8" r="5.8"/><path d="M8 2.2a5.8 5.8 0 0 1 0 11.6z" fill="currentColor"/>',
  about: '<circle cx="8" cy="8" r="5.8"/><path d="M8 7.4v3.6M8 4.9v.2"/>',
};
/* The list of panes in Settings and Profile: a grouped sidebar beside the pane, and on a phone one menu with the same groups.
   sections: [key, label, group title on its first entry]; n(key): what needs a look there. */
function sectionNav({ label, base, attr, sections, icons, current, n, what }) {
  const groups = []; for (const [k, l, g] of sections) { if (g) groups.push([g, []]); groups[groups.length - 1][1].push([k, l, n(k)]); }
  return `<nav class="stoc" aria-label="${label}">${groups.map(([g, L], i) => `<div class="stoc-grp" role="group" aria-labelledby="stg-${i}"><span class="stoc-g" id="stg-${i}">${g}</span>${L.map(([k, l, c]) => `<a href="#${base}/${k}" ${attr}="${k}"${k === current ? ' aria-current="page"' : ''}><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icons[k]}</svg><span>${l}</span>${c ? `<span class="n">${c}<span class="vh"> ${what}</span></span>` : ''}</a>`).join('')}</div>`).join('')}
    <label class="stoc-m"><span class="vh">${label}</span><select id="secPick" data-secpick>${groups.map(([g, L]) => `<optgroup label="${g}">${L.map(([k, l, c]) => `<option value="#${base}/${k}"${k === current ? ' selected' : ''}>${l}${c ? ` (${c} ${what})` : ''}</option>`).join('')}</optgroup>`).join('')}</select></label></nav>`;
}
const settingsNav = (pane) => sectionNav({ label: 'Settings sections', base: 'settings', attr: 'data-stoc', sections: SECTIONS, icons: PANE_ICON, current: pane, n: (k) => (k === 'health' && HOOKS.dataCheckCount ? HOOKS.dataCheckCount() : 0), what: 'to check' });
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
/* What is new, in plain words, grouped by what you do with it. Kept short: the full record is CHANGELOG.md. The version
   here is the newest one described; tests/test_release.py keeps it with server.py's. */
const NEWS = { v: '1.19', since: 'since December 30', groups: [
  ['Your match', '<circle cx="8" cy="8" r="5.8"/><path d="M8 8V2.2A5.8 5.8 0 0 1 13.2 10.5z"/>', [
    ['One score for every job', 'Estimated or analyzed, a match has the same six parts and the same weights.', '#settings/scoring', 'Weights'],
    ['Where you stand', 'How your jobs spread from weak to strong, what costs points, and which skills would add the most.', '#insights', 'Insights'],
    ['Estimates say how sure they are', 'They are checked against the jobs you analyzed, and show a likely range.', '', ''],
  ]],
  ['New listings', '<path d="M2 9.5 4 3h8l2 6.5V13H2z"/><path d="M2 9.5h3.5l1 1.5h3l1-1.5H14"/>', [
    ['Facts from the right employer', 'Visa records of companies with similar names no longer mix. Jobs for undergraduates only are hidden.', '#inbox', 'New listings'],
    ['Postings only a browser can show', 'They have no number until they are read. Open one in Chrome and press Analyze this posting in the extension.', '', ''],
    ['Analyze works from the top', 'Postings on sites that cannot be read are last in their group, so nothing is skipped in between.', '', ''],
    ['Skills at a glance', 'One block per skill, filled for yours, and a mark beside what it says about sponsorship.', '', ''],
  ]],
  ['Applying', '<path d="M4 1.8h5.2L12.5 5v9.2H4z"/><path d="m6 9.2 1.5 1.5 2.8-3.2"/>', [
    ['Fix a line where you see it', 'A resume line your Profile does not show opens in one sheet, with a correction from Claude to use, edit or refuse.', '', ''],
    ['When to write, and what', 'Three short messages, drafted from your application and your Profile. Each opens and closes like a letter, says who you are, shows one fitting example and asks one polite question; a check tells you what to fix before you send it.', '#contacts', 'Contacts'],
    ['Who to write to, found for you', 'When you analyze a job, Claude also looks for a recruiter at the company. Two weeks later the message opens with that person in it.', '#contacts', 'Contacts'],
    ['A note when an application is recorded', 'The Chrome extension says so in the corner of the page, then leaves by itself.', '#settings/extension', 'Extension'],
    ['What you send comes first', 'Resume, cover letter, the posting and “I applied” are one card at the top of Apply.', '', ''],
    ['Pay in one line', 'Where this job’s pay sits among your other jobs.', '', ''],
    ['Check a form before you send it', 'The Chrome extension compares a form’s work-authorization answers with your Profile. It changes nothing on the form.', '#settings/extension', 'Extension'],
  ]],
  ['Look and feel', '<path d="M8 1.8v2.4M8 11.8v2.4M1.8 8h2.4M11.8 8h2.4M3.6 3.6l1.7 1.7M10.7 10.7l1.7 1.7M12.4 3.6l-1.7 1.7M5.3 10.7l-1.7 1.7"/>', [
    ['A calmer sign that something is running', 'One small ring where you pressed. On another page, a capsule in the corner names the work and takes you back.', '', ''],
    ['Every list says how it is ordered', 'What needs you first is at the top.', '#table', 'Applications'],
  ]],
] };
const newsPanel = () => `<div class="news" id="s-news" tabindex="-1"><h3 class="nw-h">What’s new <small>version ${NEWS.v}, ${NEWS.since}</small></h3>
  ${NEWS.groups.map(([g, ic, L]) => `<div class="nw-g"><h4><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg>${g}</h4><ul>${L.map(([t, d, h, l]) => `<li><b>${t}</b><span>${d}${h ? ` <a href="${h}">${l} ›</a>` : ''}</span></li>`).join('')}</ul></div>`).join('')}</div>`;
function aboutPanel() {
  const d = ABOUT.d, u = ABOUT.up, gh = 'https://github.com/' + ((d && d.repo) || 'cccjoshua/internship-tracker');
  const body = d ? `What happened:\n\n\nWhat you expected:\n\n\nSteps to see it again:\n1. \n\nInternship Tracker ${d.version} · ${d.system} · Python ${d.python}\n(Please leave out names, emails and anything private.)` : '';
  const say = !u ? 'Asks GitHub for the newest version. Nothing about you is sent.' : u.error ? u.error : u.newer ? `Version ${u.latest} is out.${u.git ? ' To update, run git pull in the tracker folder; it restarts by itself.' : ' Download it, then move your data folder into the new copy.'}` : 'You have the newest version.';
  return `<section class="panel" id="s-about"><h2>About</h2>
    <p><b>Internship Tracker${d ? ' ' + esc(d.version) : ''}</b><br><span class="sub">${d ? `${esc(d.system)} · Python ${esc(d.python)}` : Store.mode === 'file' ? 'Reading the version…' : 'Runs in this browser only'}</span></p>
    <div class="field"><span>Updates</span><div class="row"><button class="btn" type="button" id="updCheck" data-action="check-update"${ABOUT.busy ? ' aria-disabled="true"' : ''}>${ABOUT.busy ? 'Checking…' : 'Check for updates'}</button>${u && u.newer ? link(u.url, 'See what is new ↗', 'btn ghost') : ''}</div><span class="hint" role="status">${esc(say)}</span></div>
    <div class="field"><span>Help</span><div class="row">${link(gh + '/issues/new?title=&body=' + encodeURIComponent(body), 'Report a problem ↗', 'btn')}<button class="btn" type="button" data-action="tour">Take the tour</button><button class="btn" type="button" data-action="onboarding">Run setup again</button>${link(gh + '/blob/main/docs/SETUP.md', 'Read the manual ↗', 'btn plain')}</div><span class="hint">Report a problem opens a form on GitHub with the version filled in. You read it and send it yourself.</span></div>
    <div class="field"><span>Privacy</span><span class="hint">Your data stays on this computer, in ${d ? esc(d.data) : 'the data folder'}. There is no account, no tracking and no server of ours. Text goes to Claude only when you ask Claude for something.</span><div class="row">${link(gh + '/blob/main/PRIVACY.md', 'Privacy policy ↗', 'btn plain')}${link(gh + '/blob/main/LICENSE', 'License (MIT) ↗', 'btn plain')}</div></div>
    ${newsPanel()}</section>`;
}
const MOVED_TO_PROFILE = { workauth: 'auth', resumes: 'rules' };
const numField = (id, label, key, min, max, hint, step) => `<label class="field"><span>${label}</span><input id="${id}" type="number" min="${min}" max="${max}" step="${step || 1}" data-setting="${key}" data-min="${min}" data-max="${max}" value="${esc(S.settings[key])}">${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
R.settings = () => {
  const st = S.settings;
  const fw = C.fitWeights(st); let tot = 0; for (const k of C.FIT_KEYS) tot += Math.max(0, +fw[k] || 0);
  const where = Store.mode === 'file' ? 'Kept on your computer in <b>data/tracker.json</b>, with automatic backups.' : 'Saved in <b>this browser only</b>. Clearing site data erases it, so export a backup regularly, or run the local server to save to a file.';
  const calUrl = location.origin + '/calendar.ics';
  const notifState = !('Notification' in window) ? 'This browser does not support notifications.' : Notification.permission === 'denied' ? 'Blocked in the browser’s site settings. Allow notifications for this page there, then switch this on.' : st.notify && Notification.permission === 'granted' ? 'On. Reminders appear while a tracker tab is open (it can be in the background).' : 'Off.';
  const pane = settingsPaneNow();
  return `<div class="settings" data-pane="${pane}">
  ${settingsNav(pane)}
  <div class="sbody">
  <section class="panel" id="s-search"><h2>Listings feed</h2>
    <div class="notice"><span><b>Looking for:</b> ${st.targets.length ? st.targets.map((t) => TRACK_NAME[t] || t).join(', ') : 'no roles chosen'} · ${st.places.length ? esc(st.places.join(', ')) : 'any place'} · ${(() => { const ps = profileSkills(); return `${plural((ps || st.mySkills).length, 'skill')} ${ps ? 'from your Profile' : 'ticked at setup'}`; })()}.</span><a class="btn sm" href="#profile/prefs">Edit in Profile</a></div>
    <div class="grid2">${numField('p-window', `Show listings posted in the last (days) ${eff(false)}`, 'windowDays', 1, 60)}
      ${numField('p-hours', 'Refresh listings every (hours) <span class="eff later">applies within 5 min</span>', 'fetchHours', 1, 24)}
      ${numField('p-minpay', 'Lowest pay you’d take ($ per hour, 0 = none)', 'minHourly', 0, 300, 'Lower pay is marked, never hidden.', 0.5)}</div>
    <div class="row"><span class="empty fetch-line">${fetchSummary()}</span><button class="btn sm" type="button" data-action="refresh" ${refreshing ? 'disabled' : ''}>${refreshing ? 'Refreshing…' : 'Refresh now'}</button></div>
    <p class="empty">Free. Runs while this computer is awake.</p>
    ${HOOKS.postingChecks ? HOOKS.postingChecks() : ''}
    ${S.dismissed.length ? `<div class="field"><span>Dismissed listings</span><div class="row"><span class="empty">${plural(S.dismissed.length, 'listing')} hidden because you dismissed ${S.dismissed.length === 1 ? 'it' : 'them'}.</span><button class="btn sm" type="button" data-action="undismiss">Show ${S.dismissed.length === 1 ? 'it' : 'them'} again</button></div></div>` : ''}</section>

  <section class="panel" id="s-scoring"><h2>Scoring ${eff(true)}</h2>
    <div class="field"><span>What counts in a match <span class="hint">the same for every job: estimated or analyzed</span></span>
    <div class="weights">${C.FIT_KEYS.map((k) => { const sh = tot ? (Math.max(0, +fw[k] || 0) / tot * 100) : 0; return `<label for="w-${k}">${C.FIT_LABEL[k]} <span class="hint">· ${FIT_HINT[k]}</span></label><input id="w-${k}" type="number" min="0" max="100" step="5" data-weight="${k}" value="${esc(fw[k])}"><span class="share" aria-label="${Math.round(sh)} percent"><span class="prog"><span style="width:${sh}%"></span></span>${Math.round(sh)}%</span>`; }).join('')}</div>
    <span class="hint">When a posting does not mention a part, it is left out and the others count for more.</span></div>
    <div class="grid2">${numField('p-top', 'Strong match from', 'topScore', 1, 100, '')}${numField('p-min', 'Weak match below', 'minScore', 0, 99, '')}</div>
    <div class="field"><span>Limits that good skills cannot make up for</span>
      <ul class="cap-l"><li><b class="mono">${C.BLOCKED_CAP}</b><span>at most, when a requirement rules you out, such as citizenship or degree</span></li><li><b class="mono">${C.GAP_CAP}</b><span>at most, when most of the required skills are missing</span></li><li><b class="mono">${C.RISK_CAP}</b><span>at most, when the posting will not sponsor later or needs a work permit</span></li></ul></div>
    <div class="field"><span>How exact an estimate is</span><span class="hint" id="estCheck">${estCheckText()}</span></div>
    ${more('score-cut', 'Which listings come first', '', `<div class="grid2">
      ${numField('p-tshare', 'Best matches: top % of listings', 'topShare', 1, 50, '')}
      ${numField('p-lshare', 'Weaker matches: bottom % of listings', 'lowShare', 0, 50, 'Grouped together, never hidden.')}
    </div>`)}
    ${more('score-out', 'Match compared with results', '', calibration())}
    <div class="row"><button class="btn sm plain" type="button" data-action="scoring-reset" title="Undo is available">Reset scoring to defaults</button></div>
    <div class="field"><span>Your ranking now <span class="hint">arrows show what your changes moved</span></span>${previewList()}</div></section>

  <section class="panel" id="s-goals"><h2>Goals</h2>
    <div class="grid2">${numField('p-dgoal', 'Applications a day', 'dailyGoal', 1, 20)}${numField('p-wgoal', 'Applications a week, at least', 'weeklyGoal', 1, 60)}${numField('p-wmax', 'Applications a week, up to', 'weeklyMax', 0, 80, 'Leave 0 if your goal is one number.')}
      ${(() => { const d = +S.settings.dailyGoal || 3, w = +S.settings.weeklyGoal || 10; return !(d * 5 >= w && d * 5 <= Math.max(w, +S.settings.weeklyMax || 0)) ? `<p class="sub goal-sync" style="grid-column:1/-1">${d} a day on weekdays is ${d * 5} a week, not ${goalText()}. <button type="button" class="linkbtn" data-action="sync-goals">Set the weekly goal to ${d * 5}</button></p>` : ''; })()}
      ${numField('p-fu', 'Suggest a follow-up after (days without a reply)', 'followUpDays', 3, 60)}</div>
    ${more('goal-old', 'Old jobs', 'when to remind you and when to close them', `<div class="grid2">${numField('p-stale', 'Offer to close as “No response” after (days)', 'staleDays', 15, 120)}
      ${numField('p-maxage', 'Close a saved job when its posting is older than (days)', 'maxPostAge', 7, 120, 'Moved to Closed, never deleted.')}
      <label class="switch"><input type="checkbox" id="p-autoclose" ${st.autoCloseOld === true ? 'checked' : ''}> Close them without asking me</label>
      ${numField('p-sstale', 'Remind me about a saved application after (days)', 'savedStaleDays', 2, 30)}${numField('p-slimit', 'Most saved jobs at once', 'savedLimit', 3, 60, '')}</div>`)}
</section>

  ${HOOKS.settings ? HOOKS.settings() : ''}
  ${HOOKS.sponsorData ? HOOKS.sponsorData(`<label class="switch"><input type="checkbox" id="p-hide" ${st.hideNoSponsor ? 'checked' : ''}> Hide listings that say they do not sponsor visas ${eff(true)}</label>`) : ''}
  ${HOOKS.dataCheck ? HOOKS.dataCheck() : ''}


  <section class="panel" id="s-notify"><h2>Notifications</h2>
    <div class="field"><span>New listings</span><label class="switch"><input type="checkbox" id="p-notify" ${st.notifyNew !== false ? 'checked' : ''}> <span>Tell me on this Mac when a new listing asks mostly for skills you have</span></label></div>
    <div class="field"><span>Reminders</span>${IS_MAC ? `<label class="switch"><input type="checkbox" id="p-remind" ${st.remindDue !== false ? 'checked' : ''}> Remind me on this Mac each morning about deadlines, interviews, next steps and follow-ups</label>
      <span class="hint">One a day, after 8:00, only when something is due.</span>` : `<label class="switch"><input type="checkbox" id="p-remind-web" ${st.notify && 'Notification' in window && Notification.permission === 'granted' ? 'checked' : ''} ${'Notification' in window ? '' : 'disabled'}> Remind me about deadlines, interviews, follow-ups and new strong matches</label>
      <span class="hint">${notifState}</span>${st.notify && 'Notification' in window && Notification.permission === 'granted' ? '<div class="row"><button class="btn sm" type="button" data-action="notify-test">Send a test notification</button></div>' : ''}`}</div>
  </section>

  <section class="panel" id="s-extension"><h2>Chrome extension</h2>
    <p class="sub">Adds the job you are looking at, and notices applications you send and replies you open.</p>
    ${Store.mode === 'file' ? `<div class="field"><span>Allowed to add jobs</span><ul class="snaps" id="extList"><li class="empty">Loading…</li></ul></div>
    <div class="field"><span>Add it to Chrome</span><ol class="jb-ul"><li>Open <span class="mono">chrome://extensions</span> and turn on <b>Developer mode</b>.</li><li>Press <b>Load unpacked</b> and choose the <b>extension</b> folder inside the tracker’s folder.</li><li>Open a job posting and press the extension’s icon. The tracker asks once whether to allow it.</li></ol>
      <div class="row">${link('https://github.com/cccjoshua/internship-tracker/blob/main/extension/README.md', 'Supported sites and privacy ↗', 'btn plain')}</div></div>` : '<p class="empty">The extension sends jobs to the local server. Start it with <span class="kbd">python3 server.py</span> to use it.</p>'}</section>

  <section class="panel" id="s-calendar"><h2>Calendar</h2>
    ${Store.mode === 'file' ? `<p class="empty">See deadlines and interviews in your calendar app. It updates by itself.</p>
    <div class="field"><span>Subscription address</span><div class="copy"><input id="calUrl" type="text" readonly value="${esc(calUrl)}" aria-label="Calendar subscription address"><button class="btn" type="button" data-action="copy-cal">Copy</button></div>
    <span class="hint">Apple Calendar: File › New Calendar Subscription, paste the address. Google Calendar cannot reach your Mac, so download the file and import it instead.</span></div>
    <div class="row"><a class="btn" href="calendar.ics?download=1" download="internship-tracker.ics">Download .ics file</a></div>`
      : '<p class="empty">The calendar is served by the local server. Start it with <span class="kbd">python3 server.py</span> to subscribe or download.</p>'}</section>

  <section class="panel" id="s-data"><h2>Backup and export <small>${plural(S.apps.length, 'application')} · ${plural(F.listings.length + S.manualListings.length, 'listing')}</small></h2>
    <p class="empty">${where}</p>
    ${Store.mode === 'file' ? `<div class="field"><span>Full backup</span><div class="row"><button class="btn" type="button" data-action="full-backup">Download full backup</button><button class="btn" type="button" data-action="pick-full">Restore…</button></div>
      <span class="hint">Applications, Profile, resumes, letters and analyses in one .zip, without your API key. Keep it off this computer. ${S.settings.fullBackupAt ? `Last one: ${esc(fmt(S.settings.fullBackupAt))}.` : 'None made yet.'}</span><input type="file" id="fileFull" accept=".zip,application/zip" hidden></div>
    ${more('data-bk', 'Automatic backups', 'go back to an earlier day', '<ul class="snaps" id="bkList"><li class="empty">Loading…</li></ul>')}`
      : snapshots().length ? `<div class="field"><span>Daily snapshots in this browser</span><ul class="snaps">${snapshots().map((k) => `<li><span class="mono">${k.slice(-10)}</span><button class="btn sm ghost" type="button" data-snap="${esc(k)}">Restore</button></li>`).join('')}</ul></div>` : ''}
    <div class="field"><span>Export applications</span><div class="row"><button class="btn" type="button" data-action="export-csv">Export CSV</button><button class="btn" type="button" data-action="export">Export JSON</button></div>
      <span class="hint">CSV opens in Excel or Numbers. JSON can be put back here.</span></div>
    <div class="field"><span>Import applications</span><div class="row"><button class="btn" type="button" data-action="pick-import">Add from a file…</button><button class="btn" type="button" data-action="pick-restore">Replace with a file…</button></div>
      <span class="hint">Add takes .csv or .json and skips duplicates. Replace takes a JSON export and swaps everything; you can undo it.</span>
    <input type="file" id="fileImport" accept=".json,.csv,application/json,text/csv" hidden><input type="file" id="fileRestore" accept=".json,application/json" hidden>
    <details class="why"><summary>Paste text instead</summary><div class="field" style="margin-top:8px"><textarea id="io" rows="5" aria-label="Paste JSON or CSV" placeholder="Paste a JSON export, or CSV with a header row"></textarea>
      <div class="row"><button class="btn sm" type="button" data-action="import">Add pasted</button><button class="btn sm" type="button" data-action="restore">Replace with pasted</button><button class="btn sm ghost" type="button" data-action="copy-data">Copy current data</button></div></div></details></div>
    <div class="field"><span>Start over</span><div class="row"><button class="btn danger" type="button" data-action="clear-all">Clear all applications…</button>${S.apps.some((a) => !a.sample) ? '' : '<button class="btn" type="button" data-action="load-samples">Load example data</button>'}</div></div>
  </section>

  <section class="panel" id="s-appearance"><h2>Appearance</h2>
    <label class="field" style="max-width:240px"><span>Theme</span><select id="p-theme">${opts([['system', 'Match the system'], ['light', 'Light'], ['dark', 'Dark']], themeNow())}</select></label>
    </section>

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
const FIT_HINT = { skills: 'required ones count double', education: 'degree and graduation date', experience: 'years they ask for', role: 'a role you want', location: 'a place you want', auth: 'what the posting says about visas' };
/* The check on estimates, in one or two sentences (numbers from C.calibration: each job predicted from the others). */
function estCheckText() {
  scored(); const c = UI.calib;
  if (!c) return 'Analyze 8 jobs and the tracker checks its estimates against them.';
  return `Checked on ${c.n} jobs you analyzed: 8 of 10 estimates were within ${plural(c.err, 'point')}.${c.off ? ` Estimates came out ${c.off < 0 ? 'high' : 'low'}, so ${plural(Math.abs(c.off), 'point')} ${Math.abs(c.off) === 1 ? 'is' : 'are'} ${c.off < 0 ? 'taken off' : 'added'}.` : ''}`;
}
function calibration() {
  const top = +S.settings.topScore || 75, min = +S.settings.minScore || 55;
  const bands = [[`${top}+`, (s) => s >= top], [`${min}–${top - 1}`, (s) => s >= min && s < top], [`below ${min}`, (s) => s < min], ['no match yet', null]];
  const rows = bands.map(([label, test]) => {
    const A = S.apps.filter((a) => reached(a, 'applied') && ((m) => (test ? !!m && test(m.n) : !m))(appScore(a)));
    const rep = A.filter((a) => ['oa', 'interview', 'offer', 'rejected'].some((s) => reached(a, s))).length, iv = A.filter((a) => reached(a, 'interview')).length;
    const rate = (n) => A.length >= 5 ? Math.round(n / A.length * 100) + '%' : '—';
    return `<tr><td>${label}</td><td class="n">${A.length}</td><td class="n">${rate(rep)}</td><td class="n">${rate(iv)}</td></tr>`;
  }).join('');
  const reasons = {}; for (const d of S.dismissLog) { const r = d.reason || 'none'; (reasons[r] = reasons[r] || []).push(d.score); }
  const rlist = Object.entries(reasons).sort((a, b) => b[1].length - a[1].length);
  return `<p class="empty">Did a higher match get more replies? Percentages appear once a group has 5 applications.</p>
    <table class="calib" tabindex="0"><thead><tr><th scope="col">Match</th><th scope="col">Applied</th><th scope="col">Reply rate</th><th scope="col">Interview rate</th></tr></thead><tbody>${rows}</tbody></table>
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
