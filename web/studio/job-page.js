/* Internship Tracker studio · The job page steps: analyze, resume, cover letter and apply.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
function rJob() {
  const id = curId(); const J = resolveJob(id); JOB = J;
  if (!J) return `<div class="panel"><p class="empty">This job is no longer in your listings or applications. <a href="#inbox">Back to New listings</a></p></div>`;
  let st = JOBS.get(J.key);
  if (!st) { loadJob(J); st = JOBS.get(J.key); }
  if (ST.key !== J.key) { ST.key = J.key; ST.model = null; ST.notes = null; ST.fit = null; ST.rw = null; ST.paste = false; ST.pasteText = ""; ST.sec = {}; ST.trimmed = null; }
  if (location.hash.split('/')[2] === 'paste') { ST.paste = true; history.replaceState(history.state, '', '#job/' + encodeURIComponent(id)); setTimeout(() => { const t = $('#jbPaste'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } }, 60); }
  if (!ST.model && st.resume && st.resume.current) { ST.model = I.clone(st.resume.current); ST.notes = st.resume.notes || null; if (normResume(ST.model) && !submittedOf(st.resume)) scheduleSave(); scheduleFit(); }
  const a = st.job && st.job.analysis, app = J.app;
  const appliedOn = app ? ((app.history || []).find((h) => h.s === 'applied') || {}).d || '' : '';
  const head = `<div class="jb-head"><div class="jb-info">${J.track ? `<span class="chip tag">${esc(I.TRACK_NAME[J.track] || J.track)}</span>` : ''}${J.location ? `<span>${esc(J.location.split('; ').slice(0, 3).join('; '))}</span>` : ''}${J.posted ? `<span>Posted ${I.ago(J.posted)}</span>` : ''}${J.deadline ? `<span>Deadline ${I.fmt(J.deadline)}</span>` : ''}${app ? I.stChip(app.status) : ''}</div>
    <div class="row">${I.link(J.url, 'Posting ↗', 'btn sm ghost')}${app ? `<button class="btn sm" type="button" data-open="${app.id}">Edit application</button>` : `<button class="btn sm" type="button" data-trackl="${esc(J.l.id)}" title="Save to Applications">Save</button><button class="btn sm" type="button" data-appliedl="${esc(J.l.id)}" title="Add to Applications as applied today">Applied ✓</button>`}</div></div>`;
  const down = siteDown(app), downNote = down ? `<div class="notice warn"><span><b>The job site is not answering</b> (${esc(down.host)}, since ${I.fmt(down.since)}). That says nothing about the job itself: keep it, get your documents ready and apply when the site is back. It is checked again at every refresh.</span></div>` : '';
  if (st.loading) return `<div class="jb">${head}<div class="panel"><p class="empty">Loading…</p></div></div>`;
  if (LT.key !== J.key) { LT.key = J.key; LT.model = null; LT.notes = null; LT.fit = null; LT.rw = null; LT.showForm = false; }
  if (!LT.model && st.letter && st.letter.current) { LT.model = I.clone(st.letter.current); LT.notes = st.letter.notes || null; letterFit(); }
  const tab = jobTab();
  const f = a ? fitOf(J, a) : null;
  const ks = a && ST.model ? C.keywordScore(resumeText(ST.model), a.keywords || []).score : null;
  /* Each step is done, started (a draft that still needs work) or not started. A master-resume draft counts as
     started, not done: the step is done once it is tailored to this posting or you have exported it. */
  /* Exported means this exact content was exported (an older export of an earlier draft does not count). */
  const exported = (d) => !!(d && d.state && d.state.exported);
  const rState = !ST.model ? '' : isTailored() || exported(st.resume) ? 'done' : 'part';
  const lState = !LT.model ? '' : (LT.notes && LT.notes.model) || exported(st.letter) ? 'done' : 'part';
  const steps = [
    ['overview', 'Analyze', a ? (st.job.analysisState === 'stale' ? 'part' : 'done') : '', a ? (st.job.analysisState === 'stale' ? 'Posting changed · re-analyze' : f.verdict === 'blocked' ? 'Not eligible' : f.total === null ? 'Match: not enough info' : `Match ${f.total}`) : J.l ? `Estimated match ${J.l.total}` : 'Not analyzed'],
    ['resume', 'Resume', rState, lockedSent(st.resume, ST.model, 'resume') ? `Sent ${when(submittedOf(st.resume).at)}` : ST.model ? `${isTailored() ? 'Tailored' : exported(st.resume) ? 'Master · exported' : 'Master draft · not tailored'}${(() => { const r = rsScore(ST.model, J); return r && r.total !== null ? ` · check ${r.total}` : r && r.wait ? '' : ks !== null ? ` · ${ks}% keywords` : ''; })()}` : 'Not started'],
    ['letter', 'Cover letter', lState, lockedSent(st.letter, LT.model, 'letter') ? `Sent ${when(submittedOf(st.letter).at)}` : LT.model ? (LT.notes && LT.notes.model ? 'Written with Claude' : 'Draft') : 'Optional'],
    ['apply', 'Apply', appliedOn ? 'done' : '', appliedOn ? `Applied ${I.fmt(appliedOn)}` : ST.model ? 'Ready when you are' : 'After the resume']];
  const SR = { done: ', done', part: ', in progress', '': '' };
  const nav = `<nav class="jsteps" aria-label="Application steps"><ol>${steps.map(([k, l, s, sub], i) => `<li><a href="#job/${esc(encodeURIComponent(J.id))}${k === 'overview' ? '' : '/' + k}" class="${s}" ${tab === k ? 'aria-current="step"' : ''}><span class="sn" aria-hidden="true">${s === 'done' ? '✓' : i + 1}</span><span class="stx"><b>${l}</b><small>${esc(sub)}</small></span><span class="sr">${SR[s]}</span></a></li>`).join('')}</ol></nav>`;
  const body = tab === 'resume' ? studioPanel(J, st) : tab === 'letter' ? letterPanel(J, st) : tab === 'apply' ? applyPanel(J, st, appliedOn)
    : `${changeBanner(st.job)}${staleBanner(st.job)}${pasteBox()}${a ? verdict(J, a, f) : stepHero(J)}${(() => { const m = matchPanel(J, a); return `<div class="jb-grid${m ? '' : ' one'}">${m}${factsPanel(J, a, st.job || {})}</div>`; })()}`;
  return `<div class="jb">${head}${nav}${downNote}${st.error ? `<div class="err">${esc(st.error)}</div>` : ''}${body}</div>`;
}
/* Step 4: everything needed to submit, in one place. */
const fileBase = (tpl, J) => (tpl || 'Resume_[Company]').replace('[Company]', J.company.replace(/[^A-Za-z0-9]+/g, ''));
const ymLong = (ym) => { const m = /^(\d{4})-(\d{2})/.exec(ym || ''); return m ? new Date(+m[1], +m[2] - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : ym || ''; };
function applyPanel(J, st, appliedOn) {
  const p = P.data || normProfile(null), pr = p.preferences, b = p.basics, a = st.job && st.job.analysis, id = esc(encodeURIComponent(J.id));
  const rs = ST.model ? rsScore(ST.model, J) : null, rIssues = rs && rs.total !== null && rs.total < 80 ? rs.fixes.length : 0;
  const unv = checkCount(ST.model);
  const ks = a && ST.model ? C.keywordScore(resumeText(ST.model), a.keywords || []).score : null;
  const pages = (f) => !f ? '' : f.pages === 1 ? `<span class="pos">One page</span>` : `<span class="neg">${f.pages} pages</span>`;
  const doc = (label, file, model, state, warn, act, edit, make) => `<div class="kit-row${model ? (warn ? ' part' : '') : ' empty'}"><span class="kit-ic" aria-hidden="true">${model ? (warn ? EG('<path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/>') : EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>')) : ''}</span>
    <div class="kit-b"><b>${label}</b><span class="sub">${model ? `${esc(file)} · ${state}` : state}</span>${warn && warn.length ? `<ul class="kit-warn">${warn.map((w) => `<li>${w}</li>`).join('')}</ul>` : ''}</div>
    <div class="row">${model ? `<div class="dlpair" role="group" aria-label="Download"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-${act}="docx">.docx</button><button type="button" data-${act}="pdf">.pdf</button></div><a class="btn sm ghost" href="#job/${id}/${edit}">Edit</a>` : `<a class="btn ${edit === 'resume' && !appliedOn ? 'primary' : 'sm'}" href="#job/${id}/${edit}">${make}</a>`}</div></div>`;
  const firstUnv = unv ? (() => { for (const s of ST.model.sections) for (const e of s.entries || []) for (const x of e.bullets || []) if (!x.hidden && needsCheck(x)) return x.id; return ''; })() : '';
  const rWarn = [unv ? `${plural(unv, 'item needs', 'items need')} checking <button type="button" class="linkbtn" data-goto="${firstUnv ? 'bul:' + esc(firstUnv) : 'rskills'}">Show me ›</button>` : '',
    rIssues ? `Resume check ${rs.total}: ${plural(rIssues, 'fix', 'fixes')} suggested <a class="linkbtn" href="#job/${id}/resume">See them ›</a>` : '',
    a && ST.model && !isTailored() ? `Not tailored to this posting yet. <a class="linkbtn" href="#job/${id}/resume">Tailor it ›</a>` : ''].filter(Boolean);
  /* The questions application forms actually ask, in their order: four short work-authorization answers, the longer
     explanations for free-text boxes, then school and contact details. Each copies exactly what goes in the box. */
  const wa = Object.assign({ status: 'F-1' }, I.S.settings.workAuth || {}), wp = C.workAuthPlan(wa, I.iso(new Date()));
  const f1 = wa.status === 'F-1' && pr.usCitizen !== true;
  const my = (d) => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const yn = (v) => v === null || v === undefined ? '' : v ? 'Yes' : 'No';
  const authShort = [
    ['Authorized to work in the U.S.?', pr.usCitizen === true || pr.cptOpt === true ? 'Yes' : '', f1 && pr.cptOpt === true ? 'F-1: CPT now, OPT after graduation' : ''],
    ['Need sponsorship now or in the future?', yn(pr.needsSponsorship), f1 && pr.needsSponsorship ? 'H-1B after OPT' : ''],
    ['U.S. citizen or permanent resident?', pr.usCitizen === true ? 'Yes' : f1 ? 'No' : ''],
    ['Visa status', pr.usCitizen === true ? '' : f1 ? 'F-1' : '']].filter((r) => r[1]);
  const authLong = (f1 && wa.programEnd ? [
    ['Explain your work authorization', `I am an F-1 student: I can intern on CPT without sponsorship and work after graduating on OPT${wa.stem ? ' (up to three years with the STEM extension)' : ''}; I would need H-1B sponsorship after that.`],
    ['Sponsorship for this internship?', 'No. The internship is authorized through CPT (Curricular Practical Training).'],
    ['Authorized to work until', wp.authEnd ? `${my(wp.authEnd)} on ${wa.stem ? 'OPT and STEM OPT' : 'OPT'}, before any H-1B` : '']] : [['Explain your work authorization', pr.authStatement]]).filter((r) => r[1]);
  const school = [['Graduation', ymLong(pr.graduation)], ['Availability', (p.coverLetter || {}).availability || pr.availability]].filter((r) => r[1]);
  const contact = [['Email', b.email], ['Phone', b.phone], ['LinkedIn', b.linkedin], ['GitHub', b.github], ['Website', b.website && b.website !== b.github ? b.website : '']].filter((r) => r[1]);
  const answers = [...authShort, ...authLong, ...school, ...contact];
  const sv = submittedOf(st.resume);
  const kit = `<section class="panel"><h2>Your application kit</h2>
    ${sv ? `<div class="kit-row"><span class="kit-ic" aria-hidden="true">${EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>')}</span><div class="kit-b"><b>Resume you submitted</b><span class="sub">frozen ${esc(when(sv.at))} when you marked this job applied · keep it for interviews</span></div><div class="row"><span class="dlpair" role="group" aria-label="Download the submitted resume"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-subdl="docx">.docx</button><button type="button" data-subdl="pdf">.pdf</button></span></div></div>` : ''}
    ${doc('Resume', fileBase(p.resumeFileName, J) + '.docx', ST.model, `${isTailored() ? 'tailored for ' + esc(J.company) : 'master resume'}${ST.fit ? ' · ' + pages(ST.fit) : ''}${(() => { const r = rsScore(ST.model, J); return r && r.total !== null ? ` · resume check ${r.total}` : ''; })()}${ks !== null ? ` · ${ks}% keywords` : ''}`, rWarn, 'jb', 'resume', 'Build the resume')}
    ${doc('Cover letter', fileBase(p.coverLetterFileName || 'Cover_Letter_[Company]', J) + '.docx', LT.model, LT.model ? `${LT.notes && LT.notes.model ? 'written with Claude' : 'draft'} · ${pages(LT.fit)}` : 'Optional. Send one if the posting asks.', [], 'lt', 'letter', 'Write one')}</section>`;
  /* Three short lists instead of one long one: a form asks for these at different steps. Pressing an answer copies it. */
  const exp = experienceAnswers(J);
  const about = [...contact, ...school];
  const tabs = [['auth', 'Visa'], ['exp', 'Experience'], ['about', 'About you']], on = tabs.some(([k]) => k === ST.ansTab) ? ST.ansTab : 'auth';
  const body = on === 'auth' ? (answers.length ? `<div class="ans-l">${authShort.map((r) => ansRow(...r)).join('')}</div>${authLong.length ? `<h3>For a text box</h3><div class="ans-l">${authLong.map((r) => ansRow(...r)).join('')}</div>` : ''}
      ${pr.authStatement ? '' : '<p class="sub">Write your own wording once in <button type="button" class="linkbtn" data-goto="fld:preferences.authStatement">Profile › What I am looking for</button>.</p>'}` : '<p class="empty">Add your work authorization in your Profile.</p>')
    : on === 'about' ? (about.length ? `<div class="ans-l">${about.map((r) => ansRow(...r)).join('')}</div>` : '<p class="empty">Add your contact details in your Profile.</p>')
      : exp.items.length ? exp.items.map((x) => `<div class="ans-h"><h3>${esc(x.head)}</h3><button class="btn sm" type="button" data-jcopy="${esc(x.all)}" aria-label="Copy all of ${esc(x.head)}">Copy all</button></div>
        <div class="ans-l">${[['Company', x.company], ['Job title', x.title], ['Location', x.location], ['Start', x.start], ['End', x.end], ['Description', x.desc]].filter(([, v]) => v).map((r) => ansRow(...r)).join('')}</div>`).join('') + `<p class="sub">${esc(exp.from)}</p>`
        : `<p class="empty">${ST.model ? 'This resume has no Professional Experience entries.' : 'Build the resume first: its Professional Experience appears here.'}</p>`;
  const qa = `<section class="panel ans"><h2>Form answers <small>press one to copy it</small></h2>
    <div class="rs-seg ans-t" role="tablist" aria-label="Form answers">${tabs.map(([k, t]) => `<button type="button" role="tab" id="ans-${k}" aria-selected="${k === on}" aria-controls="ansBody" tabindex="${k === on ? 0 : -1}" data-anstab="${k}">${t}</button>`).join('')}</div>
    <div id="ansBody" role="tabpanel" aria-labelledby="ans-${on}">${body}</div></section>`;
  const submit = appliedOn
    ? `<section class="panel submit done"><span class="kit-ic" aria-hidden="true">${EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>')}</span><div><b>Applied ${esc(I.fmt(appliedOn))}</b><span class="sub">The tracker reminds you to follow up after ${+I.S.settings.followUpDays || 14} days of silence.</span></div></section>`
    : `<section class="panel submit"><div><b>Submit</b><span class="sub">Apply on the company’s site, then mark it here.</span></div><span class="grow"></span>
      ${I.link(J.url, 'Open the posting ↗', 'btn')}${J.app ? `<button class="btn${ST.model ? ' primary' : ''}" type="button" data-applied-app="${J.app.id}">I applied ✓</button>` : `<button class="btn${ST.model ? ' primary' : ''}" type="button" data-appliedl="${esc(J.l.id)}">I applied ✓</button>`}</section>`;
  return `<div class="apply"><div class="apply-main">${appliedOn ? kit + contactStep(J, appliedOn) : contactStep(J, appliedOn) + kit}${waPanel(J)}${payPanel(J)}${submit}</div>${qa}</div>${stepNav(J, 'letter', [])}`;
}
/* One answer: question, answer (with a quiet note that is not copied). The whole row copies; the button is there for the
   keyboard and says what happened. Long answers go under their question. */
const COPY_IC = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.8"/><path d="M10.5 3.2A1.7 1.7 0 009 2.5H4.2A1.7 1.7 0 002.5 4.2V9a1.7 1.7 0 00.7 1.5"/></svg>';
const ansRow = (k, v, note) => `<div class="ans-r${k.length + v.length > 52 || /\n/.test(v) ? ' long' : ''}" data-ans><span class="ans-k">${esc(k)}</span><span class="ans-v">${esc(v)}${note ? ` <small>${esc(note)}</small>` : ''}</span><button class="ans-c" type="button" data-jcopy="${esc(v)}" aria-label="Copy: ${esc(k)}" title="Copy">${COPY_IC}</button></div>`;
/* The latest resume's Professional Experience, ready for application forms: structured fields from the Profile
   entry it was written from, and the bullets exactly as they are on the current page. */
function experienceAnswers(J) {
  const m = ST.model, out = { items: [], from: '' };
  if (!m) return out;
  const doc = (JOBS.get(J.key) || {}).resume;
  out.from = `From your latest resume${doc && doc.updatedAt ? ', ' + new Date(doc.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''}`;
  const sec = m.sections.find((s) => s.key === 'experience' && !s.hidden);
  for (const e of (sec && sec.entries) || []) {
    if (e.hidden) continue;
    const pe = profileEntryOf(e) || {}, bl = (e.bullets || []).filter((b) => !b.hidden && b.text).map((b) => b.text.trim());
    const company = pe.org || (e.title || '').split(',')[0], location = pe.location || e.loc || '';
    const dates = e.subdate || e.date || [pe.start, pe.end].filter(Boolean).join(' – '), parts = dates.split(/\s+[–-]\s+/);
    const start = pe.start || parts[0] || '', end = pe.start ? (pe.end || 'Present') : parts[1] || '';
    const title = [pe.title, pe.team].filter(Boolean).join(', ') || e.subtitle || '';
    const desc = bl.map((x) => '• ' + x).join('\n');
    out.items.push({ head: [pe.title || e.subtitle, company].filter(Boolean).join(' · '), company, title, location, start, end, desc,
      all: [[title, company].filter(Boolean).join(', '), [location, dates].filter(Boolean).join(' | '), desc].filter(Boolean).join('\n') });
  }
  return out;
}
function changeBanner(job) {
  if (!job) return '';
  if (job.closedAt) return `<div class="notice warn"><span><b>This posting looks closed</b> (checked ${esc(I.fmt(job.closedAt))}: ${esc(job.closedWhy || 'page gone')}). Check the company’s site before spending time on it.</span></div>`;
  if (job.changedAt && job.analysis) return `<div class="notice warn"><span><b>The posting changed</b> on ${esc(I.fmt(job.changedAt))} since you analyzed it${job.changeSummary ? ` (${esc(job.changeSummary)})` : ''}. Re-analyze so the facts, match and keywords are current.</span><button class="btn sm primary" type="button" data-jb="reanalyze">Re-analyze · ${usesPro('analyze') ? 'no API cost' : '≈ $0.001'}</button></div>`;
  return '';
}
const jobTab = () => { const t = location.hash.split('/')[2]; return ['resume', 'letter', 'apply'].includes(t) ? t : 'overview'; };

/* ---------- free checklists: the rules university career centers and employers publish (docs/WRITING.md has the sources) ---------- */
const WEAK_START = /^(responsible|duties|tasks?|was|were|i|my|the|a|an|worked on|helped with|in charge)\b/i;
function resumeChecks(m, f) {
  const out = [], bullets = [], entries = [];
  for (const sec of m.sections) {
    if (sec.hidden || sec.kind !== 'entries') continue;
    const firsts = {};
    for (const e of sec.entries || []) {
      if (e.hidden) continue;
      const bs = (e.bullets || []).filter((b) => !b.hidden && (b.text || '').trim());
      if (sec.key !== 'education') entries.push({ e, n: bs.length, sec });
      for (const b of bs) {
        const w = (b.text.trim().split(/\s+/)[0] || '').toLowerCase().replace(/[^a-z-]/g, '');
        bullets.push({ b, e, w, present: /present/i.test((e.date || '') + (e.subdate || '')) });
        (firsts[w] = firsts[w] || []).push(b);
      }
    }
    for (const [w, bs] of Object.entries(firsts)) if (bs.length > 1 && w) out.push({ ok: false, k: 'verbs', t: `“${w[0].toUpperCase() + w.slice(1)}” starts ${bs.length} bullets in ${sec.title}`, tip: 'Vary your action verbs within a section.' });
  }
  const pages = f ? f.pages : null;
  out.unshift({ ok: pages === 1, k: 'page', t: pages === null ? 'Checking page length…' : pages === 1 ? `One page at ${f.size} pt` : `${pages} pages at 10 pt`, tip: 'One page preferred; body text at least 10 pt.' });
  const off = entries.filter((x) => x.n && (x.n > 5 || (x.n < 2 && x.sec.key !== 'leadership')));
  out.push({ ok: !off.length, k: 'count', t: off.length ? `${off.map((x) => `${(x.e.title || '').split(',')[0]} (${x.n})`).join(', ')}` : 'Every entry has 2–4 bullets', tip: 'Aim for about 2–4 statements per position.' });
  const weak = bullets.filter((x) => WEAK_START.test(x.b.text.trim()));
  out.push({ ok: !weak.length, k: 'verb', t: weak.length ? `${plural(weak.length, 'bullet')} don’t start with an action verb` : 'Bullets start with action verbs', tip: 'Action verb + core content + result, purpose or impact.' });
  const nums = bullets.filter((x) => /\d/.test(x.b.text)).length;
  out.push({ ok: !bullets.length || nums / bullets.length >= 0.4, k: 'nums', t: `${nums} of ${bullets.length} bullets have a number`, tip: 'Quantify results where your profile has the numbers (never estimate).' });
  const tense = bullets.filter((x) => !x.present && C.PRESENT_OPENER.test(x.b.text.trim())); // a finished piece of a current project is past tense too
  out.push({ ok: !tense.length, k: 'tense', t: tense.length ? `${plural(tense.length, 'bullet')} on finished work in the present tense` : 'Finished work is in the past tense', tip: 'Past tense for what is done; present tense only for a duty that is still going on.' });
  const shownE = m.sections.filter((x) => !x.hidden && x.kind === 'entries' && x.key !== 'education').flatMap((x) => (x.entries || []).filter((e) => !e.hidden));
  const people = C.WITH_PEOPLE.test(shownE.map((e) => `${e.subtitle || ''} ${(e.bullets || []).filter((b) => !b.hidden).map((b) => b.text).join(' ')}`).join(' '));
  out.push({ ok: people, k: 'people', t: people ? 'Shows work with other people' : 'Nothing shows work with other people', tip: 'Name a team size, a code review, a presentation or documentation you wrote, if your Profile has one.' });
  const long = bullets.filter((x) => x.b.text.length > 220);
  out.push({ ok: !long.length, k: 'long', t: long.length ? `${plural(long.length, 'bullet')} longer than two lines` : 'Bullets are concise', tip: 'Short, concise phrases; at most two lines.' });
  out.push({ ok: /linkedin/i.test(m.header.contact || ''), k: 'li', t: /linkedin/i.test(m.header.contact || '') ? 'LinkedIn in the header' : 'No LinkedIn in the header', tip: 'Name, city/state, phone, email and LinkedIn on one line.' });
  return out;
}
function checksBox(items, title, source) {
  const bad = items.filter((x) => !x.ok).length;
  return `<details class="checks-box" ${bad ? 'open' : ''}><summary><b>${title}</b> <span class="${bad ? 'warn-t' : 'pos'}">${bad ? plural(bad, 'item') + ' to look at' : 'All checks pass'}</span> <span class="sub">${source || 'From Harvard, MIT, CMU, Berkeley and Rice guides · free'}</span></summary>
    <ul class="ck">${items.map((x) => `<li class="${x.ok ? 'ok' : 'no'}"><span class="ck-i" aria-hidden="true">${x.ok ? EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>') : EG('<path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/>')}</span><span>${esc(x.t)}${x.ok ? '' : `<span class="sub">${esc(x.tip)}</span>`}</span></li>`).join('')}</ul></details>`;
}
/* Stock phrases recruiters skim past, and wording that reads as machine-written. Mirrors the list in ai.COVER_RULES. */
const CLICHE = /i am writing to (express|apply)|passionate|perfect fit|esteemed|to whom it may concern|dream (company|job)|thrilled|excited to apply|leverag(e|ing) my|fast-paced|dynamic (team|environment)|cutting-edge|unique blend|proven track record|hit the ground running|aligns? perfectly|i am confident that|\bdelve|tapestry|team player|detail-oriented|—/i;
function letterChecks(m, f, company) {
  const paras = (m.paragraphs || []).filter((x) => !x.hidden).map((x) => (typeof x === 'string' ? x : x.text) || '').filter((x) => x.trim()), all = paras.join(' ');
  const words = all.split(/\s+/).filter(Boolean).length;
  const sents = all.split(/(?<=[.!?])\s+/).filter((x) => x.trim());
  const last = paras.slice(-2).join(' '), iStart = sents.filter((x) => /^I\b(?!-)/.test(x)).length;
  const blanks = (all + ' ' + [m.date, ...(m.recipient || []), m.re, m.salutation].join(' ')).match(/\[[^\]]{2,}\]/g) || [];
  return [
    { ok: f ? f.pages === 1 : false, t: f ? (f.pages === 1 ? `One page at ${f.size} pt` : `${f.pages} pages: shorten a paragraph`) : 'Checking page length…', tip: 'No more than one page.' },
    { ok: true, t: 'Same header and font as your resume', tip: '' },
    { ok: !!(m.salutation || '').trim() && !/whom it may concern/i.test(m.salutation), t: (m.salutation || '').trim() ? `Addressed: “${m.salutation.trim()}”` : 'No salutation', tip: 'Address the hiring manager or recruiter by name when you can; never “To whom it may concern”.' },
    { ok: !!(m.re || '').trim(), t: (m.re || '').trim() ? 'Names the position (Re: line)' : 'No Re: line naming the position', tip: 'Reference the position you are applying for.' },
    { ok: !!company && new RegExp(company.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(all), t: `Mentions ${company}${new RegExp((company || '-').split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(all) ? '' : ': not yet'}`, tip: 'Say specifically why this organization and role, not just that it is “excellent”.' },
    { ok: /\d/.test(all), t: /\d/.test(all) ? 'Gives specific, quantified examples' : 'No numbers in the examples', tip: 'Give specific examples of past accomplishments.' },
    ...(() => {
      const per = paras.map((x, i) => letterStyle(x, i === 0)), flat = per.flat(), c = letterCtx(), has = (re) => flat.filter((x) => re.test(x));
      const lens = sents.map((x) => x.split(/\s+/).filter(Boolean).length), long = lens.filter((n) => n > 25).length, max = Math.max(0, ...lens);
      const opener = per.filter((x) => x.some((y) => /^First sentence/.test(y))).length, copied = has(/^Copied/), maxim = has(/^Maxim/), names = has(/^Call it/);
      const head = [...(m.recipient || []), m.re || '', m.salutation || ''].join(' '), urlBad = c.urlBad.filter((t) => new RegExp('\\b' + t + '\\b', 'i').test(all + ' ' + head));
      return [
        { ok: !opener, t: opener ? `${opener} paragraph${opener > 1 ? 's open' : ' opens'} without “I” or your project as the subject` : 'Every paragraph opens with “I” or your project', tip: 'Start each paragraph with what you did, not with “your team” or the role.' },
        { ok: max <= 30 && (!lens.length || long / lens.length <= 0.4), t: max > 30 ? `Longest sentence: ${max} words` : `${lens.length - long} of ${lens.length} sentences at 25 words or fewer`, tip: 'Short, direct sentences you could say in an interview: most under 25 words, none over 30.' },
        { ok: !copied.length, t: copied.length ? copied[0] : c.grams.size ? 'Nothing copied from the posting' : 'Posting text not saved: copy check skipped', tip: 'Describe the team’s work in your own words instead of repeating the job description.' },
        { ok: !(sents.length >= 6 && iStart / sents.length > 0.6), t: `${iStart} of ${sents.length} sentences start with “I”`, tip: 'Open some sentences with the project, the problem or the time.' },
        { ok: !maxim.length, t: maxim.length ? maxim[0] : 'No maxims: every sentence is specific', tip: 'Replace general statements with something you did or found.' },
        { ok: !names.length, t: names.length ? names[0] : 'Each project keeps one name', tip: 'Set a fixed name in Profile › Projects › Name in cover letters.' },
        { ok: !urlBad.length, t: urlBad.length ? `“${urlBad[0]}” comes from the URL, not the posting` : 'Company named as the posting writes it', tip: 'Use the company name from the job page (e.g. “Forward”), not the one in its web address.' },
      ];
    })(),
    { ok: /interview|discuss|conversation|speak with|talk with|meet/i.test(last), t: /interview|discuss|conversation|speak with|talk with|meet/i.test(last) ? 'Asks for a conversation or interview' : 'Closing doesn’t mention an interview', tip: 'Indicate your desire and availability for an interview.' },
    { ok: /\bthank/i.test(last), t: /\bthank/i.test(last) ? 'Thanks the reader' : 'Closing does not thank the reader', tip: 'One plain sentence is enough: “Thank you for your time and consideration.”' },
    { ok: !blanks.length, t: blanks.length ? `${plural(blanks.length, 'blank')} still to fill: ${blanks[0].slice(0, 40)}` : 'No blanks left to fill', tip: 'Replace every [bracket] before you send it.' },
    { ok: words >= 170 && words <= 350, t: `${words} words`, tip: '200–300 words is enough: a dense letter gets skimmed.' },
    { ok: !CLICHE.test(all + ' ' + (m.salutation || '')), t: CLICHE.test(all) ? `Stock or machine-sounding phrase: “${(CLICHE.exec(all) || [''])[0]}”` : 'No stock phrases', tip: 'Replace it with something specific to this team or a fact from your experience.' },
  ];
}

/* ---------- cover letter ---------- */
const LT = { key: null, model: null, notes: null, fit: null, fitT: null, saveT: null, rw: null, form: {} };
const today = () => new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
function letterHeader() { const b = P.data.basics; return { name: b.name, contact: contactLine(b) }; }
/* "Master of Computer Science, Example University, expected May 2028" from your Profile (placeholders when not set). */
function whoLine() {
  const p = P.data || {}, e = (p.education || [])[0] || {}, g = (p.preferences || {}).graduation;
  return [e.degree || 'your degree', e.org || 'your school', g ? 'expected ' + ymLong(g) : 'graduation date'].join(', ');
}
function blankLetter(J) {
  const cl = P.data.coverLetter || {};
  return { v: 1, kind: 'letter', font: (ST.model && ST.model.font) || 'serif', size: 11, header: letterHeader(), date: today(), recipient: ['Hiring Manager', J.company], re: `Re: ${J.role}`,
    salutation: `Dear ${J.company} Hiring Team,`, paragraphs: [
      `[Introduction: the position, who you are (${esc(whoLine())}), and the two or three qualifications that fit.]`,
      `[Body: one experience with its numbers, tied to a requirement in the posting.]`,
      `[Body: a second experience, and why ${J.company} and this team.]`,
      `[Closing: interest, availability${cl.availability ? ' (' + cl.availability + ')' : ''}, and a request for an interview. Thank them.]`].map((t) => ({ id: sid(), text: t, src: '' })),
    closing: cl.signoff || 'Sincerely,', signature: cl.signature || P.data.basics.name };
}
function letterExport(m) { return Object.assign({}, m, { paragraphs: (m.paragraphs || []).filter((x) => !x.hidden).map((x) => x.text) }); }
function letterText(m) { return [m.date, ...(m.recipient || []), m.re, m.salutation, ...(m.paragraphs || []).map((x) => x.text), m.closing, m.signature].filter(Boolean).join('\n\n'); }
function letterFit() {
  clearTimeout(LT.fitT);
  const seq = (LT.fitSeq = (LT.fitSeq || 0) + 1), key = LT.key;
  LT.fitT = setTimeout(async () => {
    if (!LT.model) return;
    let fit = null;
    try { fit = await api('POST', 'api/resume/fit', { resume: letterExport(LT.model) }); } catch (_) { fit = null; }
    if (LT.fitSeq !== seq || LT.key !== key) return;
    LT.fit = fit; letterLive();
  }, 350);
}
function letterSave() { queueSave('letter', JOB, LT.model); }
async function letterVersion(label, by, J, model, notes) {
  J = J || JOB; model = model || LT.model; notes = notes !== undefined ? notes : LT.notes;
  await flushJob(J, 'letter');
  const doc = await putDoc('letter', J, model, { label, by, notes: notes || {} });
  I.loadKit(); return doc;
}
function letterLive() {
  const pv = $('#ltPaper'); if (pv && LT.fit && LT.fit.render) { pv.innerHTML = svgPages(LT.fit); pv.classList.toggle('over', LT.fit.pages > 1); }
  const ck = $('#ltChecks'); if (ck && LT.model) ck.innerHTML = checksBox(letterChecks(LT.model, LT.fit, JOB.company), 'Cover letter checklist');
  const ft = $('#ltFit'); if (ft) ft.innerHTML = LT.fit ? (LT.fit.pages === 1 ? `<span class="pos">Fits one page</span> <span class="sub">at ${LT.fit.size} pt</span>` : `<span class="neg">${LT.fit.pages} pages</span> <span class="sub">shorten a paragraph</span>`) : '';
}
function letterForm(J) {
  const cl = P.data.coverLetter || {}, fm = LT.form;
  const ents = ['experience', 'projects', 'leadership'].flatMap((k) => P.data[k].filter((e) => !e.hidden).map((e) => entryName(k, e)));
  const e = est('cover', (JSON.stringify(P.data).length * 0.55 + (cl.samples || []).join('').length) / 3.6 + 3200, 900);
  return `<div class="lt-form">
    <label class="field"><span>Why ${esc(J.company || 'this company')}? <span class="hint">one honest sentence; Claude will not make one up</span></span><textarea id="ltWhy" class="auto" rows="2" placeholder="e.g. I use Pinterest for project ideas and want to work on its recommendation experiments">${esc(fm.why !== undefined ? fm.why : myWhy(J))}</textarea></label>
    ${more('lt-more', 'More options', 'recipient, dates, what to emphasize', `<div class="dgrid"><label class="field"><span>Address it to <span class="hint">a name and title if you know it</span></span><input type="text" id="ltTo" value="${esc(fm.to || '')}" placeholder="e.g. Ms. Jane Lee, University Recruiter"></label>
      <label class="field"><span>Availability</span><input type="text" id="ltAvail" value="${esc(fm.avail !== undefined ? fm.avail : cl.availability || '')}" placeholder="e.g. May 18 – Aug 14, 2027; can relocate"></label></div>
<details class="why lt-emph" ${(fm.emph || []).length ? 'open' : ''}><summary>Experiences to emphasize <span class="hint">optional · otherwise Claude picks the best fit${(fm.emph || []).length ? ` · ${fm.emph.length} chosen` : ''}</span></summary><div class="checks sm">${ents.map((n) => `<label><input type="checkbox" data-lt-emph value="${esc(n)}" ${(fm.emph || []).includes(n) ? 'checked' : ''}> ${esc(n.length > 48 ? n.slice(0, 46) + '…' : n)}</label>`).join('')}</div></details>
    <label class="field"><span>Other instructions <span class="hint">optional</span></span><input type="text" id="ltIns" value="${esc(fm.ins || '')}" placeholder="e.g. Keep it under 300 words; mention I can work on-site in Sunnyvale"></label>`)}
    <div class="row"><button class="btn primary" type="button" data-lt="write" ${ready('cover') && !LT.busy ? '' : 'disabled'}>${LT.busy ? `Writing… (about ${usesPro('cover') ? '1 min' : '20–40 s'})` : `${LT.model ? 'Rewrite the letter' : 'Write with Claude'}`}</button>
      <span class="sub">${costLabel('cover', e)} · uses your Profile${(cl.samples || []).length ? ` and the style of ${plural(cl.samples.length, 'past letter')}` : ''}${ST.model ? ' and this job’s resume' : ''}</span>
      <span class="grow"></span>${LT.model ? '' : '<button class="btn ghost" type="button" data-lt="blank">Start from a template · free</button>'}</div>
    ${LT.busy ? busyCard('letter:' + J.key, ['Reading the posting', 'Picking the experiences that answer it', 'Writing in the style of your letters', 'Checking facts and stock phrases'], usesPro('cover') ? 60 : 30, 5) : ''}
    ${(cl.samples || []).length ? '' : '<p class="sub">Tip: add one or two of your past letters in <a href="#profile/cover">Profile › Cover letters</a> so drafts sound like you.</p>'}</div>`;
}
function letterEditor(m) {
  const t = (path, val, cls = '', ph = '') => `<textarea class="auto one ${cls}" rows="1" data-lt-p="${path}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">${esc(val)}</textarea>`;
  return `<div class="rs-ed">
    <div class="rs-hd">${t('date', m.date, '', 'Date')}<textarea class="auto" rows="2" data-lt-p="recipient" data-lt-t="lines" aria-label="Recipient lines" placeholder="Recipient lines">${esc((m.recipient || []).join('\n'))}</textarea>${t('re', m.re, 'b', 'Re: position')}${t('salutation', m.salutation, '', 'Dear …,')}</div>
    <ul class="rbs lt-ps">${m.paragraphs.map((p, i) => { const srcs = (p.src || '').split(',').map((x) => x.trim()).filter(Boolean), ok = srcs.every((x) => pointText(x) !== null), open = LT.rw && LT.rw.id === p.id, iss = paraIssues(p).concat(letterStyle(p, !i));
      return `<li class="rb${p.hidden ? ' off' : ''}"><textarea class="auto" rows="3" data-lt-p="paragraphs.${i}.text" aria-label="Paragraph ${i + 1}">${esc(p.text)}</textarea>
        <div class="rb-acts"><span class="src ${!ok ? 'no' : iss.length ? 'mut' : 'ok'}" title="${srcs.length ? esc(srcs.map((x) => x + ': ' + (pointText(x) || 'not in your Profile')).join('\n')) : 'No profile facts cited'}">${srcs.length ? (!ok ? '⚠ ' : iss.length ? '' : '✓ ') + (srcs.length > 1 ? 'From your Profile · ' + srcs.length : 'From your Profile') : 'Not from your Profile'}</span>${(() => { return iss.length ? `<span class="src no fc" title="${esc(iss.join('\n'))}">⚠ ${esc(iss[0])}${iss.length > 1 ? ` +${iss.length - 1}` : ''}</span>` : ''; })()}<span class="grow"></span>
          <button class="btn sm ghost${open ? ' on' : ''}" type="button" data-lt="rw:${p.id}">Rewrite</button>
          <button class="btn icon sm ghost" type="button" data-lt="mv:${i}:-1" aria-label="Move up" ${i ? '' : 'disabled'}>${IC.up}</button><button class="btn icon sm ghost" type="button" data-lt="mv:${i}:1" aria-label="Move down" ${i < m.paragraphs.length - 1 ? '' : 'disabled'}>${IC.down}</button>
          <button class="btn icon sm ghost danger" type="button" data-lt="del:${i}" aria-label="Delete paragraph">${IC.x}</button></div>
        ${open ? ltRwPanel(p) : ''}</li>`; }).join('')}</ul>
    <div class="row"><button class="btn sm ghost" type="button" data-lt="add">+ Paragraph</button></div>
    <div class="rs-hd">${t('closing', m.closing, '', 'Sincerely,')}${t('signature', m.signature, '', 'Your name')}
      <div class="row"><label class="field inline"><span>Font</span><select data-lt-p="font"><option value="serif" ${m.font !== 'sans' ? 'selected' : ''}>Times New Roman</option><option value="sans" ${m.font === 'sans' ? 'selected' : ''}>Arial</option></select></label><span class="sub">Header and font match your resume.</span></div></div></div>`;
}
function ltRwPanel(p) {
  const r = LT.rw, e = est('rewrite', 900, 600);
  const presets = [['concise', 'More concise'], ['specific', 'More specific'], ['warmer', 'Warmer'], ['company', 'Tie it to the company']];
  return `<div class="rw"><div class="row">${presets.map(([k, l]) => `<button class="btn sm${r.mode === k ? ' primary' : ''}" type="button" data-lt="rwm:${k}">${l}</button>`).join('')}</div>
    <input type="text" id="ltRwCustom" placeholder="Or your own instruction" value="${esc(r.custom || '')}">
    <div class="row"><button class="btn sm primary" type="button" data-lt="rwgo:${p.id}" ${ready('rewrite') && !r.busy ? '' : 'disabled'}>${r.busy ? 'Writing…' : 'Get 2 options'}</button><span class="sub">${costLabel('rewrite', e)}</span><button class="btn sm ghost" type="button" data-lt="rw:${p.id}">Close</button></div>
    ${r.options ? `<ol class="rw-opts">${r.options.map((o, i) => `<li><span>${esc(o.text)}</span><button class="btn sm" type="button" data-lt="rwuse:${p.id}:${i}">Use</button></li>`).join('')}</ol>` : ''}</div>`;
}
function letterPanel(J, st) {
  const a = st.job && st.job.analysis, doc = st.letter;
  const id = esc(encodeURIComponent(J.id));
  if (!a && !ready('analyze')) return `<section class="panel rs-start"><h2>Cover letter <small>optional</small></h2><p class="sub">Analyze the posting first so the letter can speak to its requirements.</p><div class="row"><a class="btn primary" href="#job/${id}">Go to step 1</a><a class="btn ghost" href="#job/${id}/apply">Skip to Apply</a></div></section>`;
  if (!LT.model) return `<section class="panel rs-start"><h2>Write the cover letter <small>optional</small></h2><p class="sub">Many internships do not ask for one. Skip it if this one does not.</p>
    ${ST.model ? '' : `<div class="notice"><span>Tip: build the resume first. The letter then reuses its strongest points, so both tell the same story. <a href="#job/${id}/resume">Go to the resume ›</a></span></div>`}${letterForm(J)}</section>${stepNav(J, 'resume', [['apply', false, 'Skip to Apply']])}`;
  const sent = LT.busy ? null : lockedSent(doc, LT.model, 'letter');
  if (sent) return `<section class="panel rs v3 sent">${sentHead(sent, 'letter')}
    <div class="sent-b"><div class="rs-ptool"><span id="ltFit"></span><span class="grow"></span><div class="dlpair" role="group" aria-label="Download"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-lt="docx">.docx</button><button type="button" data-lt="pdf">.pdf</button></div><button class="btn sm ghost" type="button" data-lt="copy">Copy text</button></div>
      <div class="rs-canvas"><div id="ltPaper" class="rs-paper">${LT.fit && LT.fit.render ? svgPages(LT.fit) : '<p class="empty" style="padding:16px">Laying out…</p>'}</div></div></div></section>${stepNav(J, 'resume', [['apply', false]])}`;
  const n = LT.notes;
  const lorigin = n && n.model ? `<span class="chip v-yes">Written with Claude</span><span class="sub">${esc(n.model)}${n.cost ? ' · ' + money(n.cost) : ''}</span>` : '<span class="chip tag">Draft</span>';
  return `<section class="panel rs"><div class="rs-top"><div class="rs-origin"><div class="row">${lorigin}<span id="ltState" class="savestate">${doc && doc.updatedAt ? 'Saved' : ''}</span></div>${lifecycle(doc, 'letter', J)}</div>
    <div class="row rs-bar">${doc && (doc.versions || []).length ? `<select id="ltVer" aria-label="Versions"><option value="">Versions (${doc.versions.length})…</option>${doc.versions.slice().reverse().map((v) => `<option value="${v.id}">${esc(new Date(v.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · ${esc(v.label)}</option>`).join('')}</select>` : ''}<button class="btn sm ghost" type="button" data-lt="version">Save version</button><button class="btn sm${LT.showForm ? ' on' : ''}" type="button" data-lt="form" aria-expanded="${!!LT.showForm}">${LT.showForm ? 'Close' : 'Rewrite with Claude…'}</button></div></div>
    ${openCheck(n, J)}
    ${LT.showForm ? `<div class="panel inset">${letterForm(J)}</div>` : ''}
    ${n && ((n.notes || []).length || (n.questions || []).length || (n.jdMatches || []).length) ? `<details class="why rs-notes"><summary>Notes from Claude${n.model ? ` · ${esc(n.model)}${n.cost ? ' · ' + money(n.cost) : ''}` : ''}${n.repaired ? ' · rules fixed in a second pass' : ''}</summary><ul class="jb-ul">${(n.notes || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${(n.jdMatches || []).length ? `<p class="sub"><b>Posting points → where the letter answers them</b></p><ul class="jb-ul">${n.jdMatches.map((j) => `<li><b>${esc(j.point)}</b>${j.section ? ` <span class="sub">(${esc(j.section)})</span>` : ''}: ${j.evidence ? `“${esc(j.evidence)}”` : '<span class="sub">skipped, no matching experience in your Profile</span>'}</li>`).join('')}</ul>` : ''}${(n.questions || []).length ? `<div class="notice"><span><b>Could make it stronger:</b> ${n.questions.map(esc).join(' · ')}</span></div>` : ''}</details>` : ''}
    <div class="rs-grid"><div class="rs-left">${letterEditor(LT.model)}</div>
      <div class="rs-right"><div class="rs-sticky"><div class="row rs-exp"><span id="ltFit"></span><span class="grow"></span><div class="dlpair" role="group" aria-label="Download"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-lt="docx">.docx</button><button type="button" data-lt="pdf">.pdf</button></div><button class="btn sm ghost" type="button" data-lt="copy">Copy text</button></div>
        <div class="rs-canvas"><div id="ltPaper" class="rs-paper">${LT.fit && LT.fit.render ? svgPages(LT.fit) : '<p class="empty" style="padding:16px">Laying out…</p>'}</div></div><div id="ltChecks">${checksBox(letterChecks(LT.model, LT.fit, J.company), 'Cover letter checklist')}</div></div></div></div></section>
    ${stepNav(J, 'resume', [['apply', true]])}`;
}
/* ---------- Expected salary (DESIGN.md §34) ----------
   Forms ask "Expected salary". The answer comes only from the posting's own pay, as written; when the posting states
   none, the answer stays "flexible". No estimate from other postings, no salary-site figures, no Claude call. */
function payBackground() {
  const p = P.data || {}, pr = p.preferences || {};
  return { degree: pr.degreePursuing || ((p.education || [])[0] || {}).level || '' };
}
/* For an application, a listing or an open job: { posting range, advice }. */
function payFor(x) {
  if (!x) return null;
  const key = x.key || I.listingKey({ url: x.url, company: x.company, role: x.role }), st = JOBS.get(key), k = I.kitOf(x) || {};
  const an = st && st.job && st.job.analysis;
  const posting = (an ? C.payRangeOf(an) : k.pay ? C.payRangeOf({ pay: k.payFull || k.pay, payRange: k.payRange }) : null) || (x.app && x.app.pay ? C.parsePay(x.app.pay) : null);
  const adv = C.payAdvice({ posting, background: payBackground() });
  const asWritten = (x.app && x.app.pay) || (an && an.pay) || k.payFull || k.pay || '';
  return { key, posting, adv, analyzed: !!an || !!k.analyzed, asWritten, analyzedAt: !(x.app && x.app.pay) && st && st.job ? st.job.analyzedAt : '', fromApp: !!(x.app && x.app.pay) };
}
window.IATPay = { adviceFor: (a) => (payFor(a) || {}).adv };
const perHr = (v) => '$' + (v >= 100 ? Math.round(v) : Math.round(v * 2) / 2).toLocaleString('en-US', { maximumFractionDigits: 1 });
const perMo = (h) => '$' + (Math.round(h * C.HOURS_YEAR / 12 / 50) * 50).toLocaleString('en-US');
/* The posting's pay converted to an hourly figure, for Job facts ("≈ $37.50–$54.81 an hour"). */
function payHourlyNote(a) {
  const L = C.payLabel(C.payRangeOf(a)); if (!L || L.unit === 'hour') return '';
  return ` <span class="sub">≈ ${esc(L.short.replace('/hr', ''))} an hour${L.jobCode ? ' · likely the full-time job code' : ''}</span>`;
}
/* Where this job's hourly range sits among the pay of your other applications (same currency; yearly job-code ranges
   above $100 an hour left out). A bar for this job, a dot per application, a dashed line at their middle. Drawn only
   with 3 or more to compare; the sentence under it says the same in words. */
function payCompare(J, A) {
  if (!(A.lo > 0)) return '';
  const self = J.app ? J.app.id : '';
  const others = I.S.apps.filter((a) => a.id !== self).map((a) => C.payLabel(payOf(a))).filter((L) => L && L.currency === (A.currency || 'USD') && !L.jobCode).map((L) => L.mid).sort((x, y) => x - y);
  if (others.length < 3) return '';
  const mid = others.length % 2 ? others[(others.length - 1) / 2] : (others[others.length / 2 - 1] + others[others.length / 2]) / 2;
  const me = (A.lo + A.hi) / 2, below = others.filter((v) => v < me).length;
  const floor = (A.currency || 'USD') === 'USD' ? +I.S.settings.minHourly || 0 : 0;
  const lo0 = Math.min(A.lo, others[0], floor || Infinity), hi0 = Math.max(A.hi, others[others.length - 1], floor);
  const step = [5, 10, 20, 25, 50].find((st) => (hi0 - lo0) / st <= 6) || 50, from = Math.floor(lo0 / step) * step, to = Math.ceil(hi0 / step) * step || from + step;
  const x = (v) => ((v - from) / (to - from) * 100).toFixed(2) + '%';
  const ticks = []; for (let v = from; v <= to + 0.01; v += step) ticks.push(v);
  const sym = A.currency === 'CAD' ? 'CA$' : '$';
  const svg = `<div class="pay-cmp" role="img" aria-label="${esc(`This job ${A.askText}. Your ${others.length} other applications with pay: middle ${sym}${perHrPlain(mid)} an hour; this job pays more than ${below} of them.`)}">
    <div class="pc-track">${ticks.map((v) => `<i class="pc-grid" style="left:${x(v)}"></i>`).join('')}
      ${others.map((v) => `<i class="pc-dot" style="left:${x(v)}"></i>`).join('')}
      <i class="pc-mid" style="left:${x(mid)}"></i>${floor ? `<i class="pc-floor" style="left:${x(floor)}"></i>` : ''}
      <i class="pc-me" style="left:${x(A.lo)};width:${A.single ? '0' : ((A.hi - A.lo) / (to - from) * 100).toFixed(2) + '%'}"></i></div>
    <div class="pc-axis" aria-hidden="true">${ticks.map((v) => `<span style="left:${x(v)}">${sym}${v}</span>`).join('')}</div></div>`;
  return `<figure class="pay-cmpw">${svg}
    <figcaption class="legend"><span><i class="lg-me"></i>This job</span><span><i class="lg-dot"></i>Your other ${plural(others.length, 'application')} with pay</span><span><i class="lg-mid"></i>Their middle, ${sym}${perHrPlain(mid)}/hr</span>${floor ? `<span><i class="lg-floor"></i>Your lowest, $${perHrPlain(floor)}/hr</span>` : ''}</figcaption>
    <p class="sub">${floor && A.hi < floor ? '<b>Below the lowest you’d take.</b> ' : ''}Pays more than ${below} of ${others.length}${below === others.length ? ' (the highest so far)' : below === 0 ? ' (the lowest so far)' : ''}. Every figure is per hour, converted from how each posting states its pay.</p></figure>`;
}
const perHrPlain = (v) => { const c = v >= 100 ? Math.round(v) : Math.round(v * 100) / 100; return Number.isInteger(c) ? String(c) : c.toFixed(2); };
function payPanel(J) {
  const g = payFor(J); if (!g) return '';
  const A = g.adv, id = esc(encodeURIComponent(J.id));
  const qaRow = ({ k, v }) => ansRow(k, v);
  const srcLine = g.asWritten ? `<p class="pay-line pay-asis"><span>As written: “${esc(g.asWritten)}” <span class="sub">${g.analyzedAt ? 'read ' + esc(I.fmt(String(g.analyzedAt).slice(0, 10))) : ''}${g.fromApp ? 'typed in the application' : ''}</span></span></p>` : '';
  const head = `<div class="pay-h"><h2 id="payH">Expected salary <small>for the form’s pay question</small></h2></div>`;
  /* No pay in the posting: one row to copy, not a card of its own. */
  if (A.basis === 'none') return `<section class="panel pay-panel pay-none" aria-labelledby="payH"><div class="pay-h"><h2 id="payH">Expected salary <small>the posting states no pay${g.analyzed ? '' : ` · <a class="linkbtn" href="#job/${id}">Analyze it ›</a>`}</small></h2></div>
    <div class="ans-l">${A.answers.map(qaRow).join('')}</div></section>`;
  const mine = J.app && J.app.expectedPay;
  return `<section class="panel pay-panel" aria-labelledby="payH">${head}
    <div class="pay-head">
      <div class="pay-fig"><span class="pay-ask">${esc(A.askText.replace(/\/.*/, ''))}</span><span class="pay-u">per ${A.unit}</span></div>
      <div class="pay-src"><b>${esc(A.label)}</b><span class="sub">${A.single ? `≈ ${perMo(A.hi)} a month` : `≈ ${perMo(A.lo)}–${perMo(A.hi)} a month`}${A.postedUnit && A.postedUnit !== 'hour' ? ' · converted from the posting’s pay' : ''}</span></div>
    </div>
    ${payCompare(J, A)}
    <div class="pay-lines">${srcLine}</div>
    <div class="ans-l">${A.answers.map(qaRow).join('')}</div>
    ${A.notes.length ? `<ul class="pay-why">${A.notes.map((w) => `<li class="note">${esc(w)}</li>`).join('')}</ul>` : ''}
    ${J.app ? `<div class="pay-rec">${mine ? `<span class="sub">You gave <b>${esc(mine)}</b></span><span class="grow"></span>${mine === A.askText ? '' : `<button class="btn sm" type="button" data-pay-use="${esc(A.askText)}">Record ${esc(A.askText)} instead</button>`}`
      : `<span class="sub">Record what you write in the form.</span><span class="grow"></span><button class="btn sm" type="button" data-pay-use="${esc(A.askText)}">Record ${esc(A.askText)}</button>`}</div>` : ''}
  </section>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-pay-use]'); if (!b || !JOB || !JOB.app) return;
  I.checkpoint(); JOB.app.expectedPay = b.dataset.payUse; I.save(); I.render(); I.toast(`Recorded ${b.dataset.payUse} as your expected pay`, true);
});

/* ---------- Written answers (DESIGN.md §33): questions a form asks you to answer in your own words ----------
   Its own card in the Apply step's left column: writing is a different task from copying profile facts. Each question is
   one block: the question is its title (edit it to match the form), your own reason is one optional line behind a link,
   and once an answer exists the settings fold away and the answer, its length and Copy are what is left. Answers are
   kept with the application (app.answers); without an application they live for this visit only. */
/* Progress while Claude works (DESIGN.md §36): a placeholder shaped like the result, the stage it is probably at
   (by elapsed time against the usual duration; the call itself reports nothing until it ends), and the time so far.
   Stages are honest labels for what the request does, in order; the last one holds until the answer arrives. */
const BUSY = { t0: {}, timer: null };
function busyCard(id, stages, typical, lines) {
  if (!BUSY.t0[id]) BUSY.t0[id] = Date.now();
  if (!BUSY.timer) BUSY.timer = setInterval(() => {
    const live = document.querySelectorAll('[data-busy-id]');
    if (!live.length) { clearInterval(BUSY.timer); BUSY.timer = null; BUSY.t0 = {}; return; }
    live.forEach((el) => {
      const k = el.dataset.busyId, sec = Math.round((Date.now() - (BUSY.t0[k] || Date.now())) / 1000), st = JSON.parse(el.dataset.stages), ty = +el.dataset.typical;
      const i = Math.min(st.length - 1, Math.floor(sec / Math.max(1, ty / st.length)));
      const s1 = el.querySelector('.bz-stage'), s2 = el.querySelector('.bz-time');
      if (s1 && s1.textContent !== st[i]) s1.textContent = st[i];
      if (s2) s2.textContent = `${sec} s${sec > ty * 1.5 ? ' · taking longer than usual' : ''}`;
    });
  }, 1000);
  return `<div class="busy-card" data-busy-id="${esc(id)}" data-stages="${esc(JSON.stringify(stages))}" data-typical="${typical}" role="status" aria-live="polite">
    <div class="bz-head"><span class="bz-dot" aria-hidden="true"></span><b class="bz-stage">${esc(stages[0])}</b><span class="sub bz-time">0 s</span></div>
    <div class="bz-lines" aria-hidden="true">${Array.from({ length: lines || 4 }, (_, i) => `<span style="width:${[92, 78, 86, 64, 72, 58][i % 6]}%"></span>`).join('')}</div>
    <p class="sub">Usually about ${typical >= 60 ? Math.round(typical / 60) + ' min' : typical + ' s'}. You can keep working; this finishes in the background.</p></div>`;
}
const busyDone = (prefix) => { for (const k of Object.keys(BUSY.t0)) if (k.startsWith(prefix)) delete BUSY.t0[k]; };
const WA = { busy: '', open: {}, why: {}, local: {}, mine: {} };
/* Your own reason for this company is one value per job, shared by the cover letter's "Why this company" and the
   Why <company> answer: you write it once, both use it. */
const myWhy = (J) => String((J.app ? J.app.myWhy : WA.mine[J.key]) || '');
function setMyWhy(J, v) { if (J.app) J.app.myWhy = v; else WA.mine[J.key] = v; }
const waList = (J) => {
  const own = J.app ? J.app : (WA.local[J.key] = WA.local[J.key] || {});
  if (!Array.isArray(own.answers)) {
    const old = own.why; own.answers = [Object.assign({ id: 'why', q: `Why ${J.company || 'this company'}?`, reason: '', len: 150, text: '' }, old ? { q: old.q, reason: old.reason, len: old.len, text: old.text, point: old.point, hasReason: old.hasReason, issues: old.issues, at: old.at } : {})];
    if (old) delete own.why;
  }
  return own.answers;
};
const waWords = (t) => (t || '').trim().split(/\s+/).filter(Boolean).length;
function waBlock(J, x, i) {
  const busy = WA.busy === x.id, has = !!(x.text || '').trim(), settings = !has || WA.open[x.id];
  const can = ready('cover') && !WA.busy, tip = !ready('cover') ? notReadyTip('cover') : '';
  if (x.id === 'why' && myWhy(J)) x.reason = myWhy(J);
  const showWhy = WA.why[x.id] || !!(x.reason || '').trim(), n = waWords(x.text);
  const issues = (x.issues || []).filter((t) => !/^\d+ words:/.test(t));
  return `<div class="wa-q" data-wa="${esc(x.id)}">
    <div class="wa-h"><label class="sr" for="waQ-${esc(x.id)}">Question ${i + 1}</label><input class="wa-title" id="waQ-${esc(x.id)}" data-wa-q="${esc(x.id)}" type="text" value="${esc(x.q)}" maxlength="300" title="Edit to match the question on the form">
      ${i ? `<button class="btn sm ghost" type="button" data-wa-act="rm" data-id="${esc(x.id)}" aria-label="Remove this question">Remove</button>` : ''}</div>
    ${settings ? `<div class="wa-set">
      ${showWhy ? `<label class="field"><span>Your own reason <span class="hint">optional · it becomes the core of the answer${x.id === 'why' ? ' · shared with your cover letter' : ''}</span></span><input data-wa-r="${esc(x.id)}" type="text" value="${esc(x.reason || '')}" maxlength="600" placeholder="What draws you here, in your own words"></label>`
        : `<button class="linkbtn wa-add-r" type="button" data-wa-act="why" data-id="${esc(x.id)}">+ Add your own reason</button>`}
      <div class="wa-act"><div class="stagef sm" role="group" aria-label="Length">${[100, 150, 250].map((v) => `<button type="button" data-wa-len="${esc(x.id)}:${v}" aria-pressed="${(x.len || 150) === v}">${v}</button>`).join('')}<span class="wa-unit" aria-hidden="true">words</span></div>
        <button class="btn" type="button" data-wa-act="write" data-id="${esc(x.id)}" ${can ? '' : 'disabled'}>${busy ? 'Writing…' : has ? 'Write again' : 'Write with Claude'}</button>${has ? `<button class="btn ghost" type="button" data-wa-act="close" data-id="${esc(x.id)}">Cancel</button>` : ''}</div>
      <p class="sub wa-cost">${tip ? esc(tip) : costLabel('cover', est('cover', 9000, 700))}</p></div>` : ''}
    ${busy ? busyCard('wa:' + x.id, ['Reading the posting and your resume', 'Writing the answer', 'Checking facts and length'], usesPro('cover') ? 40 : 20, 3) : ''}
    ${has && !busy ? `<div class="wa-out"><label class="sr" for="waT-${esc(x.id)}">Answer to ${esc(x.q)}</label><textarea id="waT-${esc(x.id)}" data-wa-t="${esc(x.id)}" rows="${Math.max(4, Math.ceil(n / 13))}">${esc(x.text)}</textarea>
      <div class="wa-foot"><span class="sub" data-wa-n="${esc(x.id)}">${n} words${x.len ? ` · target ${x.len}` : ''}</span><span class="grow"></span>
        ${settings ? '' : `<button class="btn sm ghost" type="button" data-wa-act="again" data-id="${esc(x.id)}">Write again</button>`}<button class="btn sm" type="button" data-wa-act="copy" data-id="${esc(x.id)}">Copy</button></div>
      ${x.point ? `<p class="sub">Built on ${esc(x.point)}${x.hasReason ? ' and your own reason' : ''}.</p>` : ''}
      ${has && !x.hasReason ? '<p class="sub wa-hint">An answer built on a reason only you have reads far stronger. Add one line and write again.</p>' : ''}
      ${issues.length ? `<ul class="wa-iss">${issues.slice(0, 4).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div>` : ''}
  </div>`;
}
function waPanel(J) {
  const L = waList(J);
  return `<section class="panel wa-panel"><div class="wa-ph"><h2>Written answers <small>for questions the form asks in your own words</small></h2><button class="linkbtn" type="button" data-wa-act="add">+ Add question</button></div>
    ${L.map((x, i) => waBlock(J, x, i)).join('')}</section>`;
}
const WA_NEXT = ['Why this role?', 'Tell us about a project you are proud of.', 'What do you hope to learn in this internship?'];
function waSave(J) { if (J.app) I.save(); }
async function waWrite(J, x) {
  WA.busy = x.id; I.render();
  try {
    const r = await api('POST', 'api/ai/why', Object.assign(meta(J), { track: J.track, question: x.q, reason: x.reason || '', words: x.len || 150, resumeText: ST.model && ST.key === J.key ? resumeText(ST.model) : '' }));
    AI.status = r.status; const res = r.result;
    if (res.posting && (res.posting.analyzed || res.posting.changed)) I.loadKit();
    if (J.app) I.checkpoint();
    Object.assign(x, { text: res.answer || '', point: res.companyPoint || '', hasReason: !!res.hasReason, issues: res.issues || [], at: new Date().toISOString() });
    WA.open[x.id] = false; waSave(J);
    I.toast(`Answer written · ${res.words} words · ${r.usage.provider === 'pro' ? 'Claude Pro' : money(r.usage.cost || 0)}`);
  } catch (e) { I.toast(e.message); } finally { WA.busy = ''; busyDone('wa:'); I.render(); }
}
async function waAction(J, act, id) {
  const L = waList(J), x = L.find((y) => y.id === id);
  if (act === 'add') { const used = new Set(L.map((y) => y.q)); const q = WA_NEXT.find((t) => !used.has(t)) || 'New question'; const nx = { id: Math.random().toString(36).slice(2, 9), q, reason: '', len: 150, text: '' }; L.push(nx); waSave(J); I.render(); const el = document.getElementById('waQ-' + nx.id); if (el) { el.focus(); el.select(); } return; }
  if (!x) return;
  if (act === 'write') return waWrite(J, x);
  if (act === 'why') { WA.why[id] = true; I.render(); const el = document.querySelector(`[data-wa-r="${id}"]`); if (el) el.focus(); return; }
  if (act === 'again') { WA.open[id] = true; return I.render(); }
  if (act === 'close') { WA.open[id] = false; return I.render(); }
  if (act === 'rm') { if (J.app) I.checkpoint(); L.splice(L.indexOf(x), 1); waSave(J); I.render(); return I.toast('Question removed', true); }
  if (act === 'copy') { const v = (x.text || '').trim(); if (!v) return; try { await I.copyText(v); I.toast('Answer copied'); } catch (_) { I.toast('Copy failed: select the text and copy it'); } }
}
async function writeLetter() {
  const J = JOB, fm = LT.form;
  fm.to = ($('#ltTo') || {}).value || ''; fm.avail = ($('#ltAvail') || {}).value || ''; fm.why = ($('#ltWhy') || {}).value ?? myWhy(J); fm.ins = ($('#ltIns') || {}).value || '';
  fm.emph = $$('[data-lt-emph]').filter((x) => x.checked).map((x) => x.value);
  LT.busy = true; I.render();
  try {
    if (LT.model) await letterVersion('Before rewriting', 'you', J, LT.model);
    const r = await api('POST', 'api/ai/cover', Object.assign(meta(J), { track: J.track, recipient: fm.to, why: fm.why, emphasis: fm.emph.join('; '), availability: fm.avail, instructions: fm.ins, resumeText: ST.model && ST.key === J.key ? resumeText(ST.model) : '' }));
    AI.status = r.status; const x = r.result;
    { const st2 = JOBS.get(J.key); if (r.job && st2) { st2.job = r.job; if (J.app && r.job.analysis) syncApp(J.app, r.job.analysis); } }
    if (x.posting && (x.posting.analyzed || x.posting.changed)) I.loadKit();
    const letter = Object.assign(blankLetter(J), { font: (ST.model && ST.model.font) || 'serif', recipient: x.recipientLines, re: x.reLine, salutation: x.salutation, closing: x.closing || 'Sincerely,',
      paragraphs: (x.paragraphs || []).map((p) => ({ id: sid(), text: p.text, src: p.source, unverified: p.unverified, issues: p.issues || [], generic: !!p.generic })) });
    const model = (AI.status.modelLabels[r.usage.model] || r.usage.model) + (r.usage.provider === 'pro' ? ' via Claude Pro' : '');
    const notes = { notes: x.notes, questions: x.questions, keywordsUsed: x.keywordsUsed, model, cost: r.usage.cost, companyName: x.companyName || '', jdMatches: x.jdMatches || [], styleIssues: x.styleIssues || [], repaired: !!r.usage.repaired, posting: x.posting && x.posting.note ? { at: String(x.posting.textAt || '').slice(0, 10) } : null };
    await letterVersion(`Claude · ${model}`, 'ai', J, letter, notes);
    if ((JOB && JOB.key === J.key)) { LT.model = letter; LT.notes = notes; LT.showForm = false; letterFit(); }
    I.toast(`${(JOB && JOB.key === J.key) ? 'Cover letter written' : `Cover letter for ${J.company} written`}${postingNote(x.posting)}`);
  } catch (e) { I.toast(e.message); } finally { LT.busy = false; busyDone('letter:'); I.render(); }
}
async function letterAction(k, el) {
  const [a, ...r] = k.split(':'), m = LT.model, J = JOB;
  const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  if (a === 'write') return writeLetter();
  if (a === 'form') { LT.showForm = !LT.showForm; return I.render(); }
  if (a === 'blank') { LT.model = blankLetter(J); LT.notes = null; await letterVersion('Template', 'base'); letterFit(); I.render(); return; }
  if (a === 'version') { await letterVersion('Saved by you', 'you'); I.render(); return I.toast('Version saved'); }
  if (a === 'review') return markReviewed('letter');
  if (a === 'copy') return I.copyText(letterText(m)).then(() => I.toast('Letter text copied'), () => I.toast('Copy failed'));
  if (a === 'docx' || a === 'pdf') return exportDoc(letterExport(m), a, (P.data.coverLetterFileName || (P.data.resumeFileName || 'Resume_[Company]').replace(/Resume/, 'Cover_Letter')), null, 'letter');
  if (a === 'rw') { LT.rw = LT.rw && LT.rw.id === r[0] ? null : { id: r[0], mode: 'specific', options: null }; return rerenderKeepFocus(); }
  if (a === 'rwm') { LT.rw.mode = r[0]; LT.rw.custom = ($('#ltRwCustom') || {}).value || ''; return rerenderKeepFocus(); }
  if (a === 'rwgo') {
    const p = m.paragraphs.find((x) => x.id === r[0]); if (!p) return;
    const ins = { concise: 'Make it more concise (about 20% shorter) without losing facts', specific: 'Make it more specific using the source facts', warmer: 'Make the tone warmer and more personal without adding new claims', company: `Connect it more clearly to ${J.company} and this role, using only the job information` }[LT.rw.mode] || '';
    LT.rw.custom = ($('#ltRwCustom') || {}).value || ''; LT.rw.busy = true; rerenderKeepFocus();
    const st = JOBS.get(J.key), an = st.job && st.job.analysis;
    const rw = LT.rw;
    try { const res = await api('POST', 'api/ai/rewrite', Object.assign(meta(J), { kind: 'paragraph', bullet: p.text, sources: (p.src || '').split(',').map((x) => pointText(x.trim())).filter(Boolean), keywords: an ? an.keywords.map((x) => x.term) : [], instruction: [ins, rw.custom].filter(Boolean).join('. ') })); AI.status = res.status; if (LT.rw === rw && (JOB && JOB.key === J.key)) rw.options = res.result.options || []; }
    catch (e) { I.toast(e.message); } finally { rw.busy = false; if (LT.rw === rw) rerenderKeepFocus(); }
    return;
  }
  if (a === 'rwuse') { const p = m.paragraphs.find((x) => x.id === r[0]); p.text = LT.rw.options[+r[1]].text; LT.rw = null; }
  else if (a === 'mv') mv(m.paragraphs, +r[0], +r[1]);
  else if (a === 'del') { if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = '?'; el.title = 'Click again to delete'; return; } m.paragraphs.splice(+r[0], 1); }
  else if (a === 'add') m.paragraphs.push({ id: sid(), text: '', src: '' });
  else return;
  letterSave(); letterFit(); rerenderKeepFocus();
}
