/* Internship Tracker page · Contacts and referrals.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- Contacts (DESIGN.md §16) ----------
   Every contact from every application in one table (Huntr / Teal / Careerflow keep a contact list beside the board).
   People are still edited inside their application, so there is one place for each fact. */
const CF = { all: ['All', () => true, 'Everyone'], due: ['Follow up', (x) => x.due, 'A follow-up date that is due within 3 days or past'], ref: ['Referred me', (x) => x.c.referred, 'People who referred you'] };
function contactList() {
  const out = [];
  for (const a of S.apps) for (const c of a.contacts || []) {
    if (!(c.name || c.email || c.link)) continue;
    const n = c.followUp ? daysFrom(c.followUp) : null;
    out.push({ c, a, n, due: n !== null && n <= 3 && !CLOSED.includes(a.status) });
  }
  for (const c of S.people || []) {
    if (!(c.name || c.email || c.link)) continue;
    const n = c.followUp ? daysFrom(c.followUp) : null;
    out.push({ c, a: null, n, due: n !== null && n <= 3 });
  }
  return out.sort((x, y) => (y.due - x.due) || ((x.n ?? 1e9) - (y.n ?? 1e9)) || String(y.c.contacted || '').localeCompare(String(x.c.contacted || '')) || String(x.c.name || '').localeCompare(String(y.c.name || '')));
}
/* Add a contact from the Contacts page: one button; the application is an optional field in the form, because many people
   (a recruiter at a career fair, an alum at a company with no opening yet) come before any application. */
function contactAdder(primary) {
  return `<div class="row c-adder"><button class="btn${primary ? ' primary' : ' sm'}" type="button" data-person-new="">Add contact</button></div>`;
}
const companyKey = (x) => norm(String(x || '').replace(/,?\s+(inc|llc|ltd|corp|corporation|co)\.?$/i, ''));
/* A contact form for people who are not (yet) part of one application. Choosing an application files the person under it,
   where the application drawer edits them from then on; "None" keeps them on the Contacts page. */
function personDialog(id, pre) {
  const p = (S.people || []).find((x) => x.id === id) || Object.assign({ name: '', title: '', company: '', email: '', link: '', note: '', contacted: '', followUp: '', referred: false }, pre || {});
  const A = S.apps.filter((a) => !CLOSED.includes(a.status)).sort((x, y) => String(x.company).localeCompare(String(y.company)));
  const match = (co) => A.filter((a) => co && companyKey(a.company) === companyKey(co));
  const appOpts = (co) => `<option value="">None: keep on the Contacts page</option>${(match(co).length ? match(co) : A).map((a) => `<option value="${a.id}">${esc(a.company)} · ${esc(a.role)}</option>`).join('')}`;
  const cos = [...new Set([...S.apps.map((a) => a.company), ...visibleListings().slice(0, 300).map((l) => l.company)].filter(Boolean))].sort();
  openDialog(`<form class="mbody" id="personForm" method="dialog" novalidate><h2 id="dlgTitle">${p.id ? 'Edit contact' : 'Add contact'}</h2>
    <div class="dgrid"><label class="field"><span>Name</span><input id="pName" type="text" autocomplete="off" value="${esc(p.name)}" placeholder="Priya Shah"></label>
      <label class="field"><span>Title <span class="hint">optional</span></span><input id="pTitle" type="text" value="${esc(p.title)}" placeholder="University Recruiter"></label>
      <label class="field"><span>Company</span><input id="pCo" type="text" list="pCoList" autocomplete="off" value="${esc(p.company)}" placeholder="Company"><datalist id="pCoList">${cos.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label class="field"><span>Application <span class="hint">optional</span></span><select id="pApp">${appOpts(p.company)}</select></label>
      <label class="field"><span>Email <span class="hint">optional</span></span><input id="pEmail" type="email" value="${esc(p.email)}" placeholder="name@company.com"></label>
      <label class="field"><span>LinkedIn or profile link <span class="hint">optional</span></span><input id="pLink" type="url" value="${esc(p.link)}" placeholder="https://www.linkedin.com/in/…"></label>
      <label class="field"><span>Last contacted</span><input id="pLast" type="date" value="${esc(p.contacted)}"></label>
      <label class="field"><span>Follow up on <span class="hint">shows on the Dashboard</span></span><input id="pFu" type="date" value="${esc(p.followUp)}"></label>
      <label class="field full"><span>Note <span class="hint">optional</span></span><textarea id="pNote" class="one" rows="2" placeholder="Met at the Rice career fair; said to apply by October">${esc(p.note)}</textarea></label>
      <label class="switch full"><input id="pRef" type="checkbox" ${p.referred ? 'checked' : ''}> Referred me</label></div>
    <div id="pErr" class="err" hidden role="alert"></div>
    <div class="mfoot">${p.id ? '<button class="btn ghost danger" type="button" data-person-rm>Delete</button>' : ''}<span class="spacer"></span><button class="btn ghost" type="button" data-close-dlg>Cancel</button><button class="btn primary" type="submit">${p.id ? 'Save' : 'Add contact'}</button></div></form>`);
  const f = $('#personForm');
  $('#pCo').addEventListener('change', () => { const v = $('#pApp').value; $('#pApp').innerHTML = appOpts($('#pCo').value); if ([...$('#pApp').options].some((o) => o.value === v)) $('#pApp').value = v; else if (match($('#pCo').value).length === 1) $('#pApp').value = match($('#pCo').value)[0].id; });
  if (!p.id && match(p.company).length === 1) $('#pApp').value = match(p.company)[0].id;
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = { name: $('#pName').value.trim(), title: $('#pTitle').value.trim(), company: $('#pCo').value.trim(), email: $('#pEmail').value.trim(), link: safeUrl($('#pLink').value.trim()) || '', note: $('#pNote').value.trim(), contacted: $('#pLast').value, followUp: $('#pFu').value, referred: $('#pRef').checked };
    const err = (m, el) => { const e2 = $('#pErr'); e2.textContent = m; e2.hidden = false; el.setAttribute('aria-invalid', 'true'); el.focus(); };
    if (!v.name && !v.email && !v.link) return err('Enter a name, an email or a profile link.', $('#pName'));
    if ($('#pLink').value.trim() && !v.link) return err('The profile link needs to be a full web address (https://…).', $('#pLink'));
    checkpoint();
    const app = S.apps.find((a) => a.id === $('#pApp').value);
    S.people = (S.people || []).filter((x) => x.id !== p.id);
    if (app) { (app.contacts = app.contacts || []).push(Object.assign({ id: uid() }, v)); if (v.referred) app.referral = true; }
    else S.people.push(Object.assign({ id: p.id || uid() }, v));
    save(); dlg.close(); render(); toast(`${v.name || 'Contact'} ${p.id ? 'saved' : 'added'}${app ? ` to ${app.company}` : ''}`, true);
  });
  const rm = f.querySelector('[data-person-rm]'); if (rm) rm.addEventListener('click', () => { checkpoint(); S.people = (S.people || []).filter((x) => x.id !== p.id); save(); dlg.close(); render(); toast(`${p.name || 'Contact'} deleted`, true); });
  setTimeout(() => $('#pName').focus(), 0);
}
/* Who could refer you: jobs you saved to apply to, with nobody on your list at that company yet.
   A referral is the strongest single signal you can add, and an alum of your school is the likeliest yes. */
function referralLeads(max) {
  const have = new Set([...S.apps.filter((a) => (a.contacts || []).some((c) => c.name || c.email || c.link)).map((a) => companyKey(a.company)), ...(S.people || []).map((p) => companyKey(p.company))]);
  const seen = new Set(), out = [];
  const add = (co, role, why) => { const k = companyKey(co); if (!k || have.has(k) || seen.has(k)) return; seen.add(k); out.push({ co, role, why }); };
  for (const a of savedApps()) add(a.company, a.role, 'Saved');
  return out.slice(0, max);
}
const mySchool = () => { const me = HOOKS.profileIntro ? HOOKS.profileIntro() : null; return (me && me.school) || ''; };
const liSearch = (...words) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(words.filter(Boolean).join(' '))}`;
/* ---------- the step before you apply: one person at the company ----------
   Lives on the job page's Apply step. It never blocks: "Apply without one" is one click, and is remembered. */
function contactStep(J, appliedOn) {
  const co = J.company, P0 = peopleAt(co), a = J.app, school = mySchool(), me = Object.assign({}, HOOKS.me ? HOOKS.me() : null, HOOKS.profileIntro ? HOOKS.profileIntro() : null);
  const msg = (c) => C.introMessage({ company: co, role: J.role }, me, c);
  const note = (c, id) => `<details class="why ct-msg"><summary>${c ? `Message to ${esc((c.name || '').split(/\s+/)[0] || 'them')}` : 'A first message to copy'}</summary><p id="${id}">${esc(msg(c))}</p><div class="row"><button class="btn sm" type="button" data-jcopy="${esc(msg(c))}" aria-label="Copy the message">Copy</button><span class="sub">${msg(c).length} characters: fits the note on a free LinkedIn account, which sends about five a month. Save those for alumni; use email or a school event for the rest.</span></div></details>`;
  const add = `<button class="btn sm" type="button" data-person-new="${esc(co)}">Add contact</button>`;
  function contactStepList() { return `<section class="panel ct-step"><h2>Your contact at ${esc(co)}</h2><ul class="ct-l">${P0.slice(0, 4).map(({ c, a: on }, i) => `<li><span class="ct-w"><b>${esc(c.name || c.email || 'Unnamed')}</b><span class="sub">${[c.title, c.referred ? 'referred you' : c.contacted ? `last contacted ${fmt(c.contacted)}` : 'not contacted yet'].filter(Boolean).map(esc).join(' · ')}</span></span>
      ${c.contacted || c.referred ? '' : `<button class="btn sm" type="button" data-ct-log="${esc(on ? on.id : 'p')}|${esc(c.id)}" title="Set Last contacted to today">I wrote to them</button>`}${safeUrl(c.link) ? `<a class="btn sm plain" href="${esc(safeUrl(c.link))}" target="_blank" rel="noopener">Profile ↗</a>` : ''}
      ${c.contacted || c.referred || appliedOn ? '' : note(c, 'ctm' + i)}</li>`).join('')}</ul><div class="row">${add}</div></section>`; }
  if (appliedOn) return msgStep(a) + (P0.length ? contactStepList() : '');
  if (P0.length) return contactStepList();
  if (a && a.contactSkip) return `<section class="panel ct-step skipped"><div class="row"><span class="sub">Applying to ${esc(co)} without a contact.</span><span class="grow"></span><button class="btn sm ghost" type="button" data-ct-skip="${esc(a.id)}">Look for one</button></div></section>`;
  return `<section class="panel ct-step"><h2>First, one person at ${esc(co)} <small>5 minutes, before you submit</small></h2>
    <p class="sub">Write to someone who studied where you did, or to the recruiter for this team.</p>
    <div class="row">${school ? `<a class="btn sm" href="${esc(liSearch(co, school))}" target="_blank" rel="noopener noreferrer" title="LinkedIn people search: ${esc(co)} and ${esc(school)}">Find alumni ↗</a>` : ''}<a class="btn sm" href="${esc(liSearch(co, 'university recruiter'))}" target="_blank" rel="noopener noreferrer" title="LinkedIn people search: university recruiters at ${esc(co)}">Find a recruiter ↗</a>${add}<span class="grow"></span>${a ? `<button class="btn sm ghost" type="button" data-ct-skip="${esc(a.id)}">Apply without one</button>` : ''}</div>
    ${note(null, 'ctm')}</section>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ct-skip]'); if (!b) return;
  const a = S.apps.find((x) => x.id === b.dataset.ctSkip); if (!a) return;
  checkpoint(); a.contactSkip = a.contactSkip ? '' : iso(TODAY); save(); render();
  toast(a.contactSkip ? (a.status === 'saved' ? `${a.company}: applying without a contact` : `${a.company}: no message`) : `${a.company}: find a contact first`, true);
});
function leadsPanel(empty) {
  const L = referralLeads(5); if (!L.length) return '';
  const school = mySchool(), li = (co) => liSearch(co, school);
  return `<section class="panel c-leads"><h2>Who could refer you <small>jobs you saved, with nobody on your list at that company yet</small></h2>
    <ul class="c-leads-l">${L.map((x) => `<li><span class="cl-co"><b>${esc(x.co)}</b><span class="sub">${esc(x.why)} · ${esc(x.role)}</span></span><a class="btn sm plain" href="${esc(li(x.co))}" target="_blank" rel="noopener noreferrer" title="LinkedIn people search: ${esc(x.co)}${school ? ' and ' + esc(school) : ''}">${school ? 'Find alumni' : 'Find people'} ↗</a><button class="btn sm" type="button" data-person-new="${esc(x.co)}">Add contact</button></li>`).join('')}</ul>
    </section>`;
}
R.contacts = () => {
  const all = contactList();
  if (!all.length) return `${msgGuide()}<div class="panel empty-panel center"><svg class="ep-ic" viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 6.5a3 3 0 0 1 0 6M18 14.8c1.8.7 3 2.4 3.5 5.2"/></svg>
    <h2>No contacts yet</h2><p class="sub">Recruiters, referrals, alumni and interviewers you meet, with follow-up dates and who referred you. Follow-ups show on the Dashboard when they are due.</p>${contactAdder(true)}</div>${leadsPanel(true)}`;
  const f = CF[S.ui.cf] ? S.ui.cf : 'all', rows = all.filter(CF[f][1]);
  const bar = `<div class="toolbar" style="margin-bottom:12px"><div class="stagef" role="group" aria-label="Show contacts">${Object.entries(CF).map(([k, [l, fn, tip]]) => `<button type="button" data-cf="${k}" aria-pressed="${k === f}" title="${tip}">${l}<span class="c">${all.filter(fn).length}</span></button>`).join('')}</div><span class="grow"></span>${contactAdder(false)}</div>`;
  const ago = (d) => { const n = -daysFrom(d); return n <= 0 ? 'today' : n + (n === 1 ? ' day ago' : ' days ago'); };
  const cols = [['name', 'Name'], ['co', 'Company · Role'], ['last', 'Last contacted'], ['fu', 'Follow up'], ['ref', 'Referred'], ['', '']];
  const tr = ({ c, a, n, due }) => `<tr><td class="co">${a ? `<button type="button" data-open="${a.id}" title="Open ${esc(a.company)} to edit ${esc(c.name || 'this contact')}">` : `<button type="button" data-person-edit="${esc(c.id)}" title="Edit ${esc(c.name || 'this contact')}">`}${esc(c.name || c.email || 'Unnamed')}</button><span class="sub2">${esc(c.title || '')}</span></td>
    <td>${a ? `<button type="button" class="linkbtn plainlink" data-open="${a.id}">${esc(a.company)}</button><span class="na-s">${esc(a.role)} · ${esc(LABEL[a.status])}</span>` : `${esc(c.company || '—')}<span class="na-s">no application yet</span>`}</td>
    <td class="dt">${c.contacted ? `${fmt(c.contacted)}<span class="na-s">${ago(c.contacted)}</span>` : '<span class="na-s">—</span>'}</td>
    <td class="dt">${c.followUp ? `<span class="${due ? 'due ' + (dueCls(n) || 'soon') : ''}">${fmt(c.followUp)}</span><span class="na-s">${dueText(n).toLowerCase()}</span>` : '<span class="na-s">—</span>'}</td>
    <td>${c.referred ? '<span class="pos-t" aria-label="Referred you">✓ Yes</span>' : '<span class="na-s">—</span>'}</td>
    <td class="acts-c"><div class="lacts ct-acts">${c.email ? `<a class="btn sm plain" href="${esc(S.settings.mailApp === 'mail' ? 'mailto:' + c.email : C.gmailUrl(myMail(), { to: c.email }))}"${S.settings.mailApp === 'mail' ? '' : ' target="_blank" rel="noopener noreferrer"'}>Email${S.settings.mailApp === 'mail' ? '' : ' ↗'}</a>` : ''}${safeUrl(c.link) ? `<a class="btn sm plain" href="${esc(safeUrl(c.link))}" target="_blank" rel="noopener">Profile ↗</a>` : ''}<button class="btn sm ghost" type="button" data-msg="chat:${esc(a ? a.id : 'p')}:${esc(c.id)}" title="Write a thank-you after a conversation">We talked</button><button class="btn sm" type="button" data-ct-log="${esc(a ? a.id : 'p')}|${esc(c.id)}" title="Set Last contacted to today${due ? ' and clear the follow-up date' : ''}">Contacted today</button></div></td></tr>`;
  const table = rows.length ? `<section class="tsec"><div class="tablewrap"><table class="t-contacts"><thead><tr>${cols.map(([k, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => cellLabels(tr(x), cols)).join('')}</tbody></table></div></section>`
    : `<div class="panel"><p class="empty">${f === 'due' ? 'No follow-ups due. Set a “Follow up on” date on a contact to see it here.' : 'Nobody is marked as a referral yet. Tick “Referred me” on a contact.'}</p></div>`;
  return msgGuide() + bar + table + leadsPanel(false);
};
