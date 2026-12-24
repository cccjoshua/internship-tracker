/* Internship Tracker studio · Job page panels: facts, fit, eligibility and the resume score.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
/* ---------- job page ---------- */
const STATUS_TXT = { auth_required: ['U.S. work authorization · CPT/OPT counts', 'v-yes'], sponsors: ['Sponsors visas', 'v-yes'], cpt_opt_ok: ['CPT / OPT welcome', 'v-yes'], not_stated: ['Not stated', 'v-unknown'], no_sponsorship: ['No future sponsorship', 'v-no'], citizens_only: ['U.S. citizens only', 'v-no'], clearance_required: ['Clearance required', 'v-no'] };
const fIc = (p) => `<svg class="fc-i" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const FACT_IC = {
  pin: fIc('<path d="M8 14s4.5-4 4.5-7.4A4.5 4.5 0 0 0 3.5 6.600C3.500 10 8 14 8 14z"/><circle cx="8" cy="6.500" r="1.600"/>'),
  cal: fIc('<rect x="2.500" y="3.500" width="11" height="10" rx="2"/><path d="M2.500 6.500h11M5.500 2v2.500M10.500 2v2.500"/>'),
  cap: fIc('<path d="M1.500 6.200L8 3l6.500 3.200L8 9.400z"/><path d="M4.200 7.700v3.100c1 1 2.300 1.500 3.800 1.500s2.800-.5 3.800-1.500V7.700"/>'),
  grad: fIc('<path d="M4 14V2.500M4 3h7.500L10 5.700l1.500 2.800H4"/>'),
  pay: fIc('<rect x="1.500" y="4" width="13" height="8" rx="1.500"/><circle cx="8" cy="8" r="1.800"/>'),
  clock: fIc('<circle cx="8" cy="8" r="5.800"/><path d="M8 4.700V8l2.200 1.500"/>'),
  work: fIc('<rect x="2" y="5" width="12" height="8" rx="1.500"/><path d="M6 5V3.500h4V5"/>'),
  visa: fIc('<rect x="3" y="1.800" width="10" height="12.400" rx="1.500"/><circle cx="8" cy="6.500" r="2.200"/><path d="M5.800 11.300h4.400"/>'),
};
const quote = (q) => q ? `<q class="ev-q">${esc(q)}</q>` : '';
function factsPanel(J, a, job) {
  if (!a) {
    const l = J.l;
    const known = l ? [['Degree (Simplify)', [...new Set((l.degrees || [l.degree]).filter(Boolean))].join(', ') || '—'], ['Employer sponsorship history', I.sponsorRecords(l).join(' · ') || 'None found'],
      ['Sponsorship wording', l.sponsor === 'no' ? 'Says no sponsorship' : l.sponsor === 'yes' ? 'CPT/OPT friendly' : 'Not found'], ['Skills found', (l.skillsFound || []).join(', ') || '—'], ['Deadline', l.deadline ? I.fmt(l.deadline) : 'Not stated']] : [];
    return `<section class="panel jb-facts"><h2>About the job <small>${known.length ? 'from the free refresh' : ''}</small></h2>
      ${known.length ? `<dl class="facts">${known.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
        : job && job.textSource === 'extension' ? `<p class="empty">Added with the Chrome extension${J.app && J.app.source ? ' from ' + esc(J.app.source) : ''}. The job description is saved (${Number((job.text || '').length).toLocaleString('en-US')} characters), so analysis reads it without opening the page.</p>`
          : J.app && typeof J.app.score === 'number' ? `<p class="empty">Saved from New listings. The listing's free facts were kept in its notes${job && job.text ? `, and the posting text is saved (${Number(job.text.length).toLocaleString('en-US')} characters)` : ''}.</p>`
          : '<p class="empty">Added by hand. Analyze the posting to see who it is for, dates, sponsorship, keywords and your match.</p>'}
      ${known.length || (job && job.textSource) || (J.app && typeof J.app.score === 'number') ? '<p class="empty">Analyze the posting to see who it is for, dates, sponsorship evidence, keywords and responsibilities.</p>' : ''}${I.employerChecks(J.company, J.l0 ? I.withLegal(J.l0) : J.app)}</section>`;
  }
  const au = a.audience || {}, tm = a.timing || {}, lc = a.location || {}, sp = a.sponsorship || {}, [stx, scls] = STATUS_TXT[C.authStatus(sp)] || STATUS_TXT.not_stated, flagsShown = C.redFlagsFor(a);
  const Sk = C.skillSet(P.data, I.S.settings), q = (ev) => ev ? `<q class="ev-q">${esc(ev)}</q>` : '', qOn = !!I.UI.jbQuotes;
  /* Facts at a glance: a sign, what it is, the answer. What the posting leaves out is one line, not a row each. */
  const fact = (ic, k, v, ev, sub) => v ? `<div class="fc">${FACT_IC[ic]}<dt>${k}</dt><dd>${v}${sub ? `<span class="sub">${sub}</span>` : ''}${q(ev)}</dd></div>` : '';
  const levels = au.degreeLevels || [], names = levels.map((d) => /^(Bachelor|Master)$/.test(d) ? d + '’s' : d), open = names.length ? names.slice(0, -1).join(', ') + (names.length > 1 ? ' or ' : '') + names[names.length - 1] : '';
  const grad = (au.gradText || [au.gradFrom, au.gradTo].filter(Boolean).join(' – ')).replace(/^\s*(?:expected to )?graduat(?:ing|e|ion)(?: dates?)?:?\s+/i, '').replace(/^./, (x) => x.toUpperCase());
  const day = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x || '') ? I.fmt(x) : /^\d{4}-\d{2}$/.test(x || '') ? I.parse(x + '-01').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : x || '';
  const span = [tm.start, tm.end].filter(Boolean).map(day).join(' – '), dl = C.deadlineOf(a), yrs = C.yearsMin(au);
  const mode = lc.workMode && lc.workMode !== 'unknown' ? lc.workMode[0].toUpperCase() + lc.workMode.slice(1) : '';
  const st = C.authStatus(sp), rec = J.l0 ? I.sponsorRecords(J.l0) : [], emp = I.empTagsHtml(J.company);
  const facts = [
    fact('pin', 'Where', esc((lc.places || []).join('; ') || mode), '', esc([(lc.places || []).length ? mode : '', lc.relocation].filter(Boolean).join(' · '))),
    fact('cal', 'When', esc(tm.term || span), tm.evidence, esc([tm.term ? span : '', tm.duration].filter(Boolean).join(' · '))),
    fact('cap', 'Open to', esc(open || au.enrollment || ''), au.evidence, esc((au.majors || []).join(', '))),
    fact('grad', 'Graduating', esc(grad)),
    fact('pay', 'Pay', a.pay ? payYours(a) + payHourlyNote(a) : '', '', a.pay ? `<a class="linkbtn" href="#job/${esc(encodeURIComponent(J.id))}/apply">Salary guide ›</a>` : ''),
    fact('clock', 'Deadline', tm.deadline ? esc(day(tm.deadline)) : '', '', dl.doubt ? 'After the start date, so probably a typo. Check the posting.' : ''),
    fact('work', 'Experience', yrs ? esc(yrs + '+ years') : ''),
    st !== 'not_stated' || rec.length || emp ? fact('visa', 'Sponsorship', st === 'not_stated' ? 'Not stated' : `<span class="chip ${scls}">${stx}</span>`, sp.evidence, [emp, esc(rec.join(' · ')), st === 'auth_required' ? 'Asks only for U.S. work authorization, which an F-1 student on CPT/OPT has.' : esc(sp.note || '')].filter(Boolean).join(' ')) : '',
  ].filter(Boolean);
  const none = [!a.pay && 'pay', !tm.deadline && 'deadline', !grad && 'graduation date', st === 'not_stated' && !rec.length && !emp && 'sponsorship', !(tm.term || tm.start) && 'dates'].filter(Boolean);
  const hasQ = !!(tm.evidence || au.evidence || (st !== 'not_stated' && sp.evidence));
  const R = a.responsibilities || [], RN = R.length > 4 ? 3 : R.length, li = (L) => L.map((x) => `<li>${esc(x)}</li>`).join('');
  /* Keywords: yours, then the ones you do not have; inside each, the most important first. */
  const kw = (a.keywords || []).slice().sort((x, y) => (y.importance || 1) - (x.importance || 1)), have = kw.filter((k) => C.claimable(k.term, Sk)), lack = kw.filter((k) => !C.claimable(k.term, Sk));
  const chip = (cls) => (k) => `<span class="chip ${cls} imp${k.importance}" title="${k.importance === 3 ? 'Required or repeated' : k.importance === 2 ? 'Preferred' : 'Mentioned'} · ${k.kind}">${esc(k.term)}</span>`;
  const fold = (key, t, sub, body) => I.more('jb-' + key, t, sub, body);
  return `<section class="panel jb-facts${qOn ? ' show-q' : ''}"><div class="jf-h"><h2>About the job</h2>${hasQ ? `<button class="btn sm plain" type="button" data-jb="quotes" aria-pressed="${qOn}">${qOn ? 'Hide quotes' : 'Show quotes'}</button>` : ''}</div>
    <p class="jb-sum">${esc(a.summary)}</p>
    ${flagsShown.length ? `<div class="notice warn watch"><b>Watch out</b><ul>${li(flagsShown)}</ul></div>` : ''}
    <dl class="fgrid">${facts.join('')}</dl>
    ${none.length ? `<p class="fc-none">Not in the posting: ${none.join(', ')}</p>` : ''}
    ${R.length ? `<h3 class="sub-h">What you would do</h3><ul class="jb-ul">${li(R.slice(0, RN))}</ul>${R.length > RN ? `<details class="jb-more"><summary>${R.length - RN} more</summary><ul class="jb-ul">${li(R.slice(RN))}</ul></details>` : ''}` : ''}
    <div class="jf-folds">
      ${kw.length ? fold('kw', 'Keywords', `${have.length} of ${kw.length} in your Profile`, `${have.length ? `<div class="kw-g"><span class="sub">In your Profile</span><div class="kw-l">${have.map(chip('v-yes')).join('')}</div></div>` : ''}${lack.length ? `<div class="kw-g"><span class="sub">Not in your Profile</span><div class="kw-l">${lack.map(chip('miss')).join('')}</div></div>` : ''}`) : ''}
      ${(a.priorities || []).length || a.about ? fold('values', 'What they value', '', `${a.about ? `<p class="sub">${esc(a.about)}</p>` : ''}${(a.priorities || []).length ? `<ul class="jb-ul">${li(a.priorities)}</ul>` : ''}`) : ''}
      ${I.employerChecks(J.company, J.l0 ? I.withLegal(J.l0) : J.app)}
      ${fold('read', 'About this reading', `Claude, ${esc(I.fmt((job.analyzedAt || '').slice(0, 10)))}`, `<p class="sub">${esc((AI.status && AI.status.modelLabels[job.analysisModel]) || job.analysisModel || '')} · ${money(job.analysisCost)} · ${job.textSource === 'pasted' ? 'from pasted text' : 'from the posting page'}, ${((job.text || '').length / 1000).toFixed(1)}K characters${job.checkedAt ? ` · re-checked ${esc(I.fmt(job.checkedAt))}, unchanged` : ''}. Opening it again is free.</p><div class="row"><button class="btn sm" type="button" data-jb="reanalyze">Re-analyze</button><button class="btn sm ghost" type="button" data-jb="paste">Paste text</button></div>`)}
    </div></section>`;
}
/* A posting with a rate per degree: yours first, the posting's own words under it. */
function payYours(a) {
  const pr = (P.data && P.data.preferences) || {}, A = C.payAdvice({ posting: C.payRangeOf(a), background: { degree: pr.degreePursuing } });
  return A.tier && A.askText && String(a.pay).length > 24 ? `<b>${esc(A.askText)}</b> for a ${esc(A.tier)}’s student<span class="sub pay-src">${esc(a.pay)}</span>` : esc(a.pay);
}
function matchPanel(J, a) {
  if (!a) {
    const l = J.l;
    if (!l) {
      /* Saved listings leave the feed at the next refresh (they live in Applications), so fall back to the score kept when saved. */
      const sc = J.app && typeof J.app.score === 'number' ? J.app.score : null;
      return sc !== null
        ? `<section class="panel jb-match"><h2>Estimated match <small>when you saved it</small></h2><div class="kw-head">${I.ring(sc)}<div><b>${sc} of 100</b><div class="sub">Saved from New listings on ${I.fmt(((J.app.history || []).find((h) => h.s === 'saved') || {}).d || '')}. Analyze the posting to measure it against your Profile.</div></div></div></section>`
        : '';
    }
    return `<section class="panel jb-match"><h2>Estimated match <small>from the listing alone, before analysis</small></h2><div class="kw-head">${I.ring(l.total)}<div><b>${l.total} of 100</b><div class="sub">From the title, skills named in the posting, sponsorship history, how new it is, degree and location.</div></div></div>
      <div class="fps">${l.parts.map((p) => { const v = p.max ? p.pts / p.max : 0; return `<div class="fp"><span class="fp-l">${({ fit: 'Role', skills: 'Skill match', sponsor: 'Sponsorship', recency: 'Recency', degree: 'Degree', location: 'Location' })[p.k]}</span><span class="fbar"><span style="width:${Math.round(v * 100)}%;background:var(--muted)"></span></span><span class="num fp-n">${Math.round(p.pts)}/${Math.round(p.max)}</span></div>`; }).join('')}</div></section>`;
  }
  const f = fitOf(J, a);
  const k = f.skills || {}, depth = new Map((k.evidence || []).map((x) => [x.term, x.depth]));
  /* Skills: one square per requirement, so "5 of 5" and "but two only listed" are the same picture, then the names in words. */
  const cls = (x) => { const d = depth.get(x); return !d ? 'miss' : d === 'work' || d === 'project' ? 'full' : 'part'; };
  const order = { full: 0, part: 1, miss: 2 };
  const cells = (hit, miss) => [...hit, ...miss].map((x) => [x, cls(x)]).sort((a1, b1) => order[a1[1]] - order[b1[1]]);
  const need = (label, hit, miss) => { const L = cells(hit || [], miss || []); if (!L.length) return ''; const n = L.filter((x) => x[1] !== 'miss').length;
    return `<div class="sk-row"><span class="fp-l">${label}</span><span class="units" role="img" aria-label="${n} of ${L.length} ${label.toLowerCase()} skills: ${L.filter((x) => x[1] === 'full').length} shown in your work, ${L.filter((x) => x[1] === 'part').length} without an example, ${L.filter((x) => x[1] === 'miss').length} missing">${L.map(([x, c]) => `<i class="u-${c}" title="${esc(x)}"></i>`).join('')}</span><span class="num fp-n">${n} of ${L.length}</span></div>`; };
  const ev = k.evidence || [], names = (t) => ev.filter(t).map((x) => x.term), miss = [...(k.reqMiss || []), ...(k.optMiss || []).map((x) => x + ' (preferred)')];
  const line = (c, label, xs, extra) => (xs.length ? `<dt><i class="u-${c}" aria-hidden="true"></i>${label}</dt><dd>${esc(xs.join(', '))}${extra ? ` <span class="sub">${extra}</span>` : ''}</dd>` : '');
  const listed = names((x) => x.depth === 'listed'), inf = names((x) => x.depth === 'implied');
  const skillBlock = ev.length || miss.length ? `<h3 class="sub-h">Skills they ask for</h3>${need('Required', k.reqHit, k.reqMiss)}${need('Preferred', k.optHit, k.optMiss)}
    <dl class="sk-l2">${line('full', 'In your work', names((x) => x.depth === 'work' || x.depth === 'project'))}${line('part', 'Listed, no example yet', listed, '<button type="button" class="linkbtn" data-goto="sec:projects">Show one in a project ›</button>')}${line('part', 'Likely, please confirm', inf, 'from a related skill')}${line('miss', 'Missing', miss)}</dl>
    ${f.flagged && f.flagged.length ? `<p class="sub">On your “do not claim” list: ${f.flagged.map(esc).join(', ')}</p>` : ''}` : '';
  /* Points, not percentages: a longer track counts more, and the points add up to the Fit. Largest loss first. */
  const on = f.parts.filter((p) => p.known && p.max > 0), off = f.parts.filter((p) => !p.known);
  const maxes = wholePoints(on.map((p) => p.max)), pts = wholePoints(on.map((p) => p.pts), maxes), top = Math.max(1, ...on.map((p) => p.max));
  const rows = on.map((p, i) => ({ p, n: pts[i], m: maxes[i] })).sort((x, y) => (y.p.max - y.p.pts) - (x.p.max - x.p.pts));
  const sum = pts.reduce((t, x) => t + x, 0), cap = f.total !== null && f.total < sum;
  const note = (p) => p.k === 'skills' ? (p.v >= 0.8 ? 'Shown in your jobs or projects' : listed.length || inf.length ? 'Skills without an example earn part of the points' : 'See what is missing below') : p.note;
  return `<section class="panel jb-match"><h2>How you match${f.verdict === 'blocked' ? ' <small>not counted: a requirement rules you out</small>' : f.total !== null ? ` <small>${cap ? `${sum} points, held at ${f.total}: ${f.skillGap ? 'most required skills are missing' : 'something above needs an answer'}` : `${sum} of 100 points`}</small>` : ''}</h2>
    <div class="fps wt" title="A longer track counts more">${rows.map(({ p, n, m }) => `<div class="fp"><span class="fp-l">${esc(p.label)}</span><span class="fbar" style="width:${Math.max(14, p.max / top * 100)}%" role="img" aria-label="${n} of ${m} points"><span style="width:${Math.round(p.v * 100)}%"></span></span><span class="num fp-n"><b>${n}</b>/${m}</span><span class="fp-note">${esc(note(p))}</span></div>`).join('')}</div>
    ${off.length ? `<p class="sub fp-off">Not counted: ${off.map((p) => `${esc(p.label.toLowerCase())} (${esc(String(p.note || 'not stated').split(' · ')[0].replace(/^No minimum experience stated$/, 'no minimum stated').replace(/^Not stated$/, 'not stated'))})`).join(', ')}.</p>` : ''}
    ${skillBlock}
    ${eligFold(f)}</section>`;
}
/* Whole points that add up to the rounded total (largest remainder), so a person adding them up gets the Fit. */
function wholePoints(ps, maxes) { // maxes: no row may show more points than it can earn ("14/13")
  const fl = ps.map((v, i) => Math.min(Math.floor(v + 1e-9), maxes ? maxes[i] : Infinity)); let left = Math.round(ps.reduce((t, v) => t + v, 0)) - fl.reduce((t, v) => t + v, 0);
  ps.map((v, i) => [v - fl[i], i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => { if (left > 0 && (!maxes || fl[i] < maxes[i])) { fl[i]++; left--; } });
  return fl;
}
/* Where this draft stands: written by Claude or you, reviewed by you, exported (this exact content), applied. */
/* Where this resume stands, in one line: Draft → Ready to send → Submitted (the version the employer has). */
function submittedOf(doc) { const s = doc && doc.submitted; return s ? (doc.versions || []).find((v) => v.id === s.id) || null : null; }
/* The posting could not be read again when this was written: said on the page until the next update. */
function openCheck(n, J) {
  if (!n || !n.posting || siteDown(J.app)) return '';
  return `<div class="notice warn"><span><b>Check that this job is still open.</b> Its page did not load when this was written, so the text saved${n.posting.at ? ' on ' + esc(I.fmt(n.posting.at)) : ' earlier'} was used.</span>${I.link(J.url, 'Open posting ↗', 'btn sm')}</div>`;
}
/* A section opens by itself only when a line in it needs you; the rest wait until you open them or select a line on the page. */
const secOpen = (s) => ST.sec[s.id] !== undefined ? ST.sec[s.id] : !s.hidden && (s.entries || []).some((e) => !e.hidden && (e.bullets || []).some((b) => !b.hidden && needsCheck(b)));
function readiness(doc, J) {
  const st = (doc && doc.state) || {}, sv = submittedOf(doc);
  if (sv) {
    const changed = ST.model && JSON.stringify(sv.resume) !== JSON.stringify(ST.model);
    return `<div class="ready"><span class="chip v-yes">Submitted ${esc(when(sv.at))}</span><span class="sub">${changed ? '<b>This is a new draft.</b> The employer has the submitted version.' : 'A copy of the page the employer has. Changes here do not reach them.'}</span>
      <span class="ready-a">${changed ? '<button class="btn xs ghost" type="button" data-subcmp>Compare</button>' : ''}<span class="dlpair sm" role="group" aria-label="Download the submitted version"><span class="dlp-l" aria-hidden="true">${IC.dl} sent</span><button type="button" data-subdl="docx">.docx</button><button type="button" data-subdl="pdf">.pdf</button></span></span></div>`;
  }
  const r = rsScore(ST.model, J), flagged = r ? r.parts.find((x) => x.k === 'truth') : null, bad = flagged && flagged.v !== null && flagged.v < 1;
  const ok = st.reviewed && r && r.total !== null && r.total >= 80 && !bad;
  const why = !st.reviewed ? 'Read every line, then mark it reviewed' : bad ? 'Some bullets are not backed by your Profile' : r && r.total < 80 ? `Resume check ${r.total}: work through the biggest gains` : '';
  return `<div class="ready"><span class="chip ${ok ? 'v-yes' : 'tag'}">${ok ? 'Ready to send' : 'Draft'}</span><span class="sub">${ok ? 'Reviewed, backed by your Profile, score ' + r.total + '. Marking the job applied freezes this version.' : esc(why)}</span>${st.reviewed ? '' : '<button class="btn xs" type="button" data-jb="review">Mark reviewed</button>'}</div>`;
}
/* What a page says, without ids, header or layout: two pages with the same signature read the same. */
const pageSig = (m) => JSON.stringify(m && m.sections ? m.sections.filter((s) => !s.hidden).map((s) => [s.text || '', (s.items || []), (s.lines || []).filter((l) => !l.hidden).map((l) => [l.label, l.value]),
  (s.entries || []).filter((e) => !e.hidden).map((e) => [e.title, e.subtitle, e.lines || [], (e.bullets || []).filter((b) => !b.hidden && b.text).map((b) => b.text)])])
  : m ? [m.re, m.salutation, (m.paragraphs || []).filter((p) => !p.hidden).map((p) => p.text), m.closing] : null);
/* A document you sent opens read-only: it is the record of what the employer has. "Edit a copy" starts a new draft, and
   the sent version stays frozen either way. */
function lockedSent(doc, model, kind) {
  const v = submittedOf(doc); if (!v || !model || (ST.unlock || {})[kind] === JOB.key) return null;
  return pageSig(v.resume) === pageSig(model) ? v : null;
}
function sentHead(v, kind, more) {
  return `<header class="rs-head"><div class="rs-status"><div class="ready"><span class="chip v-yes">Submitted ${esc(when(v.at))}</span><span class="sub">This is the ${kind === 'letter' ? 'letter' : 'page'} the employer has. It is kept as it was.</span></div></div>
    <div class="rs-actions"><button class="btn sm" type="button" data-unlock="${kind}" title="Starts a new draft from this one. The version you sent stays as it is">Edit a copy</button>${more || ''}</div></header>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-unlock]'); if (!b || !JOB) return;
  ST.unlock = Object.assign({}, ST.unlock, { [b.dataset.unlock]: JOB.key }); I.render();
  I.toast('You are editing a copy. The version you sent stays as it is.');
});
/* The sent resume, read-only: the page, its files, and what changed in your Profile since (for interview prep). */
function sentPanel(J, v, doc) {
  const old = v.resume.sections.flatMap((s) => (s.entries || []).flatMap((e) => (e.bullets || []).filter((b) => !b.hidden && b.text && factIssues(b).length).map((b) => ({ e, b }))));
  const menu = `<details class="rs-more"><summary class="btn sm ghost">More</summary><div class="rs-menu" role="group" aria-label="More resume actions">${versionsSel(doc)}</div></details>`;
  return `<section class="panel rs v3 sent" id="studio">${sentHead(v, 'resume', menu)}
    <div class="sent-b"><div class="rs-ptool"><span id="rsFit">${fitText()}</span><span class="grow"></span><span class="dlpair" role="group" aria-label="Download the submitted version"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-subdl="docx">.docx</button><button type="button" data-subdl="pdf">.pdf</button></span><button class="btn sm ghost" type="button" data-jb="copy">Copy text</button></div>
      <div class="rs-canvas full"><div id="rsPaper" class="rs-paper">${paper(ST.model, ST.fit && ST.fit.size)}</div></div>
      ${old.length ? `<details class="why"><summary>Before an interview: ${plural(old.length, 'line')} your Profile now says differently</summary><ul class="jb-ul">${old.map(({ e, b }) => `<li><b>${esc((e.title || '').split(',')[0])}</b> ${esc(b.text)} <span class="sub">${esc(factIssues(b)[0])}</span></li>`).join('')}</ul></details>` : ''}</div></section>${stepNav(J, 'overview', [['letter', false], ['apply', false]])}`;
}
async function subDownload(fmt) {
  const st = JOBS.get(JOB.key) || {}, v = submittedOf(st.resume); if (!v) return;
  const name = fileBase(P.data.resumeFileName, JOB) + '_submitted';
  try {
    const res = await fetch('api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resume: v.resume, format: fmt, filename: name }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Export failed');
    const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = `${name}.${fmt}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    I.toast(`Downloaded ${name}.${fmt}`);
  } catch (e) { I.toast(e.message); }
}
function lifecycle(doc, kind, J) {
  const st = (doc && doc.state) || {}, app = J.app, applied = app && (app.history || []).some((h) => h.s === 'applied');
  const step = (on, label, hint) => on ? `<li class="on" title="${esc(hint)}"><span aria-hidden="true">✓</span>${label}</li>` : '';
  const rev = st.reviewed ? '' : `<button class="btn xs" type="button" data-${kind === 'letter' ? 'lt' : 'jb'}="review" ${doc ? '' : 'disabled'}>Mark reviewed</button>`;
  const none = !st.reviewed && !st.exported && !applied;
  return `<div class="lc">${none ? '<span class="chip tag">Draft</span><span class="sub">Read every line, then mark it reviewed</span>' : ''}<ol class="lc-steps" aria-label="Document status">
    ${step(st.reviewed, 'Reviewed', st.reviewed ? 'You reviewed this exact content' : 'Read every line, then mark it reviewed')}
    ${step(st.exported, st.exported ? `Exported ${(st.exportedFormats || []).map((x) => '.' + x).join(' ')}` : 'Exported', st.exported ? 'This content was exported' : st.exportedBefore ? 'An earlier draft was exported; export again before you send it' : 'Not exported yet')}
    ${step(applied, 'Applied', applied ? 'Marked applied' : 'Not marked applied')}</ol>${rev}</div>`;
}
async function markReviewed(kind) {
  const J = JOB, model = kind === 'letter' ? LT.model : ST.model; if (!J || !model) return;
  await flushJob(J, kind);
  try { await putDoc(kind, J, model, { reviewed: true }); I.toast('Marked reviewed · editing it again clears this'); I.render(); } catch (e) { I.toast(e.message); }
}
/* ---------- fit helpers (shared by the job page panels) ---------- */
function fitOf(J, a) { return C.fit(P.data, a, { settings: I.S.settings, role: J.role, track: J.track, h1b: J.h1b, h1bYear: (AI.status && AI.status.h1b && AI.status.h1b.label) || '', lca: J.lca, lcaPeriod: (AI.status && AI.status.lca && AI.status.lca.label) || '', locations: J.locations }); }
function fitRing(f) {
  /* Not eligible and not enough information are not scores, so they never wear a ring (DESIGN.md §27). */
  if (f.verdict === 'blocked') return `<span class="ring blocked" role="img" aria-label="Not eligible" title="Not eligible: ${esc(f.blockers.join('; '))}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg></span>`;
  if (f.total === null) return `<span class="ring none" role="img" aria-label="No score: not enough information" title="Not enough information"><span aria-hidden="true">—</span></span>`;
  return I.ringH(f.total, '', 'Match');
}
/* SF Symbols-style glyphs (checkmark, xmark, questionmark, exclamationmark, minus) drawn as 1.8px strokes, so every
   status icon has the same weight; the word beside it carries the meaning (DESIGN.md §28). */
const EG = (d) => `<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ELIG_ICON = { meets: ['ok', EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>'), 'Meets'], fails: ['bad', EG('<path d="M3 3l6 6M9 3L3 9"/>'), 'Does not meet'],
  unknown: ['warn', EG('<path d="M4.3 4.2a1.8 1.8 0 1 1 2.5 1.7c-.5.3-.8.6-.8 1.2"/><path d="M6 9.4v.1"/>'), 'To confirm'], risk: ['warn', EG('<path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/>'), 'Risk'], na: ['na', EG('<path d="M3.2 6h5.6"/>'), 'Not stated'] };
/* The four answers at the top of the page say yes or no; the details wait here, open only when something needs you. */
function eligFold(f) {
  const bad = f.eligibility.filter((e) => ['fails', 'unknown', 'risk'].includes(e.status)).length;
  if (bad && UI.open['elig:' + JOB.key] === undefined) UI.open['elig:' + JOB.key] = true;
  return more('elig:' + esc(JOB.key), 'Requirements in detail', bad ? `${bad} to look at` : 'nothing against you', eligibilityList(f));
}
function eligibilityList(f) {
  const rows = f.eligibility.filter((e) => e.status !== 'na' || ['citizenship', 'sponsorship'].includes(e.key));
  /* The posting's words: shown where a check fails or needs you; folded away where it is met, and never repeated. */
  const seenEv = new Set();
  const ev = (e) => { if (!e.evidence || seenEv.has(e.evidence)) return ''; seenEv.add(e.evidence); return e.status === 'meets' ? `<details class="el-q"><summary>Posting says</summary><q>${esc(e.evidence)}</q></details>` : `<q>${esc(e.evidence)}</q>`; };
  return `<div class="elig" role="list" aria-label="Eligibility">${rows.map((e) => { const [c, i, t0] = ELIG_ICON[e.status], t = e.word || t0; return `<div class="el ${c}" role="listitem"><span class="el-i" aria-hidden="true">${i}</span><span class="el-l"><b>${esc(e.label)}</b><span class="sr"> · ${t}</span><span class="sub">${esc(e.detail)}</span>${ev(e)}</span><span class="el-s">${t}</span></div>`; }).join('')}</div>`;
}
function staleBanner(job) {
  if (!job || job.analysisState !== 'stale') return '';
  return `<div class="notice warn" role="status"><span><b>The posting text changed after it was analyzed.</b> Match, keywords and eligibility below describe the old text. Tailoring and letters are paused until you re-analyze.</span><button class="btn sm primary" type="button" data-jb="analyze">Re-analyze</button></div>`;
}
function stepHero(J) {
  const st = JOBS.get(J.key) || {}, tl = st.job && st.job.text ? st.job.text.length : 9000, e = est('analyze', tl / 3.6 + 1100, 2400);
  const act = ready('analyze')
    ? `<button class="btn primary lg" type="button" data-jb="analyze" ${ST.busy ? 'disabled' : ''}>${ST.busy === 'analyze' ? 'Reading the posting…' : 'Analyze with Claude'}</button>
      ${ST.busy === 'analyze' ? busyCard('analyze:' + J.key, ['Reading the posting', 'Checking eligibility and sponsorship', 'Measuring your match', 'Listing keywords and responsibilities'], 25, 3) : `<span class="sub">${costLabel('analyze', e)} · about 10 seconds · saved, so it runs once per job</span>`}
      ${ST.err && ST.err.task === 'analyze' && ST.err.key === J.key && !ST.busy ? `<div class="job-err" role="alert"><b>The analysis did not finish.</b> <span>${esc(ST.err.msg)}</span>${ST.paste ? '' : '<button class="btn sm" type="button" data-jb="paste">Paste the description</button>'}</div>` : ''}
      ${ST.busy || ST.paste ? '' : '<button class="linkbtn" type="button" data-jb="paste">Posting won’t load? Paste the description</button>'}`
    : `<a class="btn primary lg" href="#settings/claude">Connect Claude</a><span class="sub">${esc(notReadyTip('analyze'))}</span>`;
  return `<section class="panel step-hero"><div class="sh-main"><h2>Analyze the posting</h2>
      <p class="sub">See who it is for, what it says about sponsorship, the skills it asks for, and how well you match.</p></div>
    <div class="sh-act">${act}<a class="linkbtn" href="#job/${esc(encodeURIComponent(J.id))}/resume">Skip to the resume ›</a></div></section>`;
}
const isTailored = () => !!(ST.notes && ST.notes.model);
/* After analysis: the decision in one place, and the next step. */
/* The four questions an international student asks of every posting, in the order they decide it (DESIGN.md, "The four
   questions"). Each answer is the worst of the checks behind it; the quotes are in the list below. */
const GATE_RANK = { fails: 4, risk: 3, unknown: 2, meets: 1, na: 0 };
function gates(f) {
  const Q = [['Right degree?', ['degree', 'enrollment']], ['Right year?', ['graduation']], ['Can I work it?', ['workpermit', 'citizenship', 'cptopt']], ['Could I stay?', ['sponsorship']]];
  const say = { fails: 'No', risk: 'At risk', unknown: 'Check', meets: 'Yes', na: 'Not stated' };
  const cells = Q.map(([q, keys]) => {
    const es = f.eligibility.filter((e) => keys.includes(e.key)); if (!es.length) return '';
    const e = es.reduce((x, y) => (GATE_RANK[y.status] > GATE_RANK[x.status] ? y : x)), [c, icon] = ELIG_ICON[e.status];
    return `<li class="gate ${c}"><span class="g-q">${q}</span><span class="g-a"><i aria-hidden="true">${icon}</i>${e.status === 'na' && e.word ? e.word : say[e.status]}</span></li>`;
  });
  return `<ul class="gates" aria-label="Can you take this job">${cells.join('')}</ul>`;
}
function verdict(J, a, f) {
  const dl = C.deadlineOf(a).date || J.deadline;
  const days = dl ? I.daysFrom(dl) : null;
  const part = (k) => f.parts.find((p) => p.k === k) || { v: null, note: '' };
  const ELIG_GOTO = { degree: ['fld:preferences.degreePursuing', 'Set your degree'], graduation: ['fld:preferences.graduation', 'Set graduation'], citizenship: ['sec:prefs', 'Work authorization'], cptopt: ['sec:prefs', 'Work authorization'], sponsorship: ['sec:prefs', 'Work authorization'], workpermit: ['fld:preferences.workCountries', 'Countries you can work in'] };
  const items = f.eligibility.filter((e) => e.status === 'fails' || e.status === 'unknown' || e.status === 'risk').map((e) => [e.status === 'fails' ? 'bad' : 'warn', `${e.label}: ${e.detail}`, e.status === 'risk' ? null : ELIG_GOTO[e.key]]);
  const sk = part('skills'), miss = (f.skills && f.skills.reqMiss) || [];
  /* Judged on what is missing, not on the value alone: a posting that lists one skill you have is fine, it is just thin evidence. */
  const optMiss = (f.skills && f.skills.optMiss) || [], skOk = sk.v !== null && (sk.v >= 0.8 || (!miss.length && optMiss.length <= 1));
  items.push([sk.v === null ? 'warn' : skOk ? 'ok' : 'warn', `Skills: ${sk.note}${miss.length ? ` · missing ${miss.slice(0, 3).join(', ')}${miss.length > 3 ? ` +${miss.length - 3}` : ''}` : ''}`, sk.v !== null && !skOk && (miss.length || optMiss.length) ? ['sec:skills', 'Add to Profile if you have them'] : null]);
  if (days !== null) items.push([days < 0 ? 'bad' : days <= 7 ? 'warn' : 'ok', days < 0 ? `Deadline passed (${I.fmt(dl)})` : `Deadline ${I.fmt(dl)}${days <= 14 ? ` · ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days'}` : ''}`]);
  const bad = f.verdict === 'blocked' || items.some((x) => x[0] === 'bad');
  const head = f.verdict === 'blocked' ? 'Not eligible as your Profile stands' : f.total === null ? 'Not enough information to judge the match'
    : f.verdict === 'check' && f.total >= 55 && f.open.length ? `Match ${f.total} · confirm ${f.open.length > 1 ? f.open.length + ' eligibility questions' : f.open[0].toLowerCase()} first`
    : f.verdict === 'check' && f.total >= 55 && (f.risks || []).length ? (f.eligibility.some((e) => e.key === 'workpermit' && e.status === 'risk') ? `Match ${f.total} · outside the U.S.: needs a local work permit` : `Match ${f.total} · ${f.eligibility.some((e) => e.key === 'cptopt' && e.status === 'risk' && /^Export/.test(e.detail)) ? 'ask about export control first' : 'eligible, with a sponsorship risk to weigh'}`)
      : f.skillGap ? 'Skills gap · most of the required skills are missing'
      : f.total >= 75 ? 'Strong match · worth applying' : f.total >= 55 ? 'Reasonable match · tailor the resume to close gaps' : 'Weak match · apply only if the role really interests you';
  const id = esc(encodeURIComponent(J.id));
  const next = !ST.model ? ['resume', 'Next: build the resume', usesPro('tailor') ? 'tailor with Claude Pro · no API cost' : 'tailor with Claude, or start free from your master resume']
    : !isTailored() ? ['resume', 'Next: tailor the resume', 'your draft is the master resume, not tailored to this posting']
      : !LT.model ? ['letter', 'Next: cover letter', 'optional · or go straight to Apply'] : ['apply', 'Next: apply', 'download your kit and submit'];
  const blocked = f.verdict === 'blocked';
  /* Not enough information: say what is missing and offer the step that fixes it, instead of a dead end. */
  const insufficient = !blocked && f.total === null;
  let fix = '';
  const job = (JOBS.get(J.key) || {}).job || {};
  if (insufficient && job.analysisState === 'stale') fix = '<p class="sub">The posting text changed since this analysis. Re-analyze it (above) first: the new text may have what was missing.</p>';
  else if (insufficient) {
    const tl = (job.text || '').length;
    const noProfileSkills = /Profile lists no skills/.test(sk.note || ''), noPostingSkills = /posting lists no concrete skills/.test(sk.note || '');
    const unknown = f.parts.filter((p) => !p.known).map((p) => p.label.toLowerCase());
    const why = noProfileSkills ? 'Your Profile has no skills yet, so nothing can be compared.'
      : noPostingSkills ? `The saved posting text${tl ? ` (${tl.toLocaleString('en-US')} characters)` : ''} names no concrete skills or requirements. It may have been cut before the qualifications.`
        : `Only ${Math.round(f.coverage * 100)}% of the score could be assessed (${unknown.join(', ')} unknown).`;
    fix = `<p class="sub">${esc(why)}</p><div class="row vd-fix">${noProfileSkills ? '<button type="button" class="btn sm primary" data-goto="sec:skills">Add skills to your Profile</button>'
      : `<button type="button" class="btn sm primary" data-jb="paste">Paste the full description</button><button type="button" class="btn sm" data-jb="reanalyze" title="Reads the posting page again, then analyzes (about $0.002)">Re-read and analyze</button>${J.url ? `<a class="btn sm ghost" href="${esc(I.safeUrl(J.url))}" target="_blank" rel="noopener">Open the posting ↗</a>` : ''}`}</div>`;
  }
  return `<section class="panel verdict ${bad ? 'v-bad' : f.verdict === 'ok' && f.total >= 75 ? 'v-good' : 'v-warn'}">
    ${fitRing(f)}
    <div class="vd-body"><b>${head}</b>${fix}${blocked && f.rawTotal !== null ? `<p class="sub">Your skills would score ${f.rawTotal}, but ${items.filter((x) => x[0] === 'bad').length > 1 ? 'these requirements rule' : 'this requirement rules'} you out:</p>` : ''}
      <ul class="vd-checks">${(blocked ? items.filter((x) => x[0] === 'bad') : items).map(([c, t, g]) => `<li class="${c}"><span class="sr">${c === 'bad' ? 'Does not meet: ' : c === 'warn' ? 'To confirm: ' : 'OK: '}</span>${esc(t)}${g && c !== 'ok' ? ` <button type="button" class="linkbtn" data-goto="${g[0]}">${esc(g[1])} ›</button>` : ''}</li>`).join('')}</ul></div>
    <div class="vd-next">${afterApply(J, id) || (blocked
      ? `${J.app ? `<button class="btn" type="button" data-skip-app="${esc(J.app.id)}">Not applying</button>` : J.l ? `<button class="btn" type="button" data-dismissl="${esc(J.l.id)}">Not interested</button>` : ''}<a class="linkbtn" href="#job/${id}/${next[0]}">Build a resume anyway ›</a>`
      : insufficient ? `<a class="linkbtn" href="#job/${id}/${next[0]}">${next[1]} anyway ›</a>`
        : f.total < (+I.S.settings.minScore || 55) ? `${J.app ? `<button class="btn" type="button" data-skip-app="${esc(J.app.id)}">Not applying</button>` : J.l ? `<button class="btn" type="button" data-dismissl="${esc(J.l.id)}">Not interested</button>` : ''}<a class="linkbtn" href="#job/${id}/${next[0]}">${next[1]} anyway ›</a>`
        : `<a class="btn primary" href="#job/${id}/${next[0]}">${next[1]}</a><span class="sub">${next[2]}</span>`)}</div>${gates(f)}</section>`;
}
/* Once you have applied, the next step is about the application (follow up, a referral, the interview), not about
   writing more documents for it. Closed applications get no call to action. */
function afterApply(J, id) {
  const a = J.app; if (!a || a.status === 'saved') return '';
  const on = ((a.history || []).find((h) => h.s === 'applied') || {}).d || a.applied || '';
  if (I.CLOSED.includes(a.status)) return `<span class="sub">${esc(I.LABEL[a.status] || a.status)}${on ? ` · applied ${esc(I.fmt(on))}` : ''}</span>`;
  const fu = +I.S.settings.followUpDays || 14, d = on ? I.parse(on) : null;
  const follow = d ? (() => { const x = new Date(d); x.setDate(x.getDate() + fu); return I.iso(x); })() : '';
  const what = a.status === 'applied'
    ? `Applied ${esc(I.fmt(on))}${follow ? ` · follow up ${I.daysFrom(follow) <= 0 ? '<b>now</b>' : 'on ' + esc(I.fmt(follow))}` : ''}${(a.contacts || []).length ? '' : ' · no contact logged yet: a referral is the strongest lever left'}`
    : `${esc(I.LABEL[a.status] || a.status)}${a.nextText ? ` · next: ${esc(a.nextText)}${a.nextDate ? ' (' + esc(I.fmt(a.nextDate)) + ')' : ''}` : ''}`;
  return `<button class="btn primary" type="button" data-open="${esc(a.id)}">${a.status === 'applied' ? 'Log a follow-up or contact' : 'Update the next step'}</button><a class="linkbtn" href="#job/${id}/apply">Your application kit ›</a><span class="sub">${what}</span>`;
}
function pasteBox() {
  return ST.paste ? `<section class="panel"><h2>Paste the job description <small>use this when the posting page cannot be read, or to analyze a newer version</small></h2>
    <textarea id="jbPaste" rows="8" placeholder="Paste the full posting text here" ${ST.busy === 'analyze' ? 'readonly aria-busy="true"' : ''}>${esc(ST.pasteText || '')}</textarea><div class="row">${ST.busy === 'analyze'
      ? `<button class="btn busy" type="button" disabled aria-live="polite"><span class="an-spin" aria-hidden="true"></span>Analyzing…</button><span class="sub">Claude is reading the text you pasted. You can keep working; it finishes in the background.</span>`
      : `<button class="btn primary" type="button" data-jb="analyze-paste" ${ready('analyze') ? '' : 'disabled'}>Analyze pasted text</button><button class="btn ghost" type="button" data-jb="paste-cancel">Cancel</button>
    <span class="sub">Boilerplate (EEO, benefits) is trimmed before sending.</span>`}</div></section>` : '';
}

function rsEditor(m) {
  const t = (path, val, cls = '', ph = '') => `<textarea class="auto one ${cls}" rows="1" data-rs="${path}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">${esc(val)}</textarea>`;
  const st = JOBS.get(JOB.key) || {}, a = st.job && st.job.analysis, kws = a ? (a.keywords || []).map((k) => k.term) : [];
  const bulletRow = (si, ei, bi, b, n) => {
    const p = `sections.${si}.entries.${ei}.bullets.${bi}`, srcs = (b.src || '').split(',').map((x) => x.trim()).filter(Boolean);
    const ok = srcs.length && srcs.every((x) => pointText(x) !== null);
    const issues = factIssues(b).filter((x) => ok || x !== 'No Profile fact is cited');
    const open = ST.rw && ST.rw.id === b.id;
    return `<li class="rb${b.hidden ? ' off' : ''}" data-bid="${b.id}"><textarea class="auto" rows="1" data-rs="${p}.text" aria-label="Bullet">${esc(b.text)}</textarea>
      <div class="rb-acts">${ok ? `<button type="button" class="src ${issues.length ? 'mut' : 'ok'}" data-goto="pt:${esc(srcs[0])}" title="${esc(srcs.map((x) => x + ': ' + pointText(x)).join('\n'))}&#10;Click to open it in your Profile">${issues.length ? '' : '✓ '}${srcs.length > 1 ? 'From your Profile · ' + srcs.length : 'From your Profile'}</button>` : `<span class="src no" title="No profile source: check this bullet is true">⚠ no source</span>`}${issues.length ? `<span class="src no fc" title="${esc(issues.join('\n'))}">⚠ ${esc(issues[0])}${issues.length > 1 ? ` +${issues.length - 1}` : ''}</span>` : ''}<span class="grow"></span>
        <button class="btn sm ghost${open ? ' on' : ''}" type="button" data-rsa="rw:${b.id}" title="Rewrite this bullet with Claude">Rewrite</button>
        <button class="btn icon sm ghost" type="button" data-rsa="mvb:${si}:${ei}:${bi}:-1" aria-label="Move up" ${bi ? '' : 'disabled'}>${IC.up}</button><button class="btn icon sm ghost" type="button" data-rsa="mvb:${si}:${ei}:${bi}:1" aria-label="Move down" ${bi < n - 1 ? '' : 'disabled'}>${IC.down}</button>
        <button class="btn icon sm ghost" type="button" data-rsa="hideb:${si}:${ei}:${bi}" aria-label="${b.hidden ? 'Show' : 'Hide'}" title="${b.hidden ? 'Show' : 'Hide'} on the resume">${b.hidden ? IC.eyeOff : IC.eye}</button>
        <button class="btn icon sm ghost danger" type="button" data-rsa="delb:${si}:${ei}:${bi}" aria-label="Delete bullet">${IC.x}</button></div>
      ${open ? rwPanel(b, kws) : ''}</li>`;
  };
  const secBody = (s, si) => {
    if (s.kind === 'summary') return `<textarea class="auto" rows="2" data-rs="sections.${si}.text" aria-label="Summary">${esc(s.text)}</textarea>`;
    if (s.kind === 'list') return `<textarea class="auto" rows="2" data-rs="sections.${si}.items" data-rst="lines" aria-label="${esc(s.title)} lines">${esc((s.items || []).join('\n'))}</textarea>`;
    if (s.kind === 'skills') return `<div class="rs-sk">${(s.lines || []).map((l, li) => `<div class="pf-sk">${t(`sections.${si}.lines.${li}.label`, l.label, '', 'Label')}${t(`sections.${si}.lines.${li}.value`, l.value, '', 'Skills')}<button class="btn icon sm ghost" type="button" data-rsa="mvl:${si}:${li}:-1" aria-label="Move up" ${li ? '' : 'disabled'}>${IC.up}</button><button class="btn icon sm ghost danger" type="button" data-rsa="dell:${si}:${li}" aria-label="Remove">${IC.x}</button></div>`).join('')}</div><button class="btn sm ghost" type="button" data-rsa="addl:${si}">+ Line</button>`;
    return (s.entries || []).map((e, ei) => `<div class="rs-ent${e.hidden ? ' off' : ''}"><div class="rs-eh">${t(`sections.${si}.entries.${ei}.title`, e.title, 'b', s.key === 'projects' ? 'Project' : 'Organization')}${s.key === 'projects' ? t(`sections.${si}.entries.${ei}.date`, e.date, 'r i', 'Dates') : t(`sections.${si}.entries.${ei}.loc`, e.loc || '', 'r i', 'City, State')}${t(`sections.${si}.entries.${ei}.subtitle`, e.subtitle, 'i', s.key === 'education' ? 'Degree' : s.key === 'projects' ? 'Role / context' : 'Job title')}${s.key === 'projects' ? t(`sections.${si}.entries.${ei}.subdate`, e.subdate, 'r i', 'Right side of line 2') : t(`sections.${si}.entries.${ei}.date`, e.date, 'r i', 'Dates')}</div>
      ${(e.lines || []).length || s.key === 'education' ? `<textarea class="auto" rows="1" data-rs="sections.${si}.entries.${ei}.lines" data-rst="lines" aria-label="Detail lines" placeholder="Detail lines (no bullet), one per line">${esc((e.lines || []).join('\n'))}</textarea>` : ''}
      <ul class="rbs">${(e.bullets || []).map((b, bi) => bulletRow(si, ei, bi, b, e.bullets.length)).join('')}</ul>
      <div class="row"><button class="btn sm ghost" type="button" data-rsa="addb:${si}:${ei}">+ Bullet</button>${(() => { const h = (e.bullets || []).filter((b) => b.hidden).length; return h ? `<span class="sub">${h} hidden: not on the page</span>` : ''; })()}<span class="grow"></span><button class="btn sm ghost" type="button" data-rsa="hidee:${si}:${ei}">${e.hidden ? 'Show entry' : 'Hide entry'}</button><button class="btn sm ghost" type="button" aria-label="Move up" data-rsa="mve:${si}:${ei}:-1" ${ei ? '' : 'disabled'}>${IC.up}</button><button class="btn sm ghost" type="button" aria-label="Move down" data-rsa="mve:${si}:${ei}:1" ${ei < s.entries.length - 1 ? '' : 'disabled'}>${IC.down}</button><button class="btn sm ghost danger" type="button" data-rsa="dele:${si}:${ei}">Delete</button></div></div>`).join('');
  };
  const allOpen = m.sections.every(secOpen);
  return `<div class="rs-ed">
    <div class="rs-hd">${t('header.name', m.header.name, 'b', 'Name')}${t('header.contact', m.header.contact, '', 'Contact line')}
      ${I.more('rs-format', 'Page format', `${m.font === 'sans' ? 'Arial' : 'Times New Roman'}, ${m.size} pt`, `<div class="row"><label class="field inline"><span>Font</span><select data-rs="font"><option value="serif" ${m.font !== 'sans' ? 'selected' : ''}>Times New Roman</option><option value="sans" ${m.font === 'sans' ? 'selected' : ''}>Arial</option></select></label>
        <label class="field inline"><span>Size</span><select data-rs="size" data-rst="num">${[11, 10.5, 10, 9.5].map((x) => `<option value="${x}" ${+m.size === x ? 'selected' : ''}>${x} pt</option>`).join('')}</select></label><label class="switch" title="Posting keywords that appear in your bullets are set in bold"><input type="checkbox" data-rs="boldKeywords" data-rst="bool" ${m.boldKeywords !== false ? 'checked' : ''}> Bold posting keywords</label><label class="switch" title="Each bullet's key number (10+ pipelines, from 78% to 80%) is set in bold so results stand out"><input type="checkbox" data-rs="boldMetrics" data-rst="bool" ${m.boldMetrics !== false ? 'checked' : ''}> Bold key numbers</label><span class="sub">Export shrinks to fit one page, never below 10 pt.</span></div>`)}</div>
    <div class="rs-openall"><span>Select a line on the page to edit it, or open a section.</span><button class="btn sm plain" type="button" data-rsopen="${allOpen ? '' : 'all'}">${allOpen ? 'Close all' : 'Open all'}</button></div>
    ${m.sections.map((s, si) => { const open = secOpen(s); return `<details class="rs-sec${s.hidden ? ' off' : ''}" data-sid="${s.id}" ${open ? 'open' : ''}><summary><b>${esc(s.title)}</b><span class="cnt">${s.kind === 'entries' ? plural((s.entries || []).length, 'entry', 'entries') : ''}${(() => { const h = (s.entries || []).reduce((n2, e) => n2 + (e.hidden ? 1 : 0) + (e.bullets || []).filter((b) => b.hidden).length, 0); return h ? ` · <span class="warn-t">${h} hidden</span>` : ''; })()}</span></summary>
      <div class="rs-sbody"><div class="row rs-shead">${t(`sections.${si}.title`, s.title, 'b', 'Section title')}<span class="grow"></span><button class="btn sm ghost" type="button" data-rsa="hides:${si}">${s.hidden ? 'Show section' : 'Hide section'}</button><button class="btn sm ghost" type="button" aria-label="Move up" data-rsa="mvs:${si}:-1" ${si ? '' : 'disabled'}>${IC.up}</button><button class="btn sm ghost" type="button" aria-label="Move down" data-rsa="mvs:${si}:1" ${si < m.sections.length - 1 ? '' : 'disabled'}>${IC.down}</button></div>${secBody(s, si)}</div></details>`; }).join('')}</div>`;
}
function rwPanel(b, kws) {
  const r = ST.rw, e = est('rewrite', 700, 260);
  const presets = [['stronger', 'Stronger verb and impact'], ['shorter', 'Shorter (one line)'], ['specific', 'More specific'], ['keyword', 'Work in a keyword']];
  return `<div class="rw"><div class="row">${presets.map(([k, l]) => `<button class="btn sm${r.mode === k ? ' primary' : ''}" type="button" data-rsa="rwm:${k}">${l}</button>`).join('')}</div>
    ${r.mode === 'keyword' ? `<label class="field"><span>Keyword</span><select id="rwKw">${kws.map((k) => `<option ${r.kw === k ? 'selected' : ''}>${esc(k)}</option>`).join('') || '<option value="">Analyze the job first</option>'}</select></label>` : ''}
    <input type="text" id="rwCustom" placeholder="Or your own instruction, e.g. mention the 7-person team" value="${esc(r.custom || '')}">
    <div class="row"><button class="btn sm primary" type="button" data-rsa="rwgo:${b.id}" ${ready('rewrite') && !r.busy ? '' : 'disabled'}>${r.busy ? 'Writing…' : 'Get 3 options'}</button><span class="sub">${costLabel('rewrite', e)}</span><button class="btn sm ghost" type="button" data-rsa="rw:${b.id}">Close</button></div>
    ${r.options ? `<ol class="rw-opts">${r.options.map((o, i) => { const iss = factIssues({ text: o.text, src: b.src }); return `<li><span>${esc(o.text)}${iss.length ? `<small class="src no fc" title="${esc(iss.join('\n'))}">⚠ ${esc(iss.join(' · '))}</small>` : ''}</span><button class="btn sm" type="button" data-rsa="rwuse:${b.id}:${i}">Use</button></li>`; }).join('')}</ol>` : ''}</div>`;
}
/* Compare the current page with a saved version, bullet by bullet: what was added, removed or reworded. */
function bulletMap(m) {
  const out = [];
  for (const s of (m && m.sections) || []) for (const e of s.entries || []) for (const b of e.bullets || []) if (!b.hidden && b.text) out.push({ sec: s.title, ent: (e.title || '').split(',')[0], text: b.text.trim() });
  for (const s of (m && m.sections) || []) for (const l of s.lines || []) if (!l.hidden && l.value) out.push({ sec: s.title, ent: l.label, text: l.value.trim() });
  return out;
}
function diffDialog(v) {
  const a = bulletMap(v.resume), b = bulletMap(ST.model), words = (t) => new Set(t.toLowerCase().match(/[a-z0-9+#.%]+/g) || []);
  const sim = (x, y) => { const A = words(x), B = words(y); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, Math.max(A.size, B.size)); };
  const usedB = new Set(), rows = [];
  for (const x of a) {
    const same = b.findIndex((y, i) => !usedB.has(i) && y.text === x.text);
    if (same >= 0) { usedB.add(same); continue; }
    let best = -1, bs = 0.5; b.forEach((y, i) => { if (!usedB.has(i) && y.ent === x.ent) { const s2 = sim(x.text, y.text); if (s2 > bs) { bs = s2; best = i; } } });
    if (best >= 0) { usedB.add(best); rows.push(['chg', x, b[best]]); } else rows.push(['del', x]);
  }
  b.forEach((y, i) => { if (!usedB.has(i)) rows.push(['add', null, y]); });
  const lab = { chg: 'Reworded', del: 'Only in the version', add: 'Only on the current page' };
  return `<div class="mbody vdiff"><h2 id="dlgTitle">Compare with “${esc(v.label)}”</h2><p class="sub">${esc(new Date(v.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · ${rows.length ? plural(rows.length, 'difference') : 'No differences in bullets or skills'}</p>
    ${rows.length ? `<ul class="vd-list">${rows.map(([k, x, y]) => `<li class="vd-${k}"><span class="chip tag">${lab[k]}</span> <b>${esc((x || y).ent)}</b>${k === 'chg' ? `<del>${esc(x.text)}</del><ins>${esc(y.text)}</ins>` : k === 'del' ? `<del>${esc(x.text)}</del>` : `<ins>${esc(y.text)}</ins>`}</li>`).join('')}</ul>` : ''}
    <div class="mfoot"><span class="spacer"></span><button class="btn ghost" type="button" data-close>Close</button><button class="btn primary" type="button" data-vrestore="${esc(v.id)}">Restore this version</button></div></div>`;
}
function versionsSel(doc) {
  const vs = (doc && doc.versions) || [];
  if (!vs.length) return '';
  return `<button class="btn sm ghost" type="button" data-jb="compare">Compare…</button><select id="rsVer" aria-label="Versions"><option value="">Versions (${vs.length})…</option>${vs.slice().reverse().map((v) => `<option value="${v.id}">${esc(new Date(v.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · ${esc(v.label)}</option>`).join('')}</select>`;
}
function stepNav(J, prev, next) {
  const id = esc(encodeURIComponent(J.id)), L = { overview: 'Analyze', resume: 'Resume', letter: 'Cover letter', apply: 'Apply' };
  return `<nav class="stepnav" aria-label="Previous and next step">${prev ? `<a class="btn ghost" href="#job/${id}/${prev}">‹ ${L[prev]}</a>` : ''}<span class="grow"></span>${next.map(([k, primary, label]) => `<a class="btn${primary ? ' primary' : ''}" href="#job/${id}/${k}">${label || 'Next: ' + L[k]}</a>`).join('')}</nav>`;
}
/* ---------- resume score (core.resumeScore) and its panel ---------- */
/* The page layout (pages, size, how full) is part of the check, so a number is shown only once it is known: the same
   resume then has one number on every page. Laid out by the local server, once per version of the text. */
const LAYOUTS = new Map(); // resume text -> its layout, 'wait', or null when it could not be laid out
let layT = null;
function layoutOf(m) {
  const k = JSON.stringify(m); if (LAYOUTS.has(k)) return LAYOUTS.get(k);
  LAYOUTS.set(k, 'wait');
  api('POST', 'api/resume/fit', { resume: m }).catch(() => null).then((r) => {
    LAYOUTS.set(k, r); if (LAYOUTS.size > 200) LAYOUTS.delete(LAYOUTS.keys().next().value);
    clearTimeout(layT); layT = setTimeout(() => { const e = document.activeElement; if (['job', 'docs'].includes(I.route()) && !(e && e.matches && e.matches('input,textarea,select'))) I.render(); }, 120);
  });
  return 'wait';
}
function rsCheck(m, analysis, layout) {
  if (!m) return null;
  const L = layout || layoutOf(m), wait = L === 'wait';
  const flagged = []; for (const s of m.sections) for (const e of s.entries || []) for (const b of e.bullets || []) if (!b.hidden && needsCheck(b)) flagged.push(b.id);
  const r = C.resumeScore(m, { analysis: analysis || null, skills: P.data ? C.skillSet(P.data, I.S.settings) : null, layout: wait ? null : L, flagged, unbackedSkills: skillIssues(m).length });
  if (r && wait) { r.total = null; r.wait = true; }
  return r;
}
function rsScore(m, J) {
  const st = JOBS.get((J || JOB || {}).key) || {};
  return rsCheck(m, st.job && st.job.analysis, m === ST.model && ST.fit ? ST.fit : null);
}
const RS_BAND = (t) => t === null ? '' : t >= 85 ? 'Clean' : t >= 70 ? 'A few fixes' : t >= 55 ? 'Needs work' : 'Start with the fixes';
function fixRef(f) {
  const r = f.ref || {};
  if (r.bullet) return `<button type="button" class="linkbtn" data-goto="bul:${esc(r.bullet)}">Go to the bullet ›</button>`;
  if (r.action === 'fit1') return `<button type="button" class="linkbtn" data-jb="fit1">Fix it for me ›</button>`;
  if (r.goto === 'skills') return `<button type="button" class="linkbtn" data-goto="rskills">Open Technical Skills ›</button>`;
  if (r.entry && ST.model) { for (const sc of ST.model.sections) for (const e of sc.entries || []) if (e.id === r.entry && (e.bullets || [])[0]) return `<button type="button" class="linkbtn" data-goto="bul:${esc(e.bullets[0].id)}">Go to the entry ›</button>`; }
  if (r.goto === 'basics') return `<button type="button" class="linkbtn" data-goto="fld:basics.linkedin">Profile › Basics</button>`;
  return '';
}
/* Rewrite options for one fix, shown in the Review list itself: pick one and it replaces the bullet (Undo above). */
function reviewOptions(bid) {
  const r = ST.rw, b = findBullet(bid); if (!b) return '';
  if (r.busy) return '<div class="rv-opts sub" role="status">Writing 3 options from this bullet’s Profile points…</div>';
  if (!r.options) return '';
  /* The first option that passes the fact check is the suggested one; an option stating something its facts do not show is never the default. */
  const iss = r.options.map((o) => factIssues({ text: o.text, src: b.src })), best = iss.findIndex((x) => !x.length);
  return `<ol class="rv-opts">${r.options.map((o, i) => `<li><span>${esc(o.text)}${iss[i].length ? `<small class="src no fc">${esc(iss[i].join(' · '))}</small>` : ''}</span><button class="btn sm${i === best ? ' primary' : iss[i].length ? ' ghost' : ''}" type="button" data-rsa="rwuse:${esc(bid)}:${i}">${iss[i].length ? 'Use anyway' : 'Use'}</button></li>`).join('')}<li class="rv-x"><button class="btn sm ghost" type="button" data-rsa="rw:${esc(bid)}">Keep mine</button></li></ol>`;
}
/* Key requirements → the bullet that proves each (DESIGN.md §31): what to check before sending this version. */
function reqPanel() {
  const st = JOBS.get((JOB || {}).key) || {}, a = st.job && st.job.analysis; if (!a || !ST.model) return '';
  const R = C.requirementMap(ST.model, { analysis: a, skills: P.data ? C.skillSet(P.data, I.S.settings) : null }); if (!R || !R.rows.length) return '';
  const icon = { proven: EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>'), listed: EG('<path d="M3.2 6h5.6"/>'), course: EG('<path d="M3.2 6h5.6"/>'), add: EG('<path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/>'), gap: EG('<path d="M3.2 6h5.6"/>') };
  const word = { proven: 'Proven', listed: 'Only in Skills', course: 'In your education', add: 'Not on the page', gap: 'Not in your Profile' };
  const row = (r) => `<li class="rq rq-${r.status}"><span class="rq-i" aria-hidden="true">${icon[r.status]}</span><span class="rq-t"><b>${esc(r.term)}</b>${r.req ? '' : ' <small class="sub">preferred</small>'}</span>
    <span class="rq-s">${esc(word[r.status])}${r.low ? '<small class="sub"> · lower half of the page</small>' : ''}</span>
    <span class="rq-e">${r.status === 'proven' ? `<span class="sub">${esc(r.entry)}: “${esc(r.text.length > 70 ? r.text.slice(0, 68) + '…' : r.text)}”</span> <button type="button" class="linkbtn" data-goto="bul:${esc(r.bullet)}">Go ›</button>`
      : r.status === 'listed' ? '<span class="sub">Listed, but no bullet shows you using it. Add it to the bullet where you did.</span>'
      : r.status === 'course' ? '<span class="sub">Named in your coursework. If a project used it, say so in that bullet: it counts for more there.</span>'
      : r.status === 'add' ? `<span class="sub">You have ${esc(r.have)}: name it in the bullet where you used it, or in Technical Skills.</span> <button type="button" class="linkbtn" data-goto="rskills">Skills ›</button>`
      : '<span class="sub">Left out: nothing in your Profile backs it. Have it? Add the fact to your Profile, then update.</span>'}</span></li>`;
  const missReq = R.rows.filter((r) => r.req && r.status !== 'proven' && r.status !== 'gap').length;
  return `<details class="rs-req" open><summary><b>Key requirements</b> <span class="sub">${R.provenRequired} of ${R.required} required proven by a bullet${missReq ? ` · ${missReq} could be shown better` : ''}</span></summary>
    <ul class="rq-list">${R.rows.map(row).join('')}</ul></details>`;
}
/* ATS check (DESIGN.md §35): the server reads the PDF this resume exports the way a parser does (text layer, order,
   headings, contact, dates, symbols, size, pages); keyword coverage of the posting's required skills is added here,
   since it needs the job's analysis. Runs on every tailor, revise and edit (it rides on the page-fit call). */
function atsItems(f, m, J) {
  const out = ((f && f.ats) || []).slice();
  const st = J && JOBS.get(J.key), a = st && st.job && st.job.analysis;
  if (a && m) {
    const txt = resumeText(m), tech = (a.keywords || []).filter((k) => k.kind !== 'soft' && k.kind !== 'credential');
    const ks = C.keywordScore(txt, tech), Sk = C.skillSet(P.data, I.S.settings);
    const req = (a.requiredSkills || []).filter((x) => !C.keywordScore(txt, [{ term: x, importance: 3 }]).hit.length);
    const can = req.filter((x) => C.claimable(x, Sk));
    out.push({ k: 'kw', ok: ks.score >= 60 && !can.length, t: `Posting keywords ${ks.score}% covered${req.length ? ` · ${req.length} required not on the page${can.length ? ` (${can.slice(0, 3).join(', ')} in your Profile)` : ''}` : ''}`,
      tip: can.length ? 'These are in your Profile: work them into a true bullet or the skills line (Ask Claude to revise).' : 'An ATS ranks on the posting’s own words; use them where they are true for you.' });
  }
  return out;
}
const atsSummary = (items) => { const bad = items.filter((x) => !x.ok).length; return items.length ? (bad ? `ATS check: ${plural(bad, 'item')} to look at (Review)` : 'ATS check passed') : ''; };
function scorePanel() {
  const r = rsScore(ST.model, JOB); if (!r) return '';
  const top = r.fixes.slice(0, 6);
  return `<div class="rscore"><div class="kw-head">${r.total === null ? '<span class="ring sm none" role="img" aria-label="No resume check yet"><span aria-hidden="true">—</span></span>' : I.ringH(r.total, 'sm', 'Resume check')}
      <div><b>Resume check ${r.total === null ? '' : r.total} <small>${esc(RS_BAND(r.total))}</small></b><div class="sub">${r.required && r.required.total ? `<b class="rq-n">${r.required.shown} of ${r.required.total}</b> required skills are on the page. ` : ''}This checks wording, sources and format. It cannot tell whether a line is persuasive: read it aloud once.</div></div></div>
    ${reqPanel()}
    ${ST.fit && ST.fit.ats ? `<div id="rsAts">${checksBox(atsItems(ST.fit, ST.model, JOB), 'ATS check', 'read from the PDF this exports · free')}</div>` : ''}
    <details class="rs-break" ${r.total !== null && r.total >= 70 ? '' : 'open'}><summary><b>Breakdown</b> <span class="sub">${r.parts.filter((x) => x.v !== null).map((x) => `${esc(x.label)} ${Math.round(x.v * 100)}`).join(' · ')}</span></summary>
    <ul class="rs-parts">${r.parts.filter((x) => x.v !== null).map((x) => `<li><span class="rs-pl">${esc(x.label)} <small>${x.weight}</small></span><span class="bar"><span style="width:${Math.round(x.v * 100)}%"></span></span><span class="rs-pv">${Math.round(x.v * 100)}</span><span class="sub rs-pn">${esc(x.note)}</span></li>`).join('')}</ul></details>
    ${(() => { const k = kwPanel(true); return k ? `<details class="rs-kwd"><summary><b>Posting keywords</b> <span class="sub">what the Match part counts, and what you could add to your Profile</span></summary>${k}</details>` : ''; })()}
    ${ST.lastFix ? `<div class="rv-undo" role="status"><span>Updated 1 bullet</span><button type="button" class="btn sm ghost" data-rsa="rvundo">Undo</button></div>` : ''}
    ${top.length ? `<details class="rs-fixes" open><summary><b>Biggest gains</b> <span class="sub">${r.fixes.length} fix${r.fixes.length > 1 ? 'es' : ''} in all</span></summary><ol>${top.map((f, fi) => `<li><span class="chip tag">${esc(f.k)}</span> ${esc(f.text)}${f.ref && f.ref.text ? `<span class="sub fix-q">“${esc(f.ref.text.length > 90 ? f.ref.text.slice(0, 88) + '…' : f.ref.text)}”</span>` : ''} ${f.ref && f.ref.bullet && findBullet(f.ref.bullet) ? `<button type="button" class="btn sm" data-rsa="rvfix:${esc(f.ref.bullet)}:${fi}" ${ready('rewrite') && !(ST.rw && ST.rw.busy) ? '' : 'disabled'}>Suggest a fix</button> ` : ''}${fixRef(f)}${f.ref && f.ref.bullet && ST.rw && ST.rw.inReview && ST.rw.id === f.ref.bullet ? reviewOptions(f.ref.bullet) : ''}</li>`).join('')}</ol></details>` : '<p class="sub pos">Nothing left to fix.</p>'}</div>`;
}

/* Technical Skills items that nothing in your Profile backs (Claude may add a fair-sounding skill: it is still a claim). */
function skillIssues(model) {
  if (!P.data || !model) return [];
  const out = [];
  for (const sc of model.sections || []) if (sc.kind === 'skills' && !sc.hidden) for (const l of sc.lines || []) if (!l.hidden) for (const x of C.unsupportedSkills(l.value, P.data, I.S.settings)) out.push({ l, x });
  return out;
}
/* Claims on a page that the Profile does not back as it is now (a fact edited or removed after the page was written). */
const staleIds = (m) => (m && m.sections ? m.sections.flatMap((s) => (s.entries || []).flatMap((e) => (e.bullets || []).filter((b) => !b.hidden && b.text && factIssues(b).length).map((b) => b.id))) : []);
const staleCount = (m) => (m && m.sections ? m.sections.reduce((c, s) => c + (s.entries || []).reduce((n, e) => n + (e.bullets || []).filter((b) => !b.hidden && b.text && factIssues(b).length).length, 0), 0) + skillIssues(m).length : 0);
const staleTag = (m) => { const n = P.data ? staleCount(m) : 0; return n ? `<span class="warn-t" title="This page states ${n === 1 ? 'something' : n + ' things'} your Profile does not back now (a fact was edited or removed). Open it to see what to fix.">${plural(n, 'claim')} not in your Profile now</span>` : ''; };
/* Everything to check before sending: bullets whose facts do not back them, and unbacked skills. */
const checkCount = (model) => (model ? model.sections.reduce((c, s) => c + (s.entries || []).reduce((m, e) => m + (e.bullets || []).filter((b) => needsCheck(b) && !b.hidden).length, 0), 0) + skillIssues(model).length : 0);
/* Bullets to check, each with what is wrong and buttons to the bullet and to the Profile fact behind it. */
function checkList() {
  const items = [], sk = skillIssues(ST.model);
  for (const s of ST.model.sections) for (const e of s.entries || []) for (const b of e.bullets || []) if (!b.hidden && needsCheck(b)) items.push({ b, e, s });
  if (!items.length && !sk.length) return '';
  const n = items.length + sk.length;
  return `<div class="notice warn fix"><div class="fix-b"><b>${plural(n, 'item needs', 'items need')} checking before you send this</b><span class="sub">Each states something (a number, a tool, a “led”) that its Profile facts don’t show. If the bullet is wrong, edit it. If it is true, add the missing fact to your Profile so it is backed up.</span>
    <ul class="fixlist">${items.map(({ b, e }) => { const iss = factIssues(b), src = String(b.src || '').split(',').map((x) => x.trim()).find((x) => findPoint(x)), pe = profileEntryOf(e);
      return `<li><span class="fix-w"><b>${esc((e.title || '').split(',')[0])}</b><span class="fix-t">${esc(b.text)}</span><span class="sub warn-t">${esc(iss.length ? iss.join(' · ') : !b.src ? 'No Profile fact is cited' : src ? 'Claude could not fully match this to its source when writing it. Compare it with your Profile; if it is true, press “It’s true”' : 'Its cited fact is unconfirmed or no longer in your Profile')}</span></span>
        <span class="fix-a">${!iss.length && src && b.unverified ? `<button class="btn sm" type="button" data-rsa="okb:${esc(b.id)}">It’s true</button>` : ''}<button class="btn sm${!iss.length && src ? ' ghost' : ''}" type="button" data-goto="bul:${esc(b.id)}">Edit bullet</button>${src ? `<button class="btn sm ghost" type="button" data-goto="pt:${esc(src)}">Source fact</button>` : ''}${pe ? `<button class="btn sm ghost" type="button" data-goto="fact:${esc(pe.id)}">+ Fact in ${esc(entryName(secOfEntry(pe), pe))}</button>` : ''}</span></li>`; }).join('')}${sk.map(({ l, x }) => `<li><span class="fix-w"><b>Technical Skills</b><span class="fix-t">${esc(l.label)}: … ${esc(x)} …</span><span class="sub warn-t">Nothing in your Profile backs “${esc(x)}”. If you have it, add it to Profile › Skills or to the entry where you used it; if not, take it off this line.</span></span>
        <span class="fix-a"><button class="btn sm" type="button" data-goto="rskills">Edit skills</button><button class="btn sm ghost" type="button" data-goto="sec:skills">Profile › Skills</button></span></li>`).join('')}</ul></div></div>`;
}
function studioPanel(J, st) {
  const doc = st.resume, a = st.job && st.job.analysis;
  const profChars = P.data ? JSON.stringify(P.data).length * 0.55 : 12000;
  const eT = est('tailor', profChars / 3.6 + 2200 + (AI.status && AI.status.config.includePosting ? 1600 : 0), 2600);
  /* Tailoring reads the posting again when it is old and analyzes it when it is new or changed (server: fresh_posting), so
     it needs no separate Analyze click; only a missing Claude setup for analysis blocks it. */
  const busy = ST.busy === 'tailor', canTailor = ready('tailor') && (a || ready('analyze')) && !ST.busy;
  const why = !ready('tailor') ? notReadyTip('tailor') : !a && !ready('analyze') ? 'Analyze the posting first (step 1)' : '';
  if (!ST.model) {
    /* Already sent: a new tailored resume cannot change this application, so recording what was sent comes first. */
    const sentOn = J.app && !['saved'].includes(J.app.status) && I.S && J.app.applied ? J.app.applied : '';
    if (sentOn) return `<section class="panel rs-start" id="studio"><h2>Resume for this job</h2>
      <p class="sub">You applied on ${esc(new Date(sentOn + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}. A new resume will not change this application; keep a copy of what you sent so you can prepare for interviews from it.</p>
      <div class="choices">
        <div class="choice rec"><div class="ch-h"><b>Record the resume you sent</b><span class="chip tag">Free</span></div>
          <p>Starts from your starting resume for ${esc(I.TRACK_NAME[J.track] || J.track)}; edit it to match what you submitted. It is kept with this job in Documents.</p>
          <div class="ch-act"><button class="btn primary" type="button" data-jb="base" ${ST.busy ? 'disabled' : ''}>Start from master resume</button><span class="sub">no Claude call</span></div></div>
        <div class="choice"><div class="ch-h"><b>Tailor with Claude anyway</b></div>
          <p>Useful before an interview: a version focused on this posting to rehearse from.</p>
          <div class="ch-act"><button class="btn" type="button" data-jb="tailor" ${canTailor ? '' : 'disabled'}>${busy ? 'Tailoring…' : 'Tailor with Claude'}</button><span class="sub">${why ? esc(why) : costLabel('tailor', eT)}</span></div></div>
      </div></section>${stepNav(J, 'overview', [])}`;
    return `<section class="panel rs-start" id="studio"><h2>Build the resume for this job</h2>
      ${!P.data || !P.data.basics.name ? '<div class="notice warn"><span>Your Profile is empty, and it is the only source of facts. <a href="#profile">Fill it in first ›</a></span></div>' : ''}
      <div class="choices">
        <div class="choice rec"><div class="ch-h"><b>Tailor with Claude</b><span class="chip v-yes">Recommended</span></div>
          <p>Writes from your Profile’s confirmed facts only, covers this posting’s keywords where they are true, and leads with what you chose for ${esc(I.TRACK_NAME[J.track] || J.track)}. Every bullet shows the Profile points behind it.</p>
          <div class="ch-act"><button class="btn primary" type="button" data-jb="tailor" ${canTailor ? '' : 'disabled'}>${busy ? `Tailoring… about ${usesPro('tailor') ? '1–2 min' : '30–60 s'}` : 'Tailor with Claude'}</button><span class="sub">${why ? esc(why) : costLabel('tailor', eT)}</span></div>
          ${!a ? `<a class="linkbtn" href="#job/${esc(encodeURIComponent(J.id))}">Go to step 1 ›</a>` : ''}</div>
        <div class="choice"><div class="ch-h"><b>Start from your master resume</b><span class="chip tag">Free</span></div>
          <p>Your Profile’s resume bullets, ordered for ${esc(I.TRACK_NAME[J.track] || J.track)} and fitted to one page. Instant; you edit it yourself. You can still tailor it with Claude later.</p>
          <div class="ch-act"><button class="btn" type="button" data-jb="base" ${ST.busy ? 'disabled' : ''}>Use master resume</button><span class="sub">no Claude call</span></div></div>
      </div>${busy ? busyCard('tailor:' + J.key, ['Reading the posting and your Profile', 'Choosing your strongest facts', 'Writing bullets in your words', 'Checking every fact against your Profile', 'Fitting one page and running the ATS check'], usesPro('tailor') ? 90 : 45, 6) : ''}</section>${stepNav(J, 'overview', [])}`;
  }
  const locked = lockedSent(doc, ST.model, 'resume'); if (locked && !busy && ST.busy !== 'revise') return sentPanel(J, locked, doc);
  const n = ST.notes, unv = checkCount(ST.model);
  const origin = isTailored() ? `<span class="chip v-yes">Tailored</span><span class="sub">${esc(n.model)}${n.cost ? ' · ' + money(n.cost) : ''}</span>` : `<span class="chip tag">Master resume</span><span class="sub">${a ? 'not tailored to this posting yet' : 'from your Profile'}</span>`;
  /* Edit on the left, the page on the right (always in view). The left side does one thing at a time:
     Edit the page, Review it (score, checks, Claude's notes), or Ask Claude. Narrow screens add a Page tab. */
  const nq = (n && n.questions || []).length, rs = rsScore(ST.model, J);
  const pane = ST.pane === 'page' && !matchMedia('(max-width: 1080px)').matches ? 'edit' : (ST.pane === 'ask' && !a ? 'edit' : ST.pane || 'edit');
  const tab = (k, label, badge, tone) => `<button type="button" role="tab" id="rst-${k}" aria-controls="rsp-${k}" aria-selected="${pane === k}" tabindex="${pane === k ? 0 : -1}" data-rspane="${k}" class="${k === 'page' ? 'rs-tab-page' : ''}">${label}${badge !== '' && badge !== undefined ? ` <span class="rs-badge ${tone || ''}">${badge}</span>` : ''}</button>`;
  const reviewBadge = unv + nq ? [unv + nq, 'warn issue'] : rs && rs.total !== null ? [rs.total, rs.total >= 80 ? 'good' : 'warn'] : ['', ''];
  return `<section class="panel rs v3" id="studio">
    <header class="rs-head">
      <div class="rs-status"><div class="row">${origin}<span id="rsState" class="savestate">${doc && doc.updatedAt ? 'Saved' : ''}</span></div>${readiness(doc, J)}</div>
      ${(() => {
        /* One main action; the rest under More. Once the job is applied, the version you sent is frozen, so updating
           this page is a deliberate choice (a new draft), not the main button. */
        const sent = !!submittedOf(doc);
        const tb = (cls, label) => `<button class="btn sm${cls}" type="button" data-jb="tailor" ${canTailor ? '' : 'disabled'} title="${esc(why || costLabel('tailor', eT).replace(/<[^>]+>/g, ''))}">${busy ? `Tailoring… ${usesPro('tailor') ? '1–2 min' : '30–60 s'}` : label}</button>`;
        const main = !sent && (isTailored() || !a) ? tb(isTailored() ? '' : ' primary', isTailored() ? 'Update for this posting' : 'Tailor with Claude') : '';
        return `<div class="rs-actions">${main}<details class="rs-more"><summary class="btn sm ghost">More</summary><div class="rs-menu" role="group" aria-label="More resume actions">
          ${sent && (isTailored() || !a) ? tb(' ghost', 'Update for this posting (new draft)') : ''}${versionsSel(doc)}<button class="btn sm ghost" type="button" data-jb="version">Save version</button>
          <button class="btn sm ghost" type="button" data-jb="base" title="Replace this draft with your master resume (this draft is kept as a version)">Reset to master</button></div></details></div>`;
      })()}
    </header>
    ${a && !isTailored() ? `<div class="tailor-nudge"><div><b>This is your master resume, not tailored to this posting yet.</b><span class="sub">Tailoring edits this page for this ${esc(J.track || '')} role: it keeps your layout and wording and adds the posting’s keywords only where they are true. Your current draft is kept as a version.</span></div>
      <div class="tn-act"><button class="btn primary" type="button" data-jb="tailor" ${canTailor ? '' : 'disabled'}>${busy ? `Tailoring… about ${usesPro('tailor') ? '1–2 min' : '30–60 s'}` : 'Tailor with Claude'}</button><span class="sub">${why ? esc(why) : costLabel('tailor', eT)}</span></div></div>` : ''}
    ${busy || (ST.busy === 'revise' && ST.busyKey === J.key) ? busyCard((busy ? 'tailor:' : 'revise:') + J.key, busy ? ['Reading the posting and your Profile', 'Choosing your strongest facts', 'Writing bullets in your words', 'Checking every fact against your Profile', 'Fitting one page and running the ATS check'] : ['Reading your request and this draft', 'Rewriting the bullets it touches', 'Checking every fact against your Profile', 'Fitting one page and running the ATS check'], usesPro('tailor') ? 90 : 45, 3) : ''}
    ${openCheck(n, J)}
    <div class="rs-split" data-pane="${pane}">
      <div class="rs-left">
        <div class="rs-tabbar"><div class="rs-seg rs-tabs" role="tablist" aria-label="Resume tools">${tab('edit', 'Edit')}${tab('review', 'Review', reviewBadge[0], reviewBadge[1])}${a ? tab('ask', 'Ask Claude') : ''}${tab('page', 'Page')}</div></div>
        <div class="rs-pane" id="rsp-edit" role="tabpanel" aria-labelledby="rst-edit" ${pane === 'edit' ? '' : 'hidden'}>
          ${unv || nq ? `<button type="button" class="rs-flag" data-rspane="review"><span class="rs-badge warn issue">${unv + nq}</span> ${[unv ? plural(unv, 'item') + ' not backed by your Profile' : '', nq ? plural(nq, 'question') + ' from Claude' : ''].filter(Boolean).join(' · ')}<span class="grow"></span>Review ›</button>` : ''}
          <div class="rs-editw" id="rsEditW">${rsEditor(ST.model)}</div>
        </div>
        <div class="rs-pane" id="rsp-review" role="tabpanel" aria-labelledby="rst-review" ${pane === 'review' ? '' : 'hidden'}>
          <div id="rsScore">${scorePanel()}</div>
          <div id="rsTodo">${unv ? checkList() : ''}${nq ? questionList(n.questions) : ''}</div>
          ${n && (n.changes || []).length ? `<details class="why rs-notes"><summary>What Claude changed (${n.changes.length})</summary><ul class="jb-ul">${n.changes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
            ${(n.keywordsSkipped || []).length ? `<p class="sub">Left out (not supported by your Profile): ${n.keywordsSkipped.map(esc).join(', ')}. Have one of them? Add it in <button type="button" class="linkbtn" data-goto="sec:skills">Profile › Skills</button>, then update.</p>` : ''}</details>` : ''}
        </div>
        ${a ? `<div class="rs-pane" id="rsp-ask" role="tabpanel" aria-labelledby="rst-ask" ${pane === 'ask' ? '' : 'hidden'}>${revisePanel(J, a, canTailor, why)}</div>` : ''}
      </div>
      <aside class="rs-right" aria-label="The page"><div class="rs-sticky">
        <div class="rs-ptool"><span id="rsFit">${fitText()}</span><span class="grow"></span>
          <div class="rs-seg sm rs-zoom" role="group" aria-label="Zoom"><button type="button" data-rszoom="fit" aria-pressed="${ST.zoom !== 'actual'}">Fit</button><button type="button" data-rszoom="actual" aria-pressed="${ST.zoom === 'actual'}">100%</button></div>
          <div class="dlpair" role="group" aria-label="Download"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-jb="docx">.docx</button><button type="button" data-jb="pdf">.pdf</button></div><button class="btn sm ghost" type="button" data-jb="copy">Copy text</button></div>
        <div id="rsPageNote">${pageNote()}</div>
        <div class="rs-canvas${ST.zoom === 'actual' ? ' actual' : ''}"><div id="rsPaper" class="rs-paper">${paper(ST.model, ST.fit && ST.fit.size)}</div></div>
        <p class="sub pv-tip">Click a line on the page to edit it.</p></div></aside>
    </div></section>
    ${stepNav(J, 'overview', [['apply', false, 'Skip to Apply'], ['letter', true]])}`;
}
