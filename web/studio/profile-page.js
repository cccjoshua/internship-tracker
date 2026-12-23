/* Internship Tracker studio · The Profile page.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* Skills ticked at setup (or in the hand-ticked list older versions kept) that the Profile does not show. */
function unfiledSkills() {
  const p = P.data; if (!p || !(p.skills || []).some((x) => (x.value || '').trim())) return [];
  const Sk = C.skillSet(p, {});
  return (I.S.settings.mySkills || []).filter((k) => !C.claimable(k, Sk));
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-unfiled]'); if (!b || !P.data) return;
  const [act, k] = b.dataset.unfiled.split(/:(.*)/);
  if (act === 'add') {
    const L = P.data.skills, line = L.find((x) => /tool|framework|software/i.test(x.label)) || L[L.length - 1];
    if (line) line.value = [line.value, k].filter(Boolean).join(', '); else L.push({ id: sid(), label: 'Skills', value: k });
    saveProfile(true);
  }
  I.S.settings.mySkills = (I.S.settings.mySkills || []).filter((x) => x !== k);
  I.save(); I.render(); I.toast(act === 'add' ? `${k} added to your skill lines` : `${k} dropped`);
});
function rProfile() {
  if (!P.data) return '<p class="empty">Loading your profile…</p>';
  const p = P.data, pr = p.preferences, S = I.S.settings, cm = completeness(p);
  /* One section at a time (like Settings): the page stays short, and every "fix this" link opens the right one. */
  const want = location.hash.split('/')[1], active = PF_SECTIONS.some(([k]) => k === want) ? want : 'basics';
  const sec = (id, title, sub, body) => `<section class="panel" id="s-${id}" ${id === active ? '' : 'hidden'}><h2>${title}${sub ? ` <small>${sub}</small>` : ''}</h2>${body}</section>`;
  return `<div class="settings pf">
  <nav class="stoc" aria-label="Profile sections">${PF_SECTIONS.map(([k, l, gap]) => { const n = PT_SECS.includes(k) ? (p[k] || []).reduce((m, e) => m + e.points.filter((x) => x.confirm).length, 0) : 0; return `${gap ? '<span class="stoc-gap" aria-hidden="true"></span>' : ''}<a href="#profile/${k}" data-pftoc="${k}"${k === active ? ' aria-current="page"' : ''}>${l}${n ? ` <span class="toc-n" title="${n} to confirm">${n}</span>` : ''}</a>`; }).join('')}</nav>
  <div class="sbody">
  <div class="pf-top panel"><div class="pf-status">
    <div><b>${cm.missing.length ? `${cm.total - cm.missing.length} of ${cm.total} essentials filled` : 'All essentials filled'}</b>${cm.confirm ? ` <span class="warn-t">· ${plural(cm.confirm, 'point', 'points')} to confirm</span>` : ''}
      <div class="sub">${cm.missing.length ? 'Missing: ' + cm.missing.map((x) => `<button type="button" class="linkbtn" data-goto="${MISSING_GOTO[x] || 'sec:basics'}">${esc(x)}</button>`).join(', ') + '. ' : ''}Claude uses only what you have confirmed here.</div></div>
    <span class="savestate" id="pfState">${P.server ? (p.updatedAt ? 'Saved ' + new Date(p.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not saved yet') : 'Saved in this browser only'}</span></div>
    ${cm.confirm ? (() => { const L = toConfirm(p); return `<details class="pf-todo" ${L.length <= 8 ? 'open' : ''}><summary><b>To confirm (${L.length})</b> <span class="sub">True as written? Confirm it. If not, edit it first.</span></summary>
      ${[...new Set(L.map((y) => y.e))].map((e) => { const G = L.filter((y) => y.e === e), k = G[0].k, i = G[0].i;
        return `<div class="pf-tgroup"><div class="pf-tg-h"><b>${esc(ENTRY[k].title)} › ${esc(entryName(k, e))}</b>${e.hidden ? `<span class="chip tag">hidden from Claude</span><button type="button" class="linkbtn" data-pfa="hide:${k}:${i}">Show to Claude</button>` : ''}<span class="grow"></span>${G.length > 1 ? `<button class="btn xs ghost" type="button" data-pfa="cfmall:${k}:${i}">Confirm all ${G.length}</button>` : ''}</div>
        <ul class="fixlist">${G.map(({ j, x }) => `<li><span class="fix-w"><span class="fix-t">${esc(x.text || '(empty)')}</span></span>
          <span class="fix-a"><button class="btn sm ghost" type="button" data-goto="pt:${esc(x.id)}">Edit</button><button class="btn sm" type="button" data-pfa="cfm:${k}:${i}:${j}">Confirm</button></span></li>`).join('')}</ul></div>`; }).join('')}</details>`; })() : ''}</div>

  ${sec('basics', 'Basics', 'resume header', `<div class="dgrid">${fld('basics.name', 'Name as on resume')}${fld('basics.location', 'Location', { hint: 'city and state only' })}${fld('basics.email', 'Email', { input: 'email' })}${fld('basics.phone', 'Phone')}${fld('basics.linkedin', 'LinkedIn')}${fld('basics.github', 'GitHub')}${fld('basics.website', 'Website / portfolio')}${fld('resumeFileName', 'Resume file name', { hint: '[Company] is replaced' })}</div>
    ${fld('preferences.headline', 'One-line headline', { cls: 'full', ph: 'e.g. MS Computer Science student building data pipelines and dashboards' })}`)}

  ${sec('prefs', 'What I am looking for', 'used by listing priority, fit, eligibility checks and Claude', `
    <div class="field"><span>Target tracks ${I.eff(true)}</span><div class="checks">${TRACKS.map((t) => `<label><input type="checkbox" data-target="${t}" ${S.targets.includes(t) ? 'checked' : ''}> ${t} <span class="sub">${I.TRACK_NAME[t]}</span></label>`).join('')}</div></div>
    ${I.strategyField ? I.strategyField() : ''}
    <div class="field"><span>Job types</span>${checks('preferences.jobTypes', ['Internship', 'Co-op', 'Part-time', 'New grad (full-time)'])}</div>
    <div class="field"><span>Regions</span>${checks('preferences.regions', ['United States', 'Canada', 'Europe', 'Japan', 'Taiwan', 'Remote only'])}</div>
    <div class="dgrid">
      <label class="field"><span>Preferred places ${I.eff(true)}</span><input id="p-places" type="text" value="${esc(S.places.join(', '))}"><span class="hint">Comma separated, e.g. TX, Remote.</span></label>
      <label class="field"><span>Work mode</span><select data-pf="preferences.workMode">${[['any', 'Any'], ['remote', 'Prefer remote'], ['hybrid', 'Prefer hybrid'], ['onsite', 'Prefer on-site']].map(([v, l]) => `<option value="${v}" ${pr.workMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${fld('preferences.terms', 'Terms', { ph: 'Summer 2027' })}${fld('preferences.availability', 'Availability', { ph: 'e.g. May 18 – Aug 14, 2027' })}
      ${fld('preferences.industries', 'Industries')}${fld('preferences.companySize', 'Company size')}${fld('preferences.compensation', 'Pay expectations')}
      ${fld('preferences.graduation', 'Graduation', { input: 'month', hint: 'checked against posting windows' })}
      <label class="field"><span>Degree in progress</span><select data-pf="preferences.degreePursuing"><option value="" ${pr.degreePursuing ? '' : 'selected'}>Not set</option>${['Bachelor', 'Master', 'PhD', 'MBA'].map((x) => `<option ${pr.degreePursuing === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      ${fld('preferences.yearsExperience', 'Years of work experience', { input: 'number', type: 'num', step: '0.25' })}</div>
    <div class="field"><span>Degrees completed</span>${checks('preferences.degreesHeld', ['Associate', 'Bachelor', 'Master'])}</div>
`)}

  ${sec('auth', 'Work authorization', 'used only for eligibility checks and your F-1 timeline; never guessed from your name, school or nationality', `
    <fieldset class="field tri-set"><legend>Eligibility answers</legend>
      ${tri('preferences.needsSponsorship', 'Will you need visa sponsorship now or in the future?', pr.needsSponsorship)}
      ${tri('preferences.cptOpt', 'Will you work this internship on CPT or OPT?', pr.cptOpt)}
      ${tri('preferences.usCitizen', 'Are you a U.S. citizen?', pr.usCitizen)}
      ${tri('preferences.stemOpt', 'Is your degree STEM-designated (STEM OPT, up to 3 years)?', pr.stemOpt)}
      ${fld('preferences.workCountries', 'Countries outside the U.S. where you can already work', { cls: 'full', ph: 'e.g. Taiwan (citizenship or a work permit you hold); leave empty if none' })}
      <p class="hint full">An F-1 student on CPT or OPT is legally authorized to work in the U.S.: a posting that only asks for work authorization is met. CPT and OPT cover U.S. work only, so a job in another country not listed above is marked “needs a work permit”. Only CPT/OPT not accepted, citizenship or clearance block an internship; “no sponsorship now or in the future” is a return-offer risk.</p></fieldset>
    ${fld('preferences.authStatement', 'How I answer authorization questions', { area: true, cls: 'full', ph: 'For application forms; never printed on the resume' })}
    ${I.workAuthPane ? I.workAuthPane() : ''}`)}

  ${['education', 'experience', 'projects', 'leadership'].map((k) => sec(k, ENTRY[k].title, plural(p[k].length, 'entry', 'entries'), `<div class="pf-entries">${p[k].map((e, i) => entryCard(k, e, i, p[k].length)).join('') || '<p class="empty">Nothing yet.</p>'}</div>
    <div class="row"><button class="btn sm" type="button" data-pfa="adde:${k}">+ ${ENTRY[k].add}</button><span class="grow"></span>${p[k].length > 1 ? `<button class="btn sm ghost" type="button" data-pfa="openall:${k}">Expand all</button><button class="btn sm ghost" type="button" data-pfa="closeall:${k}">Collapse all</button>` : ''}</div>`)).join('')}

  ${sec('skills', 'Skills', 'resume skill lines and what you can claim', `
    <div class="field"><span>Skill lines on the resume</span><div class="pf-skills">${p.skills.map((s, i) => `<div class="pf-sk"><input type="text" data-pf="skills.${i}.label" value="${esc(s.label)}" placeholder="Label" aria-label="Skill line label"><textarea class="auto one" rows="1" data-pf="skills.${i}.value" placeholder="Comma-separated skills" aria-label="Skills">${esc(s.value)}</textarea>
      <button class="btn icon sm ghost" type="button" data-pfa="mvs:${i}:-1" aria-label="Move up" ${i ? '' : 'disabled'}>${IC.up}</button><button class="btn icon sm ghost danger" type="button" data-pfa="dels:${i}" aria-label="Remove line">${IC.x}</button></div>`).join('')}</div>
      <div class="row"><button class="btn sm" type="button" data-pfa="adds">+ Skill line</button></div></div>
    ${(() => { const ps = C.profileCatalogSkills(p, S) || [], left = unfiledSkills();
      return `<div class="field"><span>Skills that count toward your scores <span class="hint">${ps.length} · read from the skill lines and entries on this page</span></span>
        <div class="ev">${ps.map((k) => `<span class="chip tag">${esc(k)}</span>`).join('') || '<span class="sub">None yet: add skill lines above.</span>'}</div></div>
        ${left.length ? `<div class="notice"><span class="grow"><b>Ticked in an older list, not on this page:</b> ${left.map((k) => `<span class="unfiled">${esc(k)} <button type="button" class="btn sm" data-unfiled="add:${esc(k)}" aria-label="Add ${esc(k)} to your skills">Add</button><button type="button" class="btn sm ghost" data-unfiled="drop:${esc(k)}" aria-label="Drop ${esc(k)}">Drop</button></span>`).join('')}<br><span class="sub">They no longer count. Add one only if you can say where you used it.</span></span></div>` : ''}`; })()}
    ${fld('notYet', 'Do not claim', { area: true, type: 'lines', rows: 4, hint: 'one per line · never counted as a match and Claude is told not to use them', cls: 'full' })}
    <div class="dgrid">${fld('certifications', 'Certifications', { area: true, type: 'lines', hint: 'one per line' })}${fld('languages', 'Spoken languages')}</div>
    ${fld('additional', 'Additional lines', { area: true, type: 'lines', hint: 'one per line, e.g. military service', cls: 'full' })}`)}

  ${sec('rules', 'Resume rules and track playbook', 'sent to Claude with every tailoring', `
    ${I.resumeVersionsField ? I.resumeVersionsField() : ''}
    ${fld('resumeRules', 'Standing rules', { area: true, type: 'lines', rows: 5, hint: 'one per line', cls: 'full' })}
    <label class="field"><span>Leadership &amp; Activities on the resume</span><select data-pf="resumeActivities">${[['auto', 'Only when it fits and helps (recommended)'], ['always', 'Always include (1–2 entries)'], ['never', 'Never include']].map(([v, l]) => `<option value="${v}" ${(p.resumeActivities || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="hint">For SWE and data internships, recruiters weigh experience, projects and skills far more. With “only when it fits”, this section is the first thing dropped to keep one page.</span></label>
    <label class="field"><span>GPA on resumes</span><select data-pf="resumeGpa">${[['show', 'Show when 3.0 or higher (Rice and Berkeley guides)'], ['hide', 'Hide on every resume']].map(([v, l]) => `<option value="${v}" ${(p.resumeGpa || 'show') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="hint">Hide keeps GPA and class rank off new and tailored resumes and out of what Claude sees. Your GPA stays in Profile › Education for application forms.</span></label>
    <div class="field"><span>Lead with, per track</span><div class="pf-tracks">${TRACKS.map((t) => `<label class="field"><span>${t} · ${I.TRACK_NAME[t]}</span><textarea rows="2" data-pf="tracks.${t}.leadWith">${esc((p.tracks[t] || {}).leadWith)}</textarea></label>`).join('')}</div></div>
    ${fld('openQuestions', 'Open questions to resolve', { area: true, type: 'lines', rows: 3, hint: 'notes for yourself; not sent to Claude', cls: 'full' })}`)}

  ${sec('cover', 'Cover letters', 'style and defaults for generated letters', `
    <div class="field"><span>Past letters <span class="hint">up to 3 · Claude copies their tone and shape only, never their facts or sentences</span></span>
      <div class="pf-samples">${(p.coverLetter.samples || []).map((x, i) => `<div class="pf-sample"><textarea class="auto" rows="4" data-pf="coverLetter.samples.${i}" aria-label="Past letter ${i + 1}">${esc(x)}</textarea><button class="btn sm ghost danger" type="button" data-pfa="dels2:${i}">Remove</button></div>`).join('') || '<p class="empty">No past letters yet.</p>'}</div>
      ${(p.coverLetter.samples || []).length < 3 ? '<div class="row"><button class="btn sm" type="button" data-pfa="adds2">+ Paste a past letter</button></div>' : ''}</div>
    <div class="dgrid">${fld('coverLetter.availability', 'Availability', { ph: 'e.g. May – August 2027; open to relocation' })}${fld('coverLetter.signoff', 'Sign-off', { ph: 'Sincerely,' })}
      ${fld('coverLetter.signature', 'Name under the letter', { ph: p.basics.name })}${fld('coverLetterFileName', 'Letter file name', { hint: '[Company] is replaced' })}</div>
    ${fld('coverLetter.rules', 'Standing letter rules', { area: true, type: 'lines', rows: 3, hint: 'one per line, e.g. keep it under 350 words', cls: 'full' })}`)}

  ${sec('tools', 'Import / export', '', `<div class="row"><button class="btn" type="button" data-pfa="md">Copy as Markdown</button><button class="btn" type="button" data-pfa="json">Download JSON</button><button class="btn" type="button" data-pfa="pick">Import JSON…</button><input type="file" id="pfFile" accept=".json,application/json" hidden></div>
    <p class="empty">Markdown is in the same shape as Experience_Details.md, so you can paste it into your Claude project. Earlier versions are kept in data/backups/profile.</p>`)}
  </div></div>`;
}

function profileMarkdown(p) {
  const out = [`# Experience Details — ${p.basics.name}`, '', `Updated ${new Date().toISOString().slice(0, 10)} from the Internship Tracker profile. Points marked [CONFIRM] must be verified before use.`, ''];
  const pr = p.preferences;
  out.push('## Basics', ...['location', 'email', 'phone', 'linkedin', 'github', 'website'].filter((k) => p.basics[k]).map((k) => `- ${k}: ${p.basics[k]}`),
    `- Looking for: ${pr.jobTypes.join(', ')} · ${pr.terms} · ${I.S.settings.targets.join(', ')} · ${pr.regions.join(', ')} · preferred ${I.S.settings.places.join(', ')}`,
    `- Graduation: ${pr.graduation || 'not set'} · needs sponsorship: ${triText(pr.needsSponsorship)} · CPT/OPT: ${triText(pr.cptOpt)}`, '');
  for (const k of ['education', 'experience', 'projects', 'leadership']) {
    if (!p[k].length) continue;
    out.push(`## ${ENTRY[k].title}`);
    for (const e of p[k]) {
      out.push('', `### ${entryName(k, e)}${e.location ? ' — ' + e.location : ''}`, `${[e.start, e.end].filter(Boolean).join(' – ')}${e.tech ? ' · Tech: ' + e.tech : ''}${e.degree ? ' · ' + e.degree : ''}${e.gpa ? ' · GPA ' + e.gpa : ''}`);
      for (const x of e.points) out.push(`- ${x.kind === 'bullet' ? '' : '(fact) '}${x.text}${x.confirm ? ' [CONFIRM]' : ''}`);
      if (e.bestFor && e.bestFor.length) out.push(`**Best for:** ${e.bestFor.join(' · ')}`);
    }
    out.push('');
  }
  out.push('## Skills', ...p.skills.map((s) => `- ${s.label}: ${s.value}`), ...(p.notYet.length ? ['', '## Do not claim', ...p.notYet.map((x) => '- ' + x)] : []));
  return out.join('\n');
}

function profileAction(a, el) {
  const [k, ...r] = a.split(':'), p = P.data;
  const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  if (k === 'kind') { const [path, kind] = [r.slice(0, -1).join(':'), r[r.length - 1]]; getPath(p, path).kind = kind; }
  else if (k === 'addp') { const e = p[r[0]][+r[1]]; e.points.push({ id: `${e.id}.${sid().slice(0, 3)}`, text: '', kind: r[2], confirm: false }); P.focus = `[data-pf="${r[0]}.${r[1]}.points.${e.points.length - 1}.text"]`; }
  else if (k === 'delp') p[r[0]][+r[1]].points.splice(+r[2], 1);
  else if (k === 'cfmall') { p[r[0]][+r[1]].points.forEach((x) => { x.confirm = false; }); I.toast('All confirmed · Claude can use these points now'); }
  else if (k === 'cfm') { p[r[0]][+r[1]].points[+r[2]].confirm = false; I.toast('Confirmed · Claude can use this point now'); }
  else if (k === 'mvp') mv(p[r[0]][+r[1]].points, +r[2], +r[3]);
  else if (k === 'adde') { const e = { id: r[0].slice(0, 2) + sid().slice(0, 3), points: [], bestFor: [] }; p[r[0]].push(e); P.open = Object.assign({}, P.open, { [e.id]: true }); P.focus = `[data-pf="${r[0]}.${p[r[0]].length - 1}.${ENTRY[r[0]].fields[0][0]}"]`; }
  else if (k === 'dele') { if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Click again to delete'; return; } p[r[0]].splice(+r[1], 1); }
  else if (k === 'mve') mv(p[r[0]], +r[1], +r[2]);
  else if (k === 'hide') p[r[0]][+r[1]].hidden = !p[r[0]][+r[1]].hidden;
  else if (k === 'openall' || k === 'closeall') { P.open = Object.assign({}, P.open, Object.fromEntries(p[r[0]].map((e) => [e.id, k === 'openall']))); I.render(); return; }
  else if (k === 'adds') { p.skills.push({ id: 's' + sid(), label: '', value: '' }); P.focus = `[data-pf="skills.${p.skills.length - 1}.label"]`; }
  else if (k === 'dels') p.skills.splice(+r[0], 1);
  else if (k === 'adds2') { p.coverLetter.samples.push(''); P.focus = `[data-pf="coverLetter.samples.${p.coverLetter.samples.length - 1}"]`; }
  else if (k === 'dels2') { if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Click again to remove'; return; } p.coverLetter.samples.splice(+r[0], 1); }
  else if (k === 'mvs') mv(p.skills, +r[0], +r[1]);
  else if (k === 'md') { const t = profileMarkdown(p); I.copyText(t).then(() => I.toast('Profile copied as Markdown'), () => I.toast('Copy failed')); return; }
  else if (k === 'json') { download('profile.json', JSON.stringify(p, null, 2), 'application/json'); return; }
  else if (k === 'pick') { $('#pfFile').value = ''; $('#pfFile').click(); return; }
  else return;
  saveProfile(); I.render();
}
