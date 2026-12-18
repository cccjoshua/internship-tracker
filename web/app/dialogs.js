/* Internship Tracker page · Menus, dialogs, the application sheet, import and export.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- menus and dialogs ---------- */
let menuPick = null;
function showMenu(x, y, title, items, onPick) {
  const m = $('#menu');
  const head = title && typeof title === 'object' ? `<div class="mt"><b>${esc(title.title)}</b>${title.sub ? `<span>${esc(title.sub)}</span>` : ''}</div>` : title ? `<div class="mt">${esc(title)}</div>` : '';
  m.innerHTML = head + items.map((it, i) => `${it.sep && i ? '<div class="mdiv" role="separator"></div>' : ''}<button type="button" role="menuitem" data-mi="${i}" class="${it.quiet ? 'quiet' : ''}"${it.more ? ' aria-haspopup="menu"' : ''}><span class="ml">${esc(it.label)}${it.ext ? ' <span aria-hidden="true">↗</span>' : ''}</span>${it.hint ? `<span class="mh">${esc(it.hint)}</span>` : ''}${it.more ? '<span class="mc" aria-hidden="true">›</span>' : ''}</button>`).join('');
  menuPick = (i) => { m.close(); onPick(items[i].value); };
  m.style.left = '0px'; m.style.top = '0px';
  m.showModal();
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  const first = m.querySelector('button'); if (first) first.focus();
}
function menuAt(el, title, items, onPick, opt) {
  const r = el.getBoundingClientRect(); showMenu(r.left, r.bottom + 4, title, items, onPick);
  if (opt && opt.align === 'right') { const m = $('#menu'), w = m.getBoundingClientRect().width; m.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px'; }
}
$('#menu').addEventListener('click', (e) => { const b = e.target.closest('[data-mi]'); if (b) return menuPick(+b.dataset.mi); if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#menu').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault(); const bs = $$('#menu button'); const i = bs.indexOf(document.activeElement);
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs[n].focus();
});
const dlg = $('#dlg');
let dlgClose = null;
function openDialog(html, cls, onClose) {
  dlgClose = null; if (dlg.open) dlg.close();
  dlg.className = 'modal ' + (cls || ''); dlg.innerHTML = html; dlgClose = onClose || null; dlg.showModal();
}
/* "close" fires asynchronously; ignore it when another dialog has already opened in its place. */
dlg.addEventListener('close', () => { if (dlg.open) return; const f = dlgClose; dlgClose = null; if (f) f(); });
dlg.addEventListener('click', (e) => { if (e.target === dlg && !dlg.classList.contains('locked')) dlg.close(); });

function showHelp() {
  const k = (...ks) => ks.map((x) => `<span class="kbd">${esc(x)}</span>`).join('');
  openDialog(`<div class="mbody"><h2 id="dlgTitle">Keyboard shortcuts</h2><dl class="keys">
    <dt>${k(MOD, 'K')}</dt><dd>Search applications, listings, settings and actions · ${k('>')} actions only · ${k('Tab')} change scope · ${k(MOD, 'Enter')} open the posting</dd>
    <dt>${k('N')}</dt><dd>New application</dd><dt>${k('/')}</dt><dd>Search (same as ${MOD} K)</dd><dt>${k(MOD, 'F')}</dt><dd>Filter the current list</dd>
    <dt>${k('G', 'D')}</dt><dd>Go to Dashboard (also G I insights, G A applications, G B board, G T list, G L listings, G C contacts, G O documents, G P profile, G S settings)</dd>
    <dt>${k('J')} ${k('K')}</dt><dd>Next / previous job while the preview panel is open</dd>
    <dt>${k('S')} ${k('X')}</dt><dd>In New listings with a preview open: save it, or mark it not interested (also ⌫), and open the next one</dd>
    <dt>${k('Shift', '←', '→')}</dt><dd>Move the focused card to the previous or next stage</dd>
    <dt>${k('Enter')}</dt><dd>Open the focused card</dd><dt>${k(MOD, 'Z')}</dt><dd>Undo (up to 30 steps)</dd>
    <dt>${k(MOD, ',')}</dt><dd>Settings</dd><dt>${k(MOD, '1')} … ${k(MOD, '7')}</dt><dd>Dashboard, Applications, New listings, Contacts, Insights, Documents, Profile</dd><dt>${k(MOD, 'N')}</dt><dd>New application (also N)</dd><dt>${k(MOD, 'Shift', 'Z')}</dt><dd>Redo</dd><dt>${k('Ctrl', MOD, 'S')}</dt><dd>Hide or show the sidebar</dd><dt>${k('Space')}</dt><dd>Open the focused row in the preview, or close the preview</dd><dt>${MOD}-click, Shift-click</dt><dd>In New listings: select listings (Shift selects a range) to save, analyze or dismiss them together</dd><dt>Right-click</dt><dd>A row's menu (the same choices as its ⋯ button); on a column title in Applications › List, show or hide columns</dd>
    <dt>${k('Esc')}</dt><dd>Close a dialog, the edit panel or the preview; leave Select mode</dd><dt>${k('?')}</dt><dd>Show this list</dd></dl>
    <div class="mfoot"><button class="btn ghost" type="button" data-action="tour">Take the tour</button><button class="btn ghost" type="button" data-action="glossary">Glossary</button><span class="spacer"></span><button class="btn primary" type="button" data-close>Done</button></div></div>`);
  $('[data-close]', dlg).focus();
}

/* Glossary: every term the app uses that a new user may not know, in one place (? › Glossary, or search "glossary"). */
const GLOSSARY = [
  ['Listing priority', 'A 0–100 rank for a listing from what the listing alone says, using your Scoring weights: role fit, skills, sponsorship evidence, recency and location. Shown as a plain number in a dashed ring.'],
  ['Fit', 'A 0–100 score after you Analyze a job: your Profile against Claude’s reading of the full posting. Shown in a solid ring. It replaces the listing priority for that job.'],
  ['Top priority', 'The top 15% of today’s eligible listings, or a job whose Fit is at or above your Top score (Settings › Scoring).'],
  ['Eligibility', 'The requirements you either meet or not: degree, graduation date, work authorization, citizenship or clearance. Each says Meets, Not required, or what is missing.'],
  ['Track', 'The kind of role: SWE (software engineering), DE (data engineering), DA (data analyst), DS (data science), BIE (business intelligence). Each track has its own base resume.'],
  ['Sponsorship', 'What the posting text says: yes (it sponsors or welcomes CPT/OPT), not stated, or no. An employer’s H-1B history alone never counts as yes.'],
  ['CPT / OPT', 'Work permission for F-1 students: CPT during your studies, OPT after (or during). Most internships for international students use one of them.'],
  ['H-1B approvals', 'How many H-1B petitions USCIS approved for this employer in one fiscal year (USCIS H-1B Employer Data Hub). Past sponsorship, not a promise.'],
  ['H-1B filings · LCA', 'Labor Condition Applications: the Department of Labor filing an employer makes before an H-1B petition. Counted over the last 12 months when you import DOL data (Settings › Sponsorship data).'],
  ['Confirmed fact', 'A Profile point you pressed Confirm on, because you can defend it in an interview. Only confirmed facts reach a tailored resume or letter.'],
  ['Base resume', 'The starting resume for a track, built from your Profile. Every job resume in that track starts from it.'],
  ['Moved forward · No reply · Waiting', 'Outcomes in Insights. Moved forward: reached an assessment, interview or offer. No reply: quiet past your close mark. Waiting: still inside it.'],
];
function showGlossary() {
  openDialog(`<div class="mbody"><h2 id="dlgTitle">Glossary</h2><dl class="keys gloss">${GLOSSARY.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>
    <div class="mfoot"><span class="spacer"></span><button class="btn primary" type="button" data-close>Done</button></div></div>`);
  $('[data-close]', dlg).focus();
}

/* Installed as an app (Safari: File › Add to Dock; Chrome: Install), the tracker gets its own window and Dock icon. */
const STANDALONE = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function showInstallHelp() {
  openDialog(`<div class="mbody"><h2 id="dlgTitle">Use the tracker as a Mac app</h2>
    <p>Installed, it opens in its own window with a Dock icon, no address bar, and a Dock badge with what is due. Your data stays where it is.</p>
    <dl class="keys"><dt>Safari</dt><dd>File › Add to Dock…</dd><dt>Chrome</dt><dd>The install icon at the right end of the address bar, then Install</dd></dl>
    <p class="sub">The server still has to be running (it starts at login if you set up the LaunchAgent in the README).</p>
    <div class="mfoot"><span class="spacer"></span><button class="btn primary" type="button" data-close>Done</button></div></div>`);
  $('[data-close]', dlg).focus();
}
function renderInstallHint() {
  const el = $('#installHint'); if (!el) return;
  let off = false; try { off = localStorage.getItem('iat-install-hint') === 'off'; } catch (err) { /* show it */ }
  el.hidden = !IS_MAC || STANDALONE() || off;
}

/* Search palette (⌘K / Ctrl K, /): palette.js */
function go(v) { if (route() === v) render(); else location.hash = v; }
function showPalette() { if (window.IATPalette) window.IATPalette.open(); }

/* First-run setup */
function showOnboarding(step) {
  step = step || 1; const st = S.settings;
  const steps = `<div class="steps" aria-hidden="true">${[1, 2, 3].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
  let body = '';
  if (step === 1) body = `<h2 id="dlgTitle">Welcome to your internship tracker</h2><p class="empty">Three quick choices so new listings are ranked for you. You can change all of them later in Settings.</p>
    <div class="field"><span>Which roles are you targeting?</span><div class="checks">${TRACKS.map((t) => `<label><input type="checkbox" data-ob-target="${t}" ${st.targets.includes(t) ? 'checked' : ''}> ${t} <span class="sub">${TRACK_NAME[t]}</span></label>`).join('')}</div></div>
    <label class="field"><span>Preferred locations</span><input id="ob-places" type="text" value="${esc(st.places.join(', '))}"><span class="hint">Comma separated, e.g. TX, Remote</span></label>`;
  if (step === 2) body = `<h2 id="dlgTitle">Which of these can you truly claim?</h2><p class="empty">Listings that ask for these skills rank higher. Only tick what you could explain in an interview.</p>
    <div class="checks sm">${C.SKILL_NAMES.map((k) => `<label><input type="checkbox" data-ob-skill="${esc(k)}" ${st.mySkills.includes(k) ? 'checked' : ''}> ${esc(k)}</label>`).join('')}</div>`;
  if (step === 3) body = `<h2 id="dlgTitle">Set a pace you can keep</h2><div class="grid2">
    <label class="field"><span>Applications per day</span><input id="ob-d" type="number" min="1" max="20" value="${st.dailyGoal}"></label>
    <label class="field"><span>Applications per week</span><input id="ob-w" type="number" min="1" max="60" value="${st.weeklyGoal}"></label></div>
    <p class="empty">Start empty, or look around with fictional example data first (you can remove it with one click).</p>`;
  openDialog(`<form class="mbody" id="obForm" method="dialog">${steps}${body}<div class="mfoot">${step > 1 ? '<button class="btn ghost" type="button" data-ob="back">Back</button>' : '<button class="btn ghost" type="button" data-ob="skip">Skip</button>'}<span class="spacer"></span>
    ${step < 3 ? '<button class="btn primary" type="button" data-ob="next">Next</button>' : '<button class="btn" type="button" data-ob="examples">Explore with examples</button><button class="btn primary" type="button" data-ob="finish">Start tracking</button>'}</div></form>`, 'locked', () => { if (!S.settings.onboarded) { S.settings.onboarded = true; save(); render(); } });
  const keep = () => {
    if (step === 1) { S.settings.targets = $$('[data-ob-target]', dlg).filter((x) => x.checked).map((x) => x.dataset.obTarget); S.settings.places = $('#ob-places').value.split(',').map((x) => x.trim()).filter(Boolean); }
    if (step === 2) S.settings.mySkills = $$('[data-ob-skill]', dlg).filter((x) => x.checked).map((x) => x.dataset.obSkill);
    if (step === 3) { S.settings.dailyGoal = clampInt($('#ob-d').value, 1, 20, 3); S.settings.weeklyGoal = clampInt($('#ob-w').value, 1, 60, 10); }
  };
  dlg.querySelector('#obForm').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ob]'); if (!b) return; const k = b.dataset.ob;
    if (k !== 'skip') keep();
    if (k === 'next') return showOnboarding(step + 1);
    if (k === 'back') return showOnboarding(step - 1);
    S.settings.onboarded = true;
    if (k === 'examples') addSamples();
    save(); dlg.close(); render();
    if (k === 'skip') return toast('You can change these choices any time in Settings. Search “tour” for a one-minute guide.');
    setTimeout(() => { if (window.IATTour) window.IATTour.start(); }, 250); // first run: show the daily routine
  });
  const f = dlg.querySelector('input,button.primary'); if (f) f.focus();
}
const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v || d)));

/* ---------- application panel ---------- */
let editing = null, confirmDel = false, force = false, forceDates = false, returnTo = null, origStatus = 'saved', origApplied = '';
function roundRow(r) {
  return `<li data-round="${esc(r.id)}"><label class="field"><span>Date</span><input type="date" data-k="date" value="${esc(r.date)}"></label><label class="field"><span>Time</span><input type="time" data-k="time" value="${esc(r.time)}"></label>
    <label class="field"><span>Type</span><select data-k="kind">${opts(ROUND_KINDS.map((x) => [x, x]), ROUND_KINDS.includes(r.kind) ? r.kind : 'Other')}</select></label><label class="field"><span>With</span><input type="text" data-k="with" value="${esc(r.with)}" placeholder="Interviewer or team"></label>
    <label class="field full"><span>Notes</span><textarea data-k="notes" rows="2" placeholder="Questions asked, how it went, what to prepare">${esc(r.notes)}</textarea></label><button class="btn sm ghost danger rm" type="button" data-rm>Remove round</button></li>`;
}
function contactRow(c) {
  return `<li data-contact="${esc(c.id)}"><label class="field"><span>Name</span><input type="text" data-k="name" value="${esc(c.name)}"></label><label class="field"><span>Role</span><input type="text" data-k="title" value="${esc(c.title)}" placeholder="Recruiter, referral, alum…"></label>
    <label class="field"><span>Email</span><input type="email" data-k="email" value="${esc(c.email)}"></label><label class="field"><span>Profile link</span><input type="url" data-k="link" value="${esc(c.link)}" placeholder="https://"></label>
    <label class="field"><span>Last contacted</span><input type="date" data-k="contacted" value="${esc(c.contacted || '')}"></label><label class="field"><span>Follow up on</span><input type="date" data-k="followUp" value="${esc(c.followUp || '')}"></label>
    <label class="field full"><span>Note</span><input type="text" data-k="note" value="${esc(c.note)}"></label>
    <div class="c-acts"><label class="switch"><input type="checkbox" data-k="referred" ${c.referred ? 'checked' : ''}> Referred me</label><span class="grow"></span><button class="btn sm" type="button" data-intro>Copy intro message</button><button class="btn sm ghost danger rm" type="button" data-rm>Remove contact</button></div></li>`;
}
function openDrawer(id, prefill) {
  const a = id ? S.apps.find((x) => x.id === id) : blankApp(prefill || {}); if (!a) return;
  if (dlg.open) dlg.close();
  if ($('#drawer').hidden) { const ae = document.activeElement; const host = ae && ae.closest ? ae.closest('[data-open]') : null; returnTo = host ? host.dataset.open : (ae && ae.id) || null; }
  editing = id || null; confirmDel = false; force = false; forceDates = false; origStatus = a.status; origApplied = a.applied || '';
  const f = (k, l, type = 'text', cls = '', extra = '') => WRAP_F.includes(k)
    ? `<label class="field ${cls}"><span>${l}</span><textarea class="one" id="f-${k}" rows="1" ${extra}>${esc(a[k])}</textarea></label>`
    : `<label class="field ${cls}"><span>${l}</span><input id="f-${k}" type="${type}" value="${esc(a[k])}" ${extra}></label>`;
  const nR = (a.rounds || []).length, nC = (a.contacts || []).length, fuOn = !!(a.followedUp || a.snoozeUntil);
  $('#drawer').innerHTML = `<form id="appForm" style="display:contents" novalidate>
    <div class="dhead"><div><h2 id="dTitle">${id ? esc(a.company) : 'New application'}</h2>${id ? `<div class="sub">${esc(a.role)}</div>` : ''}</div></div>
    <div id="formErr" class="err" hidden role="alert"></div>
    <div class="dgrid">
      ${f('company', 'Company *', 'text', '', 'required autocomplete="off"')}${f('role', 'Role *', 'text', '', 'required autocomplete="off"')}
      <label class="field"><span>Status</span><select id="f-status">${opts(STAGES, a.status)}</select></label>
      <label class="field" id="stdateWrap" hidden><span>Date of this change</span><input id="f-stdate" type="date" value="${iso(TODAY)}"></label>
      <label class="field"><span>Track</span><select id="f-track">${opts([['', '—'], ...TRACKS.map((t) => [t, t + ' · ' + TRACK_NAME[t]])], a.track)}</select></label>
      <label class="field"><span>Priority</span><select id="f-priority">${opts([['3', 'High'], ['2', 'Medium'], ['1', 'Low']], String(a.priority))}</select></label>
      <label class="field"><span>Visa sponsorship</span><select id="f-sponsor">${opts([['unknown', 'Unknown'], ['yes', 'Sponsors'], ['no', 'Does not sponsor']], a.sponsor)}</select></label>
      ${f('location', 'Location')}${f('pay', 'Pay', 'text', '', `placeholder="${esc((kitOf(a) || {}).pay || 'e.g. $40/hr')}" autocomplete="off"`)}
      ${f('expectedPay', 'Expected pay you gave', 'text', '', `placeholder="${esc(expectedHint(a))}" autocomplete="off" aria-describedby="epHint"`)}<p class="field-hint" id="epHint">What you wrote in the form’s expected salary box. ${a.id && S.apps.includes(a) ? `<a class="linkbtn" href="#job/${esc(encodeURIComponent(a.id))}/apply">Posted pay ›</a>` : ''}</p>
      ${f('url', 'Posting link', 'url', 'full', 'placeholder="https://"')}
      ${f('resume', 'Resume version', 'text', 'full', `placeholder="${esc(resumeFor(a))} (base)"`)}
    </div>
    <div class="sechead">Dates and next step</div>
    <div class="dgrid">${f('deadline', 'Application deadline', 'date')}${f('applied', 'Date applied', 'date')}${f('nextText', 'Next step', 'text', '', 'placeholder="e.g. Send thank-you note"')}${f('nextDate', 'Next step date', 'date')}</div>
    <details class="dsec" ${nR ? 'open' : ''}><summary>Interview rounds <span class="cnt">${nR || ''}</span></summary><div class="inner"><ul class="sublist" id="rounds">${(a.rounds || []).map(roundRow).join('')}</ul><button class="btn sm" type="button" data-add="round">+ Add round</button></div></details>
    <details class="dsec" ${nC ? 'open' : ''}><summary>Contacts <span class="cnt">${nC || ''}</span></summary><div class="inner"><ul class="sublist" id="contacts">${(a.contacts || []).map(contactRow).join('')}</ul><button class="btn sm" type="button" data-add="contact">+ Add contact</button></div></details>
    <details class="dsec" ${fuOn ? 'open' : ''}><summary>Follow-up</summary><div class="inner"><div class="dgrid">${f('followedUp', 'Last followed up', 'date')}${f('snoozeUntil', 'Snooze reminders until', 'date')}</div></div></details>
    <label class="field"><span>Notes</span><textarea id="f-notes" rows="3">${esc(a.notes)}</textarea></label>
    ${id ? `<details class="dsec"><summary>History <span class="cnt">${a.history.length + (a.followLog || []).length}</span></summary><div class="inner"><span class="hint" style="font-size:12px;color:var(--faint)">Edit a date to backfill when something happened.</span><ul class="timeline" id="hist">${[...a.history.map((h, i) => ({ k: 's', v: h.s, d: h.d, i })), ...(a.followLog || []).map((d, i) => ({ k: 'f', d, i: 100 + i }))].sort((x, y) => x.d.localeCompare(y.d) || x.i - y.i).map((e) => e.k === 's'
      ? `<li data-s="${e.v}"><input type="date" value="${e.d}" aria-label="Date for ${LABEL[e.v]}">${stChip(e.v)}<button class="btn ghost sm" type="button" data-hdel aria-label="Remove ${LABEL[e.v]} entry">Remove</button></li>`
      : `<li data-flog><input type="date" value="${e.d}" aria-label="Follow-up date"><span class="chip fu">✓ Followed up</span><button class="btn ghost sm" type="button" data-hdel aria-label="Remove follow-up entry">Remove</button></li>`).join('')}</ul></div></details>` : ''}
    <div class="dfoot">${id ? `<button class="btn ghost danger" type="button" data-action="delete">Delete</button><a class="btn ghost" href="#job/${esc(encodeURIComponent(a.id))}">Details &amp; resume</a>` : ''}${link(a.url, 'Open posting ↗', 'btn ghost')}<span class="spacer"></span>
      <button class="btn" type="button" data-action="close">Cancel</button><button class="btn primary" type="submit">${id ? 'Save changes' : 'Add application'}</button></div>
  </form>`;
  $('#drawer').hidden = false; $('#scrim').hidden = false; $('#app').inert = true;
  FIT.watch($('#drawer')); drawerSnap = drawerState();
  setTimeout(() => (prefill && prefill.company ? $('#f-role') : $('#f-company')).focus(), 0);
}
/* Fields in the application sheet that often hold long text wrap instead of scrolling sideways. */
const WRAP_F = ['role', 'nextText', 'resume'];
/* Leaving the sheet with edits asks first (Esc, Cancel, a click outside, another page): Save, Discard or Keep editing. */
let drawerSnap = '';
const drawerState = () => { const f = $('#appForm'); return f ? JSON.stringify([...f.querySelectorAll('input,select,textarea')].map((x) => x.type === 'checkbox' ? x.checked : x.value)) + '|' + f.querySelectorAll('li').length : ''; };
function drawerDirty() { return !$('#drawer').hidden && !!drawerSnap && drawerState() !== drawerSnap; }
function askDiscard() {
  let bar = $('#discardBar');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'discardBar'; bar.className = 'discard'; bar.setAttribute('role', 'alertdialog'); bar.setAttribute('aria-labelledby', 'discardT');
    bar.innerHTML = `<span id="discardT"><b>Save your changes?</b> They are lost if you leave without saving.</span><span class="grow"></span><button class="btn ghost" type="button" data-discard="keep">Keep editing</button><button class="btn ghost danger" type="button" data-discard="drop">Discard</button><button class="btn primary" type="button" data-discard="save">Save</button>`;
    ($('#drawer .dfoot') || $('#drawer')).before(bar);
  }
  bar.hidden = false; bar.querySelector('[data-discard="save"]').focus();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-discard]'); if (!b) return;
  const k = b.dataset.discard, bar = $('#discardBar');
  if (k === 'keep') { if (bar) bar.hidden = true; const f = $('#appForm input, #appForm textarea'); if (f) f.focus(); }
  else if (k === 'drop') closeDrawer(true);
  else if (k === 'save') { if (bar) bar.hidden = true; $('#appForm').requestSubmit(); }
});
function closeDrawer(force) {
  if ($('#drawer').hidden) return;
  if (force !== true && drawerDirty()) { askDiscard(); return false; }
  drawerSnap = ''; $('#drawer').hidden = true; $('#scrim').hidden = true; $('#app').inert = false; editing = null;
  if (pendingExt) { const p = pendingExt; pendingExt = null; applyExternal(p.d, p.msg); } else render();
  const id = returnTo; returnTo = null; if (!id) return;
  const el = $(`.card[data-open="${CSS.escape(id)}"],td button[data-open="${CSS.escape(id)}"],[data-open="${CSS.escape(id)}"]`) || document.getElementById(id); if (el) el.focus();
}
function dateIssues(hist) {
  const first = {}, out = []; for (const h of hist) if (!first[h.s] || h.d < first[h.s]) first[h.s] = h.d;
  const seq = ['applied', 'oa', 'interview', 'offer'];
  for (let i = 0; i < seq.length; i++) for (let j = i + 1; j < seq.length; j++) { const x = seq[i], y = seq[j]; if (first[x] && first[y] && first[y] < first[x]) out.push(`${LABEL[y]} (${fmt(first[y])}) is earlier than ${LABEL[x]} (${fmt(first[x])}).`); }
  for (const c of CLOSED) if (first[c] && first.applied && first[c] < first.applied) out.push(`${LABEL[c]} (${fmt(first[c])}) is earlier than Applied (${fmt(first.applied)}).`);
  if (hist.some((h) => daysFrom(h.d) > 0)) out.push('A status date is in the future.');
  return out;
}
/* A form error names the fields it is about: they get aria-invalid and a red outline, and focus moves to the first one. */
function formError(html, fields) {
  const e = $('#formErr'); e.innerHTML = html; e.hidden = false; e.setAttribute('role', 'alert');
  $$('#drawer [aria-invalid]').forEach((x) => { x.removeAttribute('aria-invalid'); if (x.getAttribute('aria-describedby') === 'formErr') x.removeAttribute('aria-describedby'); });
  const els = (fields || []).map((k) => $('#f-' + k)).filter(Boolean);
  els.forEach((x) => { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', 'formErr'); x.addEventListener('input', () => x.removeAttribute('aria-invalid'), { once: true }); });
  if (els[0]) els[0].focus(); else e.scrollIntoView({ block: 'nearest' });
}
const subRows = (sel, keys) => $$(sel).map((li) => { const o = { id: li.dataset.round || li.dataset.contact }; for (const k of keys) { const el = li.querySelector(`[data-k="${k}"]`); o[k] = !el ? '' : el.type === 'checkbox' ? el.checked : (el.value || '').trim(); } return o; });
function submitForm(e) {
  e.preventDefault();
  const g = (k) => ($('#f-' + k).value || '').trim();
  if (!g('company') || !g('role')) return formError(!g('company') && !g('role') ? 'Add a company and a role to save.' : !g('company') ? 'Add a company to save.' : 'Add a role to save.', ['company', 'role'].filter((k) => !g(k)));
  const rawUrl = g('url'), url = safeUrl(rawUrl);
  if (rawUrl && !url) return formError('The posting link must start with http:// or https://.', ['url']);
  for (const k of ['deadline', 'applied', 'nextDate', 'followedUp', 'snoozeUntil']) if (g(k) && !parse(g(k))) return formError('Use a valid date.', [k]);
  const rounds = subRows('#rounds li', ['date', 'time', 'kind', 'with', 'notes']).filter((r) => r.date || r.with || r.notes);
  const contacts = subRows('#contacts li', ['name', 'title', 'email', 'link', 'note', 'contacted', 'followUp', 'referred']).filter((c) => c.name || c.email || c.link || c.note).map((c) => Object.assign(c, { link: safeUrl(c.link) }));
  if (rounds.some((r) => r.date && !parse(r.date))) return formError('Use a valid date for each interview round.');
  const dup = findDup(g('company'), g('role'), url, editing);
  if (dup && !force) return formError(`You already track <b>${esc(dup.company)}</b> · ${esc(dup.role)} (${LABEL[dup.status]}). <button class="btn sm" type="button" data-open="${dup.id}">Open it</button><button class="btn sm ghost" type="button" data-action="force-save">Save anyway</button>`);
  if (pendingExt) { const p = pendingExt; pendingExt = null; adoptUser(p.d, { keepUi: true }); Store.rev = +p.d.rev || Store.rev; Store.base = p.d; undoStack.length = 0; }
  const st = g('status'), sd = parse(g('stdate')) ? g('stdate') : iso(TODAY), appliedIn = g('applied');
  let hist;
  if (!editing) { const t = iso(TODAY); hist = [{ s: 'saved', d: st === 'saved' ? sd : (sd < t ? sd : t) }]; if (st !== 'saved') hist.push({ s: st, d: sd }); }
  else {
    hist = $$('#hist li[data-s]').filter((li) => !li.hidden).map((li) => { const v = li.querySelector('input').value; return { s: li.dataset.s, d: parse(v) ? v : iso(TODAY) }; });
    if (st !== origStatus || !hist.length) hist.push({ s: st, d: sd });
  }
  if (appliedIn && appliedIn !== origApplied) { const ha = hist.find((h) => h.s === 'applied'); if (ha) ha.d = appliedIn; }
  hist = hist.map((h, i) => Object.assign({ i }, h)).sort((x, y) => x.d.localeCompare(y.d) || x.i - y.i).map(({ s, d }) => ({ s, d }));
  if (!forceDates) { const issues = dateIssues(hist); if (issues.length) return formError(`<span>${issues.map(esc).join('<br>')}</span><button class="btn sm" type="button" data-action="force-dates">Save anyway</button>`); }
  checkpoint();
  let a = editing ? S.apps.find((x) => x.id === editing) : null; const isNew = !a;
  if (isNew) { a = blankApp(Object.assign({}, UI.prefill || {})); S.apps.push(a); }
  UI.prefill = null;
  if (CLOSED.includes(origStatus) && !CLOSED.includes(st)) a.keepOpen = true;
  const trackBefore = a.track;
  for (const k of ['company', 'role', 'track', 'sponsor', 'location', 'pay', 'expectedPay', 'deadline', 'applied', 'nextText', 'nextDate', 'followedUp', 'snoozeUntil', 'resume', 'notes']) a[k] = g(k);
  if (a.track !== trackBefore) a.trackAuto = false; // you chose it: it no longer follows the automatic rules
  a.rounds = rounds.map((r) => Object.assign(r, { id: r.id || uid() })); a.contacts = contacts.map((c) => Object.assign(c, { id: c.id || uid() }));
  if (editing) a.followLog = $$('#hist li[data-flog]').filter((li) => !li.hidden).map((li) => li.querySelector('input').value).filter((x) => parse(x));
  const fuField = g('followedUp'); if (fuField && fuField !== (a.followLog || []).slice(-1)[0]) logFollowUp(a, fuField); else { a.followLog = [...new Set(a.followLog || [])].sort(); a.followedUp = a.followLog[a.followLog.length - 1] || ''; }
  a.url = url; a.priority = +g('priority') || 2; a.history = hist; a.status = st;
  if (!hist.some((h) => h.s === 'applied') && appliedIn && st !== 'saved') a.applied = appliedIn; else syncApplied(a);
  save(); returnTo = a.id; closeDrawer(true);
  const back = $(`.card[data-open="${CSS.escape(a.id)}"],td button[data-open="${CSS.escape(a.id)}"]`); if (back) back.focus();
  toast(isNew ? `${a.company} added` : 'Changes saved', true);
}

/* ---------- import / export ---------- */
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); } return rows.filter((r) => r.some((x) => x.trim()));
}
function normStatus(s) { s = (s || '').toLowerCase(); if (/offer/.test(s)) return 'offer'; if (/reject|declin/.test(s)) return 'rejected'; if (/ghost|no response/.test(s)) return 'ghosted'; if (/withdr/.test(s)) return 'withdrawn'; if (/interview/.test(s)) return 'interview'; if (/assess|\boa\b|test/.test(s)) return 'oa'; if (/appl|submit/.test(s)) return 'applied'; return 'saved'; }
function normDate(s) { if (!s) return ''; if (parse(s)) return s; const d = new Date(s); return isNaN(d) ? '' : iso(d); }
function addIfNew(a) { if (S.apps.some((x) => x.id === a.id) || findDup(a.company, a.role, a.url)) return false; S.apps.push(a); return true; }
function importText(txt) {
  txt = txt.trim(); if (!txt) return toast('Paste JSON or CSV first.');
  let added = 0, skipped = 0;
  if (/^[[{]/.test(txt)) {
    const raw = JSON.parse(txt); checkpoint(); const d = migrate(Array.isArray(raw) ? { apps: raw } : raw);
    for (const a of d.apps) { a.sample = false; addIfNew(a) ? added++ : skipped++; }
    for (const l of d.manualListings) if (!S.dismissed.includes(listingKey(l)) && !S.manualListings.some((x) => x.id === l.id || listingKey(x) === listingKey(l))) S.manualListings.push(l);
  } else {
    const rows = parseCSV(txt); if (rows.length < 2) return toast('The CSV needs a header row and at least one row.');
    const h = rows.shift().map((x) => x.trim().toLowerCase().replace(/^﻿/, '')); const col = (...n) => h.findIndex((x) => n.includes(x));
    const ix = { company: col('company', 'company name', 'name', 'organization'), role: col('role', 'position', 'title', 'job title', 'job'), status: col('status', 'stage'), location: col('location', 'city'), pay: col('pay', 'salary', 'compensation', 'wage', 'hourly rate'), expectedPay: col('expected pay', 'expected salary', 'desired salary', 'salary expectation'), url: col('url', 'link', 'apply link', 'job link', 'posting'), deadline: col('deadline', 'due', 'due date'), applied: col('applied', 'date applied', 'applied date', 'applied on'), notes: col('notes', 'note'), track: col('track', 'category', 'type'), sponsor: col('sponsor', 'sponsorship', 'visa', 'visa sponsorship'), nextText: col('next step'), nextDate: col('next step date'), resume: col('resume', 'resume version') };
    if (ix.company < 0) return toast('The CSV needs a Company column.');
    checkpoint();
    for (const r of rows) {
      const v = (k) => ix[k] >= 0 ? (r[ix[k]] || '').trim() : ''; if (!v('company')) continue;
      const st = normStatus(v('status')), role = v('role'), sp = v('sponsor').toLowerCase(), applied = normDate(v('applied'));
      const a = blankApp({ company: v('company'), role, location: v('location'), pay: v('pay'), expectedPay: v('expectedPay'), url: safeUrl(v('url')), deadline: normDate(v('deadline')), applied, notes: v('notes'), nextText: v('nextText'), nextDate: normDate(v('nextDate')), resume: v('resume'),
        track: TRACKS.includes(v('track').toUpperCase()) ? v('track').toUpperCase() : inferTrack(role), sponsor: /^(y|yes|true|sponsors)/.test(sp) ? 'yes' : /^(n|no|false|does not)/.test(sp) ? 'no' : 'unknown',
        status: st, history: [{ s: 'saved', d: applied || iso(TODAY) }] });
      if (st !== 'saved') a.history.push({ s: st, d: applied || iso(TODAY) });
      addIfNew(a) ? added++ : skipped++;
    }
  }
  UI.scoredRev++; save(true); render(); toast(`Imported ${added}${skipped ? ` · skipped ${plural(skipped, 'duplicate')}` : ''}`, true);
}
function restoreFrom(d, label) {
  checkpoint(true); const m = migrate(d); S.apps = m.apps; S.people = m.people; S.manualListings = m.manualListings; S.dismissed = m.dismissed; S.dismissLog = m.dismissLog; S.settings = m.settings; S.settings.onboarded = true;
  UI.scoredRev++; save(true); render(); toast(label, true);
}
function download(name, text, type) {
  const b = new Blob([text], { type }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function doExport() {
  const j = JSON.stringify(Object.assign(userData(), { exportedAt: new Date().toISOString() }), null, 2);
  download(`internship-tracker-${iso(TODAY)}.json`, j, 'application/json');
  const io = $('#io'); if (io) io.value = j;
  toast('Exported. The file is in your Downloads folder.');
}
/* Analysis dataset (Insights › About these numbers): tidy, one row per sent application, every field the charts use.
   Outcome codes match the charts: advanced | rejected | no_reply | too_early. Unknown values are empty, never guessed. */
function insCsv() {
  const A = S.apps.filter((a) => reached(a, 'applied'));
  const OUT = { adv: 'advanced', rej: 'rejected', none: 'no_reply', early: 'too_early' };
  const furthest = (a) => ['offer', 'interview', 'oa', 'rejected', 'applied'].find((st) => reached(a, st)) || 'applied';
  const days = (x, y) => { const d0 = parse(x), d1 = parse(y); return d0 && d1 ? Math.round((d1 - d0) / 864e5) : ''; };
  const fit = (a) => { const v = eligOf(a); return v && typeof v.total === 'number' ? v.total : ''; };
  const cols = [['company', (a) => a.company], ['role', (a) => a.role], ['track', (a) => a.track || ''], ['sent_date', sentOn], ['sent_week', (a) => { const d = parse(sentOn(a)); if (!d) return ''; const w = new Date(d); w.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(w); }],
    ['posted_date', (a) => a.posted || ''], ['days_posted_to_sent', (a) => days(a.posted, sentOn(a))], ['outcome', (a) => OUT[outcomeOf(a)]], ['furthest_stage', furthest], ['status_now', (a) => a.status],
    ['first_reply_date', firstReply], ['days_to_first_reply', (a) => firstReply(a) ? days(sentOn(a), firstReply(a)) : ''], ['reply_date_estimated', (a) => firstReply(a) ? (estReply(a) ? 'yes' : 'no') : ''],
    ['source', (a) => a.source === 'notion' ? 'import' : a.source && !['simplify', 'example'].includes(a.source) ? 'careers_site' : 'app'],
    ['referral', (a) => (a.contacts || []).some((c) => c && c.referred) || a.referral ? 'yes' : 'no'], ['contacts', (a) => (a.contacts || []).length],
    ['resume', (a) => { const t = tailoredOf(a); return t === true ? 'tailored' : t === false ? 'master' : ''; }], ['fit', fit], ['priority_score', (a) => typeof a.score === 'number' ? a.score : ''],
    ['followed_up', (a) => (a.followLog || []).length ? 'yes' : 'no'], ['location', (a) => a.location || ''], ['url', (a) => a.url || '']];
  const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const lines = [cols.map((c) => c[0]).join(','), ...A.map((a) => cols.map(([, f]) => cell(f(a))).join(','))];
  download(`internship-outcomes-${iso(TODAY)}.csv`, '﻿' + lines.join('\r\n'), 'text/csv');
  toast(`Downloaded ${plural(A.length, 'sent application')} as CSV`);
}
function csvExport() {
  const cols = [['Company', 'company'], ['Role', 'role'], ['Track', 'track'], ['Status', (a) => LABEL[a.status]], ['Priority', (a) => ['', 'Low', 'Medium', 'High'][a.priority]], ['Location', 'location'], ['Pay', (a) => payOf(a)], ['Expected pay', 'expectedPay'], ['Link', 'url'], ['Deadline', 'deadline'], ['Applied', 'applied'], ['Next step', 'nextText'], ['Next step date', 'nextDate'], ['Followed up', 'followedUp'], ['Visa', (a) => SPONSOR[a.sponsor]], ['Resume', 'resume'], ['Match score', (a) => a.score ?? ''], ['Interview rounds', (a) => (a.rounds || []).length], ['Notes', 'notes']];
  const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const lines = [cols.map((c) => c[0]).join(','), ...S.apps.map((a) => cols.map(([, k]) => cell(typeof k === 'function' ? k(a) : a[k])).join(','))];
  download(`internship-applications-${iso(TODAY)}.csv`, '﻿' + lines.join('\r\n'), 'text/csv');
  toast(`Exported ${plural(S.apps.length, 'application')} as CSV`);
}
function addSamples() {
  let n = 0; for (const a of sampleApps()) if (addIfNew(a)) n++;
  for (const l of sampleListings()) if (!S.manualListings.some((x) => listingKey(x) === listingKey(l))) { S.manualListings.push(l); n++; }
  UI.scoredRev++; return n;
}
