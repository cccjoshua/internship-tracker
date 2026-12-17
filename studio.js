/* Studio: Profile page, Job details (Claude analysis + match), Resume editor with export, and the Claude API settings.
   Loaded after app.js; uses its internals through window.IAT. Every Claude call is a button press, shows its estimated cost
   first, and its result is cached on the server, so viewing a job again costs nothing. */
(function () {
'use strict';
const I = window.IAT, C = window.IATCore;
const { $, $$, esc } = I;
const money = (c) => c === null || c === undefined ? '—' : c < 0.01 ? '$' + c.toFixed(4) : '$' + c.toFixed(2);
const sid = () => Math.random().toString(36).slice(2, 8);
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const TRACKS = ['SWE', 'DE', 'DA', 'DS', 'BIE'];

/* Drawn icons (16px grid, 1.5 stroke, currentColor): one family for every small control. */
const svgI = (d, label) => `<svg class="ic" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  up: svgI('<path d="M4 10l4-4 4 4"/>'), down: svgI('<path d="M4 6l4 4 4-4"/>'), x: svgI('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>'),
  eye: svgI('<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>'),
  eyeOff: svgI('<path d="M2 2l12 12M6.6 3.7A6.9 6.9 0 0 1 8 3.5c4.1 0 6.5 4.5 6.5 4.5a11 11 0 0 1-1.9 2.4M10.1 10.6A2 2 0 0 1 6.9 7.4M4.2 5.1A11 11 0 0 0 1.5 8s2.4 4.5 6.5 4.5c.9 0 1.8-.2 2.5-.6"/>'),
  dl: svgI('<path d="M8 2.5v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10"/>'),
};
/* ---------- server calls ---------- */
/* The page talks only to the local server; when it is down every call fails the same way, so say so plainly. */
const OFFLINE_MSG = 'Can’t reach the tracker server on your Mac. It restarts by itself within a minute; if it doesn’t, run python3 server.py in the internship-tracker folder.';
async function api(method, path, body) {
  try { return await api0(method, path, body); }
  catch (e) { if (e instanceof TypeError && !e.status) { const x = new Error(OFFLINE_MSG); x.offline = true; throw x; } throw e; }
}
async function api0(method, path, body) {
  const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  let d = null; try { d = await r.json(); } catch (_) { /* empty */ }
  if (!r.ok) { const e = new Error((d && d.error) || `Request failed (${r.status})`); e.status = r.status; e.data = d; throw e; }
  return d;
}
const AI = { status: null };
async function refreshStatus() { try { AI.status = await api('GET', 'api/ai/status'); } catch (_) { AI.status = null; } }
const aiReady = () => !!(AI.status && AI.status.configured);
const prov = (task) => (AI.status && AI.status.config.providers && AI.status.config.providers[task]) || 'api';
const ccOK = () => { const c = AI.status && AI.status.claudeCode; return !!(c && c.found && c.loggedIn && c.subscription); };
/* Can this task run? Claude Pro needs Claude Code signed in (or the API as fallback); the API needs a key. */
const ready = (task) => !!(AI.status && AI.status.stub) || (prov(task) === 'pro' ? (ccOK() || (AI.status.config.fallback && aiReady())) : aiReady());
const usesPro = (task) => prov(task) === 'pro' && ccOK();
function costLabel(task, e) { return usesPro(task) ? `${esc(modelName(task))} · Claude Pro · no API cost` : `${esc(modelName(task))} · ≈ ${money(e)}`; }
const notReadyTip = (task) => prov(task) === 'pro' ? 'Claude Code is not signed in with your Claude plan (Settings › Claude API)' : 'Add an API key in Settings › Claude API';
/* Toast text for a finished call: what it cost, or that Claude Pro did it. */
function usedText(u) {
  if (!u) return '';
  if (u.provider === 'stub') return 'stub answer · no Claude call';
  if (u.provider === 'pro') return `via Claude Pro · no API cost (≈ ${money(u.apiEquivalent)} on the API)`;
  return `${money(u.cost)}${u.fellBack ? ' on the API (Claude Pro was unavailable)' : ''}`;
}
function est(task, inTok, outTok) {
  const st = AI.status; if (!st) return null;
  const p = st.prices[st.config.models[task]]; if (!p) return null;
  return (inTok * p[0] + outTok * p[1]) / 1e6;
}
const modelName = (task) => { const st = AI.status; if (!st) return ''; const m = st.config.models[task]; return st.modelLabels[m] || m; };

/* ---------- profile ---------- */
const P = { data: null, rev: 0, t: null, saving: false, server: true };
function blankProfile() {
  return {
    v: 1, basics: { name: '', email: '', phone: '', location: '', linkedin: '', github: '', website: '' },
    preferences: { headline: '', jobTypes: ['Internship'], terms: 'Summer 2027', regions: ['United States'], workMode: 'any', industries: '', companySize: '', compensation: '',
      /* Facts about you start unknown (null / ''), never pre-filled: the fit score treats unknown as "to confirm". */
      availability: '', graduation: '', degreePursuing: '', degreesHeld: [], yearsExperience: '', needsSponsorship: null, cptOpt: null, usCitizen: null, stemOpt: null, workCountries: '', authStatement: '' },
    education: [], experience: [], projects: [], leadership: [], skills: [], notYet: [], certifications: [], languages: '', additional: [],
    resumeRules: [], tracks: Object.fromEntries(TRACKS.map((t) => [t, { leadWith: '' }])), openQuestions: [], resumeFileName: 'Resume_[Company]', resumeActivities: 'auto', resumeGpa: 'show',
    coverLetter: { samples: [], availability: '', signoff: 'Sincerely,', signature: '', rules: [] }, coverLetterFileName: '',
  };
}
const triText = (v) => v === true ? 'yes' : v === false ? 'no' : 'not set';
/* Yes / No / Not set, so an unanswered question stays unknown instead of defaulting to "no". */
function tri(path, label, v) {
  const val = v === true ? 'yes' : v === false ? 'no' : '';
  return `<label class="tri"><span>${esc(label)}</span><select data-pf="${path}" data-pft="tri">${[['', 'Not set'], ['yes', 'Yes'], ['no', 'No']].map(([k, t]) => `<option value="${k}" ${val === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
}
function normProfile(p) {
  const b = blankProfile(); p = p || {};
  const out = Object.assign(b, p, { basics: Object.assign(b.basics, p.basics || {}), preferences: Object.assign(b.preferences, p.preferences || {}), tracks: Object.assign(b.tracks, p.tracks || {}),
    coverLetter: Object.assign(b.coverLetter, p.coverLetter || {}) });
  if (!out.coverLetterFileName) out.coverLetterFileName = (out.resumeFileName || 'Resume_[Company]').replace(/Resume/, 'Cover_Letter');
  for (const k of ['education', 'experience', 'projects', 'leadership']) out[k] = (out[k] || []).map((e) => Object.assign({ id: k[0] + sid(), points: [] }, e, { points: (e.points || []).map((x) => Object.assign({ id: (e.id || k) + '.' + sid(), text: '', kind: 'fact', confirm: false }, x)) }));
  out.skills = (out.skills || []).map((s) => Object.assign({ id: 's' + sid(), label: '', value: '' }, s));
  return out;
}
async function loadProfile() {
  try { const d = await api('GET', 'api/profile'); P.server = true; P.data = normProfile(d); P.rev = d ? +d.rev || 0 : 0; P.base = I.clone(P.data); }
  catch (_) { P.server = false; try { P.data = normProfile(JSON.parse(localStorage.getItem('iat-profile') || 'null')); } catch (e) { P.data = normProfile(null); } }
}
function saveProfile(now) {
  clearTimeout(P.t); setPfState('Saving…');
  P.t = setTimeout(async () => {
    if (!P.server) { try { localStorage.setItem('iat-profile', JSON.stringify(P.data)); setPfState('Saved in this browser'); } catch (_) { setPfState('Could not save', true); } return; }
    try {
      let r, sent = I.clone(P.data);
      try { r = await api('PUT', 'api/profile', { profile: sent, baseRev: P.rev }); }
      catch (e) {
        if (e.status !== 409) throw e;
        /* Another tab saved first: merge field by field (both sides' changes kept; where both changed the same field, yours wins). */
        const theirs = normProfile((e.data && e.data.profile) || {}), m = C.mergeDeep(P.base || {}, sent, theirs);
        P.data = normProfile(m.merged); P.rev = +((e.data && e.data.profile) || {}).rev || 0; sent = I.clone(P.data);
        r = await api('PUT', 'api/profile', { profile: sent, baseRev: P.rev });
        I.toast(m.conflicts ? `Profile merged with another tab · ${m.conflicts} field${m.conflicts > 1 ? 's' : ''} changed in both: yours kept` : 'Profile merged with changes from another tab');
        if (I.route() === 'profile') rerenderKeepFocus();
      }
      P.rev = r.rev; P.data.updatedAt = r.updatedAt; P.base = sent; setPfState('Saved · ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
    } catch (e) { setPfState('Not saved: ' + e.message, true); }
  }, now ? 0 : 700);
}
function setPfState(t, warn) { const el = $('#pfState'); if (el) { el.textContent = t; el.classList.toggle('warn', !!warn); } }

/* Text boxes that grow with their content. */
function autosize(el) { if (window.IATFit) window.IATFit.fit(el); }
const autosizeAll = (root) => { if (window.IATFit) window.IATFit.watch(root || document); };
document.addEventListener('toggle', (e) => { if (e.target.tagName === 'DETAILS' && e.target.open) autosizeAll(e.target); }, true);

/* Path helpers: "experience.2.points.1.text" */
function getPath(o, path) { return path.split('.').reduce((x, k) => (x == null ? x : x[k]), o); }
function setPath(o, path, v) { const ks = path.split('.'); const last = ks.pop(); const t = ks.reduce((x, k) => x[k], o); t[last] = v; }

const ENTRY = {
  education: { title: 'Education', add: 'Add school', fields: [['org', 'School'], ['location', 'Location'], ['degree', 'Degree'], ['start', 'Start'], ['end', 'End or expected'], ['gpa', 'GPA / rank'], ['coursework', 'Coursework', 'full']], pointName: 'Detail line' },
  experience: { title: 'Experience', add: 'Add job', fields: [['org', 'Company'], ['title', 'Job title'], ['location', 'Location'], ['team', 'Team / department'], ['start', 'Start'], ['end', 'End'], ['tech', 'Tech used', 'full'], ['letterName', 'Name in cover letters <span class="hint">one fixed name, used every time</span>', 'full']], pointName: 'Point' },
  projects: { title: 'Projects', add: 'Add project', fields: [['name', 'Project name'], ['context', 'Role / context'], ['start', 'Start'], ['end', 'End'], ['tech', 'Tech used', 'full'], ['link', 'Link', 'full'], ['letterName', 'Name in cover letters <span class="hint">one fixed name, used every time</span>', 'full']], pointName: 'Point' },
  leadership: { title: 'Leadership & activities', add: 'Add activity', fields: [['org', 'Organization'], ['title', 'Role'], ['location', 'Location'], ['start', 'Start'], ['end', 'End'], ['letterName', 'Name in cover letters <span class="hint">one fixed name, used every time</span>', 'full']], pointName: 'Point' },
};
const entryName = (k, e) => (k === 'projects' ? e.name : k === 'education' ? e.org : [e.title, e.org].filter(Boolean).join(' · ')) || 'Untitled';
function completeness(p) {
  const b = p.basics, pr = p.preferences, S = I.S.settings;
  const checks = [['Name', b.name], ['Email', b.email], ['Phone', b.phone], ['LinkedIn', b.linkedin], ['Graduation date', pr.graduation], ['Target tracks', S.targets.length],
    ['Preferred places', S.places.length], ['Education', p.education.length], ['Experience or projects', p.experience.length + p.projects.length], ['Skills (3+ lines)', p.skills.filter((s) => s.value).length >= 3],
    ['Resume bullets', [...p.experience, ...p.projects].some((e) => e.points.some((x) => x.kind === 'bullet'))], ['Track playbook', TRACKS.some((t) => (p.tracks[t] || {}).leadWith)]];
  const missing = checks.filter(([, ok]) => !ok).map(([l]) => l);
  const confirm = ['education', 'experience', 'projects', 'leadership'].reduce((n, k) => n + p[k].reduce((m, e) => m + e.points.filter((x) => x.confirm).length, 0), 0);
  return { pct: Math.round((checks.length - missing.length) / checks.length * 100), total: checks.length, missing, confirm };
}
/* Profile is facts about you and what you want; Settings is how the app works (DESIGN.md §21). Grouped: about you,
   what goes on a resume, how resumes and letters are written, your file. */
const PF_SECTIONS = [['basics', 'Basics'], ['prefs', 'What I am looking for'], ['auth', 'Work authorization'], ['education', 'Education', 1], ['experience', 'Experience'], ['projects', 'Projects'], ['leadership', 'Leadership'], ['skills', 'Skills'], ['rules', 'Resume rules', 1], ['cover', 'Cover letters'], ['tools', 'Import / export', 1]];
/* Identifiers and short values stay single-line; everything else wraps (DESIGN.md §13). */
const NOWRAP = /(phone|email|linkedin|github|website|link|FileName|\.start|\.end|gpa|graduation|signoff)$/i;
const fld = (path, label, o = {}) => {
  const v = getPath(P.data, path); const id = 'pf-' + path.replace(/\./g, '-');
  const wrap = !o.area && !o.input && !o.nowrap && !NOWRAP.test(path);
  const input = o.area ? `<textarea id="${id}" class="auto" rows="${o.rows || 2}" data-pf="${path}"${o.type ? ` data-pft="${o.type}"` : ''} placeholder="${esc(o.ph || '')}">${esc(o.type === 'lines' ? (v || []).join('\n') : v)}</textarea>`
    : wrap ? `<textarea id="${id}" class="auto one" rows="1" data-pf="${path}"${o.type ? ` data-pft="${o.type}"` : ''} placeholder="${esc(o.ph || '')}">${esc(v)}</textarea>`
    : `<input id="${id}" type="${o.input || 'text'}" data-pf="${path}"${o.type ? ` data-pft="${o.type}"` : ''} value="${esc(v)}" placeholder="${esc(o.ph || '')}"${o.step ? ` step="${o.step}"` : ''}>`;
  return `<label class="field ${o.cls || ''}"><span>${label}${o.hint ? ` <span class="hint">${o.hint}</span>` : ''}</span>${input}</label>`;
};
const checks = (path, options) => { const cur = getPath(P.data, path) || []; return `<div class="checks">${options.map((o) => `<label><input type="checkbox" data-pf-in="${path}" value="${esc(o)}" ${cur.includes(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`; };

function pointRow(k, i, j, x, n) {
  const base = `${k}.${i}.points.${j}`, b = x.kind === 'bullet';
  return `<li class="pt ${x.confirm ? 'pt-c' : ''}" data-pt="${esc(x.id)}">
    <button type="button" class="pt-k ${b ? 'bullet' : 'fact'}" data-pfa="kind:${base}:${b ? 'fact' : 'bullet'}" title="${b ? 'Resume-ready bullet: goes on resumes as written' : 'Background fact: Claude may use it to write bullets'} · click to switch" aria-label="${b ? 'Bullet' : 'Fact'}; switch to ${b ? 'fact' : 'bullet'}">${b ? 'Bullet' : 'Fact'}</button>
    <textarea class="auto" rows="1" data-pf="${base}.text" aria-label="${b ? 'Bullet' : 'Fact'} text">${esc(x.text)}</textarea>
    <div class="pt-acts"><label class="pt-cf${x.confirm ? ' on' : ''}" title="Untick when this still needs checking: unconfirmed points are never sent to Claude or put on a resume"><input type="checkbox" data-pf="${base}.confirm" data-pft="inv" ${x.confirm ? '' : 'checked'}>${x.confirm ? 'Unconfirmed' : 'Confirmed'}</label>
      <span class="pt-id" title="Source id Claude cites">${esc(x.id)}</span>
      <button class="btn icon sm ghost" type="button" data-pfa="mvp:${k}:${i}:${j}:-1" aria-label="Move up" ${j ? '' : 'disabled'}>${IC.up}</button><button class="btn icon sm ghost" type="button" data-pfa="mvp:${k}:${i}:${j}:1" aria-label="Move down" ${j < n - 1 ? '' : 'disabled'}>${IC.down}</button>
      <button class="btn icon sm ghost danger" type="button" data-pfa="delp:${k}:${i}:${j}" aria-label="Delete point">${IC.x}</button></div></li>`;
}
function entryCard(k, e, i, n) {
  const d = ENTRY[k], open = !!(P.open && P.open[e.id]);
  const nb = e.points.filter((x) => x.kind === 'bullet').length, nc = e.points.filter((x) => x.confirm).length;
  return `<details class="pf-entry${e.hidden ? ' off' : ''}" data-eid="${esc(e.id)}" ${open ? 'open' : ''}><summary><b>${esc(entryName(k, e))}</b><span class="sub">${esc([e.start, e.end].filter(Boolean).join(' – '))}</span>
      <span class="cnt">${plural(nb, 'bullet')}${e.points.length - nb ? ` · ${plural(e.points.length - nb, 'fact')}` : ''}${nc ? ` · <span class="warn-t">${nc} to confirm</span>` : ''}</span>${e.hidden ? '<span class="chip tag">Hidden from Claude</span>' : e.master === false ? '<span class="chip tag">Not on master</span>' : ''}</summary>
    <div class="pf-ebody"><div class="dgrid">${d.fields.map(([f, l, cls]) => fld(`${k}.${i}.${f}`, l, { cls })).join('')}
      ${k === 'education' ? `<label class="field"><span>Level</span><select data-pf="${k}.${i}.level">${['Bachelor', 'Master', 'PhD', 'Associate', 'Other'].map((x) => `<option ${e.level === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}</div>
      ${k !== 'education' ? `<div class="field"><span>Best for tracks <span class="hint">used to order entries on a base resume</span></span>${(() => { const cur = e.bestFor || []; return `<div class="checks sm">${TRACKS.map((t) => `<label><input type="checkbox" data-pf-in="${k}.${i}.bestFor" value="${t}" ${cur.includes(t) ? 'checked' : ''}> ${t}</label>`).join('')}</div>`; })()}</div>` : ''}
      <div class="field"><span>${d.pointName}s <span class="hint">Bullets go on resumes as written; facts are details Claude may use to write new bullets.</span></span>
        <ul class="pts">${e.points.map((x, j) => pointRow(k, i, j, x, e.points.length)).join('')}</ul>
        <div class="row"><button class="btn sm" type="button" data-pfa="addp:${k}:${i}:bullet">+ Bullet</button><button class="btn sm ghost" type="button" data-pfa="addp:${k}:${i}:fact">+ Fact</button></div></div>
      <div class="row pf-eacts"><span class="mono pt-id">id ${esc(e.id)}</span><span class="grow"></span>
        <label class="switch" title="Include on the free master resume"><input type="checkbox" data-pf="${k}.${i}.master" data-pft="bool" ${e.master !== false ? 'checked' : ''}> On master resume</label>
        <button class="btn sm ghost" type="button" data-pfa="hide:${k}:${i}" title="Hidden entries are left off every resume and never sent to Claude">${e.hidden ? 'Show to Claude' : 'Hide from Claude'}</button>
        <button class="btn sm ghost" type="button" data-pfa="mve:${k}:${i}:-1" ${i ? '' : 'disabled'}>Move up</button><button class="btn sm ghost" type="button" data-pfa="mve:${k}:${i}:1" ${i < n - 1 ? '' : 'disabled'}>Move down</button>
        <button class="btn sm ghost danger" type="button" data-pfa="dele:${k}:${i}">Delete</button></div></div></details>`;
}
const plural = I.plural;

/* ---------- jump links: every "check this" or "confirm this" note links to the exact place to fix it ----------
   data-goto="pt:<point id>"    the Profile point (entry opened, text focused)
   data-goto="ent:<entry id>"   a Profile entry
   data-goto="fact:<entry id>"  a new, empty fact in that Profile entry, ready to type
   data-goto="fld:<path>"       a Profile field;  data-goto="sec:<section>"  a Profile section
   data-goto="bul:<bullet id>"  a bullet in this job's resume editor;  data-goto="ck"  the resume checklist
   data-goto="rs:<path>"        any field of this job's resume editor (data-rs), from a click on the page preview */
const PT_SECS = ['education', 'experience', 'projects', 'leadership'];
const GOTO = { pending: null };
function findPoint(id) {
  for (const k of PT_SECS) for (let i = 0; i < ((P.data && P.data[k]) || []).length; i++) { const e = P.data[k][i], j = e.points.findIndex((x) => x.id === id); if (j >= 0) return { k, i, j, e, x: e.points[j] }; }
  return null;
}
function findEntry(id) {
  for (const k of PT_SECS) { const i = ((P.data && P.data[k]) || []).findIndex((e) => e.id === id); if (i >= 0) return { k, i, e: P.data[k][i] }; }
  return null;
}
/* The Profile entry a resume entry was written from: the entry of any of its bullets' cited points, else by name. */
function profileEntryOf(resEntry) {
  for (const b of (resEntry && resEntry.bullets) || []) for (const id of String(b.src || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    const pt = findPoint(id); if (pt) return pt.e;
    const en = findEntry(id.split('.')[0]); if (en) return en.e;
  }
  const t = String((resEntry && resEntry.title) || '').toLowerCase();
  for (const k of PT_SECS) for (const e of (P.data && P.data[k]) || []) { const n = String(e.org || e.name || '').toLowerCase(); if (n && t.startsWith(n.split(',')[0])) return e; }
  return null;
}
const secOfEntry = (e) => PT_SECS.find((k) => ((P.data && P.data[k]) || []).includes(e)) || 'experience';
/* A Claude question starts with "[entry id]" (newer answers); older ones are matched by the entry's name. */
function questionTarget(q) {
  const m = /^\s*\[([\w.-]+)\]\s*/.exec(q || ''), text = m ? q.slice(m[0].length) : q;
  let en = m && m[1] !== 'new' ? findEntry(m[1]) : null;
  if (!en) for (const k of PT_SECS) ((P.data && P.data[k]) || []).forEach((e, i) => { const n = String(e.org || e.name || '').split(/[,(–]/)[0].trim(); if (!en && n.length > 3 && text.toLowerCase().includes(n.toLowerCase())) en = { k, i, e }; });
  /* Not about one entry: point at the Profile field or section where the answer belongs. */
  const t = text.toLowerCase();
  const alt = /linkedin/.test(t) ? ['fld:basics.linkedin', 'Profile › Basics'] : /github/.test(t) ? ['fld:basics.github', 'Profile › Basics'] : /phone|email|website|portfolio/.test(t) ? ['sec:basics', 'Profile › Basics']
    : /course|class|coursework|gpa|degree/.test(t) ? ['sec:education', 'Profile › Education'] : /sponsor|visa|authori[sz]|citizen|cpt|opt\b/.test(t) ? ['sec:auth', 'Profile › Work authorization']
      : /\b(used|tools?|skills?|languages?|frameworks?|library|platforms?|know|statistics?|statistical|experience with)\b/.test(t) ? ['sec:skills', 'Profile › Skills'] : ['sec:projects', 'Profile › Projects'];
  return { text, en, alt };
}
function questionList(qs, closeDialog) {
  return `<div class="notice fix"><div class="fix-b"><b>Claude needs ${qs.length > 1 ? 'these facts' : 'this fact'} from you</b><span class="sub">Write the answer in your Profile so the next update can use it. Each button opens the right entry with a new fact ready to type.</span>
    <ul class="fixlist">${qs.map((q) => { const { text, en, alt } = questionTarget(q); return `<li><span class="fix-w"><span class="fix-t">${esc(text)}</span></span><span class="fix-a">${en ? `<button class="btn sm" type="button" data-goto="fact:${esc(en.e.id)}" ${closeDialog ? 'data-close' : ''}>Answer in ${esc(entryName(en.k, en.e))}</button>` : `<button class="btn sm ghost" type="button" data-goto="${alt[0]}" ${closeDialog ? 'data-close' : ''}>Answer in ${esc(alt[1])} ›</button>`}</span></li>`; }).join('')}</ul></div></div>`;
}
const cssq = (x) => (window.CSS && CSS.escape ? CSS.escape(x) : String(x).replace(/["\\]/g, '\\$&'));
function goTo(target) {
  const i = target.indexOf(':'), kind = i < 0 ? target : target.slice(0, i), arg = i < 0 ? '' : target.slice(i + 1);
  const go = (hash) => { if (location.hash === hash) I.render(); else location.hash = hash; };
  if (kind === 'pt' || kind === 'ent' || kind === 'fact') {
    const hit = kind === 'pt' ? findPoint(arg) : findEntry(arg);
    if (!hit) { I.toast(kind === 'pt' ? 'That fact is no longer in your Profile.' : 'That entry is no longer in your Profile.'); return go('#profile'); }
    P.open = Object.assign({}, P.open, { [hit.e.id]: true });
    if (kind === 'fact') {
      hit.e.points.push({ id: `${hit.e.id}.${sid().slice(0, 3)}`, text: '', kind: 'fact', confirm: false });
      saveProfile(); GOTO.pending = { sel: `[data-pf="${hit.k}.${hit.i}.points.${hit.e.points.length - 1}.text"]`, focus: true };
    } else GOTO.pending = kind === 'pt' ? { sel: `[data-pt="${cssq(arg)}"]`, focus: 'textarea' } : { sel: `.pf-entry[data-eid="${cssq(arg)}"]` };
    rProfile.scrolled = true; return go('#profile/' + hit.k);
  }
  if (kind === 'fld') { GOTO.pending = { sel: '#pf-' + arg.replace(/\./g, '-'), focus: true }; rProfile.scrolled = true; return go('#profile/' + (arg.startsWith('basics') ? 'basics' : /^preferences\.(needsSponsorship|cptOpt|usCitizen|stemOpt|workCountries|authStatement)/.test(arg) ? 'auth' : 'prefs')); }
  if (kind === 'el') { GOTO.pending = { sel: arg, focus: true }; rProfile.scrolled = true; return go('#profile/prefs'); }
  if (kind === 'sec') { GOTO.pending = { sel: '#s-' + arg }; rProfile.scrolled = true; return go('#profile/' + arg); }
  if (kind === 'rskills' && JOB && ST.model) {
    const sk = ST.model.sections.find((x) => x.kind === 'skills'); if (sk) ST.sec[sk.id] = true;
    ST.pane = 'edit';
    GOTO.pending = { sel: sk ? `.rs-sec[data-sid="${cssq(sk.id)}"]` : '#studio', focus: '[data-rs$=".value"]' };
    return go(`#job/${encodeURIComponent(JOB.id)}/resume`);
  }
  /* A field of the resume editor by its path (data-rs), from a click on the page preview. */
  if (kind === 'rs' && JOB) {
    ST.pane = 'edit';
    const m = /^sections\.(\d+)/.exec(arg), sct = m && ST.model && ST.model.sections[+m[1]]; if (sct) ST.sec[sct.id] = true;
    GOTO.pending = { sel: `#rsEditW [data-rs="${cssq(arg)}"]`, focus: true, self: true };
    return go(`#job/${encodeURIComponent(JOB.id)}/resume`);
  }
  if ((kind === 'bul' || kind === 'ck') && JOB) {
    ST.pane = kind === 'bul' ? 'edit' : 'review';
    if (kind === 'bul' && ST.model) for (const sct of ST.model.sections) if ((sct.entries || []).some((e) => (e.bullets || []).some((b) => b.id === arg))) ST.sec[sct.id] = true;
    GOTO.pending = kind === 'bul' ? { sel: `[data-bid="${cssq(arg)}"]`, focus: 'textarea' } : { sel: '#rsTodo', open: true };
    return go(`#job/${encodeURIComponent(JOB.id)}/resume`);
  }
}
/* Switch the resume page's left side without re-rendering (the editor keeps its scroll and focus). */
function setPane(k) {
  const sp = $('.rs-split'); if (!sp || !$('#rsp-' + k) && k !== 'page') return;
  ST.pane = k; sp.dataset.pane = k;
  $$('.rs-tabs [data-rspane]').forEach((b) => { const on = b.dataset.rspane === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  $$('.rs-pane').forEach((p) => { p.hidden = p.id !== 'rsp-' + k; });
  if (k === 'page') fitPaper();
  const left = $('.rs-left'); if (left && left.getBoundingClientRect().top < 0) left.scrollIntoView({ block: 'start' });
}
document.addEventListener('keydown', (e) => {
  const t = e.target.closest && e.target.closest('.rs-tabs [data-rspane]'); if (!t || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  const all = $$('.rs-tabs [data-rspane]').filter((b) => b.offsetParent !== null), i = all.indexOf(t);
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
  e.preventDefault(); all[n].focus(); setPane(all[n].dataset.rspane);
});
/* Editor ↔ page: focusing a bullet marks its lines on the page and brings them into view. */
document.addEventListener('focusin', (e) => {
  const li = e.target.closest && e.target.closest('#rsEditW [data-bid]'), f = !li && e.target.closest && e.target.closest('#rsEditW [data-rs]');
  $$('#rsPaper .pv-hit.cur').forEach((r) => r.classList.remove('cur'));
  const key = li ? 'bul:' + li.dataset.bid : f ? 'rs:' + f.dataset.rs : ''; if (!key) return;
  const rs = $$(`#rsPaper .pv-hit[data-goto="${cssq(key)}"]`), r = rs[0], box = $('.rs-right .rs-sticky'); if (!r || !box) return;
  rs.forEach((x) => x.classList.add('cur'));
  const a = r.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (a.top < b.top + 40 || a.bottom > b.bottom - 20) box.scrollBy({ top: a.top - b.top - b.height / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});
function applyGoto() {
  const g = GOTO.pending; if (!g) return;
  const el = $(g.sel); if (!el) return;
  GOTO.pending = null;
  if (g.open) el.querySelectorAll('details').forEach((d) => { d.open = true; });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Scroll after the frame that switches panes: an earlier scroll (the pane's own "back to top") would cancel a smooth one,
     leaving the field at the bottom edge of the window. Centered, so the line and its neighbours are readable. */
  const box = g.self ? el : el.closest('li, .pf-entry, .field, section') || el;
  box.classList.remove('goto-flash'); void box.offsetWidth; box.classList.add('goto-flash');
  /* Focus first (without scrolling), then scroll: a focus change while a smooth scroll runs cancels it, which left the
     field at the bottom edge of the window. The short wait lets the click that started this finish moving focus. */
  const f = g.focus === true ? el : g.focus ? el.querySelector(g.focus) : null;
  setTimeout(() => {
    if (f) { f.focus({ preventScroll: true }); if (f.setSelectionRange && typeof f.value === 'string') f.setSelectionRange(f.value.length, f.value.length); }
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }, 60);
}
/* Everything in the Profile that still needs you: unconfirmed points (never sent to Claude until confirmed). */
function toConfirm(p) {
  const out = [];
  for (const k of PT_SECS) (p[k] || []).forEach((e, i) => e.points.forEach((x, j) => { if (x.confirm) out.push({ k, i, j, e, x }); }));
  return out;
}
const MISSING_GOTO = { 'Name': 'fld:basics.name', 'Email': 'fld:basics.email', 'Phone': 'fld:basics.phone', 'LinkedIn': 'fld:basics.linkedin', 'Graduation date': 'fld:preferences.graduation',
  'Target tracks': 'sec:prefs', 'Preferred places': 'el:#p-places', 'Education': 'sec:education', 'Experience or projects': 'sec:experience', 'Skills (3+ lines)': 'sec:skills', 'Resume bullets': 'sec:experience', 'Track playbook': 'sec:rules' };

function rProfile() {
  if (!P.data) return '<p class="empty">Loading your profile…</p>';
  const p = P.data, pr = p.preferences, S = I.S.settings, cm = completeness(p);
  /* One section at a time (like Settings): the page stays short, and every "fix this" link opens the right one. */
  const want = location.hash.split('/')[1], active = PF_SECTIONS.some(([k]) => k === want) ? want : 'basics';
  const sec = (id, title, sub, body) => `<section class="panel" id="s-${id}" ${id === active ? '' : 'hidden'}><h2>${title}${sub ? ` <small>${sub}</small>` : ''}</h2>${body}</section>`;
  const mine = new Set(S.mySkills);
  return `<div class="settings pf">
  <nav class="stoc" aria-label="Profile sections">${PF_SECTIONS.map(([k, l, gap]) => { const n = PT_SECS.includes(k) ? (p[k] || []).reduce((m, e) => m + e.points.filter((x) => x.confirm).length, 0) : 0; return `${gap ? '<span class="stoc-gap" aria-hidden="true"></span>' : ''}<a href="#profile/${k}" data-pftoc="${k}"${k === active ? ' aria-current="page"' : ''}>${l}${n ? ` <span class="toc-n" title="${n} to confirm">${n}</span>` : ''}</a>`; }).join('')}</nav>
  <div class="sbody">
  <div class="pf-top panel"><div class="pf-status">
    <div><b>${cm.missing.length ? `${cm.total - cm.missing.length} of ${cm.total} essentials filled` : 'All essentials filled'}</b>${cm.confirm ? ` <span class="warn-t">· ${plural(cm.confirm, 'point', 'points')} to confirm</span>` : ''}
      <div class="sub">${cm.missing.length ? 'Missing: ' + cm.missing.map((x) => `<button type="button" class="linkbtn" data-goto="${MISSING_GOTO[x] || 'sec:basics'}">${esc(x)}</button>`).join(', ') + '. ' : ''}This page is the only source of facts for tailored resumes, fit and eligibility checks. Unconfirmed points and hidden entries are never sent to Claude.</div></div>
    <span class="savestate" id="pfState">${P.server ? (p.updatedAt ? 'Saved ' + new Date(p.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not saved yet') : 'Saved in this browser only'}</span></div>
    ${cm.confirm ? (() => { const L = toConfirm(p); return `<details class="pf-todo" ${L.length <= 8 ? 'open' : ''}><summary><b>To confirm (${L.length})</b> <span class="sub">Read each point. If it is true as written, press Confirm. If not, press Edit, fix the wording, then confirm it.</span></summary>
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
    ${(() => { const fromP = S.skillsSource !== 'manual', ps = C.profileCatalogSkills(p, S) || [];
      return fromP ? `<div class="field"><span>Skills the listing scorer looks for <span class="hint">${ps.length} of ${C.SKILL_NAMES.length} · read from the skill lines and entries above, the same skills the per-job fit uses</span></span>
        <div class="ev">${ps.map((k) => `<span class="chip tag">${esc(k)}</span>`).join('') || '<span class="sub">None yet: add skill lines above.</span>'}</div>
        <span class="hint">Add a skill to a skill line or an entry’s tech to count it. <button type="button" class="linkbtn" data-skillsrc="manual">Tick them by hand instead</button></span></div>`
      : `<div class="field"><span>Skills the listing scorer looks for ${I.eff(true)} <span class="hint">${mine.size} of ${C.SKILL_NAMES.length} · ticked by hand · <button type="button" class="linkbtn" data-skillsrc="profile">Read them from this Profile</button></span></span><div class="checks sm">${C.SKILL_NAMES.map((k) => `<label><input type="checkbox" data-skill="${esc(k)}" ${mine.has(k) ? 'checked' : ''}> ${esc(k)}</label>`).join('')}</div></div>`; })()}
    ${fld('notYet', 'Do not claim', { area: true, type: 'lines', rows: 4, hint: 'one per line · never counted as a match and Claude is told not to use them', cls: 'full' })}
    <div class="dgrid">${fld('certifications', 'Certifications', { area: true, type: 'lines', hint: 'one per line' })}${fld('languages', 'Spoken languages')}</div>
    ${fld('additional', 'Additional lines', { area: true, type: 'lines', hint: 'one per line, e.g. military service', cls: 'full' })}`)}

  ${sec('rules', 'Resume rules and track playbook', 'sent to Claude with every tailoring', `
    ${I.resumeVersionsField ? I.resumeVersionsField() : ''}
    ${fld('resumeRules', 'Standing rules', { area: true, type: 'lines', rows: 5, hint: 'one per line', cls: 'full' })}
    <label class="field"><span>Leadership &amp; Activities on the resume</span><select data-pf="resumeActivities">${[['auto', 'Only when it fits and helps (recommended)'], ['always', 'Always include (1–2 entries)'], ['never', 'Never include']].map(([v, l]) => `<option value="${v}" ${(p.resumeActivities || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="hint">For SWE and data internships, recruiters weigh experience, projects and skills far more. With “only when it fits”, this section is the first thing dropped to keep one page.</span></label>
    <label class="field"><span>GPA on resumes</span><select data-pf="resumeGpa">${[['show', 'Show when 3.0 or higher (Rice CCD guide)'], ['hide', 'Hide on every resume']].map(([v, l]) => `<option value="${v}" ${(p.resumeGpa || 'show') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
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
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

/* ---------- jobs ---------- */
const JOBS = new Map(); // key -> { loading, job, resume, error }
const ST = { key: null, model: null, notes: null, fit: null, fitT: null, saveT: null, busy: '', rw: null, paste: false, sec: {}, err: null };
function resolveJob(id) {
  const S = I.S, L = I.scored();
  let app = S.apps.find((a) => a.id === id) || null;
  let l = L.find((x) => x.id === id) || null;
  if (app && !l) l = L.find((x) => (app.listingId && x.id === app.listingId) || (I.urlKey(x.url) && I.urlKey(x.url) === I.urlKey(app.url))) || null;
  if (!app && l && l.dup) app = l.dup;
  if (!app && !l) return null;
  const b = app || l, url = (app && app.url) || (l && l.url) || '';
  return { id, app, l, company: b.company, role: b.role, url, location: (app && app.location) || (l && l.location) || '',
    locations: l ? (l.locations && l.locations.length ? l.locations : [l.location]) : [app.location].filter(Boolean),
    track: (app && app.track) || (l && TRACKS.includes(l.t) && l.t) || C.inferTrack(b.role), // 'Other' when it is none of yours (was: SWE by default) h1b: l ? l.h1b : null, lca: l ? l.lca : null, l0: l,
    deadline: (app && app.deadline) || (l && l.deadline) || '', posted: (l && l.posted) || (app && app.posted) || '', key: I.listingKey({ url, company: b.company, role: b.role }) };
}
const curId = () => decodeURIComponent((location.hash.split('/')[1] || ''));
let JOB = null;
async function loadJob(J) {
  const st = { loading: true }; JOBS.set(J.key, st);
  try { const d = await api('GET', 'api/job?key=' + encodeURIComponent(J.key)); Object.assign(st, d, { loading: false }); }
  catch (e) { Object.assign(st, { loading: false, error: e.message }); }
  if (I.route() === 'job' && JOB && JOB.key === J.key) I.render();
}
const meta = (J) => ({ key: J.key, company: J.company, role: J.role, url: J.url, location: J.location });

/* resume model */
const SEC_TITLE = { summary: 'Summary', education: 'Education', skills: 'Technical Skills', experience: 'Professional Experience', projects: 'Projects', leadership: 'Leadership & Activities' };
/* Standing resume rules applied to every resume, new or saved: the Profile's name in the header, no "Additional"
   section, and Professional Experience directly under Technical Skills. Returns true when it changed something. */
const isAdditional = (s) => s.kind === 'list' && /^additional\b/i.test(String(s.title || '').trim());
/* Resume model v2 (Nov 2026): entries carry "loc" (city, right of the organization); education details are one line
   each; bullets carry "gen" (their text when Claude wrote them, so an edit clears Claude's "unverified" mark).
   normResume() upgrades any older model on load; there is no separate migration step. */
const RESUME_V = 3;
function normResume(m) {
  if (!m || !Array.isArray(m.sections)) return false;
  const sig = () => JSON.stringify([m.v, m.header && m.header.name, m.sections.map((s) => [s.id || s.title, (s.entries || []).map((e) => e.title + '|' + (e.loc || '') + '|' + (e.lines || []).join('|'))])]), before = sig();
  if ((m.v || 1) < 2) {
    for (const s of m.sections) if (s.key === 'education') for (const e of s.entries || []) e.lines = (e.lines || []).flatMap((l) => String(l).split(/\s+\|\s+/)).map((l) => l.trim().replace(/^(Relevant )?Coursework:/, 'Relevant Coursework:')).filter(Boolean);
    m.v = 2;
  }
  if (m.v < 3) {
    /* Bullets written before v2 kept Claude's "unverified" mark forever. Re-check them now: when every cited fact
       exists and the fact check finds nothing, the mark goes. A real problem still shows through factIssues. */
    if (P.data) for (const s of m.sections) for (const e of s.entries || []) for (const b of e.bullets || []) {
      if (!b.unverified || b.gen !== undefined) continue;
      const ids = String(b.src || '').split(',').map((x) => x.trim()).filter(Boolean);
      if (ids.length && ids.every((x) => pointText(x) !== null) && !factIssues(b).length) b.unverified = false;
    }
    m.v = RESUME_V;
  }
  if (P.data && P.data.basics && P.data.basics.name) m.header = Object.assign({}, m.header, { name: P.data.basics.name });
  m.sections = m.sections.filter((s) => !isAdditional(s));
  for (const s of m.sections) for (const e of s.entries || []) {
    if (e.loc || s.key === 'projects' || !e.title) continue;
    const pe = profileEntryOf(e), L = pe && pe.location;
    if (L && e.title.endsWith(', ' + L)) { e.title = e.title.slice(0, -(L.length + 2)); e.loc = L; if (!e.date && e.subdate) { e.date = e.subdate; e.subdate = ''; } }
  }
  const ex = m.sections.findIndex((s) => s.key === 'experience'), sk = m.sections.findIndex((s) => s.kind === 'skills');
  if (ex >= 0 && sk >= 0 && ex !== sk + 1) { const [e] = m.sections.splice(ex, 1); m.sections.splice(m.sections.findIndex((s) => s.kind === 'skills') + 1, 0, e); }
  return sig() !== before;
}
/* Posting keywords this resume really contains (the same matching as the keyword panel, aliases included). The
   preview and the .docx/.pdf exports set them in bold in bullets and the summary. Soft skills are never bolded. */
/* Bold only what a recruiter scans for: the posting's important tools and skills (importance 2-3, required skills
   first), never soft skills or generic words. Returned in priority order; the renderer bolds at most two per bullet. */
function boldTerms(m, keywords, extra, required) {
  const softs = new Set((keywords || []).filter((k) => k.kind === 'soft' || k.kind === 'credential' || k.kind === 'domain').map((k) => C.nk(k.term)));
  const req = new Set((required || []).flatMap((x) => String(x).split('|')).map((x) => C.nk(x.trim())));
  const tech = (keywords || []).filter((k) => (k.kind === 'tool' || k.kind === 'skill' || !k.kind) && (+k.importance || 1) >= 2);
  const more = (extra || []).filter((x) => typeof x === 'string' && !softs.has(C.nk(x)) && !tech.some((k) => C.nk(k.term) === C.nk(x))).map((t) => ({ term: t, importance: 1 }));
  const hit = C.keywordScore(resumeText(m), [...tech, ...more]).hit;
  const rank = (k) => (req.has(C.nk(k.term)) ? 10 : 0) + (+k.importance || 1);
  const forms = [];
  for (const k of hit.slice().sort((x, y) => rank(y) - rank(x))) {
    const key = C.nk(k.term), fs = [String(k.term).trim(), ...Object.entries(C.ALIAS || {}).filter(([, v]) => v === key).map(([a]) => a)];
    for (const f of fs) if (f && f.length >= 2 && !forms.some((x) => x.toLowerCase() === f.toLowerCase()) && !/^(database|data|ml|ai|js|py)$/i.test(f)) forms.push(f);
  }
  return forms;
}
/* Recompute the bold terms of job J's resume from its analysis and Claude's notes; true when they changed. */
function applyBold(m, J) {
  if (!m || !J) return false;
  const st = JOBS.get(J.key), a = st && st.job && st.job.analysis, n = JOB && JOB.key === J.key ? ST.notes : st && st.resume && st.resume.notes;
  if (!a && !(n && (n.keywordsUsed || []).length)) return false;
  const terms = boldTerms(m, a ? a.keywords : [], n && n.keywordsUsed, a ? a.requiredSkills : []);
  if (JSON.stringify(terms) === JSON.stringify(m.bold || [])) return false;
  m.bold = terms; return true;
}
/* Same rule as resume_export.bold_segments: the first two terms (in priority order) found in the text, first occurrence. */
function boldHtml(text, m, limit = 2, metric = false) {
  const terms = m && m.boldKeywords !== false ? (m.bold || []) : [], t = String(text || '');
  /* The bullet's key number (resume_export.metric_span) is bolded too and does not count against the keyword limit. */
  const ms = metric && m && m.boldMetrics !== false ? C.metricSpan(t) : null, spans = ms ? [ms] : [];
  for (const term of terms) {
    if (spans.length - (ms ? 1 : 0) >= limit) break;
    const r = new RegExp('(?<![A-Za-z0-9])' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9+#])', 'i').exec(t);
    if (r && !spans.some(([a, b]) => r.index < b && a < r.index + r[0].length)) spans.push([r.index, r.index + r[0].length]);
  }
  if (!spans.length) return esc(t);
  let out = '', i = 0;
  for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) { out += esc(t.slice(i, a)) + `<b>${esc(t.slice(a, b))}</b>`; i = b; }
  return out + esc(t.slice(i));
}
const dates = (e) => [e.start, e.end].filter(Boolean).join(' – ');
/* Header contact line. A link given twice (GitHub also entered as Website) appears once. */
function contactLine(b) {
  const key = (x) => String(x).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''), seen = new Set();
  return [b.location, b.phone, b.email, b.linkedin, b.github, b.website].filter((x) => x && String(x).trim() && !seen.has(key(x)) && seen.add(key(x))).join(' | ');
}
function baseResume(p, track) {
  /* Everything goes in, but extras start hidden (toggle them on in the editor) so the base resume starts close to one page. */
  const LIMIT = { experience: [6, 2], projects: [4, 3], leadership: [1, 1] }, SHOWN = { experience: 3, projects: 3, leadership: 2 };
  const bullets = (e, k, rank) => e.points.filter((x) => x.kind === 'bullet' && !x.confirm && x.text).map((x, i) => ({ id: sid(), text: x.text, src: x.id, hidden: i >= (rank ? LIMIT[k][1] : LIMIT[k][0]) }));
  const order = (arr) => arr.filter((e) => !e.hidden && e.master !== false).map((e, i) => ({ e, i, s: track && (e.bestFor || []).includes(track) ? 0 : 1 })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.e);
  const ent = (k, e, rank) => k === 'education' ? { id: sid(), title: e.org || '', loc: e.location || '', date: e.end || dates(e), subtitle: e.degree || '', lines: [e.gpa ? 'GPA: ' + e.gpa : '', e.coursework ? 'Relevant Coursework: ' + e.coursework : '', ...e.points.filter((x) => x.kind === 'bullet' && !x.confirm).map((x) => x.text)].filter(Boolean), bullets: [] }
    : k === 'experience' ? { id: sid(), title: e.org || '', loc: e.location || '', date: dates(e), subtitle: [e.title, e.team].filter(Boolean).join(', '), subdate: '', lines: [], bullets: bullets(e, k, rank) }
      : k === 'projects' ? { id: sid(), title: e.name || '', date: dates(e), subtitle: e.context || '', lines: [], bullets: bullets(e, k, rank) }
        : { id: sid(), title: e.org || '', loc: e.location || '', date: dates(e), subtitle: e.title || '', lines: [], bullets: bullets(e, k, rank) };
  const sections = [];
  if (p.preferences.headline) sections.push({ id: sid(), kind: 'summary', title: SEC_TITLE.summary, text: p.preferences.headline, hidden: true });
  const E = (k) => { const list = (k === 'education' ? p[k].filter((e) => !e.hidden && e.master !== false) : order(p[k])).map((e, i) => Object.assign(ent(k, e, i), { hidden: k !== 'education' && i >= SHOWN[k] })); if (list.length) sections.push({ id: sid(), kind: 'entries', key: k, title: SEC_TITLE[k], entries: list }); };
  E('education');
  if (p.skills.length) sections.push({ id: sid(), kind: 'skills', title: SEC_TITLE.skills, lines: p.skills.filter((s) => s.value).map((s) => ({ label: s.label, value: s.value })) });
  E('experience'); E('projects'); E('leadership');
  if ((p.resumeActivities || 'auto') === 'never') sections.forEach((x) => { if (x.key === 'leadership') x.hidden = true; });
  return { v: 1, font: 'serif', size: 10.5, header: { name: p.basics.name, contact: contactLine(p.basics) }, sections };
}
function fromAI(r, p) {
  const sections = [];
  const tidy = (t) => String(t || '').trim().replace(/\s*\.$/, '');
  const ent = (e) => ({ id: sid(), title: e.title, loc: e.location || '', date: e.date, subtitle: e.subtitle, subdate: '', lines: e.lines || [], bullets: (e.bullets || []).map((b) => ({ id: sid(), text: tidy(b.text), gen: tidy(b.text), src: b.source, unverified: !!b.unverified, issues: b.issues || [] })) });
  for (const k of (r.sectionOrder && r.sectionOrder.length ? r.sectionOrder : ['education', 'skills', 'experience', 'projects', 'leadership'])) {
    if (k === 'summary' && r.summary) sections.push({ id: sid(), kind: 'summary', title: SEC_TITLE.summary, text: r.summary });
    else if (k === 'skills' && (r.skills || []).length) sections.push({ id: sid(), kind: 'skills', title: SEC_TITLE.skills, lines: r.skills });
    else if (['education', 'experience', 'projects', 'leadership'].includes(k) && (r[k] || []).length) sections.push({ id: sid(), kind: 'entries', key: k, title: SEC_TITLE[k], entries: r[k].map(ent) });
  }
  const m = { v: RESUME_V, font: (ST.model && ST.model.font) || 'serif', size: (ST.model && ST.model.size) || 10.5, header: { name: p.basics.name, contact: contactLine(p.basics) }, sections };
  if (ST.model && ST.model.boldKeywords === false) m.boldKeywords = false;
  if (ST.model && ST.model.boldMetrics === false) m.boldMetrics = false;
  /* A GPA of 3.0 or higher is shown as its own line (Rice CCD guide), unless Profile › Resume rules › GPA is set to
     Hide: then no GPA or rank line is written on any resume. */
  const hideGpa = p.resumeGpa === 'hide';
  const edu = sections.find((x) => x.key === 'education');
  for (const e of (edu && edu.entries) || []) {
    const pe = (p.education || []).find((x) => x.org && String(e.title || '').toLowerCase().startsWith(String(x.org).toLowerCase())), g = pe && String(pe.gpa || '').trim();
    const val = g && parseFloat(g), scale = g && parseFloat((/\/\s*([\d.]+)/.exec(g) || [])[1] || '4');
    e.lines = (e.lines || []).flatMap((l) => String(l).split(/\s+\|\s+/)).map((l) => l.trim()).filter(Boolean);
    if (hideGpa) e.lines = e.lines.filter((l) => !/\bGPA\b|\bRank \d+\s*\/\s*\d+/i.test(l));
    else if (val && val / scale >= 0.75 && !e.lines.some((l) => /^GPA\b/i.test(l))) e.lines.unshift('GPA: ' + g);
  }
  normResume(m); return m;
}
/* The current page as text for Claude: its sections and entries in order, and each bullet with its Profile source ids,
   so an update edits this page instead of writing a new one. Hidden items are left out. */
function draftText(m) {
  const out = [];
  for (const s of m.sections) {
    if (s.hidden) continue;
    out.push('## ' + s.title);
    if (s.kind === 'summary' && s.text) out.push(s.text);
    for (const l of s.lines || []) if (!l.hidden && l.value) out.push(`- ${l.label}: ${l.value}`);
    for (const x of s.items || []) out.push('- ' + x);
    for (const e of s.entries || []) {
      if (e.hidden) continue;
      out.push('### ' + [e.title, e.loc, e.date].filter(Boolean).join(' | '));
      if (e.subtitle || e.subdate) out.push('_' + [e.subtitle, e.subdate].filter(Boolean).join(' | ') + '_');
      for (const l of e.lines || []) out.push(l);
      /* A bullet the current Profile no longer backs (a fact edited or removed since it was written) is marked, so an
         update never carries an old claim forward. */
      for (const b of e.bullets || []) if (!b.hidden && b.text) { const iss = factIssues(b); out.push(`- ${b.src ? '(' + b.src + ') ' : ''}${b.text}${iss.length ? ` [NOT BACKED by the current Profile: ${iss.join('; ')}]` : ''}`); }
    }
  }
  return out.join('\n');
}
function resumeText(m) {
  const out = [m.header.name, m.header.contact];
  for (const s of m.sections) {
    if (s.hidden) continue;
    out.push(s.title, s.text || '', ...(s.lines || []).filter((l) => !l.hidden).map((l) => `${l.label}: ${l.value}`), ...(s.items || []));
    for (const e of s.entries || []) if (!e.hidden) out.push(e.title, e.subtitle, ...(e.lines || []), ...(e.bullets || []).filter((b) => !b.hidden).map((b) => b.text));
  }
  return out.filter(Boolean).join('\n');
}
function pointText(id) {
  for (const k of ['education', 'experience', 'projects', 'leadership']) for (const e of P.data[k]) { if (e.id === id) return entryFacts(e); for (const x of e.points) if (x.id === id) return x.confirm ? null : x.text; }
  return null;
}
/* What a citation can back, for the truth check (mirrors profile_points in ai.py): a cited point plus its entry's own
   facts (title, dates, team, tech), or a cited entry id (e.g. "rice") with those facts. Letters may also state the
   availability and graduation date from Profile without citing an entry. */
const ENTRY_FACTS = ['title', 'name', 'org', 'degree', 'location', 'start', 'end', 'team', 'context', 'tech', 'coursework'];
const entryFacts = (e) => ENTRY_FACTS.map((k) => e[k]).filter(Boolean).join(' | ');
function sourceText(src, standing) {
  const ids = String(src || '').split(',').map((x) => x.trim()).filter(Boolean), out = [];
  /* A hidden entry is left off new resumes, but its facts are still true: a page that cites it is backed. */
  for (const k of ['education', 'experience', 'projects', 'leadership']) for (const e of P.data[k] || []) {
    if (ids.indexOf(e.id) >= 0) out.push(entryFacts(e));
    for (const x of e.points || []) if (ids.indexOf(x.id) >= 0 && !x.confirm) out.push(x.text, entryFacts(e));
  }
  if (standing) { const pr = P.data.preferences || {}, cl = P.data.coverLetter || {}; out.push(pr.availability, cl.availability, pr.graduation); }
  return out.filter(Boolean).join('\n');
}
/* Issues the token-free check finds in a bullet whose sources exist: numbers, tools or "Led" verbs that the cited facts do not support. */
function factIssues(b) {
  if (!P.data || !b || !b.text) return [];
  return C.factCheck(b.text, sourceText(b.src), C.skillSet(P.data, I.S.settings));
}
/* Claude's own "unverified" mark applies to the wording it wrote; once you edit the bullet only the token-free fact
   check decides (it re-runs on every change, so a fixed bullet clears itself). */
const needsCheck = (b) => (!!b.unverified && (b.gen === undefined || b.gen === b.text)) || factIssues(b).length > 0;
/* Letter paragraphs are checked sentence by sentence. A sentence with no number or tool (thanks, availability) needs no
   source; one that states a checkable fact must be backed by the paragraph's cited Profile facts. */
const SENT = (t) => String(t || '').split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/).map((x) => x.trim()).filter(Boolean);
/* Letter rules checked without tokens; mirrors letter_style_issues in ai.py. */
const L_APH = /\bmatters?\b[^.;]{0,30}\b(?:most|more|only)\b[^.;]{0,15}\b(?:when|if)\b|\bis only (?:useful|valuable|helpful|worth \w+|as good as|as strong as)\b|\bonly (?:works|matters|helps|counts) (?:when|if)\b|\bthat(?:'s| is) what \w+(?: \w+)? (?:is|are) (?:all )?about\b|\bat the end of the day\b|^(?:good|great|real|the best|every good) \w+(?: \w+)? (?:is|are|starts?|begins?|means?)\b/i;
const L_OPEN_BAD = /^(?:your|our|the role|this role|the position|this position|the team|this team|the job|this job|as (?:the|your) (?:posting|job description))\b/i;
const L_OPEN_OK = /\b(?:I|my|My)\b|^Thank you\b/;
const L_COPY = 7, L_URL_SKIP = new Set(['https', 'careers', 'career', 'greenhouse', 'lever', 'workday', 'myworkdayjobs', 'ashbyhq', 'jobs', 'boards', 'apply', 'posting', 'position', 'details']);
const lWords = (t) => String(t || '').toLowerCase().match(/[a-z0-9]+(?:['’][a-z]+)?/g) || [];
const lGrams = (w, n) => { const out = new Set(); for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(' ')); return out; };
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let L_CTX = null;
function letterCtx() {
  const J = JOB, st = J && JOBS.get(J.key), posting = (st && st.job && st.job.text) || '', url = (J && J.url) || '';
  const company = (LT.notes && LT.notes.companyName) || (J && J.company) || '';
  const sig = posting.length + '|' + url + '|' + company + '|' + JSON.stringify(P.data ? ['experience', 'projects', 'leadership'].map((k) => (P.data[k] || []).map((e) => [e.letterName, e.name, e.title])) : '');
  if (L_CTX && L_CTX.sig === sig) return L_CTX;
  const names = [];
  for (const k of ['experience', 'projects', 'leadership']) for (const e of (P.data && P.data[k]) || []) {
    const ln = (e.letterName || '').trim(); if (!ln || e.hidden) continue;
    names.push([ln, [e.name, k === 'projects' ? e.title : ''].concat(e.letterAliases || []).map((x) => (x || '').trim()).filter((a) => a.length >= 4 && !ln.toLowerCase().includes(a.toLowerCase()))]);
  }
  const pw = new Set(lWords(posting)); let urlBad = [];
  if (url && posting) { try { const u = new URL(url); urlBad = [...new Set((u.hostname + ' ' + u.pathname).toLowerCase().match(/[a-z0-9]{5,}/g) || [])].filter((t) => !pw.has(t) && !/^\d+$/.test(t) && !L_URL_SKIP.has(t)); } catch (e) { /* not a URL */ } }
  return (L_CTX = { sig, grams: posting ? lGrams(lWords(posting), L_COPY) : new Set(), names, urlBad, co: company.split(/\s+/)[0] || '' });
}
function letterStyle(p) {
  const txt = typeof p === 'string' ? p : (p && p.text) || ''; if (!txt.trim()) return [];
  const c = letterCtx(), sents = SENT(txt), out = [];
  const s0 = sents[0] || '';
  const startsCo = c.co.length > 1 && new RegExp('^' + reEsc(c.co) + '\\b', 'i').test(s0);
  if (s0 && (startsCo || L_OPEN_BAD.test(s0) || !L_OPEN_OK.test(s0)) && !c.names.some(([ln]) => s0.startsWith(ln))) out.push('First sentence: make “I” or your project the subject');
  for (const x of sents) {
    const w = x.split(/\s+/).filter(Boolean).length;
    if (w > 30) out.push(`${w}-word sentence: split it (“${x.split(/\s+/).slice(0, 6).join(' ')}…”)`);
    if (L_APH.test(x)) out.push(`Maxim, not a fact: “${x.split(/\s+/).slice(0, 8).join(' ')}…”`);
    if (c.grams.size) { const hit = [...lGrams(lWords(x), L_COPY)].find((g) => c.grams.has(g)); if (hit) out.push(`Copied from the posting: “${hit}”`); }
  }
  for (const [ln, alts] of c.names) for (const a of alts) if (new RegExp('(^|[^\\w])' + reEsc(a) + '($|[^\\w])', 'i').test(txt)) out.push(`Call it “${ln}”, not “${a}”`);
  for (const t of c.urlBad) if (new RegExp('\\b' + t + '\\b', 'i').test(txt)) out.push(`“${t}” comes from the URL: use the company name the posting uses`);
  return out;
}
function paraIssues(p) {
  if (!P.data || !p || !p.text) return [];
  const src = sourceText(p.src, true), S = C.skillSet(P.data, I.S.settings), out = [];
  const posting = ((JOB && JOBS.get(JOB.key)) || {}).job ? JOBS.get(JOB.key).job.text || '' : '';
  for (const sent of SENT(p.text)) {
    const iss = src ? C.factCheck(sent, src, S, posting) : (/\d/.test(sent) || C.SKILL_NAMES.some((n) => n.length > 2 && new RegExp('(^|[^a-z0-9+#])' + n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9+#])').test(sent.toLowerCase())) ? ['States a fact with no Profile source'] : []);
    for (const x of iss) if (!out.includes(x)) out.push(x);
  }
  return out;
}

/* preview: the server's exact layout as SVG pages (same line breaks as the .docx and .pdf); HTML only until the first layout arrives */
const SVG_FONT = { serif: "'Times New Roman',Times,'Liberation Serif',Tinos,serif", sans: "Arial,Helvetica,'Liberation Sans',Arimo,sans-serif" };
function svgPages(f) {
  return f.render.map((items, i) => `<svg class="pg${i ? ' extra' : ''}" viewBox="0 0 612 792" role="img" aria-label="Resume page ${i + 1}" style="font-family:${SVG_FONT[f.font] || SVG_FONT.serif}"><rect width="612" height="792" fill="#fff"/>${items.map((o) => o[0] === 't'
    ? `<text x="${o[1]}" y="${o[2]}" font-size="${o[5]}"${o[4] === 'b' ? ' font-weight="700"' : o[4] === 'i' ? ' font-style="italic"' : ''}>${esc(o[3])}</text>`
    : `<line x1="${o[1]}" y1="${o[2]}" x2="${o[3]}" y2="${o[2]}" stroke="#000" stroke-width=".6"/>`).join('')}${((f.marks || [])[i] || []).map(([t, b2, id, x, w]) => { const g = String(id).includes(':') ? String(id) : 'bul:' + id;
    return `<rect class="pv-hit" x="${x === undefined ? 36 : x}" y="${t}" width="${w === undefined ? 540 : w}" height="${Math.max(6, b2 - t)}" data-goto="${esc(g)}"><title>Edit ${esc(pvWhat(g))}</title></rect>`; }).join('')}</svg>`).join('');
}
/* What a click on the page opens, for its tooltip: "Edit this bullet", "Edit the dates", … */
function pvWhat(g) {
  if (g.startsWith('bul:')) return 'this bullet';
  const k = g.split('.').pop();
  return ({ name: 'your name', contact: 'the contact line', loc: 'the location', date: 'the dates', subdate: 'the dates', subtitle: 'this line', lines: 'these lines', items: 'these lines', value: 'this skills line', text: 'the summary' })[k]
    || (/^rs:sections\.\d+\.title$/.test(g) ? 'the section title' : 'this title');
}
function paper(m, size) {
  if (ST.fit && ST.fit.render) return svgPages(ST.fit);
  const sz = size || m.size || 10.5;
  const ent = (e) => { const r1 = e.loc || e.date, r2 = e.loc ? [e.date, e.subdate].filter(Boolean).join(' – ') : e.subdate;
    return `<div class="rp-e"><div class="rp-r"><b>${esc(e.title)}</b><i>${esc(r1)}</i></div>${e.subtitle || r2 ? `<div class="rp-r"><i>${esc(e.subtitle)}</i><i>${esc(r2)}</i></div>` : ''}${(e.lines || []).length ? `<ul>${e.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${(e.bullets || []).filter((b) => !b.hidden && b.text).length ? `<ul>${e.bullets.filter((b) => !b.hidden && b.text).map((b) => `<li>${boldHtml(b.text, m, 2, true)}</li>`).join('')}</ul>` : ''}</div>`; };
  const body = m.sections.filter((s) => !s.hidden).map((s) => {
    const inner = s.kind === 'summary' ? `<div>${boldHtml(s.text, m)}</div>` : s.kind === 'skills' ? (s.lines || []).filter((l) => !l.hidden && l.value).map((l) => `<div><b>${esc(l.label)}:</b> ${esc(l.value)}</div>`).join('')
      : s.kind === 'list' ? (s.items || []).map((x) => `<div>${esc(x)}</div>`).join('') : (s.entries || []).filter((e) => !e.hidden).map(ent).join('');
    return inner ? `<div class="rp-h">${esc(s.title)}</div>${inner}` : '';
  }).join('');
  return `<div class="paper ${m.font === 'sans' ? 'sans' : ''}" style="--fs:${sz}pt"><div class="rp-name">${esc(m.header.name)}</div><div class="rp-contact">${esc(m.header.contact)}</div>${body}</div>`;
}
function fitPaper() {
  const box = $('#rsPaper'); if (!box) return;
  const pg = box.querySelector('.paper'); if (!pg) { box.style.height = ''; return; }
  const sc = ST.zoom === 'actual' ? 1 : Math.min(1, box.clientWidth / 816);
  pg.style.transform = `scale(${sc})`; box.style.height = (Math.max(1056, pg.scrollHeight) * sc) + 'px';
  box.classList.toggle('over', pg.scrollHeight > 1056 + 2);
}
function scheduleFit() {
  clearTimeout(ST.fitT);
  const seq = (ST.fitSeq = (ST.fitSeq || 0) + 1), key = ST.key;
  ST.fitT = setTimeout(async () => {
    if (!ST.model) return;
    if (JOB && JOB.key === key && applyBold(ST.model, JOB)) scheduleSave();
    let fit = null;
    try { fit = await api('POST', 'api/resume/fit', { resume: ST.model }); } catch (_) { fit = null; }
    if (ST.fitSeq !== seq || ST.key !== key) return; // a newer edit or another job: this layout is stale
    ST.fit = fit; updateLive();
  }, 350);
}
/* ---------- saving resumes and letters ----------
   Every save is bound to the job it was made for: the model is copied when the save is queued, so switching jobs (or a
   late Claude answer) can never write one job's document into another. Each save sends the revision it was based on;
   if another tab saved first, your edits are kept as a named version and the newer document is shown. */
const PEND = new Map(); // 'resume|<key>' or 'letter|<key>' -> { kind, J, model, notes, t }
const DOC_STATE = { resume: '#rsState', letter: '#ltState' };
function setDocState(kind, J, t, warn) {
  if (!JOB || !J || JOB.key !== J.key) return;
  const el = $(DOC_STATE[kind]); if (el) { el.textContent = t; el.classList.toggle('warn', !!warn); }
}
function adopt(kind, J, doc) {
  const st = JOBS.get(J.key); if (st) st[kind] = doc;
  if (!JOB || JOB.key !== J.key) return;
  if (kind === 'resume') { ST.model = I.clone(doc.current); ST.notes = doc.notes || null; scheduleFit(); }
  else { LT.model = I.clone(doc.current); LT.notes = doc.notes || null; letterFit(); }
}
/* One PUT with the revision check. Returns the saved document. */
async function putDoc(kind, J, model, extra) {
  const st = JOBS.get(J.key) || {}, base = st[kind] && st[kind].updatedAt;
  const body = Object.assign(meta(J), { resume: model, baseUpdatedAt: base || undefined }, extra || {});
  try {
    const r = await api('PUT', 'api/' + kind, body);
    if (JOBS.get(J.key)) JOBS.get(J.key)[kind] = r.resume;
    return r.resume;
  } catch (e) {
    if (e.status !== 409 || !e.data || !e.data.resume) throw e;
    /* Someone else saved first: keep my edits as a version, show theirs. Nothing is overwritten. */
    const r = await api('PUT', 'api/' + kind, Object.assign(meta(J), { resume: model, label: 'Your edits (saved while another tab changed it)', by: 'you', keepCurrent: true, notes: (extra && extra.notes) || {} }));
    adopt(kind, J, r.resume);
    I.toast(`This ${kind === 'letter' ? 'cover letter' : 'resume'} was changed in another tab. Its version is shown; yours is kept under Versions.`);
    if (JOB && JOB.key === J.key) I.render();
    return r.resume;
  }
}
function queueSave(kind, J, model) {
  if (!J || !model) return;
  const id = kind + '|' + J.key, old = PEND.get(id);
  if (old) clearTimeout(old.t);
  const p = { kind, J, model: I.clone(model) };
  p.t = setTimeout(() => flushDoc(id), 900);
  PEND.set(id, p);
  setDocState(kind, J, 'Saving…');
}
async function flushDoc(id) {
  const p = PEND.get(id); if (!p) return;
  PEND.delete(id); clearTimeout(p.t);
  try {
    const doc = await putDoc(p.kind, p.J, p.model); setDocState(p.kind, p.J, 'Saved');
    const lc = JOB && JOB.key === p.J.key && $(p.kind === 'letter' ? '#ltState' : '#rsState');
    const strip = lc && lc.closest('.rs-origin') && lc.closest('.rs-origin').querySelector('.lc');
    if (strip) strip.outerHTML = lifecycle(doc, p.kind, p.J);
  }
  catch (e) {
    setDocState(p.kind, p.J, 'Not saved: ' + e.message + ' · retrying', true);
    if (!PEND.has(id)) { p.t = setTimeout(() => flushDoc(id), 5000); PEND.set(id, p); }
  }
}
/* Save everything queued for one job (or all jobs) now, e.g. before an export or a version. */
const flushJob = (J, kind) => Promise.all([...PEND.keys()].filter((id) => (!J || id.endsWith('|' + J.key)) && (!kind || id.startsWith(kind + '|'))).map(flushDoc));
window.addEventListener('beforeunload', (e) => { if (PEND.size) { flushJob(); e.preventDefault(); e.returnValue = ''; } });
function scheduleSave() { queueSave('resume', JOB, ST.model); }
function setRsState(t, warn) { const el = $('#rsState'); if (el) { el.textContent = t; el.classList.toggle('warn', !!warn); } }
/* A named version of the resume. Bound to J and the model given (default: the open job and its editor). */
async function saveVersion(label, by, J, model, notes) {
  J = J || JOB; model = model || ST.model; notes = notes !== undefined ? notes : ST.notes;
  await flushJob(J, 'resume');
  const doc = await putDoc('resume', J, model, { label, by, notes: notes || {} });
  I.loadKit(); return doc;
}
/* One-page status above the editor: a warning with a fix when it runs over, or what was hidden to make it fit. */
function pageNote() {
  if (ST.fit && ST.fit.pages > 1) return `<div class="notice warn"><span><b>${ST.fit.pages} pages.</b> Recruiters expect one page for an internship. Fit it automatically (hides the least relevant items first; you can turn any back on), or shorten bullets yourself.</span><button class="btn sm primary" type="button" data-jb="fit1">Fit to one page</button></div>`;
  if (ST.fit && ST.fit.pages === 1 && (ST.fit.size < COMFORT_PT || ST.fit.tight < 1)) return `<div class="notice"><span><b>Crowded:</b> it only fits at ${ST.fit.size} pt${ST.fit.tight < 1 ? ' with tightened spacing' : ''}. Recruiters skim a page with some air faster. Hide one or two weaker bullets, or let the tracker pick them.</span><button class="btn sm" type="button" data-jb="fit1">Make it roomier</button></div>`;
  if (ST.fit && ST.fit.pages === 1 && ST.fit.fill < 0.8 && !(ST.trimmed && ST.trimmed.length)) return `<div class="notice"><span><b>The page is ${Math.round(ST.fit.fill * 100)}% full.</b> There is room for about ${ST.fit.fill < 0.75 ? 'one more project or 3–4 bullets' : '1–2 more bullets'}: turn a hidden item back on with its eye button, or add your strongest missing project.</span></div>`;
  if (ST.trimmed && ST.trimmed.length) return `<div class="notice"><span><b>Hidden to keep one page:</b> ${esc(trimText(ST.trimmed).replace(/\.$/, ''))}. Turn any back on with its eye button, then hide something else.</span><button class="btn sm ghost" type="button" data-jb="trim-ok">OK</button></div>`;
  return '';
}
function updateLive() {
  if (!ST.model) return;
  const pn = $('#rsPageNote'); if (pn) pn.innerHTML = pageNote();
  const pv = $('#rsPaper'); if (pv) { pv.innerHTML = paper(ST.model, ST.fit && ST.fit.size); pv.classList.toggle('over', !!(ST.fit && ST.fit.pages > 1)); fitPaper(); }
  const kw = $('#rsKw'); if (kw) kw.innerHTML = kwPanel();
  const sc = $('#rsScore'); if (sc) { const was = {}; sc.querySelectorAll('details[class]').forEach((d) => { was[d.className] = d.open; }); sc.innerHTML = scorePanel(); sc.querySelectorAll('details[class]').forEach((d) => { if (d.className in was) d.open = was[d.className]; }); }
  /* The Review tab's badge follows the page as you edit. */
  const rb = $('#rst-review .rs-badge'), r2 = rsScore(ST.model, JOB); if (rb && r2 && r2.total !== null && !rb.classList.contains('issue')) { rb.textContent = r2.total; rb.className = 'rs-badge ' + (r2.total >= 80 ? 'good' : 'warn'); }
  const ft = $('#rsFit'); if (ft) ft.innerHTML = fitText();
  const ck = $('#rsChecks'); if (ck) { const open = ck.querySelector('details') && ck.querySelector('details').open; ck.innerHTML = checksBox(resumeChecks(ST.model, ST.fit), 'Resume checklist'); if (open !== undefined && ck.querySelector('details')) ck.querySelector('details').open = open || ck.querySelector('details').open; }
}
function fitText() {
  const f = ST.fit; if (!f) return '<span class="sub">Checking page fit…</span>';
  return f.pages === 1 ? `<span class="pos">Fits one page</span> <span class="sub">at ${f.size} pt${f.tight < 1 ? ', tighter spacing' : ''} · ${Math.round(f.fill * 100)}% full</span>` : `<span class="neg">${f.pages} pages at 10 pt</span> <span class="sub">hide or shorten a few bullets (Rice guide: no smaller than 10 pt)</span>`;
}
function kwPanel(compact) {
  const st = JOBS.get(JOB && JOB.key), a = st && st.job && st.job.analysis;
  if (!a) return compact ? '' : '<p class="empty">Analyze the job to see which of its keywords this resume covers.</p>';
  /* Soft skills and credentials are shown by what the bullets and education say, not by a matching word, so they are
     listed apart and left out of the percentage. */
  const SOFT = (k) => k.kind === 'soft' || k.kind === 'credential';
  const txt = resumeText(ST.model), all = a.keywords || [];
  const ks = C.keywordScore(txt, all.filter((k) => !SOFT(k))), soft = C.keywordScore(txt, all.filter(SOFT)), Sk = C.skillSet(P.data, I.S.settings);
  const can = ks.miss.filter((k) => C.claimable(k.term, Sk)), cannot = ks.miss.filter((k) => !C.claimable(k.term, Sk));
  const softChips = [...soft.hit.map((k) => `<span class="chip v-yes">${esc(k.term)}</span>`), ...soft.miss.map((k) => `<span class="chip">${esc(k.term)}</span>`)].join('');
  return `${compact ? '' : `<div class="kw-head">${I.ringH(ks.score, 'sm', 'Keyword coverage')}<div><b>Keyword coverage ${ks.score}%</b><div class="sub">${ks.hit.length} of ${ks.hit.length + ks.miss.length} technical keywords from the posting appear in this resume, weighted by importance. Wording only: it does not change your fit, and it is not any employer’s ATS score</div></div></div>`}
    ${can.length ? `<div class="kw-l"><span class="sk-l">In your profile, not on this resume</span>${can.map((k) => `<span class="chip kw-can" title="Importance ${k.importance}">${esc(k.term)}</span>`).join('')}</div>` : ''}
    ${ks.negated.length ? `<p class="sub">Not counted because the resume negates them (“no …”, “without …”): ${ks.negated.map((k) => esc(k.term)).join(', ')}</p>` : ''}
    ${ks.hit.length ? `<div class="kw-l"><span class="sk-l">Covered</span>${ks.hit.map((k) => `<span class="chip v-yes">${esc(k.term)}</span>`).join('')}</div>` : ''}
    ${cannot.length ? `<div class="kw-l"><span class="sk-l">Not in your Profile</span>${cannot.map((k) => `<span class="chip miss">${esc(k.term)}</span>`).join('')}</div>` : ''}
    ${softChips ? `<div class="kw-l"><span class="sk-l" title="Shown by what your bullets describe; not counted in the percentage">Soft skills · not scored</span>${softChips}</div>` : ''}
    ${cannot.length ? `<p class="sub">Have one of these? Add it to Profile › Skills first; tailoring only uses what your Profile says.</p>` : ''}`;
}

/* ---------- job page ---------- */
const STATUS_TXT = { auth_required: ['U.S. work authorization · CPT/OPT counts', 'v-yes'], sponsors: ['Sponsors visas', 'v-yes'], cpt_opt_ok: ['CPT / OPT welcome', 'v-yes'], not_stated: ['Not stated', 'v-unknown'], no_sponsorship: ['No future sponsorship', 'v-no'], citizens_only: ['U.S. citizens only', 'v-no'], clearance_required: ['Clearance required', 'v-no'] };
const quote = (q) => q ? `<q class="ev-q">${esc(q)}</q>` : '';
function factsPanel(J, a, job) {
  if (!a) {
    const l = J.l;
    const known = l ? [['Degree (Simplify)', [...new Set((l.degrees || [l.degree]).filter(Boolean))].join(', ') || '—'], ['Employer H-1B record', I.sponsorRecords(l).join(' · ') || 'No record'],
      ['Sponsorship wording', l.sponsor === 'no' ? 'Says no sponsorship' : l.sponsor === 'yes' ? 'CPT/OPT friendly' : 'Not found'], ['Skills found', (l.skillsFound || []).join(', ') || '—'], ['Deadline', l.deadline ? I.fmt(l.deadline) : 'Not stated']] : [];
    return `<section class="panel jb-facts"><h2>Job facts <small>${known.length ? 'from the free refresh' : ''}</small></h2>
      ${known.length ? `<dl class="facts">${known.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
        : job && job.textSource === 'extension' ? `<p class="empty">Added with the Chrome extension${J.app && J.app.source ? ' from ' + esc(J.app.source) : ''}. The job description is saved (${Number((job.text || '').length).toLocaleString('en-US')} characters), so analysis reads it without opening the page.</p>`
          : J.app && typeof J.app.score === 'number' ? `<p class="empty">Saved from New listings. The listing's free facts were kept in its notes${job && job.text ? `, and the posting text is saved (${Number(job.text.length).toLocaleString('en-US')} characters)` : ''}.</p>`
          : '<p class="empty">This application was added by hand, so no posting facts are stored yet.</p>'}
      <p class="empty">Analyze the posting to see who it is for, dates, sponsorship evidence, keywords and responsibilities.</p>${I.employerChecks(J.company, J.l0 ? I.withLegal(J.l0) : J.app)}</section>`;
  }
  const au = a.audience || {}, tm = a.timing || {}, lc = a.location || {}, sp = a.sponsorship || {}, [stx, scls] = STATUS_TXT[C.authStatus(sp)] || STATUS_TXT.not_stated, flagsShown = C.redFlagsFor(a);
  const Sk = C.skillSet(P.data, I.S.settings);
  const row = (k, v, ev) => v ? `<dt>${k}</dt><dd>${v}${quote(ev)}</dd>` : '';
  const grad = au.gradText || [au.gradFrom, au.gradTo].filter(Boolean).join(' – ');
  return `<section class="panel jb-facts"><h2>Job facts <small>from Claude’s reading of the posting</small></h2>
    <p class="jb-sum">${esc(a.summary)}</p>
    <dl class="facts">
      ${row('Who it is for', (au.degreeLevels || []).length ? `<span class="chips">${au.degreeLevels.map((d) => `<span class="chip tag">${esc(d)}</span>`).join('')}</span>` : 'Degree not stated', au.evidence)}
      ${row('Enrollment', esc(au.enrollment))}${row('Graduation', esc(grad))}${row('Majors', esc((au.majors || []).join(', ')))}
      ${row('Experience', typeof au.yearsExperience === 'number' ? esc(au.yearsExperience + '+ years') : '')}
      ${row('Dates', esc([tm.term, [tm.start, tm.end].filter(Boolean).join(' – '), tm.duration].filter(Boolean).join(' · ')), tm.evidence)}
      ${row('Deadline', tm.deadline ? esc(I.fmt(tm.deadline)) : '')}
      ${row('Location', esc([lc.workMode !== 'unknown' ? lc.workMode : '', (lc.places || []).join('; '), lc.relocation].filter(Boolean).join(' · ')))}
      ${row('Pay', a.pay ? esc(a.pay) + payHourlyNote(a) + ` <a class="linkbtn" href="#job/${esc(encodeURIComponent(J.id))}/apply">Salary guide ›</a>` : '')}
      <dt>Sponsorship</dt><dd><span class="chip ${scls}">${stx}</span>${I.empTagsHtml(J.company)}${J.l0 && I.sponsorRecords(J.l0).length ? ` <span class="sub">${esc(I.sponsorRecords(J.l0).join(' · '))}</span>` : ''}${C.authStatus(sp) === 'auth_required' ? ' <span class="sub">Asks only for U.S. work authorization, which an F-1 student on CPT/OPT has.</span>' : sp.note ? ` <span class="sub">${esc(sp.note)}</span>` : ''}${quote(sp.evidence)}</dd>
    </dl>
    ${I.employerChecks(J.company, J.l0 ? I.withLegal(J.l0) : J.app)}
    ${flagsShown.length ? `<div class="notice warn"><span><b>Watch out:</b> ${flagsShown.map(esc).join(' · ')}</span></div>` : ''}
    <details class="why" open><summary>Responsibilities</summary><ul class="jb-ul">${(a.responsibilities || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>
    ${(a.priorities || []).length || a.about ? `<details class="why" open><summary>What they value</summary><p class="sub">${a.about ? esc(a.about) + ' ' : ''}<i>Used by the resume and the cover letter.</i></p><ul class="jb-ul">${(a.priorities || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${(() => {
      /* Most important first; yours marked; the first 12 shown, the rest one click away (a wall of 25 pills hid the point). */
      const kw = (a.keywords || []).slice().sort((x, y) => (y.importance || 1) - (x.importance || 1));
      const chip = (k) => { const have = !!C.claimable(k.term, Sk); return `<span class="chip ${have ? 'v-yes' : 'miss'} imp${k.importance}" title="${k.importance === 3 ? 'Required or repeated' : k.importance === 2 ? 'Preferred' : 'Mentioned'} · ${k.kind}${have ? ' · in your Profile' : ''}">${have ? '✓ ' : ''}${esc(k.term)}</span>`; };
      const mine = kw.filter((k) => C.claimable(k.term, Sk)).length;
      return kw.length ? `<div class="kw-block"><div class="kw-l"><span class="sk-l">Keywords <span class="hint">${mine} of ${kw.length} in your Profile · most important first</span></span>${kw.slice(0, 12).map(chip).join('')}</div>
        ${kw.length > 12 ? `<details class="kw-more"><summary>${kw.length - 12} more keywords</summary><div class="kw-l">${kw.slice(12).map(chip).join('')}</div></details>` : ''}</div>` : '';
    })()}
    <p class="sub jb-meta">Analyzed ${I.fmt((job.analyzedAt || '').slice(0, 10))} with ${esc((AI.status && AI.status.modelLabels[job.analysisModel]) || job.analysisModel || '')} · ${money(job.analysisCost)} · ${job.textSource === 'pasted' ? 'from pasted text' : 'from the posting page'} (${((job.text || '').length / 1000).toFixed(1)}K characters after trimming boilerplate) · cached, viewing again is free${job.checkedAt ? ` · posting re-checked ${esc(I.fmt(job.checkedAt))}, unchanged` : ''}
      <button class="btn sm ghost" type="button" data-jb="reanalyze">Re-analyze</button><button class="btn sm ghost" type="button" data-jb="paste">Paste text</button></p></section>`;
}
function matchPanel(J, a) {
  if (!a) {
    const l = J.l;
    if (!l) {
      /* Saved listings leave the feed at the next refresh (they live in Applications), so fall back to the score kept when saved. */
      const sc = J.app && typeof J.app.score === 'number' ? J.app.score : null;
      return sc !== null
        ? `<section class="panel jb-match"><h2>Listing priority <small>when you saved it · not your fit</small></h2><div class="kw-head">${I.ring(sc)}<div><b>${sc} of 100</b><div class="sub">Saved from New listings on ${I.fmt(((J.app.history || []).find((h) => h.s === 'saved') || {}).d || '')}. Analyze the posting to get a fit score against your Profile.</div></div></div></section>`
        : `<section class="panel jb-match"><h2>Match</h2><p class="empty">Added by hand, so there is no listing score. Analyze the posting to get a fit score.</p></section>`;
    }
    return `<section class="panel jb-match"><h2>Listing priority <small>what to look at first · not your fit · before analysis</small></h2><div class="kw-head">${I.ring(l.total)}<div><b>${l.total} of 100</b><div class="sub">From the title, skills named in the posting, H-1B history, recency, degree and location.</div></div></div>
      <div class="fps">${l.parts.map((p) => { const v = p.max ? p.pts / p.max : 0; return `<div class="fp"><span class="fp-l">${({ fit: 'Role fit', skills: 'Skill match', sponsor: 'Sponsorship', recency: 'Recency', degree: 'Degree', location: 'Location' })[p.k]}</span><span class="fbar"><span style="width:${Math.round(v * 100)}%;background:var(--muted)"></span></span><span class="num fp-n">${Math.round(p.pts)}/${Math.round(p.max)}</span></div>`; }).join('')}</div></section>`;
  }
  const f = fitOf(J, a);
  const bar = (p) => p.known
    ? `<div class="fp"><span class="fp-l">${esc(p.label)}</span><span class="fbar" role="img" aria-label="${Math.round(p.v * 100)}%"><span style="width:${Math.round(p.v * 100)}%;background:var(--muted)"></span></span><span class="num fp-n">${Math.round(p.v * 100)}%</span><span class="fp-note">${esc(p.note)}</span></div>`
    : `<div class="fp unknown"><span class="fp-l">${esc(p.label)}</span><span class="fbar"></span><span class="num fp-n">n/a</span><span class="fp-note">${esc(p.note)} · not counted</span></div>`;
  const inferred = new Set((f.skills.inferred || []).map((x) => x.term));
  const depth = new Map((f.skills.evidence || []).map((x) => [x.term, x.depth]));
  const DT = { work: 'Shown in a job: full credit', project: 'Shown in a project: 90% credit', listed: 'Only listed in Skills or coursework: 70% credit. Add a confirmed point that shows you using it to raise this.' };
  const chips = (xs, cls) => xs.map((x) => { const d = depth.get(x); return `<span class="chip ${cls}${inferred.has(x) ? ' inferred' : ''}${d === 'listed' ? ' listed' : ''}" title="${inferred.has(x) ? `Inferred from ${esc((f.skills.inferred.find((y) => y.term === x) || {}).from || '')} · half credit` : esc(DT[d] || '')}">${esc(x)}${inferred.has(x) ? ' ~' : d === 'listed' ? ' ◦' : d === 'project' ? ' ▪' : ''}</span>`; }).join('');
  return `<section class="panel jb-match"><h2>Candidate fit <small>your Profile vs. this posting · computed here, no tokens</small></h2>
    <p class="sub fit-how" title="Assessed ${Math.round(f.coverage * 100)}% of the weight. Not an employer’s ATS score or a chance of an offer.">How the ${f.total === null ? 'fit would be' : f.verdict === 'blocked' ? `background fit (${f.rawTotal === null ? 'n/a' : f.rawTotal}, not counted)` : `fit of ${f.total}`} is made up. Parts marked n/a are left out, not counted as gaps.</p>
    ${eligibilityList(f)}
    <div class="fps">${f.parts.map(bar).join('')}</div>
    <div class="kw-l"><span class="sk-l">Required</span>${chips(f.skills.reqHit, 'v-yes')}${chips(f.skills.reqMiss, 'miss')}${!f.skills.reqHit.length && !f.skills.reqMiss.length ? '<span class="sub">none listed</span>' : ''}</div>
    <div class="kw-l"><span class="sk-l">Preferred</span>${chips(f.skills.optHit, 'v-yes')}${chips(f.skills.optMiss, 'miss')}${!f.skills.optHit.length && !f.skills.optMiss.length ? '<span class="sub">none listed</span>' : ''}</div>
    <details class="why"><summary>How skill credit works</summary><p class="sub">Credit follows the evidence in your Profile: shown in a job 100% · ▪ shown in a project 90% · ◦ only listed 70%${inferred.size ? ' · ~ inferred from a related skill 50% (confirm before you claim it)' : ''}.</p></details>${[...depth.values()].includes('listed') ? '<p class="sub"><button type="button" class="linkbtn" data-goto="sec:projects">Show a listed skill in a project ›</button></p>' : ''}
    ${f.flagged.length ? `<p class="sub">On your “do not claim” list: ${f.flagged.map(esc).join(', ')}</p>` : ''}</section>`;
}
/* Where this draft stands: written by Claude or you, reviewed by you, exported (this exact content), applied. */
/* Where this resume stands, in one line: Draft → Ready to send → Submitted (the version the employer has). */
function submittedOf(doc) { const s = doc && doc.submitted; return s ? (doc.versions || []).find((v) => v.id === s.id) || null : null; }
function readiness(doc, J) {
  const st = (doc && doc.state) || {}, sv = submittedOf(doc);
  if (sv) {
    const changed = ST.model && JSON.stringify(sv.resume) !== JSON.stringify(ST.model);
    return `<div class="ready${changed ? ' warn' : ''}"><span class="chip v-yes">Submitted ${esc(when(sv.at))}</span><span class="sub">${changed ? '<b class="warn-t">Edited since.</b> The employer has the submitted version; use it to prepare for interviews.' : 'This is exactly the page the employer has.'}</span>
      <span class="ready-a">${changed ? '<button class="btn xs ghost" type="button" data-subcmp>Compare</button>' : ''}<span class="dlpair sm" role="group" aria-label="Download the submitted version"><span class="dlp-l" aria-hidden="true">${IC.dl} sent</span><button type="button" data-subdl="docx">.docx</button><button type="button" data-subdl="pdf">.pdf</button></span></span></div>`;
  }
  const r = rsScore(ST.model, J), flagged = r ? r.parts.find((x) => x.k === 'truth') : null, bad = flagged && flagged.v !== null && flagged.v < 1;
  const ok = st.reviewed && r && r.total !== null && r.total >= 80 && !bad;
  const why = !st.reviewed ? 'Read every line, then mark it reviewed' : bad ? 'Some bullets are not backed by your Profile' : r && r.total < 80 ? `Resume score ${r.total}: work through the biggest gains` : '';
  return `<div class="ready"><span class="chip ${ok ? 'v-yes' : 'tag'}">${ok ? 'Ready to send' : 'Draft'}</span><span class="sub">${ok ? 'Reviewed, backed by your Profile, score ' + r.total + '. Marking the job applied freezes this version.' : esc(why)}</span>${st.reviewed ? '' : '<button class="btn xs" type="button" data-jb="review">Mark reviewed</button>'}</div>`;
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
  const step = (on, label, hint) => `<li class="${on ? 'on' : ''}" title="${esc(hint)}"><span aria-hidden="true">${on ? '●' : '○'}</span>${label}<span class="sr">${on ? ', done' : ', not yet'}</span></li>`;
  const rev = st.reviewed ? '' : `<button class="btn xs" type="button" data-${kind === 'letter' ? 'lt' : 'jb'}="review" ${doc ? '' : 'disabled'}>Mark reviewed</button>`;
  return `<div class="lc"><ol class="lc-steps" aria-label="Document status">
    ${step(st.reviewed, 'Reviewed', st.reviewed ? 'You reviewed this exact content' : 'Read every line, then mark it reviewed')}
    ${step(st.exported, st.exported ? `Exported ${(st.exportedFormats || []).map((x) => '.' + x).join(' ')}` : st.exportedBefore ? 'Edited since export' : 'Exported', st.exported ? 'This content was exported' : st.exportedBefore ? 'An earlier draft was exported; export again before you send it' : 'Not exported yet')}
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
  return I.ringH(f.total, '', 'Fit');
}
/* SF Symbols-style glyphs (checkmark, xmark, questionmark, exclamationmark, minus) drawn as 1.8px strokes, so every
   status icon has the same weight; the word beside it carries the meaning (DESIGN.md §28). */
const EG = (d) => `<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ELIG_ICON = { meets: ['ok', EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>'), 'Meets'], fails: ['bad', EG('<path d="M3 3l6 6M9 3L3 9"/>'), 'Does not meet'],
  unknown: ['warn', EG('<path d="M4.3 4.2a1.8 1.8 0 1 1 2.5 1.7c-.5.3-.8.6-.8 1.2"/><path d="M6 9.4v.1"/>'), 'To confirm'], risk: ['warn', EG('<path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/>'), 'Risk'], na: ['na', EG('<path d="M3.2 6h5.6"/>'), 'Not required'] };
function eligibilityList(f) {
  const rows = f.eligibility.filter((e) => e.status !== 'na' || ['citizenship', 'sponsorship'].includes(e.key));
  /* The posting's words: shown where a check fails or needs you; folded away where it is met, and never repeated. */
  const seenEv = new Set();
  const ev = (e) => { if (!e.evidence || seenEv.has(e.evidence)) return ''; seenEv.add(e.evidence); return e.status === 'meets' ? `<details class="el-q"><summary>Posting says</summary><q>${esc(e.evidence)}</q></details>` : `<q>${esc(e.evidence)}</q>`; };
  return `<div class="elig" role="list" aria-label="Eligibility">${rows.map((e) => { const [c, i, t] = ELIG_ICON[e.status]; return `<div class="el ${c}" role="listitem"><span class="el-i" aria-hidden="true">${i}</span><span class="el-l"><b>${esc(e.label)}</b><span class="sr"> · ${t}</span><span class="sub">${esc(e.detail)}</span>${ev(e)}</span><span class="el-s">${t}</span></div>`; }).join('')}</div>`;
}
function staleBanner(job) {
  if (!job || job.analysisState !== 'stale') return '';
  return `<div class="notice warn" role="status"><span><b>The posting text changed after it was analyzed.</b> Fit, keywords and eligibility below describe the old text. Tailoring and letters are paused until you re-analyze.</span><button class="btn sm primary" type="button" data-jb="analyze">Re-analyze</button></div>`;
}
function stepHero(J) {
  const st = JOBS.get(J.key) || {}, tl = st.job && st.job.text ? st.job.text.length : 9000, e = est('analyze', tl / 3.6 + 1100, 2400);
  const gets = [['Eligibility', 'degree, graduation window and sponsorship, with quotes from the posting'], ['Fit score', 'your Profile against its requirements'], ['Keywords', 'what your resume should cover'], ['Responsibilities', 'for your cover letter and interviews']];
  const act = ready('analyze')
    ? `<button class="btn primary lg" type="button" data-jb="analyze" ${ST.busy ? 'disabled' : ''}>${ST.busy === 'analyze' ? 'Reading the posting…' : 'Analyze with Claude'}</button>
      ${ST.busy === 'analyze' ? busyCard('analyze:' + J.key, ['Reading the posting', 'Checking eligibility and sponsorship', 'Scoring your fit', 'Listing keywords and responsibilities'], 25, 3) : `<span class="sub">${costLabel('analyze', e)} · about 10 seconds · saved, so it runs once per job</span>`}
      ${ST.err && ST.err.task === 'analyze' && ST.err.key === J.key && !ST.busy ? `<div class="job-err" role="alert"><b>The analysis did not finish.</b> <span>${esc(ST.err.msg)}</span>${ST.paste ? '' : '<button class="btn sm" type="button" data-jb="paste">Paste the description</button>'}</div>` : ''}
      ${ST.busy || ST.paste ? '' : '<button class="linkbtn" type="button" data-jb="paste">Posting won’t load? Paste the description</button>'}`
    : `<a class="btn primary lg" href="#settings/claude">Connect Claude</a><span class="sub">${esc(notReadyTip('analyze'))}</span>`;
  return `<section class="panel step-hero"><div class="sh-main"><h2>Analyze the posting</h2>
      <p class="sub">Claude reads the posting once. Everything after this step uses the result, and fit and eligibility are computed here for free.</p>
      <ul class="gets">${gets.map(([b, t]) => `<li><b>${b}</b><span>${t}</span></li>`).join('')}</ul></div>
    <div class="sh-act">${act}<a class="linkbtn" href="#job/${esc(encodeURIComponent(J.id))}/resume">Skip to the resume ›</a></div></section>`;
}
const isTailored = () => !!(ST.notes && ST.notes.model);
/* After analysis: the decision in one place, and the next step. */
function verdict(J, a, f) {
  const dl = (a.timing && /^\d{4}-\d{2}-\d{2}$/.test(a.timing.deadline || '') && a.timing.deadline) || J.deadline;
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
  const head = f.verdict === 'blocked' ? 'Not eligible as your Profile stands' : f.total === null ? 'Not enough information to judge the fit'
    : f.verdict === 'check' && f.total >= 55 && f.open.length ? `Fit ${f.total} · confirm ${f.open.length > 1 ? f.open.length + ' eligibility questions' : f.open[0].toLowerCase()} first`
    : f.verdict === 'check' && f.total >= 55 && (f.risks || []).length ? (f.eligibility.some((e) => e.key === 'workpermit' && e.status === 'risk') ? `Fit ${f.total} · outside the U.S.: needs a local work permit` : `Fit ${f.total} · eligible, with a sponsorship risk to weigh`)
      : f.total >= 75 ? 'Strong fit · worth applying' : f.total >= 55 ? 'Reasonable fit · tailor the resume to close gaps' : 'Weak fit · apply only if the role really interests you';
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
    <div class="vd-body"><b>${head}</b>${fix}${blocked && f.rawTotal !== null ? `<p class="sub">Skills and background alone would score ${f.rawTotal}, but a requirement is not met. Change your Profile only if it is wrong.</p>` : ''}
      <ul class="vd-checks">${items.map(([c, t, g]) => `<li class="${c}"><span class="sr">${c === 'bad' ? 'Does not meet: ' : c === 'warn' ? 'To confirm: ' : 'OK: '}</span>${esc(t)}${g && c !== 'ok' ? ` <button type="button" class="linkbtn" data-goto="${g[0]}">${esc(g[1])} ›</button>` : ''}</li>`).join('')}</ul></div>
    <div class="vd-next">${afterApply(J, id) || (blocked
      ? `${J.app ? `<button class="btn" type="button" data-skip-app="${esc(J.app.id)}">Not applying</button>` : J.l ? `<button class="btn" type="button" data-dismissl="${esc(J.l.id)}">Not interested</button>` : ''}<a class="linkbtn" href="#job/${id}/${next[0]}">Build a resume anyway ›</a>`
      : insufficient ? `<a class="linkbtn" href="#job/${id}/${next[0]}">${next[1]} anyway ›</a>`
        : f.total < (+I.S.settings.minScore || 55) ? `${J.app ? `<button class="btn" type="button" data-skip-app="${esc(J.app.id)}">Not applying</button>` : J.l ? `<button class="btn" type="button" data-dismissl="${esc(J.l.id)}">Not interested</button>` : ''}<a class="linkbtn" href="#job/${id}/${next[0]}">${next[1]} anyway ›</a>`
        : `<a class="btn primary" href="#job/${id}/${next[0]}">${next[1]}</a><span class="sub">${next[2]}</span>`)}</div></section>`;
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
      <div class="rb-acts">${ok ? `<button type="button" class="src ok" data-goto="pt:${esc(srcs[0])}" title="${esc(srcs.map((x) => x + ': ' + pointText(x)).join('\n'))}&#10;Click to open it in your Profile">✓ ${srcs.length > 1 ? srcs.length + ' source facts' : 'Source fact'}</button>` : `<span class="src no" title="No profile source: check this bullet is true">⚠ no source</span>`}${issues.length ? `<span class="src no fc" title="${esc(issues.join('\n'))}">⚠ ${esc(issues[0])}${issues.length > 1 ? ` +${issues.length - 1}` : ''}</span>` : ''}<span class="grow"></span>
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
  return `<div class="rs-ed">
    <div class="rs-hd">${t('header.name', m.header.name, 'b', 'Name')}${t('header.contact', m.header.contact, '', 'Contact line')}
      <div class="row"><label class="field inline"><span>Font</span><select data-rs="font"><option value="serif" ${m.font !== 'sans' ? 'selected' : ''}>Times New Roman</option><option value="sans" ${m.font === 'sans' ? 'selected' : ''}>Arial</option></select></label>
        <label class="field inline"><span>Size</span><select data-rs="size" data-rst="num">${[11, 10.5, 10, 9.5].map((x) => `<option value="${x}" ${+m.size === x ? 'selected' : ''}>${x} pt</option>`).join('')}</select></label><label class="switch" title="Posting keywords that appear in your bullets are set in bold"><input type="checkbox" data-rs="boldKeywords" data-rst="bool" ${m.boldKeywords !== false ? 'checked' : ''}> Bold posting keywords</label><label class="switch" title="Each bullet's key number (10+ pipelines, from 78% to 80%) is set in bold so results stand out"><input type="checkbox" data-rs="boldMetrics" data-rst="bool" ${m.boldMetrics !== false ? 'checked' : ''}> Bold key numbers</label><span class="sub">Export shrinks to fit one page, never below 10 pt.</span></div></div>
    ${m.sections.map((s, si) => { const open = ST.sec[s.id] !== false; return `<details class="rs-sec${s.hidden ? ' off' : ''}" data-sid="${s.id}" ${open ? 'open' : ''}><summary><b>${esc(s.title)}</b><span class="cnt">${s.kind === 'entries' ? plural((s.entries || []).length, 'entry', 'entries') : ''}${(() => { const h = (s.entries || []).reduce((n2, e) => n2 + (e.hidden ? 1 : 0) + (e.bullets || []).filter((b) => b.hidden).length, 0); return h ? ` · <span class="warn-t">${h} hidden</span>` : ''; })()}</span></summary>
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
function rsScore(m, J) {
  if (!m) return null;
  const st = JOBS.get((J || JOB || {}).key) || {}, a = st.job && st.job.analysis;
  const flagged = []; for (const s of m.sections) for (const e of s.entries || []) for (const b of e.bullets || []) if (!b.hidden && needsCheck(b)) flagged.push(b.id);
  return C.resumeScore(m, { analysis: a || null, skills: P.data ? C.skillSet(P.data, I.S.settings) : null, layout: m === ST.model && ST.fit ? ST.fit : null, flagged, unbackedSkills: skillIssues(m).length });
}
const RS_BAND = (t) => t === null ? '' : t >= 85 ? 'Strong' : t >= 70 ? 'Good, a few fixes' : t >= 55 ? 'Needs work' : 'Weak';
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
  if (r.busy) return '<div class="rv-opts sub" role="status">Writing 3 options from this bullet’s source facts…</div>';
  if (!r.options) return '';
  /* The first option that passes the fact check is the suggested one; an option stating something its facts do not show is never the default. */
  const iss = r.options.map((o) => factIssues({ text: o.text, src: b.src })), best = iss.findIndex((x) => !x.length);
  return `<ol class="rv-opts">${r.options.map((o, i) => `<li><span>${esc(o.text)}${iss[i].length ? `<small class="src no fc">${esc(iss[i].join(' · '))}</small>` : ''}</span><button class="btn sm${i === best ? ' primary' : iss[i].length ? ' ghost' : ''}" type="button" data-rsa="rwuse:${esc(bid)}:${i}">${iss[i].length ? 'Use anyway' : 'Use'}</button></li>`).join('')}<li class="rv-x"><button class="btn sm ghost" type="button" data-rsa="rw:${esc(bid)}">Keep mine</button></li></ol>`;
}
/* Key requirements → the bullet that proves each (DESIGN.md §31): what to check before sending this version. */
function reqPanel() {
  const st = JOBS.get((JOB || {}).key) || {}, a = st.job && st.job.analysis; if (!a || !ST.model) return '';
  const R = C.requirementMap(ST.model, { analysis: a, skills: P.data ? C.skillSet(P.data, I.S.settings) : null }); if (!R || !R.rows.length) return '';
  const icon = { proven: EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>'), listed: EG('<path d="M3.2 6h5.6"/>'), add: EG('<path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/>'), gap: EG('<path d="M3.2 6h5.6"/>') };
  const word = { proven: 'Proven', listed: 'Only in Skills', add: 'Not on the page', gap: 'Not in your Profile' };
  const row = (r) => `<li class="rq rq-${r.status}"><span class="rq-i" aria-hidden="true">${icon[r.status]}</span><span class="rq-t"><b>${esc(r.term)}</b>${r.req ? '' : ' <small class="sub">preferred</small>'}</span>
    <span class="rq-s">${esc(word[r.status])}${r.low ? '<small class="sub"> · lower half of the page</small>' : ''}</span>
    <span class="rq-e">${r.status === 'proven' ? `<span class="sub">${esc(r.entry)}: “${esc(r.text.length > 70 ? r.text.slice(0, 68) + '…' : r.text)}”</span> <button type="button" class="linkbtn" data-goto="bul:${esc(r.bullet)}">Go ›</button>`
      : r.status === 'listed' ? '<span class="sub">Listed, but no bullet shows you using it. Add it to the bullet where you did.</span>'
      : r.status === 'add' ? `<span class="sub">You have ${esc(r.have)}: name it in the bullet where you used it, or in Technical Skills.</span> <button type="button" class="linkbtn" data-goto="rskills">Skills ›</button>`
      : '<span class="sub">Left out: nothing in your Profile backs it. Have it? Add the fact to your Profile, then update.</span>'}</span></li>`;
  const missReq = R.rows.filter((r) => r.req && r.status !== 'proven' && r.status !== 'gap').length;
  return `<details class="rs-req" open><summary><b>Key requirements</b> <span class="sub">${R.provenRequired} of ${R.required} required proven by a bullet${missReq ? ` · ${missReq} you could still show` : ''}</span></summary>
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
  return `<div class="rscore"><div class="kw-head">${r.total === null ? '<span class="ring sm none" role="img" aria-label="No resume score yet"><span aria-hidden="true">—</span></span>' : I.ringH(r.total, 'sm', 'Resume score')}
      <div><b>Resume score ${r.total === null ? '' : r.total} <small>${esc(RS_BAND(r.total))}</small></b><div class="sub">How ready this page is for this posting: wording and evidence only. Your fit for the job is on the Analyze step.</div></div></div>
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
const staleTag = (m, sent) => { const n = P.data ? staleCount(m) : 0; return n ? `<span class="warn-t" title="${sent ? 'The version you sent states' : 'This page states'} ${n === 1 ? 'something' : n + ' things'} your Profile does not back now (a fact was edited or removed). ${sent ? 'Be ready to explain it in an interview, and fix the current version before reusing it.' : 'Open it to see what to fix.'}">${plural(n, 'claim')} not in your Profile now</span>` : ''; };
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
      return `<li><span class="fix-w"><b>${esc((e.title || '').split(',')[0])}</b><span class="fix-t">${esc(b.text)}</span><span class="sub warn-t">${esc(iss.length ? iss.join(' · ') : !b.src ? 'No Profile fact is cited' : src ? 'Claude could not fully match this to its source when writing it. Compare it with the source fact; if it is true, press “It’s true”' : 'Its cited fact is unconfirmed or no longer in your Profile')}</span></span>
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
          <p>Starts from your master resume for ${esc(J.track)}; edit it to match what you submitted. It is kept with this job in Documents.</p>
          <div class="ch-act"><button class="btn primary" type="button" data-jb="base" ${ST.busy ? 'disabled' : ''}>Start from master resume</button><span class="sub">no Claude call</span></div></div>
        <div class="choice"><div class="ch-h"><b>Tailor with Claude anyway</b></div>
          <p>Useful before an interview: a version focused on this posting to rehearse from.</p>
          <div class="ch-act"><button class="btn" type="button" data-jb="tailor" ${canTailor ? '' : 'disabled'}>${busy ? 'Tailoring…' : 'Tailor with Claude'}</button><span class="sub">${why ? esc(why) : costLabel('tailor', eT)}</span></div></div>
      </div></section>${stepNav(J, 'overview', [])}`;
    return `<section class="panel rs-start" id="studio"><h2>Build the resume for this job</h2>
      ${!P.data || !P.data.basics.name ? '<div class="notice warn"><span>Your Profile is empty, and it is the only source of facts. <a href="#profile">Fill it in first ›</a></span></div>' : ''}
      <div class="choices">
        <div class="choice rec"><div class="ch-h"><b>Tailor with Claude</b><span class="chip v-yes">Recommended</span></div>
          <p>Writes from your Profile’s confirmed facts only, covers this posting’s keywords where they are true, and follows your ${esc(J.track)} playbook. Every bullet shows its source.</p>
          <div class="ch-act"><button class="btn primary" type="button" data-jb="tailor" ${canTailor ? '' : 'disabled'}>${busy ? `Tailoring… about ${usesPro('tailor') ? '1–2 min' : '30–60 s'}` : 'Tailor with Claude'}</button><span class="sub">${why ? esc(why) : costLabel('tailor', eT)}</span></div>
          ${!a ? `<a class="linkbtn" href="#job/${esc(encodeURIComponent(J.id))}">Go to step 1 ›</a>` : ''}</div>
        <div class="choice"><div class="ch-h"><b>Start from your master resume</b><span class="chip tag">Free</span></div>
          <p>Your Profile’s resume bullets, ordered for ${esc(J.track)} and fitted to one page. Instant; you edit it yourself. You can still tailor it with Claude later.</p>
          <div class="ch-act"><button class="btn" type="button" data-jb="base" ${ST.busy ? 'disabled' : ''}>Use master resume</button><span class="sub">no Claude call</span></div></div>
      </div>${busy ? busyCard('tailor:' + J.key, ['Reading the posting and your Profile', 'Choosing your strongest facts', 'Writing bullets in your words', 'Checking every fact against your Profile', 'Fitting one page and running the ATS check'], usesPro('tailor') ? 90 : 45, 6) : ''}</section>${stepNav(J, 'overview', [])}`;
  }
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
function rJob() {
  const id = curId(); const J = resolveJob(id); JOB = J;
  if (!J) return `<div class="panel"><p class="empty">This job is no longer in your listings or applications. <a href="#inbox">Back to New listings</a></p></div>`;
  let st = JOBS.get(J.key);
  if (!st) { loadJob(J); st = JOBS.get(J.key); }
  if (ST.key !== J.key) { ST.key = J.key; ST.model = null; ST.notes = null; ST.fit = null; ST.rw = null; ST.paste = false; ST.pasteText = ""; ST.sec = {}; ST.trimmed = null; }
  if (location.hash.split('/')[2] === 'paste') { ST.paste = true; history.replaceState(null, '', '#job/' + encodeURIComponent(id)); setTimeout(() => { const t = $('#jbPaste'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } }, 60); }
  if (!ST.model && st.resume && st.resume.current) { ST.model = I.clone(st.resume.current); ST.notes = st.resume.notes || null; if (normResume(ST.model)) scheduleSave(); scheduleFit(); }
  const a = st.job && st.job.analysis, app = J.app;
  const appliedOn = app ? ((app.history || []).find((h) => h.s === 'applied') || {}).d || '' : '';
  const head = `<div class="jb-head"><div class="jb-info">${J.track ? `<span class="chip tag">${esc(J.track)}</span>` : ''}${J.location ? `<span>${esc(J.location.split('; ').slice(0, 3).join('; '))}</span>` : ''}${J.posted ? `<span>Posted ${I.ago(J.posted)}</span>` : ''}${J.deadline ? `<span>Deadline ${I.fmt(J.deadline)}</span>` : ''}${app ? I.stChip(app.status) : ''}</div>
    <div class="row">${I.link(J.url, 'Posting ↗', 'btn sm ghost')}${app ? `<button class="btn sm" type="button" data-open="${app.id}">Edit application</button>` : `<button class="btn sm" type="button" data-trackl="${esc(J.l.id)}" title="Save to Applications">Save</button><button class="btn sm" type="button" data-appliedl="${esc(J.l.id)}" title="Add to Applications as applied today">Applied ✓</button>`}</div></div>`;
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
    ['overview', 'Analyze', a ? (st.job.analysisState === 'stale' ? 'part' : 'done') : '', a ? (st.job.analysisState === 'stale' ? 'Posting changed · re-analyze' : f.verdict === 'blocked' ? 'Not eligible' : f.total === null ? 'Fit: not enough info' : `Fit ${f.total}`) : J.l ? `Priority ${J.l.total}` : 'Not analyzed'],
    ['resume', 'Resume', rState, ST.model ? `${isTailored() ? 'Tailored' : exported(st.resume) ? 'Master · exported' : 'Master draft · not tailored'}${(() => { const r = rsScore(ST.model, J); return r && r.total !== null ? ` · score ${r.total}` : ks !== null ? ` · ${ks}% keywords` : ''; })()}` : 'Not started'],
    ['letter', 'Cover letter', lState, LT.model ? (LT.notes && LT.notes.model ? 'Written with Claude' : 'Draft') : 'Optional'],
    ['apply', 'Apply', appliedOn ? 'done' : '', appliedOn ? `Applied ${I.fmt(appliedOn)}` : ST.model ? 'Ready when you are' : 'After the resume']];
  const SR = { done: ', done', part: ', in progress', '': '' };
  const nav = `<nav class="jsteps" aria-label="Application steps"><ol>${steps.map(([k, l, s, sub], i) => `<li><a href="#job/${esc(encodeURIComponent(J.id))}${k === 'overview' ? '' : '/' + k}" class="${s}" ${tab === k ? 'aria-current="step"' : ''}><span class="sn" aria-hidden="true">${s === 'done' ? '✓' : i + 1}</span><span class="stx"><b>${l}</b><small>${esc(sub)}</small></span><span class="sr">${SR[s]}</span></a></li>`).join('')}</ol></nav>`;
  const body = tab === 'resume' ? studioPanel(J, st) : tab === 'letter' ? letterPanel(J, st) : tab === 'apply' ? applyPanel(J, st, appliedOn)
    : `${changeBanner(st.job)}${staleBanner(st.job)}${pasteBox()}${a ? verdict(J, a, f) : stepHero(J)}<div class="jb-grid">${matchPanel(J, a)}${factsPanel(J, a, st.job || {})}</div>`;
  return `<div class="jb">${head}${nav}${st.error ? `<div class="err">${esc(st.error)}</div>` : ''}${body}</div>`;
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
    <div class="row">${model ? `<div class="dlpair" role="group" aria-label="Download"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-${act}="docx">.docx</button><button type="button" data-${act}="pdf">.pdf</button></div><a class="btn sm ghost" href="#job/${id}/${edit}">Edit</a>` : `<a class="btn sm" href="#job/${id}/${edit}">${make}</a>`}</div></div>`;
  const firstUnv = unv ? (() => { for (const s of ST.model.sections) for (const e of s.entries || []) for (const x of e.bullets || []) if (!x.hidden && needsCheck(x)) return x.id; return ''; })() : '';
  const rWarn = [unv ? `${plural(unv, 'item needs', 'items need')} checking <button type="button" class="linkbtn" data-goto="${firstUnv ? 'bul:' + esc(firstUnv) : 'rskills'}">Show me ›</button>` : '',
    rIssues ? `Resume score ${rs.total}: ${plural(rIssues, 'fix', 'fixes')} would raise it <a class="linkbtn" href="#job/${id}/resume">See them ›</a>` : '',
    a && !isTailored() ? `Not tailored to this posting yet: tailoring usually raises the keyword match <a class="linkbtn" href="#job/${id}/resume">Tailor it ›</a>` : ''].filter(Boolean);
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
  const school = [['Graduation', ymLong(pr.graduation)], ['Available from', (p.coverLetter || {}).availability || pr.availability]].filter((r) => r[1]);
  const contact = [['Email', b.email], ['Phone', b.phone], ['LinkedIn', b.linkedin], ['GitHub', b.github], ['Website', b.website && b.website !== b.github ? b.website : '']].filter((r) => r[1]);
  const answers = [...authShort, ...authLong, ...school, ...contact];
  const sv = submittedOf(st.resume);
  const kit = `<section class="panel"><h2>Your application kit</h2>
    ${sv ? `<div class="kit-row"><span class="kit-ic" aria-hidden="true">${EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>')}</span><div class="kit-b"><b>Resume you submitted</b><span class="sub">frozen ${esc(when(sv.at))} when you marked this job applied · keep it for interviews</span></div><div class="row"><span class="dlpair" role="group" aria-label="Download the submitted resume"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-subdl="docx">.docx</button><button type="button" data-subdl="pdf">.pdf</button></span></div></div>` : ''}
    ${doc('Resume', fileBase(p.resumeFileName, J) + '.docx', ST.model, `${isTailored() ? 'tailored for ' + esc(J.company) : 'master resume'}${ST.fit ? ' · ' + pages(ST.fit) : ''}${(() => { const r = rsScore(ST.model, J); return r && r.total !== null ? ` · resume score ${r.total}` : ''; })()}${ks !== null ? ` · ${ks}% keywords` : ''}`, rWarn, 'jb', 'resume', 'Build the resume')}
    ${doc('Cover letter', fileBase(p.coverLetterFileName || 'Cover_Letter_[Company]', J) + '.docx', LT.model, LT.model ? `${LT.notes && LT.notes.model ? 'written with Claude' : 'draft'} · ${pages(LT.fit)}` : 'Optional. Send one when the posting asks for it, or to explain a specific interest.', [], 'lt', 'letter', 'Write one')}</section>`;
  const copyRow = (k, v, multi) => `<dt>${esc(k)}</dt><dd${multi ? ' class="multi"' : ''}><span>${esc(v)}</span><button class="btn sm ghost" type="button" data-jcopy="${esc(v)}" aria-label="Copy ${esc(k)}">Copy</button></dd>`;
  /* One line per answer: question, answer (with a quiet note that is not copied), copy. Long answers wrap under the question. */
  const qaRow = ([k, v, note]) => `<div class="qa2-r${k.length + v.length > 58 ? ' long' : ''}"><span class="qa2-k">${esc(k)}</span><span class="qa2-v">${esc(v)}${note ? ` <small>${esc(note)}</small>` : ''}</span><button class="qa2-c" type="button" data-jcopy="${esc(v)}" aria-label="Copy: ${esc(k)}">Copy</button></div>`;
  const exp = experienceAnswers(J);
  const qa = `<section class="panel"><h2>Answers for the application form <small>from your Profile · copy and paste</small></h2>
    ${answers.length ? [['Work authorization', authShort, true], ['Longer answers for text boxes', authLong, false], ['Graduation and availability', school, false], ['Contact and links', contact, false]]
      .filter((g) => g[1].length).map(([t, rows, op]) => `<details class="qa-g"${op ? ' open' : ''}><summary>${t} <span class="cnt">${rows.length}</span></summary><div class="qa2">${rows.map(qaRow).join('')}</div></details>`).join('')
      : '<p class="empty">Add your contact details and work authorization answer in your Profile.</p>'}
    ${pr.authStatement ? '' : '<p class="sub">Tip: write how you answer work-authorization questions in <button type="button" class="linkbtn" data-goto="fld:preferences.authStatement">Profile › What I am looking for</button> so it is here every time.</p>'}
    <h3 class="qa-h">Professional experience <small>${esc(exp.from)}</small></h3>
    ${exp.items.length ? exp.items.map((x) => `<div class="qa-exp"><div class="qa-exp-h"><b>${esc(x.head)}</b><button class="btn sm" type="button" data-jcopy="${esc(x.all)}" aria-label="Copy the whole entry">Copy all</button></div>
      <dl class="qa">${[['Company', x.company], ['Job title', x.title], ['Location', x.location], ['Start', x.start], ['End', x.end]].filter(([, v]) => v).map(([k, v]) => copyRow(k, v)).join('')}${x.desc ? copyRow('Description', x.desc, true) : ''}</dl></div>`).join('')
      : `<p class="empty">${ST.model ? 'This resume has no Professional Experience entries.' : 'Build the resume first: this section copies its latest Professional Experience.'}</p>`}</section>`;
  const submit = appliedOn
    ? `<section class="panel submit done"><span class="kit-ic" aria-hidden="true">${EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>')}</span><div><b>Applied ${esc(I.fmt(appliedOn))}</b><span class="sub">The tracker reminds you to follow up after ${+I.S.settings.followUpDays || 14} days of silence.</span></div></section>`
    : `<section class="panel submit"><div><b>Submit</b><span class="sub">Open the posting, apply with the files above, then mark it here so reminders and your daily goal count it.</span></div><span class="grow"></span>
      ${I.link(J.url, 'Open the posting ↗', 'btn')}${J.app ? `<button class="btn primary" type="button" data-applied-app="${J.app.id}">I applied ✓</button>` : `<button class="btn primary" type="button" data-appliedl="${esc(J.l.id)}">I applied ✓</button>`}</section>`;
  return `<div class="apply"><div class="apply-main">${kit}${waPanel(J)}${payPanel(J)}${submit}</div>${qa}</div>${stepNav(J, 'letter', [])}`;
}
/* The latest resume's Professional Experience, ready for application forms: structured fields from the Profile
   entry it was written from, and the bullets exactly as they are on the current page. */
function experienceAnswers(J) {
  const m = ST.model, out = { items: [], from: '' };
  if (!m) return out;
  const doc = (JOBS.get(J.key) || {}).resume;
  out.from = `from the latest resume${doc && doc.updatedAt ? ' (' + new Date(doc.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ')' : ''} · copy each field, or the whole entry`;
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

/* ---------- free checklists from the Rice CCD guides ---------- */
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
  const tense = bullets.filter((x) => x.present && /ed$/.test(x.w));
  out.push({ ok: !tense.length, k: 'tense', t: tense.length ? `${plural(tense.length, 'bullet')} in current roles use past tense` : 'Tense matches each role’s dates', tip: 'Present tense for current roles, past tense for finished ones.' });
  const long = bullets.filter((x) => x.b.text.length > 220);
  out.push({ ok: !long.length, k: 'long', t: long.length ? `${plural(long.length, 'bullet')} longer than two lines` : 'Bullets are concise', tip: 'Short, concise phrases; at most two lines.' });
  out.push({ ok: /linkedin/i.test(m.header.contact || ''), k: 'li', t: /linkedin/i.test(m.header.contact || '') ? 'LinkedIn in the header' : 'No LinkedIn in the header', tip: 'Name, city/state, phone, email and LinkedIn on one line.' });
  return out;
}
function checksBox(items, title, source) {
  const bad = items.filter((x) => !x.ok).length;
  return `<details class="checks-box" ${bad ? 'open' : ''}><summary><b>${title}</b> <span class="${bad ? 'warn-t' : 'pos'}">${bad ? plural(bad, 'item') + ' to look at' : 'All checks pass'}</span> <span class="sub">${source || 'Rice CCD guide · free'}</span></summary>
    <ul class="ck">${items.map((x) => `<li class="${x.ok ? 'ok' : 'no'}"><span class="ck-i" aria-hidden="true">${x.ok ? EG('<path d="M2.5 6.3l2.3 2.3 4.7-5"/>') : EG('<path d="M6 2.6v4.2"/><path d="M6 9.3v.1"/>')}</span><span>${esc(x.t)}${x.ok ? '' : `<span class="sub">${esc(x.tip)}</span>`}</span></li>`).join('')}</ul></details>`;
}
/* Stock phrases recruiters skim past, and wording that reads as machine-written. Mirrors the list in ai.COVER_RULES. */
const CLICHE = /i am writing to (express|apply)|passionate|perfect fit|esteemed|to whom it may concern|dream (company|job)|thrilled|excited to apply|leverag(e|ing) my|fast-paced|dynamic (team|environment)|cutting-edge|unique blend|proven track record|hit the ground running|aligns? perfectly|i am confident that|\bdelve|tapestry|team player|detail-oriented|—/i;
function letterChecks(m, f, company) {
  const paras = (m.paragraphs || []).filter((x) => !x.hidden).map((x) => (typeof x === 'string' ? x : x.text) || '').filter((x) => x.trim()), all = paras.join(' ');
  const words = all.split(/\s+/).filter(Boolean).length;
  const sents = all.split(/(?<=[.!?])\s+/).filter((x) => x.trim());
  const last = paras.slice(-2).join(' ');
  return [
    { ok: f ? f.pages === 1 : false, t: f ? (f.pages === 1 ? `One page at ${f.size} pt` : `${f.pages} pages: shorten a paragraph`) : 'Checking page length…', tip: 'No more than one page.' },
    { ok: true, t: 'Same header and font as your resume', tip: '' },
    { ok: !!(m.salutation || '').trim() && !/whom it may concern/i.test(m.salutation), t: (m.salutation || '').trim() ? `Addressed: “${m.salutation.trim()}”` : 'No salutation', tip: 'Address the hiring manager or recruiter by name when you can; never “To whom it may concern”.' },
    { ok: !!(m.re || '').trim(), t: (m.re || '').trim() ? 'Names the position (Re: line)' : 'No Re: line naming the position', tip: 'Reference the position you are applying for.' },
    { ok: !!company && new RegExp(company.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(all), t: `Mentions ${company}${new RegExp((company || '-').split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(all) ? '' : ': not yet'}`, tip: 'Say specifically why this organization and role, not just that it is “excellent”.' },
    { ok: /\d/.test(all), t: /\d/.test(all) ? 'Gives specific, quantified examples' : 'No numbers in the examples', tip: 'Give specific examples of past accomplishments.' },
    ...(() => {
      const per = paras.map((x) => letterStyle(x)), flat = per.flat(), c = letterCtx(), has = (re) => flat.filter((x) => re.test(x));
      const lens = sents.map((x) => x.split(/\s+/).filter(Boolean).length), long = lens.filter((n) => n > 25).length, max = Math.max(0, ...lens);
      const opener = per.filter((x) => x.some((y) => /^First sentence/.test(y))).length, copied = has(/^Copied/), maxim = has(/^Maxim/), names = has(/^Call it/);
      const head = [...(m.recipient || []), m.re || '', m.salutation || ''].join(' '), urlBad = c.urlBad.filter((t) => new RegExp('\\b' + t + '\\b', 'i').test(all + ' ' + head));
      return [
        { ok: !opener, t: opener ? `${opener} paragraph${opener > 1 ? 's open' : ' opens'} without “I” or your project as the subject` : 'Every paragraph opens with “I” or your project', tip: 'Start each paragraph with what you did, not with “your team” or the role.' },
        { ok: max <= 30 && (!lens.length || long / lens.length <= 0.4), t: max > 30 ? `Longest sentence: ${max} words` : `${lens.length - long} of ${lens.length} sentences at 25 words or fewer`, tip: 'Short, direct sentences you could say in an interview: most under 25 words, none over 30.' },
        { ok: !copied.length, t: copied.length ? copied[0] : c.grams.size ? 'Nothing copied from the posting' : 'Posting text not saved: copy check skipped', tip: 'Describe the team’s work in your own words instead of repeating the job description.' },
        { ok: !maxim.length, t: maxim.length ? maxim[0] : 'No maxims: every sentence is specific', tip: 'Replace general statements with something you did or found.' },
        { ok: !names.length, t: names.length ? names[0] : 'Each project keeps one name', tip: 'Set a fixed name in Profile › Projects › Name in cover letters.' },
        { ok: !urlBad.length, t: urlBad.length ? `“${urlBad[0]}” comes from the URL, not the posting` : 'Company named as the posting writes it', tip: 'Use the company name from the job page (e.g. “Forward”), not the one in its web address.' },
      ];
    })(),
    { ok: /interview|discuss|conversation|speak with|talk with|meet/i.test(last), t: /interview|discuss|conversation|speak with|talk with|meet/i.test(last) ? 'Asks for a conversation or interview' : 'Closing doesn’t mention an interview', tip: 'Indicate your desire and availability for an interview.' },
    { ok: words >= 200 && words <= 420, t: `${words} words`, tip: 'About 250–380 words fits one page comfortably.' },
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
    <div class="dgrid"><label class="field"><span>Address it to <span class="hint">a name and title if you know it</span></span><input type="text" id="ltTo" value="${esc(fm.to || '')}" placeholder="e.g. Ms. Jane Lee, University Recruiter — or leave blank"></label>
      <label class="field"><span>Availability</span><input type="text" id="ltAvail" value="${esc(fm.avail !== undefined ? fm.avail : cl.availability || '')}" placeholder="e.g. May 18 – Aug 14, 2027; can relocate"></label></div>
    <label class="field"><span>Why this company or team, in your words <span class="hint">the most persuasive part — Claude won’t invent it · shared with your Why ${esc(J.company || 'this company')} answer</span></span><textarea id="ltWhy" class="auto" rows="2" placeholder="e.g. I use Pinterest for project ideas and want to work on its recommendation experiments">${esc(fm.why !== undefined ? fm.why : myWhy(J))}</textarea></label>
    <details class="why lt-emph" ${(fm.emph || []).length ? 'open' : ''}><summary>Experiences to emphasize <span class="hint">optional · otherwise Claude picks the best fit${(fm.emph || []).length ? ` · ${fm.emph.length} chosen` : ''}</span></summary><div class="checks sm">${ents.map((n) => `<label><input type="checkbox" data-lt-emph value="${esc(n)}" ${(fm.emph || []).includes(n) ? 'checked' : ''}> ${esc(n.length > 48 ? n.slice(0, 46) + '…' : n)}</label>`).join('')}</div></details>
    <label class="field"><span>Other instructions <span class="hint">optional</span></span><input type="text" id="ltIns" value="${esc(fm.ins || '')}" placeholder="e.g. Keep it under 300 words; mention I can work on-site in Sunnyvale"></label>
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
    <ul class="rbs lt-ps">${m.paragraphs.map((p, i) => { const srcs = (p.src || '').split(',').map((x) => x.trim()).filter(Boolean), ok = srcs.every((x) => pointText(x) !== null), open = LT.rw && LT.rw.id === p.id;
      return `<li class="rb${p.hidden ? ' off' : ''}"><textarea class="auto" rows="3" data-lt-p="paragraphs.${i}.text" aria-label="Paragraph ${i + 1}">${esc(p.text)}</textarea>
        <div class="rb-acts"><span class="src ${ok ? 'ok' : 'no'}" title="${srcs.length ? esc(srcs.map((x) => x + ': ' + (pointText(x) || 'not in your Profile')).join('\n')) : 'No profile facts cited'}">${srcs.length ? (ok ? '✓ ' : '⚠ ') + esc(srcs.join(', ')) : 'no facts cited'}</span>${(() => { const iss = paraIssues(p).concat(letterStyle(p)); return iss.length ? `<span class="src no fc" title="${esc(iss.join('\n'))}">⚠ ${esc(iss[0])}${iss.length > 1 ? ` +${iss.length - 1}` : ''}</span>` : ''; })()}<span class="grow"></span>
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
  if (!LT.model) return `<section class="panel rs-start"><h2>Write the cover letter <small>optional</small></h2><p class="sub">One page, same header and font as your resume. Many internship applications don’t ask for one; skip this step if this one doesn’t.</p>
    ${ST.model ? '' : `<div class="notice"><span>Tip: build the resume first. The letter then reuses its strongest points, so both tell the same story. <a href="#job/${id}/resume">Go to the resume ›</a></span></div>`}${letterForm(J)}</section>${stepNav(J, 'resume', [['apply', false, 'Skip to Apply']])}`;
  const n = LT.notes;
  const lorigin = n && n.model ? `<span class="chip v-yes">Written with Claude</span><span class="sub">${esc(n.model)}${n.cost ? ' · ' + money(n.cost) : ''}</span>` : '<span class="chip tag">Draft</span>';
  return `<section class="panel rs"><div class="rs-top"><div class="rs-origin"><div class="row">${lorigin}<span id="ltState" class="savestate">${doc && doc.updatedAt ? 'Saved' : ''}</span></div>${lifecycle(doc, 'letter', J)}</div>
    <div class="row rs-bar">${doc && (doc.versions || []).length ? `<select id="ltVer" aria-label="Versions"><option value="">Versions (${doc.versions.length})…</option>${doc.versions.slice().reverse().map((v) => `<option value="${v.id}">${esc(new Date(v.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · ${esc(v.label)}</option>`).join('')}</select>` : ''}<button class="btn sm ghost" type="button" data-lt="version">Save version</button><button class="btn sm${LT.showForm ? ' on' : ''}" type="button" data-lt="form" aria-expanded="${!!LT.showForm}">${LT.showForm ? 'Close' : 'Rewrite with Claude…'}</button></div></div>
    ${LT.showForm ? `<div class="panel inset">${letterForm(J)}</div>` : ''}
    ${n && ((n.notes || []).length || (n.questions || []).length || (n.jdMatches || []).length) ? `<details class="why rs-notes"><summary>Notes from Claude${n.model ? ` · ${esc(n.model)} · ${money(n.cost)}` : ''}${n.repaired ? ' · rules fixed in a second pass' : ''}</summary><ul class="jb-ul">${(n.notes || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${(n.jdMatches || []).length ? `<p class="sub"><b>Posting points → where the letter answers them</b></p><ul class="jb-ul">${n.jdMatches.map((j) => `<li><b>${esc(j.point)}</b>${j.section ? ` <span class="sub">(${esc(j.section)})</span>` : ''}: ${j.evidence ? `“${esc(j.evidence)}”` : '<span class="sub">skipped, no matching experience in your Profile</span>'}</li>`).join('')}</ul>` : ''}${(n.questions || []).length ? `<div class="notice"><span><b>Could make it stronger:</b> ${n.questions.map(esc).join(' · ')}</span></div>` : ''}</details>` : ''}
    <div class="rs-grid"><div class="rs-left">${letterEditor(LT.model)}</div>
      <div class="rs-right"><div class="rs-sticky"><div class="row rs-exp"><span id="ltFit"></span><span class="grow"></span><div class="dlpair" role="group" aria-label="Download"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-lt="docx">.docx</button><button type="button" data-lt="pdf">.pdf</button></div><button class="btn sm ghost" type="button" data-lt="copy">Copy text</button></div>
        <div class="rs-canvas"><div id="ltPaper" class="rs-paper">${LT.fit && LT.fit.render ? svgPages(LT.fit) : '<p class="empty" style="padding:16px">Laying out…</p>'}</div></div><div id="ltChecks">${checksBox(letterChecks(LT.model, LT.fit, J.company), 'Cover letter checklist')}</div></div></div></div></section>
    ${stepNav(J, 'resume', [['apply', true]])}`;
}
/* ---------- Expected salary (DESIGN.md §34) ----------
   Forms ask "Expected salary". The guide answers from the best evidence it has, and says which: the posting's own
   range ("From the posting", as LinkedIn and Glassdoor label employer-provided pay), else your analyzed postings at the
   same company, else an estimate from your analyzed postings for the same track (5 or more). No Claude call. */
const PAY = { memo: '', peers: [] };
function payPeers() {
  const kit = I.kitAll(), sig = I.kitRev() + '|' + I.S.apps.length;
  if (PAY.memo === sig) return PAY.peers;
  const L = new Map(I.scored().map((l) => [I.listingKey(l), l]));
  PAY.peers = Object.keys(kit).filter((k) => kit[k].pay).map((key) => {
    const k = kit[key], a = I.appForKey(key), l = L.get(key), role = k.role || (a || l || {}).role || '';
    return { key, company: k.co || (a || l || {}).company || '', role, track: (a && a.track) || (l && l.t) || C.inferTrack(role), range: C.payRangeOf({ pay: k.payFull || k.pay, payRange: k.payRange }) };
  }).filter((p) => p.range);
  PAY.memo = sig;
  return PAY.peers;
}
function payBackground() {
  const p = P.data || {}, pr = p.preferences || {};
  return { degree: pr.degreePursuing || ((p.education || [])[0] || {}).level || '', internships: (p.experience || []).filter((e) => /intern|co-?op/i.test(e.title || '')).length, minHourly: C.minHourlyOf(pr.compensation) };
}
/* For an application, a listing or an open job: { posting range, advice }. */
function payFor(x) {
  if (!x) return null;
  const key = x.key || I.listingKey({ url: x.url, company: x.company, role: x.role }), st = JOBS.get(key), k = I.kitOf(x) || {};
  const an = st && st.job && st.job.analysis;
  const posting = an ? C.payRangeOf(an) : k.pay ? C.payRangeOf({ pay: k.payFull || k.pay, payRange: k.payRange }) : null;
  const track = x.track && TRACKS.includes(x.track) ? x.track : C.inferTrack(x.role);
  const adv = C.payAdvice({ key, company: x.company, track, trackName: I.TRACK_NAME[track] || track, posting, background: payBackground(), peers: payPeers() });
  if (!PAYM.state) loadPayMarket();
  const asWritten = (x.app && x.app.pay) || (an && an.pay) || k.payFull || k.pay || '';
  return { key, posting, adv, track, analyzed: !!an || !!k.analyzed, asWritten, analyzedAt: !(x.app && x.app.pay) && st && st.job ? st.job.analyzedAt : '', fromApp: !!(x.app && x.app.pay) };
}
window.IATPay = { adviceFor: (a) => (payFor(a) || {}).adv };
const perHr = (v) => '$' + (v >= 100 ? Math.round(v) : Math.round(v * 2) / 2).toLocaleString('en-US', { maximumFractionDigits: 1 });
const perMo = (h) => '$' + (Math.round(h * C.HOURS_YEAR / 12 / 50) * 50).toLocaleString('en-US');
/* The posting's pay converted to an hourly figure, for Job facts ("≈ $37.50–$54.81 an hour"). */
function payHourlyNote(a) {
  const r = C.payRangeOf(a); if (!r || r.unit === 'hour' || r.currency !== 'USD') return '';
  return ` <span class="sub">≈ ${perHr(r.hourlyLo)}${r.hourlyHi - r.hourlyLo >= 0.5 ? '–' + perHr(r.hourlyHi) : ''} an hour</span>`;
}
function payPanel(J) {
  const g = payFor(J); if (!g) return '';
  const A = g.adv, est = A.basis === 'track' || A.basis === 'all' || A.basis === 'company', none = A.basis === 'none', id = esc(encodeURIComponent(J.id));
  const mk = C.marketFor(g.track);
  const qaRow = ({ k, v }) => `<div class="qa2-r${k.length + v.length > 58 ? ' long' : ''}"><span class="qa2-k">${esc(k)}</span><span class="qa2-v">${esc(v)}</span><button class="qa2-c" type="button" data-jcopy="${esc(v)}" aria-label="Copy: ${esc(k)}">Copy</button></div>`;
  const lv = `<a class="linkbtn pay-lv" href="https://www.levels.fyi/internships/?search=${encodeURIComponent(J.company)}" target="_blank" rel="noopener">${esc(J.company)} on Levels.fyi ↗</a>`;
  const rel = !none && mk && A.mid ? (A.mid > mk.hi * 1.05 ? 'above' : A.mid < mk.lo * 0.95 ? 'below' : 'within') : '';
  const mkLine = mk ? `<p class="pay-line"><span class="pay-key mk" aria-hidden="true"></span><span>Salary sites, ${esc(mk.track === 'all' ? 'all interns' : (I.TRACK_NAME[mk.track] || mk.track) + ' interns')}: <b>${perHr(mk.lo)}${mk.hi - mk.lo >= 0.5 ? '–' + perHr(mk.hi) : ''}</b> an hour${rel ? ` · this ${est ? 'estimate' : 'posting'} is ${rel} that` : ''} <span class="sub">${esc(mk.sources.map((s) => s.src).join(', '))} · ${marketAge(mk)}</span></span></p>` : '';
  const srcLine = g.asWritten ? `<p class="pay-line pay-asis"><span class="pay-key src" aria-hidden="true"></span><span>As written: “${esc(g.asWritten)}” <span class="sub">${g.analyzedAt ? 'read ' + esc(I.fmt(String(g.analyzedAt).slice(0, 10))) : ''}${g.fromApp ? 'typed in the application' : ''}</span></span></p>` : '';
  if (none) return `<section class="panel pay-panel"><div class="pay-h"><h2>Expected salary <small>for the form’s pay question</small></h2>${lv}</div>
    <p class="empty">${esc(A.why[0])}${g.analyzed ? '' : ` <a class="linkbtn" href="#job/${id}">Analyze the posting ›</a> reads its pay.`}</p>${mkLine}
    <div class="qa2">${A.answers.map(qaRow).join('')}</div></section>`;
  /* One hourly scale holds the posted range (blue), the salary sites (thin gray line below it), your answer (ink tick)
     and, for an estimate, its median (DESIGN.md §34–36). */
  const lo0 = Math.min(A.lo, mk ? mk.lo : A.lo), hi0 = Math.max(A.hi, mk ? mk.hi : A.hi);
  const span = Math.max(hi0 - lo0, hi0 * 0.1), from = Math.max(0, lo0 - span * 0.25), to = hi0 + span * 0.25;
  const pct = (v) => Math.max(0, Math.min(100, ((v - from) / (to - from)) * 100)).toFixed(1);
  const mine = J.app && J.app.expectedPay;
  const peers = payPeers().filter((p) => p.key !== g.key && p.range.currency === 'USD');
  const ck = (c) => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const near = [...peers.filter((p) => ck(p.company) === ck(J.company)), ...peers.filter((p) => ck(p.company) !== ck(J.company) && p.track === g.track)]
    .filter((p) => { const m = (p.range.hourlyLo + p.range.hourlyHi) / 2; return m >= 10 && m <= 150; }).slice(0, 8);
  const L = A.likely, lk = L && (L.hi - L.lo >= 0.5 ? `${perHr(L.lo)}–${perHr(L.hi)}` : perHr(L.hi));
  const steps = (A.steps || []).length ? `<table class="pay-steps"><caption>How ${esc(A.askText)} was set</caption><tbody>${A.steps.map((s) => `<tr><td>${esc(s.k)}${s.src ? `<span class="sub">${esc(s.src)}</span>` : ''}</td><td class="num">${s.v > 0 && s !== A.steps[0] ? '+' : ''}${Math.round(s.v * 100)}%</td></tr>`).join('')}
    <tr class="tot"><td>Position in the ${est ? 'estimated' : 'posted'} range (${perHr(A.lo)} to ${perHr(A.hi)})</td><td class="num">${Math.round(A.pos * 100)}% → ${perHr(A.ask)}</td></tr></tbody></table>` : '';
  return `<section class="panel pay-panel" aria-labelledby="payH"><div class="pay-h"><h2 id="payH">Expected salary <small>for the form’s pay question</small></h2>${lv}</div>
    <div class="pay-head">
      <div class="pay-fig${est ? ' est' : ''}"><span class="pay-ask">${est ? '~' : ''}${esc(A.askText.replace(/\/.*/, ''))}</span><span class="pay-u">per ${A.unit}</span></div>
      <div class="pay-src"><b>${esc(A.label)}</b><span class="sub">${A.single ? `One rate · ${perHr(A.hi)} an hour · ≈ ${perMo(A.hi)} a month` : `${est ? 'Estimate' : 'Range'} ${perHr(A.lo)}–${perHr(A.hi)} an hour${A.tier ? ` · ${esc(A.tier)}’s rate` : ''} · ≈ ${perMo(A.lo)}–${perMo(A.hi)} a month`}</span></div>
    </div>
    <div class="pay-meter${est ? ' est' : ''}" role="img" aria-label="${esc(`${est ? 'Estimated' : 'Posted'} ${A.single ? 'rate ' + perHr(A.hi) : `range ${perHr(A.lo)} to ${perHr(A.hi)}`} an hour; suggested answer ${perHr(A.ask)}${mk ? `; salary sites ${perHr(mk.lo)} to ${perHr(mk.hi)}` : ''}`)}">
      <span class="pm-track"></span>${mk ? `<span class="pm-mk" style="left:${pct(mk.lo)}%;width:${Math.max(0.8, pct(mk.hi) - pct(mk.lo)).toFixed(1)}%"></span>` : ''}<span class="pm-range" style="left:${pct(A.lo)}%;width:${(pct(A.hi) - pct(A.lo)).toFixed(1)}%"></span>
      ${est && A.basis !== 'company' ? `<span class="pm-mid" style="left:${pct(A.mid)}%" title="Median ${perHr(A.mid)}"></span>` : ''}
      <span class="pm-ask" style="left:${pct(A.ask)}%"><span>You ${perHr(A.ask)}</span></span>
      ${A.single ? '' : `<span class="pm-lo" style="left:${pct(A.lo)}%">${perHr(A.lo)}</span><span class="pm-hi" style="left:${pct(A.hi)}%">${perHr(A.hi)}</span>`}
    </div>
    <div class="pay-lines">${srcLine}${mkLine}${lk ? `<p class="pay-line"><span class="pay-key lk" aria-hidden="true"></span><span>Likely offer: <b>${lk}</b> an hour <span class="sub">${A.single ? 'the posted rate' : 'a quarter of the way up to the middle: most hires are paid below the middle of a posted range (Glassdoor)'}</span></span></p>` : ''}</div>
    <div class="qa2">${A.answers.map(qaRow).join('')}</div>
    ${J.app ? `<div class="pay-rec">${mine ? `<span class="sub">You gave <b>${esc(mine)}</b>${mine === A.askText ? '' : ` · suggested ${esc(A.askText)}`}</span><span class="grow"></span>${mine === A.askText ? '' : `<button class="btn sm" type="button" data-pay-use="${esc(A.askText)}">Record ${esc(A.askText)} instead</button>`}`
      : `<span class="sub">Record what you write, so Insights can compare it with offers.</span><span class="grow"></span><button class="btn sm" type="button" data-pay-use="${esc(A.askText)}">Record ${esc(A.askText)}</button>`}</div>` : ''}
    <details class="pay-more"><summary>How this was worked out${near.length ? ` · ${near.length} similar postings` : ''}</summary>
      ${steps}
      <ul class="pay-why">${((A.steps || []).length ? A.why.filter((w) => /posting sets a separate|Raised to the minimum/.test(w)) : A.why).map((w) => `<li>${esc(w)}</li>`).join('')}${A.notes.map((w) => `<li class="note">${esc(w)}</li>`).join('')}</ul>
      ${near.length ? `<h3 class="pay-sub">Similar postings you analyzed <small>same company first, then ${esc(I.TRACK_NAME[g.track] || g.track)}</small></h3><ul class="pay-near">${near.map((p) => `<li><span class="pn-co">${esc(p.company)}<span class="sub">${esc(p.role)}</span></span><span class="pn-v">${perHr(p.range.hourlyLo)}${p.range.hourlyHi - p.range.hourlyLo >= 0.5 ? '–' + perHr(p.range.hourlyHi) : ''}<small>/hr</small></span></li>`).join('')}</ul>` : ''}
      ${mk ? `<p class="sub pay-note">Salary-site figures: ${mk.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.src)}</a> ${esc(s.stat)} ${perHr(s.h)}${s.asOf ? ` (${esc(s.asOf)})` : ''}`).join(' · ')}. ${esc(marketAge(mk))}. Sites measure different people (self-reported, postings, surveys), so they are shown as a spread; this posting is the closest evidence.</p>` : ''}
    </details>
  </section>`;
}
/* ---------- Market pay (DESIGN.md §36): salary-site figures, checked monthly by the server (ai.market_refresh) ---------- */
const PAYM = { state: null, loading: false, busy: false };
function loadPayMarket() {
  if (PAYM.loading || !P.server) return;
  PAYM.loading = true;
  api('GET', 'api/pay/market').then((s) => { PAYM.state = s; C.setPayMarket(s && s.market); PAY.memo = ''; I.render(); }).catch(() => {}).finally(() => { PAYM.loading = false; });
}
const payMarket = () => C.mergeMarket(PAYM.state && PAYM.state.market);
const marketDays = (mk) => { const d = String((mk && mk.checked) || '').slice(0, 10); return d ? Math.max(0, -I.daysFrom(d)) : null; };
function marketAge(mk) {
  const d = marketDays(mk), when = mk && mk.checked ? I.fmt(String(mk.checked).slice(0, 10)) : '';
  return `${mk && mk.live ? 'checked' : 'built in,'} ${when}${d !== null && d > 45 ? ` · ${d} days old` : ''}`;
}
function marketControl() {
  const s = PAYM.state || {}, mk = C.marketFor('SWE'), d = marketDays(mk);
  return `<span class="mkt-ctl"><span class="sub">Salary-site figures: ${esc(marketAge(mk))}${s.auto && s.configured ? ' · updated monthly' : ''}</span>${s.configured ? `<button class="linkbtn" type="button" data-pay-mkt ${PAYM.busy ? 'disabled' : ''}>${PAYM.busy ? 'Checking the sites…' : d !== null && d > 45 ? 'Update now' : 'Check again'}</button>` : ''}</span>`;
}
async function refreshMarket() {
  if (PAYM.busy) return;
  PAYM.busy = true; I.render();
  try { const s = await api('POST', 'api/pay/market/refresh', {}); PAYM.state = s; C.setPayMarket(s.market); PAY.memo = ''; I.toast(`Salary-site figures updated · ${money((s.market || {}).cost || 0)}`); }
  catch (e) { I.toast(e.message || 'Could not update the salary-site figures'); }
  finally { PAYM.busy = false; I.render(); }
}
/* ---------- Insights › Pay (DESIGN.md §35–36) ----------
   Per track on one hourly axis: the middle half of every posting the tracker analyzed (light blue: the live market
   from postings), a tick per posting you sent (blue), the salary sites (thin gray line), your target (ink) and what
   you asked (ink caret). Each row opens the postings behind it; the ones not counted say why. */
const PAYI = { rows: [] };
I.HOOKS.payInsights = (appliedA) => {
  if (!PAYM.state) loadPayMarket();
  const bg = payBackground(), peers = payPeers(), rows = appliedA.map((a) => {
    const k = I.kitOf(a) || {}, r = a.pay ? C.parsePay(a.pay) : null;
    const range = r || (k.pay ? C.payRangeOf({ pay: k.payFull || k.pay, payRange: k.payRange }) : null);
    const asked = a.expectedPay ? (C.parsePay(a.expectedPay) || {}).hourlyLo || 0 : 0;
    const offer = a.status === 'offer' && a.pay ? (C.parsePay(a.pay) || {}).hourlyLo || 0 : 0;
    const t0 = a.track && TRACKS.includes(a.track) ? a.track : C.inferTrack(a.role);
    return { track: TRACKS.includes(t0) ? t0 : 'Other', range, asked, offer, meta: { id: a.id, company: a.company, role: a.role, status: a.status, payText: a.pay || k.payFull || k.pay || '', expectedPay: a.expectedPay || '' } };
  });
  const P0 = C.payStats(rows, bg), Al = P0.all, T = P0.tracks.filter((t) => t.n);
  PAYI.rows = Al.items;
  const head = `<h2>Pay <small>per hour · the ${plural(Al.n, 'application')} you sent · ${Al.withPay} state pay</small></h2>`;
  if (!Al.withPay) return `<section class="panel ins-pay">${head}<p class="empty">None of your sent applications’ postings states pay yet. Analyze them (or type the pay in each application) to see what they pay.</p><div class="ins-pay-f">${marketControl()}</div></section>`;
  const live = Object.fromEntries(T.map((t) => [t.track, C.postingMarket(peers, t.track)]));
  const vals = []; for (const t of T) { vals.push(...t.mids); const m = t.market; if (m && m.track !== 'all') vals.push(m.lo, m.hi); if (t.target) vals.push(t.target); if (live[t.track].p25) vals.push(live[t.track].p25, live[t.track].p75); }
  const from = Math.max(0, Math.floor((Math.min(...vals) - 3) / 5) * 5), to = Math.ceil((Math.max(...vals) + 3) / 5) * 5;
  const pct = (v) => Math.max(0, Math.min(100, ((v - from) / (to - from)) * 100)).toFixed(1);
  const step = (to - from) > 60 ? 20 : 10, ticks = []; for (let v = Math.ceil(from / step) * step; v <= to; v += step) ticks.push(v);
  const tile = (v, l, d, tip) => `<div role="listitem" title="${esc(tip)}"><b class="mono">${v}</b><span>${l}</span>${d ? `<small>${d}</small>` : ''}</div>`;
  const few = (n, what) => `${n} ${what} · too few to tell`;
  const asked = Al.asked.length;
  const kpi = `<div class="outcomes ins-kpi" role="list">
    ${tile(Al.enough ? perHr(Al.med) : '—', 'posted, typical', Al.enough ? `middle half ${perHr(Al.p25)}–${perHr(Al.p75)}` : few(Al.withPay, 'with pay'), 'Median of each posting’s mid-point, per hour, for the applications you sent. A range appears from 5 postings.')}
    ${Al.marketMix ? tile(perHr(Al.marketMix.mid), 'salary sites', 'your tracks, weighted', 'The middle of the salary sites’ figures for each track you applied to, weighted by how many applications you sent in it. Sites cover more companies than you apply to.') : tile('—', 'salary sites', 'no figures for your tracks', '')}
    ${tile(Al.enough && Al.likely ? `${perHr(Al.likely.lo)}–${perHr(Al.likely.hi)}` : '—', 'likely offer', Al.enough ? 'quarter-way up to the middle' : 'needs 5 postings with pay', 'For each posting, from a quarter of the way up its range to its middle (Glassdoor: most hires are paid below the middle of the posted range); the median of those. Replaced by your real offers once you record them.')}
    ${tile(Al.enough ? perHr(Al.target) : '—', 'your target', Al.enough ? 'what the guide suggests' : 'needs 5 postings with pay', 'Median of the answer the Expected salary guide suggests for each posting, from your degree and past internship.')}
    ${Al.offers.length ? tile(perHr(Al.offerMed), 'offered', `median of ${Al.offers.length}`, 'Pay on applications at the Offer stage.')
      : tile(asked >= P0.minN ? perHr(Al.askedMed) : asked ? Al.asked.map(perHr).join(', ') : '—', 'you asked', asked >= P0.minN ? `median of ${asked}` : asked ? few(asked, asked === 1 ? 'answer' : 'answers') : 'record it in the Apply step', 'The expected pay you recorded on your applications. Offers appear here once you have one.')}</div>`;
  const row = (t) => {
    const m = t.market && t.market.track !== 'all' ? t.market : null, lv = live[t.track] || {}, name = I.TRACK_NAME[t.track] || t.track;
    const ticksH = t.mids.map((v) => `<i class="ptk" style="left:${pct(v)}%"></i>`).join('');
    const lines = [`<span>${t.enough ? `<b>${perHr(t.p25)}–${perHr(t.p75)}</b> yours, middle half` : t.withPay ? `<b>${t.withPay}</b> with pay · too few for a range` : 'No pay stated'}</span>`,
      `<span>${[lv.p25 ? `all postings ${perHr(lv.p25)}–${perHr(lv.p75)} (${lv.n})` : '', m ? `sites ${perHr(m.lo)}${m.hi - m.lo >= 0.5 ? '–' + perHr(m.hi) : ''}` : '', t.enough ? `target ${perHr(t.target)}` : ''].filter(Boolean).join(' · ')}</span>`].join('');
    const items = t.items.slice().sort((a, b) => (b.counted || 0) - (a.counted || 0) || (b.mid || 0) - (a.mid || 0));
    return `<li><details class="pr"><summary><span class="pr-l"><b>${esc(name)}</b><span class="sub">${plural(t.n, 'application')}</span></span>
      <span class="pr-s" aria-hidden="true"><span class="ps-t"></span>${m ? `<span class="ps-mk" style="left:${pct(m.lo)}%;width:${Math.max(0.8, pct(m.hi) - pct(m.lo))}%"></span>` : ''}${lv.p25 ? `<span class="ps-live" style="left:${pct(lv.p25)}%;width:${Math.max(0.8, pct(lv.p75) - pct(lv.p25))}%"></span>` : ''}${ticksH}${t.enough ? `<span class="ps-tg" style="left:${pct(t.target)}%"></span>` : ''}${t.asked.map((v) => `<i class="pa" style="left:${pct(v)}%"></i>`).join('')}</span>
      <span class="pr-n">${lines}</span></summary>
      <div class="pr-b"><div class="tscroll"><table class="pay-t"><thead><tr><th scope="col">Company · role</th><th scope="col">Pay as written</th><th scope="col" class="num">Per hour</th></tr></thead>
        <tbody>${items.map((x) => `<tr class="${x.counted ? '' : 'off'}"><td><a href="#job/${esc(encodeURIComponent(x.id))}/apply">${esc(x.company)}</a><span class="sub">${esc(x.role)} · ${esc(I.LABEL[x.status] || x.status)}${x.expectedPay ? ` · you gave ${esc(x.expectedPay)}` : ''}</span></td><td class="pw">${x.payText ? `<span class="pw-t" title="${esc(x.payText)}">${esc(x.payText)}</span>` : '<span class="sub">—</span>'}${x.why ? `<span class="sub">Not counted: ${esc(x.why)}</span>` : ''}</td>
          <td class="num">${x.counted ? `${perHr(x.lo)}${x.hi - x.lo >= 0.5 ? '–' + perHr(x.hi) : ''}<span class="sub">target ${perHr(x.target)}</span>` : '—'}</td></tr>`).join('')}</tbody></table></div></div></details></li>`;
  };
  const ex = Object.entries(Al.excluded).sort((a, b) => b[1] - a[1]);
  return `<section class="panel ins-pay">${head}
    ${kpi}
    <ul class="pay-rows">${T.map(row).join('')}</ul>
    <div class="pay-axis" aria-hidden="true"><span></span><span class="pa-s">${ticks.map((v) => `<i style="left:${pct(v)}%">$${v}</i>`).join('')}</span><span></span></div>
    <div class="legend"><span><i class="lg-t"></i>A posting you sent</span><span><i class="lg-live"></i>All postings analyzed, middle half</span><span><i class="lg-mk"></i>Salary sites</span><span><i class="lg-tg"></i>Your target</span><span><i class="lg-ask"></i>You asked</span></div>
    <p class="sub ins-pay-x">${ex.length ? `Not counted: ${ex.map(([k, v]) => `${v} ${esc(k.toLowerCase())}`).join(' · ')}. ` : ''}Select a track to see every posting behind it.</p>
    <div class="ins-pay-f">${marketControl()}<span class="grow"></span><button type="button" class="btn sm" data-pay-csv>Download pay data (.csv)</button></div>
    <details class="why"><summary>How to read this, and where the figures come from</summary><p class="sub">Amounts are per hour (a year is 2,080 hours; a month 173). <b>Yours</b> is each posting’s mid-point for the applications you sent; ranges appear from 5 postings. <b>All postings</b> is every posting the tracker has analyzed, so it moves as new postings come in. <b>Salary sites</b> measure different people (Levels.fyi self-reported and tech-heavy, Indeed and ZipRecruiter postings, Payscale and Salary.com surveys, NACE employers), so they are shown as a spread and never averaged into one market rate; they also cover more companies than you apply to. <b>Likely offer</b> follows Glassdoor’s finding that most hires are paid below the middle of a posted range. Postings outside $10–$150 an hour or in another currency are not counted.</p>
      <p class="sub">${Object.entries(payMarket().tracks).map(([k, xs]) => `<b>${esc(k === 'all' ? 'All interns' : I.TRACK_NAME[k] || k)}:</b> ${xs.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.src)}</a> ${esc(s.stat)} ${perHr(s.h)}${s.n ? ` (${Number(s.n).toLocaleString('en-US')})` : ''}${s.asOf ? `, ${esc(s.asOf)}` : ''}`).join(', ')}`).join('<br>')}</p></details>
  </section>`;
};
function payCsv() {
  const q = (v) => { const s = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const head = ['company', 'role', 'track', 'status', 'pay_as_written', 'hourly_low', 'hourly_high', 'hourly_mid', 'counted', 'not_counted_because', 'target_hourly', 'expected_pay_you_gave', 'offer_hourly'];
  const r2 = (x) => (x || x === 0) && x !== '' ? Math.round(x * 100) / 100 : '';
  const lines = PAYI.rows.map((x) => [x.company, x.role, x.track, x.status, x.payText, x.counted ? r2(x.lo) : '', x.counted ? r2(x.hi) : '', x.counted ? r2(x.mid) : '', x.counted ? 'yes' : 'no', x.why || '', x.counted ? r2(x.target) : '', x.expectedPay, x.offer ? r2(x.offer) : ''].map(q).join(','));
  const blob = new Blob([[head.join(','), ...lines].join('\n') + '\n'], { type: 'text/csv' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `pay-${I.iso(new Date())}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-pay-mkt],[data-pay-csv]'); if (!t) return;
  if (t.hasAttribute('data-pay-mkt')) refreshMarket(); else payCsv();
});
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
        <button class="btn primary" type="button" data-wa-act="write" data-id="${esc(x.id)}" ${can ? '' : 'disabled'}>${busy ? 'Writing…' : has ? 'Write again' : 'Write with Claude'}</button>${has ? `<button class="btn ghost" type="button" data-wa-act="close" data-id="${esc(x.id)}">Cancel</button>` : ''}</div>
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
    const notes = { notes: x.notes, questions: x.questions, keywordsUsed: x.keywordsUsed, model, cost: r.usage.cost, companyName: x.companyName || '', jdMatches: x.jdMatches || [], styleIssues: x.styleIssues || [], repaired: !!r.usage.repaired };
    await letterVersion(`Claude · ${model}`, 'ai', J, letter, notes);
    if ((JOB && JOB.key === J.key)) { LT.model = letter; LT.notes = notes; LT.showForm = false; letterFit(); }
    I.toast(`${(JOB && JOB.key === J.key) ? 'Cover letter written' : `Cover letter for ${J.company} written`}${postingNote(x.posting)} · ${usedText(r.usage)}`);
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

/* ---------- actions ---------- */
async function analyze(pasted, refetch) {
  if (ST.busy === 'analyze') return I.toast('Already analyzing this posting…');
  const J = JOB; ST.busy = 'analyze'; ST.err = null; I.render();
  try {
    const r = await api('POST', 'api/ai/analyze', Object.assign(meta(J), { text: pasted || undefined, refetch: !!refetch }));
    const st = JOBS.get(J.key); if (st) st.job = r.job; AI.status = r.status; if ((JOB && JOB.key === J.key)) { ST.paste = false; ST.pasteText = ""; }
    if (J.app && r.job.analysis) syncApp(J.app, r.job.analysis);
    I.loadKit();
    I.toast(`Analyzed · ${usedText(r.usage)} · ${r.usage.in + r.usage.cacheRead + r.usage.cacheWrite} in / ${r.usage.out} out tokens`);
  } catch (e) {
    if (e.status === 422) ST.paste = true;
    ST.err = { task: 'analyze', key: J.key, msg: e.message || 'The local server did not answer.' }; // stays on the page until you retry
    I.toast(e.message);
  } finally { ST.busy = ''; busyDone('analyze:'); I.render(); }
}
/* Fill empty application fields from the analysis (never overwrite what you entered). */
function syncApp(app, a) {
  let ch = false;
  /* The analysis's reading (corrected for "legally authorized to work in the U.S.", which CPT/OPT meets). A value the
     analysis set is kept in step with it; a value you chose yourself is never overwritten. */
  const sp = C.authStatus(a.sponsorship || {});
  const want = ['sponsors', 'cpt_opt_ok'].includes(sp) ? 'yes' : ['no_sponsorship', 'citizens_only', 'clearance_required'].includes(sp) ? 'no' : 'unknown';
  if ((app.sponsor === 'unknown' || app.sponsorFrom === 'analysis') && app.sponsor !== want && (want !== 'unknown' || app.sponsorFrom === 'analysis')) { app.sponsor = want; app.sponsorFrom = 'analysis'; ch = true; }
  // Set to "no" by the old misreading of the plain authorization sentence (before the analysis value was tracked).
  if (app.sponsor === 'no' && !app.sponsorFrom && sp === 'auth_required') { app.sponsor = 'unknown'; app.sponsorFrom = 'analysis'; ch = true; }
  if (!app.deadline && a.timing && /^\d{4}-\d{2}-\d{2}$/.test(a.timing.deadline || '')) { app.deadline = a.timing.deadline; ch = true; }
  if (ch) I.save();
}
/* What the server did to the posting before writing (fresh_posting), for the toast: " · posting changed, re-analyzed". */
function postingNote(p) {
  if (!p) return '';
  if (p.note) return ' · ' + p.note;
  return p.changed ? ' · the posting changed: re-read and re-analyzed' : p.analyzed ? ' · posting analyzed first' : p.reread ? ' · posting re-read, unchanged' : '';
}
/* One Claude call that writes or revises the resume for job J. revise: apply one request to the current draft and keep the rest. */
/* Once a page exists (this job's draft, or a Claude-tailored base for the track), tailoring UPDATES that page: Claude keeps
   its sections, entries and wording and changes only what this posting needs. fresh: rebuild from the Profile instead. */
const hasPage = (J, track) => !!((JOB && JOB.key === J.key && ST.model) || (JOBS.get(J.key) || {}).resume && JOBS.get(J.key).resume.current || tbTailored(track || J.track));
async function runTailor(J, track, instructions, revise, fresh) {
  const st = JOBS.get(J.key);
  ST.busy = revise ? 'revise' : 'tailor'; ST.busyKey = J.key; I.render();
  try {
    const here0 = JOB && JOB.key === J.key;
    const cur = (here0 && ST.model) || (st && st.resume && st.resume.current) || null;
    const before = cur && here0 ? { model: I.clone(ST.model), notes: ST.notes ? I.clone(ST.notes) : null } : null;
    if (cur) await saveVersion(revise ? 'Before revising' : 'Before updating', 'you', J, cur);
    const start = cur || masterFor(track), update = !revise && !fresh && !!(cur || tbTailored(track));
    const baseline = revise || update ? draftText(start) : resumeText(start);
    const r = await api('POST', 'api/ai/tailor', Object.assign(meta(J), { track, instructions, baseline, revise: !!revise, update }));
    AI.status = r.status;
    /* Bound to J: if you opened another job meanwhile, the result is saved to this job and that editor is not touched. */
    /* The server read the posting again if it was old and re-analyzed it if it changed: use that record from here on. */
    if (r.job && st) { st.job = r.job; if (J.app && r.job.analysis) syncApp(J.app, r.job.analysis); }
    const pst = postingNote(r.result.posting);
    if (r.result.posting && (r.result.posting.analyzed || r.result.posting.changed)) I.loadKit();
    const model = fromAI(r.result, P.data);
    if (cur) { model.font = cur.font || model.font; model.size = cur.size || model.size; if (cur.boldKeywords === false) model.boldKeywords = false; if (cur.boldMetrics === false) model.boldMetrics = false; }
    const kws = (st.job && st.job.analysis && st.job.analysis.keywords) || [];
    model.bold = boldTerms(model, kws, r.result.keywordsUsed, (st.job && st.job.analysis && st.job.analysis.requiredSkills) || []);
    const trimmed = await fitOnePage(model, kws);
    const notes = { changes: r.result.changes, questions: r.result.questions, keywordsSkipped: r.result.keywordsSkipped, keywordsUsed: r.result.keywordsUsed, model: (AI.status.modelLabels[r.usage.model] || r.usage.model) + (r.usage.provider === 'pro' ? ' via Claude Pro' : ''), cost: r.usage.cost, track };
    if (revise) notes.request = instructions.trim();
    await saveVersion(`Claude · ${notes.model}${revise ? ' · revise: ' + instructions.slice(0, 40) : update ? ' · update' + (instructions ? ': ' + instructions.slice(0, 32) : '') : fresh && cur ? ' · rebuilt from Profile' : instructions ? ' · ' + instructions.slice(0, 40) : ''}`, 'ai', J, model, notes);
    const unv = checkCount(model);
    const here = JOB && JOB.key === J.key;
    let ats = ''; try { ats = ' · ' + atsSummary(atsItems(await api('POST', 'api/resume/fit', { resume: model }), model, J)); } catch (_) { ats = ''; }
    if (here) { ST.model = model; ST.notes = notes; ST.trimmed = trimmed; ST.undo = before ? Object.assign(before, { key: J.key }) : null; ST.revText = revise ? '' : ST.revText; scheduleFit(); }
    I.toast(`${here ? (revise ? 'Revised' : update ? 'Updated for this posting' : 'Tailored') : `Resume for ${J.company} ${revise ? 'revised' : update ? 'updated' : 'tailored'}`}${pst} · ${usedText(r.usage)}${trimmed.length ? ' · trimmed to one page' : ''}${ats}${unv ? ` · ${unv} item${unv > 1 ? 's' : ''} to check` : ''}`);
  } catch (e) { I.toast(e.message); }
  finally { ST.busy = ''; ST.busyKey = null; busyDone('tailor:'); busyDone('revise:'); I.render(); }
}
/* Ask Claude for a change in your own words, applied to the current draft. Sits under the resume header once there is a draft. */
const REVISE_IDEAS = ['Use more of the posting’s required skills, where true', 'Stronger numbers and results', 'Shorten every bullet to one line', 'Swap in my most relevant project'];
function revisePanel(J, a, canTailor, why) {
  if (!a) return '';
  const busy = ST.busy === 'revise' && ST.busyKey === J.key, undo = ST.undo && ST.undo.key === J.key;
  const req = ST.notes && ST.notes.request;
  return `<form class="revise" id="rvForm" aria-label="Ask Claude to revise this resume">
    <label for="rvIns" class="rv-l"><b>Ask Claude to revise</b><span class="sub">Describe the change. Claude edits this draft, keeps the rest, and still uses only your Profile’s facts.</span></label>
    <div class="rv-box"><textarea id="rvIns" rows="2" maxlength="1500" placeholder="e.g. Lead with my internship and mention SQL in its first bullet" ${busy ? 'disabled' : ''}>${esc(ST.revText || '')}</textarea>
      <button class="btn primary" type="submit" ${canTailor && !busy ? '' : 'disabled'} title="${esc(why || '')}">${busy ? `Revising… ${usesPro('tailor') ? '1–2 min' : '30–60 s'}` : 'Revise'}</button></div>
    <div class="rv-foot"><div class="rv-ideas" role="group" aria-label="Ideas">${REVISE_IDEAS.map((x) => `<button type="button" class="chip rv-idea" data-rv="${esc(x)}" ${busy ? 'disabled' : ''}>${esc(x)}</button>`).join('')}</div>
      <span class="sub">${why ? esc(why) : `${usesPro('tailor') ? 'Claude Pro · no API cost' : 'about the cost of a tailor'} · ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'}↵ to send`}</span></div>
    ${req || undo ? `<div class="rv-last">${req ? `<span class="sub">Last request: “${esc(req)}”</span>` : ''}${undo ? `<button class="btn sm ghost" type="button" data-jb="rv-undo">Undo last Claude change</button>` : ''}</div>` : ''}
  </form>`;
}
async function tailor() {
  const J = JOB, st = JOBS.get(J.key);
  const trackOpts = TRACKS.map((t) => `<option value="${t}" ${t === J.track ? 'selected' : ''}>${t} · ${I.TRACK_NAME[t]}</option>`).join('');
  const cfg = AI.status.config, page = hasPage(J, J.track), mine = !!ST.model;
  I.openDialog(`<form class="mbody" id="tlForm" method="dialog"><h2 id="dlgTitle">${page ? 'Update' : 'Tailor'} the resume for ${esc(J.company)}</h2>
    <p class="empty">${page ? `Claude edits ${mine ? 'the page you have now' : `your ${esc(J.track)} base resume`}: it keeps the sections, entries and wording, and changes only what makes it fit this posting better (true keywords, a stronger point, skill order). Every change is listed afterwards.` : 'Claude writes from your Profile only (confirmed points), targets this posting’s keywords and follows your resume rules.'} ${mine ? 'Your current page is kept as a version.' : ''}</p>
    <div class="grid2"><label class="field"><span>Track</span><select id="tlTrack">${trackOpts}</select><span class="hint">sets the lead-with order from your Profile</span></label>
      <label class="field"><span>Model</span><input type="text" readonly value="${esc(modelName('tailor'))}"><span class="hint">change in Settings › Claude API</span></label></div>
    <label class="field"><span>Instructions for this version <span class="hint">optional</span></span><textarea id="tlIns" rows="3" placeholder="e.g. Lead with the tracker project; keep the TrailUp project off"></textarea></label>
    <label class="switch"><input type="checkbox" id="tlPost" ${cfg.includePosting ? 'checked' : ''}> Include a trimmed posting excerpt (better wording, about 1.5K more input tokens)</label>
    ${page ? '<label class="switch"><input type="checkbox" id="tlFresh"> Start over: rebuild the page from my Profile instead of editing it</label>' : ''}
    <div class="mfoot"><button class="btn ghost" type="button" data-close>Cancel</button><button class="btn primary" type="submit">${page ? 'Update' : 'Tailor'}</button></div></form>`);
  $('#tlForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const track = $('#tlTrack').value, instructions = $('#tlIns').value, inc = $('#tlPost').checked, fresh = !!($('#tlFresh') && $('#tlFresh').checked);
    I.dlg.close();
    if (inc !== cfg.includePosting) { try { AI.status = await api('POST', 'api/ai/config', { includePosting: inc }); } catch (e) { I.toast('Could not save this choice: ' + e.message + ' Try again.'); } }
    await runTailor(J, track, instructions, false, fresh);
  });
}
async function rewrite(bid) {
  const J = JOB, r = ST.rw, b = findBullet(bid); if (!b) return;
  const st = JOBS.get(J.key), a = st.job && st.job.analysis;
  const ins = { stronger: 'Use a stronger action verb and make the impact clearer', shorter: 'Make it fit on one line (under 120 characters) without losing the key fact', specific: 'Make it more specific using the source facts' }[r.mode] || '';
  const kw = r.mode === 'keyword' ? ($('#rwKw') || {}).value : '';
  const ci = $('#rwCustom'); if (ci) r.custom = ci.value || '';
  const instruction = [ins, kw ? `Work in the keyword "${kw}" only if the source facts truthfully support it` : '', r.custom].filter(Boolean).join('. ');
  const srcs = (b.src || '').split(',').map((x) => pointText(x.trim())).filter(Boolean);
  r.busy = true; rerenderKeepFocus();
  try {
    const res = await api('POST', 'api/ai/rewrite', Object.assign(meta(J), { bullet: b.text, sources: srcs, keywords: a ? a.keywords.map((k) => k.term) : [], instruction, context: b._ctx || '' }));
    AI.status = res.status;
    if (ST.rw !== r || !(JOB && JOB.key === J.key)) return; // closed, or another bullet/job is open now
    r.options = res.result.options || []; r.kw = kw;
  } catch (e) { I.toast(e.message); }
  finally { r.busy = false; rerenderKeepFocus(); }
}
function findBullet(bid) { for (const s of ST.model.sections) for (const e of s.entries || []) for (const b of e.bullets || []) if (b.id === bid) return b; return null; }
async function exportDoc(model, fmt, template, after, kind) {
  const J = JOB, name = (template || 'Resume_[Company]').replace('[Company]', J.company.replace(/[^A-Za-z0-9]+/g, '')) || 'Document';
  kind = kind || 'resume';
  try {
    await flushJob(J, kind); // the export is recorded against the saved content, so save it first
    const r = await fetch('api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resume: model, format: fmt, filename: name, key: J.key, kind }) });
    if (!r.ok) { let m = 'Export failed'; try { m = (await r.json()).error; } catch (_) { /* ignore */ } throw new Error(m); }
    const blob = await r.blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${name}.${fmt}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    if (after) await after(name);
    try { const d = await api('GET', 'api/job?key=' + encodeURIComponent(J.key)); const st = JOBS.get(J.key); if (st) { st.resume = d.resume; st.letter = d.letter; } } catch (_) { I.toast('Exported. The “exported” mark updates after a reload.'); }
    I.loadKit(); if (JOB && JOB.key === J.key) I.render();
    const ab = +(r.headers.get('X-ATS-Issues') ?? -1);
    I.toast(`Downloaded ${name}.${fmt} · a copy is in data/exports${ab === 0 ? ' · ATS check on the file passed' : ab > 0 ? ` · ATS check: ${plural(ab, 'item')} to look at (Review)` : ''}`);
  } catch (e) { I.toast(e.message); }
}
function exportAs(fmt) {
  const J = JOB;
  return exportDoc(ST.model, fmt, P.data.resumeFileName, async (name) => {
    if (J.app && J.app.resume !== `${name}.${fmt}` && (fmt === 'docx' || !J.app.resume)) { I.checkpoint(); J.app.resume = `${name}.${fmt}`; I.save(); }
  }, 'resume');
}
function rerenderKeepFocus() {
  const ae = document.activeElement, key = ae && (ae.dataset.rs || ae.dataset.pf || ae.dataset.ltP || ae.id), sel = ae && 'selectionStart' in ae ? [ae.selectionStart, ae.selectionEnd] : null;
  const y = window.scrollY; I.render(); window.scrollTo(0, y);
  if (!key) return;
  const el = $(`[data-rs="${key}"]`) || $(`[data-pf="${key}"]`) || $(`[data-lt-p="${key}"]`) || document.getElementById(key);
  if (el) { el.focus({ preventScroll: true }); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch (_) { /* ignore */ } }
}
function rsAction(a, el) {
  const [k, ...r] = a.split(':'), m = ST.model, n = r.map(Number);
  const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  if (k === 'rw') { ST.rw = ST.rw && ST.rw.id === r[0] ? null : { id: r[0], mode: 'stronger', options: null }; return rerenderKeepFocus(); }
  if (k === 'rwm') { ST.rw.mode = r[0]; ST.rw.custom = ($('#rwCustom') || {}).value || ''; return rerenderKeepFocus(); }
  if (k === 'rwgo') return rewrite(r[0]);
  if (k === 'rvfix') { const f = (rsScore(ST.model, JOB) || { fixes: [] }).fixes[n[1]]; ST.rw = { id: r[0], mode: 'review', custom: f ? f.text : '', options: null, inReview: true }; return rewrite(r[0]); }
  if (k === 'rvundo') { const lf = ST.lastFix, b = lf && findBullet(lf.id); if (b) b.text = lf.text; ST.lastFix = null; scheduleSave(); scheduleFit(); return rerenderKeepFocus(); }
  if (k === 'okb') { const b = findBullet(r[0]); if (b) b.unverified = false; I.toast('Marked as checked'); }
  else if (k === 'rwuse') { const b = findBullet(r[0]); ST.lastFix = ST.rw.inReview ? { id: b.id, text: b.text } : null; b.text = ST.rw.options[n[1]].text; ST.rw = null; }
  else if (k === 'mvb') mv(m.sections[n[0]].entries[n[1]].bullets, n[2], n[3]);
  else if (k === 'hideb') { const b = m.sections[n[0]].entries[n[1]].bullets[n[2]]; b.hidden = !b.hidden; }
  else if (k === 'delb') m.sections[n[0]].entries[n[1]].bullets.splice(n[2], 1);
  else if (k === 'addb') { const bs = m.sections[n[0]].entries[n[1]].bullets; bs.push({ id: sid(), text: '', src: '' }); setTimeout(() => { const t = $(`[data-rs="sections.${n[0]}.entries.${n[1]}.bullets.${bs.length - 1}.text"]`); if (t) t.focus(); }, 0); }
  else if (k === 'hidee') { const e = m.sections[n[0]].entries[n[1]]; e.hidden = !e.hidden; }
  else if (k === 'mve') mv(m.sections[n[0]].entries, n[1], n[2]);
  else if (k === 'dele') { if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Click again'; return; } m.sections[n[0]].entries.splice(n[1], 1); }
  else if (k === 'hides') m.sections[n[0]].hidden = !m.sections[n[0]].hidden;
  else if (k === 'mvs') mv(m.sections, n[0], n[1]);
  else if (k === 'addl') m.sections[n[0]].lines.push({ label: '', value: '' });
  else if (k === 'dell') m.sections[n[0]].lines.splice(n[1], 1);
  else if (k === 'mvl') mv(m.sections[n[0]].lines, n[1], n[2]);
  else return;
  scheduleSave(); scheduleFit(); rerenderKeepFocus();
}
/* Keep the resume on one page at 10 pt or larger by hiding the least valuable content first, and say what was hidden.
   Order: Leadership & Activities (unless you chose "Always"), then the bullets that match the fewest posting keywords
   (experience keeps 3, projects keep 2), then extra projects, then the summary. Nothing is deleted: each item keeps its eye button. */
const COMFORT_PT = 10.5; // trimming stops once the page fits at this size with normal spacing
async function fitOnePage(m, keywords) {
  const mode = (P.data && P.data.resumeActivities) || 'auto', hidden = [];
  const kws = (keywords || []).map((k) => ({ re: new RegExp('(^|[^a-z0-9])' + String(k.term || k).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])'), w: +k.importance || 1 }));
  const rel = (txt) => { const t = String(txt || '').toLowerCase(); return kws.reduce((n, k) => n + (k.re.test(t) ? k.w : 0), 0); };
  const vis = (arr) => (arr || []).filter((x) => !x.hidden);
  const sec = (k) => m.sections.find((x) => x.key === k && !x.hidden);
  const name = (e) => (e.title || e.subtitle || 'an entry').split(',')[0];
  const trimLeadership = (keepEntries, keepBullets) => {
    const L = sec('leadership'); if (!L) return false;
    const es = vis(L.entries);
    for (let i = es.length - 1; i >= 0; i--) { const bs = vis(es[i].bullets); if (bs.length > keepBullets) { bs[bs.length - 1].hidden = true; hidden.push(`1 bullet in ${name(es[i])} (activity)`); return true; } }
    if (es.length > keepEntries) { es[es.length - 1].hidden = true; hidden.push(`${name(es[es.length - 1])} (activity)`); return true; }
    if (!keepEntries) { L.hidden = true; for (let j = hidden.length - 1; j >= 0; j--) if (hidden[j].endsWith('(activity)')) hidden.splice(j, 1); hidden.push('Leadership & Activities section'); return true; }
    return false;
  };
  /* Value of a bullet: posting relevance first, then evidence (a number is worth about one important keyword),
     then position (Claude and you put the strongest first), with experience kept over projects. Long bullets cost space. */
  const trimBullet = () => {
    let best = null;
    for (const k of ['projects', 'experience']) {
      const S2 = sec(k); if (!S2) continue;
      vis(S2.entries).forEach((e, ei) => {
        const bs = vis(e.bullets), floor = k === 'experience' ? 3 : 2; if (bs.length <= floor) return;
        bs.forEach((b, bi) => { const sc = rel(b.text) * 100 + (/\d/.test(b.text || '') ? 250 : 0) - (b.text || '').length / 10 - ei * 3 - bi * 4 + (bi === 0 ? 200 : 0) + (k === 'experience' ? 40 : 0); /* the first bullet says what the work was: keep it */ if (!best || sc < best.sc) best = { b, e, sc }; });
      });
    }
    if (!best) return false; best.b.hidden = true; hidden.push(`1 bullet in ${name(best.e)}`); return true;
  };
  const trimProject = () => {
    const P2 = sec('projects'), es = P2 ? vis(P2.entries) : []; if (es.length <= 2) return false;
    const worst = es.slice().sort((x, y) => rel(x.title + ' ' + vis(x.bullets).map((b) => b.text).join(' ')) - rel(y.title + ' ' + vis(y.bullets).map((b) => b.text).join(' ')) || es.indexOf(y) - es.indexOf(x))[0];
    worst.hidden = true; hidden.push(`${name(worst)} (project)`); return true;
  };
  const trimSummary = () => { const s2 = m.sections.find((x) => x.kind === 'summary' && !x.hidden); if (!s2) return false; s2.hidden = true; hidden.push('Summary'); return true; };
  const steps = mode === 'always' ? [trimBullet, trimProject, () => trimLeadership(1, 1), trimSummary] : [() => trimLeadership(0, 1), trimBullet, trimProject, trimSummary];
  for (let i = 0; i < 40; i++) {
    let f; try { f = await api('POST', 'api/resume/fit', { resume: m }); } catch (_) { break; }
    ST.fit = f;
    if (f.pages === 1 && f.size >= COMFORT_PT && f.tight >= 1) break;
    if (!steps.some((fn) => fn())) break;
  }
  return hidden;
}
const trimText = (h) => { const c = {}; h.forEach((x) => { c[x] = (c[x] || 0) + 1; }); return Object.entries(c).map(([k, n]) => n > 1 && k.startsWith('1 bullet') ? k.replace('1 bullet', n + ' bullets') : k).join(' · '); };
async function jobAction(k) {
  const J = JOB, st = JOBS.get(J.key);
  if (k === 'analyze') return analyze();
  if (k === 'reanalyze') return analyze(null, true);
  if (k === 'paste') { ST.paste = true; I.render(); const t = $('#jbPaste'); if (t) t.focus(); return; }
  if (k === 'paste-cancel') { ST.paste = false; ST.pasteText = ''; return I.render(); }
  if (k === 'analyze-paste') { const t = ($('#jbPaste') || {}).value || ''; if (t.trim().length < 200) return I.toast('Paste the full job description (at least a few paragraphs).'); return analyze(t); }
  if (k === 'tailor') return tailor();
  if (k === 'rv-undo') {
    const u = ST.undo; if (!u || u.key !== J.key) return;
    await saveVersion('Revision undone', 'you'); ST.model = u.model; ST.notes = u.notes; ST.undo = null; ST.trimmed = null;
    try { await putDoc('resume', J, ST.model, { notes: ST.notes || {} }); I.loadKit(); } catch (_) { scheduleSave(); }
    scheduleFit(); I.render(); return I.toast('Revision undone · the revised draft is kept as a version');
  }
  if (k === 'base') {
    if (!P.data || !P.data.basics.name) return I.toast('Fill in your Profile first.');
    if (ST.model) await saveVersion('Before reset to master', 'you');
    const tb = tbTailored(J.track), m = masterFor(J.track), A = st.job && st.job.analysis; if (A) m.bold = boldTerms(m, A.keywords, [], A.requiredSkills); const h = await fitOnePage(m, A && A.keywords); ST.model = m; ST.notes = null; ST.trimmed = h; await saveVersion(tb ? `${J.track} base resume` : 'Master resume', 'base'); I.render();
    return I.toast(`Started from your ${tb ? J.track + ' base' : 'master'} resume · free${h.length ? ' · trimmed to fit one page' : ''}`);
  }
  if (k === 'version') { await saveVersion('Saved by you', 'you'); I.render(); return I.toast('Version saved'); }
  if (k === 'compare') {
    const vs = ((st.resume && st.resume.versions) || []).slice().reverse(); if (!vs.length || !ST.model) return;
    const pick = vs.find((v) => v.label.startsWith('Before')) || vs[0];
    I.openDialog(`<div class="mbody"><h2 id="dlgTitle">Compare the current page with…</h2><ul class="vd-pick">${vs.slice(0, 15).map((v) => `<li><button type="button" class="btn sm ${v === pick ? 'primary' : 'ghost'}" data-vdiff="${esc(v.id)}">${esc(new Date(v.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · ${esc(v.label)}</button></li>`).join('')}</ul><div class="mfoot"><span class="spacer"></span><button class="btn ghost" type="button" data-close>Cancel</button></div></div>`, 'wide');
    return;
  }
  if (k === 'review') return markReviewed('resume');
  if (k === 'fit1') { const A = st.job && st.job.analysis; const h = await fitOnePage(ST.model, A && A.keywords); ST.trimmed = h; scheduleSave(); I.render(); return I.toast(h.length ? `Hid ${h.length} item${h.length > 1 ? 's' : ''} so it fits one page at ${COMFORT_PT} pt` : ST.fit && ST.fit.pages > 1 ? 'Still over one page: shorten some bullets by hand' : ST.fit && ST.fit.size < COMFORT_PT ? 'Nothing left to hide safely: shorten a bullet by hand' : 'Already fits one page'); }
  if (k === 'trim-ok') { ST.trimmed = null; return I.render(); }
  if (k === 'docx' || k === 'pdf') return exportAs(k);
  if (k === 'copy') { const t = resumeText(ST.model); return I.copyText(t).then(() => I.toast('Resume text copied'), () => I.toast('Copy failed')); }
  return st;
}

/* ---------- Data check: wrong or stale data, each with its fix ---------- */
function dataChecks() {
  const S = I.S, F = I.F, out = [], today = new Date().toISOString().slice(0, 10), add = (sev, area, text, fix) => out.push({ sev, area, text, fix });
  const open = (a) => `<button class="btn xs" type="button" data-open="${esc(a.id)}">Edit application</button>`;
  // Applications
  const seen = new Map();
  for (const a of S.apps) {
    const h = a.history || [], ds = h.map((x) => x.d);
    if (['applied', 'oa', 'interview', 'offer', 'rejected', 'ghosted'].includes(a.status) && !h.some((x) => x.s === 'applied')) add('err', 'Applications', `${a.company}: ${I.LABEL[a.status]} but no applied date, so follow-ups and weekly counts miss it`, open(a));
    if (ds.some((d, i) => i && d < ds[i - 1])) add('warn', 'Applications', `${a.company}: status history dates are out of order`, open(a));
    if (a.status === 'saved' && a.deadline && a.deadline < today) add('warn', 'Applications', `${a.company}: still saved, but the deadline was ${I.fmt(a.deadline)}`, open(a));
    if (h.some((x) => x.d > today)) add('warn', 'Applications', `${a.company}: a status date is in the future`, open(a));
    const k = I.listingKey(a); if (seen.has(k)) add('err', 'Applications', `${a.company} · ${a.role}: tracked twice`, open(a)); else seen.set(k, a);
  }
  // Documents
  if (DOCS.list) for (const r of DOCS.list) {
    const app = I.appForKey(r.key), d = r.resume;
    if (!d) continue;
    if (app && ['applied', 'oa', 'interview', 'offer'].includes(app.status) && !d.submittedAt) add('warn', 'Resumes', `${r.company}: applied, but no “Submitted” resume is recorded, so you can’t tell what the employer has`, `<button class="btn xs" type="button" data-freeze="${esc(r.key)}" title="Only if the current page is what you sent">Current page is what I sent</button>`);
    if (d.editedSinceSubmit && app && ['oa', 'interview'].includes(app.status)) add('warn', 'Resumes', `${r.company}: you have an ${app.status === 'oa' ? 'assessment' : 'interview'}, and the resume changed after you sent it. Prepare from the submitted version`, `<button class="btn xs" type="button" data-dl="resumesent:pdf:${esc(r.key)}">Download sent .pdf</button>`);
  }
  // Cleanup: long-quiet applications and open ones that cannot be scored
  if (I.cleanupLists) {
    const c = I.cleanupLists();
    if (c.quiet.length) add('warn', 'Applications', `${plural(c.quiet.length, 'application')} applied with no reply for 30+ days: close them as No response so your rates stay honest`, '<button class="btn xs" type="button" data-action="cleanup">Clean up…</button>');
    if (c.unscored.length) add('info', 'Applications', `${plural(c.unscored.length, 'open application')} with no posting text saved, so no score`, '<button class="btn xs" type="button" data-action="cleanup">Review…</button>');
  }
  // Profile
  if (P.data) {
    const n = toConfirm(P.data).length; if (n) add('warn', 'Profile', `${plural(n, 'point')} not confirmed: Claude can’t use them`, '<button class="btn xs" type="button" data-goto="sec:basics">Review them</button>');
    const Sk = C.skillSet(P.data, {}), no = new Set((P.data.notYet || []).flatMap(C.splitTerms).map(C.nk));
    const manual = S.settings.skillsSource === 'manual'; // with Profile skills, the scorer and the Profile cannot disagree
    const bad = manual ? (S.settings.mySkills || []).filter((x) => no.has(C.nk(x))) : [];
    if (bad.length) add('err', 'Profile', `Ticked for listing scores but on your Do not claim list: ${bad.join(', ')}`, '<a class="btn xs" href="#profile/skills">Open Skills</a>');
    const unshown = manual ? (S.settings.mySkills || []).filter((x) => !C.claimable(x, Sk)) : [];
    if (unshown.length) add('info', 'Profile', `Ticked for listing scores but not in any Profile skill line or job: ${unshown.join(', ')}. Add them to a skill line if true, or untick them`, '<a class="btn xs" href="#profile/skills">Open Skills</a>');
  }
  // Listings feed
  const f = F.fetch;
  if (!f) add('warn', 'Listings', 'Listings have never been refreshed', '');
  else {
    const age = (Date.now() - new Date(f.at).getTime()) / 36e5;
    if (f.error) add('err', 'Listings', `The last refresh failed: ${f.error}`, '<a class="btn xs" href="#settings/search">Refresh settings</a>');
    else if (age > 26) add('warn', 'Listings', `Listings were last refreshed ${Math.round(age)} hours ago (the Mac may have been asleep or offline)`, '<a class="btn xs" href="#settings/search">Refresh now</a>');
    if (f.usingCache) add('warn', 'Listings', 'SimplifyJobs could not be reached at the last refresh, so an older copy of the feed was used', '');
    /* USCIS stopped publishing yearly employer files after FY2023, so an old USCIS year is not something you can fix.
       Current sponsorship comes from DOL's quarterly LCA files: ask for one when none is loaded or the newest is
       more than two quarters behind (DOL publishes about six weeks after each quarter ends). */
    const lm = (AI.status && AI.status.lca) || {}, DOL = '<a class="btn xs" href="https://www.dol.gov/agencies/eta/foreign-labor/performance" target="_blank" rel="noopener">Open DOL data ↗</a><button class="btn xs" type="button" data-ai="lcapick">Import file…</button>';
    const lagDays = lm.to ? (Date.now() - new Date(lm.to + 'T12:00:00').getTime()) / 864e5 : 0;
    if (AI.status && !lm.to) add('warn', 'Listings', `Sponsorship counts use USCIS approvals from ${f.h1b || 'FY2023'}, the last year USCIS published. Import DOL’s latest quarterly LCA file to see which employers filed for software and data H-1Bs in the last 12 months`, DOL);
    else if (lagDays > 200) add('warn', 'Listings', `The newest DOL filing data ends ${I.fmt(lm.to)}. A newer quarter is out; import it`, DOL);
    else if (lm.partial) add('info', 'Listings', `DOL filing counts cover ${lm.label}, less than 12 months. Import the earlier quarters of the same year for full-year counts`, DOL);
    const unread = F.listings.filter((l) => l.source === 'simplify' && !l.textRead).length;
    if (unread) add('info', 'Listings', `${plural(unread, 'listing')} could not be read (the career site blocked it), so skills, deadline and sponsorship come from the feed only`, '');
  }
  return out;
}
function dataCheckPanel() {
  if (!DOCS.list && !DOCS.loading) loadDocs();
  const L = dataChecks(), SEV = { err: ['bad', 'Fix'], warn: ['warn', 'Check'], info: ['', 'Note'] };
  const errs = L.filter((x) => x.sev === 'err').length, warns = L.filter((x) => x.sev === 'warn').length;
  return `<section class="panel" id="s-health"><h2>Data check <small>${L.length ? `${errs ? plural(errs, 'problem') : ''}${errs && warns ? ' · ' : ''}${warns ? plural(warns, 'thing') + ' to check' : ''}${!errs && !warns ? 'notes only' : ''}` : 'everything looks right'}</small></h2>
    <p class="sub">Checks your applications, resumes, Profile and listings for missing, contradictory or stale data. Runs every time you open this page; nothing is changed until you press a button.</p>
    ${L.length ? `<ul class="fixlist dcheck">${L.map((x) => `<li><span class="fix-w"><b><span class="dc-sev ${SEV[x.sev][0]}">${SEV[x.sev][1]}</span> ${esc(x.area)}</b><span class="fix-t">${esc(x.text)}</span></span><span class="fix-a">${x.fix}</span></li>`).join('')}</ul>` : '<p class="pos">No missing, contradictory or stale data found.</p>'}</section>`;
}
/* ---------- settings: DOL LCA filings (current sponsorship signal) ---------- */
function lcaField(m) {
  const n = (x) => Number(x || 0).toLocaleString('en-US');
  return `<div class="field" id="s-lca"><span>Recent H-1B filings <span class="hint">U.S. Department of Labor · the current signal that an employer sponsors software and data roles</span></span>
    <div class="row">${m.to ? `<span class="chip v-yes">${esc(m.label)}</span><span class="sub">${n(m.techFilings)} tech filings (SOC 15-) of ${n(m.filings)} certified H-1B filings · ${n(m.employers)} employers · ${esc((m.files || []).join(', ').replace(/_/g, ' '))}</span>` : '<span class="chip tag">Not imported</span><span class="sub">Listings use USCIS approvals only</span>'}
      <button class="btn sm" type="button" data-ai="lcapick">Import a DOL quarter…</button><input type="file" id="lcaFile" accept=".xlsx,.csv" hidden></div>
    <details class="why"><summary>How to import and what the number means</summary><ol class="jb-ul">
      <li>Open DOL’s <a href="https://www.dol.gov/agencies/eta/foreign-labor/performance" target="_blank" rel="noopener noreferrer">OFLC performance data</a> page, Disclosure Data, LCA Programs (H-1B, H-1B1, E-3).</li>
      <li>Download the newest quarter (for example LCA_Disclosure_Data_FY2026_Q4.xlsx). Files are large; import as many quarters as you like, a case is counted once.</li>
      <li>Import it here. Reading takes about a minute; every listing updates right away.</li></ol>
      <p class="sub">Counted: certified H-1B Labor Condition Applications in computer and math occupations (software, data, analytics: SOC 15-xxxx) in the 12 months up to the newest decision date. An LCA is filed before every H-1B petition, so it shows an employer sponsoring these roles now. It is not an approved visa and includes transfers and extensions, and a posting’s own words about sponsorship always override it.</p></details></div>`;
}
/* ---------- settings: Claude API ---------- */
function autoField(u) {
  const a = (u.byTask || {}).analyze, each = a && a.calls ? a.cost / a.calls : 0.002, lim = autoLimit(), L = autoLog(), on = !!I.S.settings.autoAnalyze;
  return `<div class="field"><span>Analyze top new listings automatically <span class="hint">off by default · ${prov('analyze') === 'pro' ? 'runs on Claude Pro (no API cost, shares your Pro limits, about a minute each)' : 'uses the API (analysis task)'}</span></span>
    <label class="switch"><input type="checkbox" data-auto-an ${on ? 'checked' : ''}> Each day, analyze the highest-ranked new listings that are not analyzed yet</label>
    <label class="field auto-n"><span>Listings per day <span class="hint">1–20</span></span><input type="number" min="1" max="20" step="1" data-auto-n value="${lim}"></label>
    <span class="hint">${prov('analyze') === 'pro' ? '' : `About ${money(each)} each${a && a.calls ? ` (your average over ${a.calls} analyses)` : ''}, so at most about ${money(each * lim * 30)} a month; the monthly budget above still applies to every call. `}Why: listing priority sees only the title and a few signals and often disagrees with Fit (see Insights), so the jobs at the top are worth reading in full. Skips listings with a hard block, unreadable text, or already analyzed.${on && L.keys.length ? ` Today: ${L.keys.length} of ${lim} done (${money(L.cost || 0)}).` : ''}</span></div>`;
}
function rSettings() {
  const st = AI.status;
  if (!st) return `<section class="panel" id="s-claude"><h2>Claude API</h2><p class="empty">Start the local server (python3 server.py) to use Claude features.</p></section>`;
  const c = st.config, u = st.usage, budget = c.monthlyBudget, pct = budget ? Math.min(100, u.spend / budget * 100) : 0;
  const models = Object.keys(st.prices);
  const sel = (task) => { const cur = c.models[task]; const all = models.includes(cur) ? models : [...models, cur]; return `<select data-ai-model="${task}">${all.map((m) => { const p = st.prices[m]; return `<option value="${m}" ${m === cur ? 'selected' : ''}>${esc(st.modelLabels[m] || m)}${p ? ` · $${p[0]} in / $${p[1]} out per M` : ''}</option>`; }).join('')}</select>`; };
  const fw = Object.assign({}, C.FIT_WEIGHTS, I.S.settings.fitWeights || {});
  const cc = st.claudeCode || {}, ok = ccOK();
  const ccLine = !cc.found ? `<span class="chip v-no">Not installed</span><span class="sub">Install Claude Code, then sign in with your Pro account, to write resumes and letters on your plan.</span>`
    : !cc.loggedIn ? `<span class="chip v-no">Not signed in</span><span class="sub">Open Terminal, run <span class="kbd">claude</span> and sign in with your Claude Pro account.</span>`
      : !cc.subscription ? `<span class="chip v-no">${esc(cc.method)}</span><span class="sub">Signed in for API billing, not your plan. Run <span class="kbd">claude auth login</span> and choose your Claude account.</span>`
        : `<span class="chip v-yes">Ready</span><span class="sub">Claude Code ${esc(cc.version)} · ${esc(cc.method)}</span>`;
  const PROV = [['analyze', 'Job analysis', 'API recommended: ~$0.001, fast, guaranteed format'], ['tailor', 'Resume tailoring', 'Pro saves ~$0.04 each'], ['cover', 'Cover letters', 'Pro saves ~$0.03 each'], ['rewrite', 'Bullet and paragraph rewrites', 'API recommended: under $0.001 and faster']];
  const provSel = (k) => `<select data-ai-prov="${k}" aria-label="Who runs ${esc(k)}"><option value="api" ${c.providers[k] !== 'pro' ? 'selected' : ''}>Claude API · billed per token</option><option value="pro" ${c.providers[k] === 'pro' ? 'selected' : ''}>Claude Pro · via Claude Code, no API cost</option></select>`;
  const h = st.h1b || {}, ch = st.changes || {};
  return `<section class="panel" id="s-claude"><h2>Claude <small>who writes, API key, models, usage and data sources</small></h2>
    <div class="field"><span>Claude Pro through Claude Code</span><div class="row">${ccLine}<button class="btn sm ghost" type="button" data-ai="cccheck">Check again</button></div>
      <span class="hint">Runs on this Mac with your own Pro plan: no API charges, but it shares your Pro usage limits with claude.ai and takes about a minute. For your own use only.</span></div>
    <div class="field"><span>Who runs each task</span><div class="prov">${PROV.map(([k, l, hint]) => `<label class="field"><span>${l} <span class="hint">${hint}</span></span>${provSel(k)}</label>`).join('')}</div>
      <label class="switch"><input type="checkbox" data-ai-fallback ${c.fallback ? 'checked' : ''}> If Claude Pro is unavailable or at its usage limit, use the API instead (billed per token; off until you turn it on)</label>
      ${!ok && Object.values(c.providers).includes('pro') ? `<span class="hint warn-t">Claude Pro isn’t ready, so ${c.fallback && st.configured ? 'those tasks use the API for now' : 'those tasks are paused'}.</span>` : ''}</div>
    <div class="field"><span>API key</span>${st.configured ? `<div class="row"><span class="chip v-yes">Connected</span><span class="mono sub">sk-ant-…${esc(st.keyEnds)}${st.keySource === 'environment' ? ' · from ANTHROPIC_API_KEY' : ' · stored in data/secrets.json'}</span><button class="btn sm" type="button" data-ai="verify">Test (free)</button>${st.keySource === 'file' ? '<button class="btn sm ghost danger" type="button" data-ai="remove">Remove</button>' : ''}</div>` : ''}
      <div class="copy"><input id="aiKey" type="password" autocomplete="off" placeholder="${st.configured ? 'Replace with a new key' : 'sk-ant-…'}" aria-label="Anthropic API key"><button class="btn" type="button" data-ai="save">Save key</button></div>
      <span class="hint">Create a key at console.anthropic.com. It stays on your Mac (file mode 600, git-ignored) and is never sent to this page or anywhere except api.anthropic.com.</span></div>
    <div class="field"><span>Market pay</span><div class="row">${marketControl()}</div>
      <label class="switch"><input type="checkbox" data-ai-market ${c.marketAuto !== false ? 'checked' : ''}> Check the salary sites once a month for current intern pay (Claude with web search, about $0.10 a check, within the monthly budget)</label>
      <span class="hint">Only figures whose page appeared in the search results are kept, each with its link and date. Your own postings update every time one is analyzed.</span></div>
    <div class="grid2"><label class="field"><span>Job analysis model</span>${sel('analyze')}<span class="hint">extraction is simple: the cheapest model is enough</span></label>
      <label class="field"><span>Resume tailoring model</span>${sel('tailor')}<span class="hint">writing quality matters most here</span></label>
      <label class="field"><span>Cover letter model</span>${sel('cover')}<span class="hint">about $0.03 per letter on Sonnet</span></label>
      <label class="field"><span>Bullet and paragraph rewrite model</span>${sel('rewrite')}</label>
      <label class="field"><span>Monthly budget (USD)</span><input type="number" min="0" max="1000" step="1" data-ai-budget value="${budget}"><span class="hint">checked before every API call: this month’s recorded cost + calls in progress + the new call’s worst case (full output limit) must fit. This app’s own limit, not an Anthropic billing cap; costs are estimates from the price table. 0 means no limit.</span></label></div>
    ${autoField(u)}
    <label class="switch"><input type="checkbox" data-ai-post ${c.includePosting ? 'checked' : ''}> Send a trimmed posting excerpt when tailoring (better wording, ~1.5K more input tokens)</label>
    <div class="field"><span>This month <span class="hint">${esc(u.month)} · estimated from token counts and list prices</span></span>
      <div class="share"><span class="prog ${pct >= 90 ? '' : 'done'}"><span style="width:${pct}%"></span></span>${money(u.spend)} of ${budget ? money(budget) : 'no limit'}</div>
      <table class="calib" tabindex="0"><thead><tr><th>Task</th><th>Calls</th><th>Via Pro</th><th>Input</th><th>Cached</th><th>Output</th><th>API cost</th><th>Saved by Pro</th></tr></thead><tbody>${Object.entries(u.byTask).map(([k, b]) => `<tr><td>${esc(st.taskLabels[k] || k)}</td><td class="n">${b.calls}</td><td class="n">${b.proCalls || 0}</td><td class="n">${(b.in + b.cacheWrite).toLocaleString('en-US')}</td><td class="n">${b.cacheRead.toLocaleString('en-US')}</td><td class="n">${b.out.toLocaleString('en-US')}</td><td class="n">${money(b.cost)}</td><td class="n">${b.saved ? money(b.saved) : '—'}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No calls yet this month.</td></tr>'}</tbody></table>
      ${u.recent.length ? `<details class="why"><summary>Last ${u.recent.length} calls · ${money(u.allTime)} all time</summary><ul class="snaps">${u.recent.map((r) => `<li><span class="mono">${esc(r.at.slice(5, 16).replace('T', ' '))}</span><span>${esc(st.taskLabels[r.task] || r.task)} · ${esc(r.target)}</span><span class="mono" style="margin-left:auto">${money(r.cost)}</span></li>`).join('')}</ul></details>` : ''}</div>
    ${lcaField(st.lca || {})}
    <div class="field"><span>USCIS H-1B approvals <span class="hint">past outcomes; the stronger of the two records counts in listing scores</span></span>
      <div class="row"><span class="chip ${h.label && h.label !== 'FY2023' ? 'v-yes' : 'tag'}">${esc(h.label || 'FY2023')}</span><span class="sub">${h.employers ? `${Number(h.employers).toLocaleString('en-US')} employers · imported ${esc((h.importedAt || '').slice(0, 10))}` : 'USCIS archive file: the last year USCIS published as a file'}</span>
        <button class="btn sm ghost" type="button" data-ai="h1bpick">Import a USCIS file…</button><input type="file" id="h1bFile" accept=".csv,.xlsx,.txt,text/csv" hidden></div>
      <span class="hint">USCIS has not published an employer file after FY2023. If the <a href="https://www.uscis.gov/tools/reports-and-studies/h-1b-employer-data-hub" target="_blank" rel="noopener noreferrer">Employer Data Hub</a> offers a newer year as a full download (all employers, Excel or CSV), import it here.</span></div>
    <div class="field"><span>Posting change checks <span class="hint">free · once a day, analyzed postings are re-read (no Claude call)</span></span>
      <span class="sub">${ch.lastRun ? `Last run ${esc(ch.lastRun)}: ${ch.checked} read, ${ch.changed} changed, ${ch.closed} closed.` : 'Runs after the next listings refresh.'}</span></div>
    <div class="field"><span>Fit score weights ${I.eff(true)} <span class="hint">relative; the job page’s match breakdown</span></span><div class="weights" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr) 70px);max-width:720px">${C.FIT_KEYS.map((k) => `<label for="fw-${k}">${C.FIT_LABEL[k]}</label><input id="fw-${k}" type="number" min="0" max="100" step="5" data-fitw="${k}" value="${fw[k]}">`).join('')}</div></div>
    <p class="empty">How tokens are saved: analysis uses the cheapest model on boilerplate-trimmed text and is cached per job; tailoring caches your profile (re-tailoring within 5 minutes reads it at a tenth of the price) and only sends confirmed points; rewrites send one bullet and its source facts; match and keyword scores run here without any call.</p></section>`;
}

/* ---------- events ---------- */
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.ltP && LT.model) {
    setPath(LT.model, t.dataset.ltP, t.dataset.ltT === 'lines' ? lines(t.value) : t.value);
    if (t.classList.contains('auto')) autosize(t);
    clearTimeout(LT.liveT); LT.liveT = setTimeout(() => { const ck = $('#ltChecks'); if (ck) ck.innerHTML = checksBox(letterChecks(LT.model, LT.fit, JOB.company), 'Cover letter checklist'); }, 200);
    letterSave(); letterFit(); return;
  }
  if (t.id === 'ltWhy') { autosize(t); LT.form.why = t.value; if (JOB) { setMyWhy(JOB, t.value); clearTimeout(WA.t); WA.t = setTimeout(() => { if (JOB && JOB.app) I.save(); }, 600); } return; }
  if (t.dataset.pf) {
    const v = t.dataset.pft === 'lines' ? lines(t.value) : t.dataset.pft === 'num' ? (t.value === '' ? '' : +t.value) : t.dataset.pft === 'bool' ? t.checked : t.dataset.pft === 'inv' ? !t.checked : t.value;
    setPath(P.data, t.dataset.pf, v); saveProfile(); if (t.classList.contains('auto')) autosize(t); return;
  }
  if (t.dataset.rs && ST.model) {
    const v = t.dataset.rst === 'lines' ? lines(t.value) : t.dataset.rst === 'num' ? +t.value : t.dataset.rst === 'bool' ? t.checked : t.value;
    setPath(ST.model, t.dataset.rs, v);
    if (t.classList.contains('auto')) autosize(t);
    clearTimeout(ST.liveT); ST.liveT = setTimeout(() => { const kw = $('#rsKw'); if (kw) kw.innerHTML = kwPanel(); }, 150); scheduleSave(); scheduleFit();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.pfIn) { const cur = new Set(getPath(P.data, t.dataset.pfIn) || []); t.checked ? cur.add(t.value) : cur.delete(t.value); setPath(P.data, t.dataset.pfIn, [...cur]); saveProfile(); return; }
  if (t.dataset.pf && (t.tagName === 'SELECT' || t.type === 'checkbox')) { setPath(P.data, t.dataset.pf, t.dataset.pft === 'bool' ? t.checked : t.dataset.pft === 'inv' ? !t.checked : t.dataset.pft === 'tri' ? (t.value === 'yes' ? true : t.value === 'no' ? false : null) : t.value); saveProfile(); if (I.route() === 'profile') rerenderKeepFocus(); return; }
  if (I.route() === 'profile' && (t.dataset.target || t.dataset.skill || t.id === 'p-places')) { setTimeout(rerenderKeepFocus, 0); return; }
  if (t.dataset.rs && t.tagName === 'SELECT' && ST.model) { setPath(ST.model, t.dataset.rs, t.dataset.rst === 'num' ? +t.value : t.value); scheduleSave(); scheduleFit(); updateLive(); return; }
  if (t.id === 'ltVer' && t.value) {
    const doc = JOBS.get(JOB.key).letter, v = doc.versions.find((x) => x.id === t.value); if (!v) return;
    (async () => {
      await letterVersion('Before restoring a version', 'you'); LT.model = I.clone(v.resume);
      LT.notes = v.notes && Object.keys(v.notes).length ? I.clone(v.notes) : v.by === 'ai' ? { model: v.label.replace(/^Claude · /, '').split(' · ')[0] } : null;
      try { await putDoc('letter', JOB, LT.model, { notes: LT.notes || {} }); I.loadKit(); } catch (_) { letterSave(); }
      letterFit(); I.render(); I.toast(`Restored: ${v.label}`);
    })();
    return;
  }
  if (t.dataset.ltP && t.tagName === 'SELECT' && LT.model) { setPath(LT.model, t.dataset.ltP, t.value); letterSave(); letterFit(); return; }
  if (t.id === 'rsVer' && t.value) {
    const doc = JOBS.get(JOB.key).resume, v = doc.versions.find((x) => x.id === t.value); if (!v) return;
    (async () => {
      await saveVersion('Before restoring a version', 'you'); ST.model = I.clone(v.resume);
      ST.notes = v.notes && Object.keys(v.notes).length ? I.clone(v.notes) : v.by === 'ai' ? { model: v.label.replace(/^Claude · /, '').split(' · ')[0] } : null; ST.trimmed = null;
      try { await putDoc('resume', JOB, ST.model, { notes: ST.notes || {} }); I.loadKit(); } catch (_) { scheduleSave(); }
      scheduleFit(); I.render(); I.toast(`Restored: ${v.label}`);
    })();
    return;
  }
  if (t.id === 'pfFile' && t.files && t.files[0]) {
    t.files[0].text().then((txt) => { const d = JSON.parse(txt); if (!d || !d.basics) throw new Error('bad'); P.data = normProfile(d); saveProfile(true); I.render(); I.toast('Profile imported (the previous one is in data/backups/profile)'); }).catch(() => I.toast('That is not a profile JSON file.'));
    return;
  }
  if (t.dataset.aiModel) return aiConfig({ models: { [t.dataset.aiModel]: t.value } }, 'Model saved');
  if (t.hasAttribute('data-ai-budget')) return aiConfig({ monthlyBudget: +t.value || 0 }, 'Budget saved');
  if (t.hasAttribute('data-ai-post')) return aiConfig({ includePosting: t.checked }, 'Saved');
  if (t.dataset.aiProv) return aiConfig({ providers: { [t.dataset.aiProv]: t.value } }, t.value === 'pro' ? 'This task now runs on your Claude Pro plan' : 'This task now runs on the API');
  if (t.hasAttribute('data-auto-an')) { I.S.settings.autoAnalyze = t.checked; AUTO.triedThisVisit = false; I.save(); I.render(); return I.toast(t.checked ? `Auto-analysis on: up to ${autoLimit()} listings a day` : 'Auto-analysis off'); }
  if (t.hasAttribute('data-auto-n')) { I.S.settings.autoAnalyzePerDay = Math.max(1, Math.min(20, Math.round(+t.value || 5))); I.save(); return; }
  if (t.hasAttribute('data-ai-fallback')) return aiConfig({ fallback: t.checked }, t.checked ? 'API fallback on' : 'API fallback off');
  if (t.hasAttribute('data-ai-market')) { if (PAYM.state) PAYM.state.auto = t.checked; return aiConfig({ marketAuto: t.checked }, t.checked ? 'Monthly market pay check on' : 'Monthly market pay check off'); }
  if (t.id === 'h1bFile' && t.files && t.files[0]) {
    const f = t.files[0]; I.toast(`Reading ${f.name}…`);
    fetch('api/h1b', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(f.name) }, body: f })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Import failed'); AI.status = d.status; await I.refreshFeed(); I.render(); I.toast(`H-1B data updated to ${d.h1b.label} · ${Number(d.h1b.employers).toLocaleString('en-US')} employers · listings re-scored`); })
      .catch((e) => I.toast(e.message));
    return;
  }
  if (t.id === 'lcaFile' && t.files && t.files[0]) {
    const f = t.files[0]; I.toast(`Reading ${f.name}… a full quarter takes about a minute`);
    fetch('api/lca', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(f.name) }, body: f })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Import failed'); AI.status = d.status; await I.refreshFeed(); I.render(); I.toast(`DOL filings updated: ${d.lca.label} · ${Number(d.lca.techFilings).toLocaleString('en-US')} tech H-1B filings · listings re-scored`); })
      .catch((e) => I.toast(e.message));
    return;
  }
  if (t.dataset.fitw) { I.S.settings.fitWeights = Object.assign({}, C.FIT_WEIGHTS, I.S.settings.fitWeights || {}, { [t.dataset.fitw]: Math.max(0, Math.min(100, +t.value || 0)) }); I.settingChanged('Fit weights saved', false); }
});
async function aiConfig(patch, msg) { try { AI.status = await api('POST', 'api/ai/config', patch); I.toast(msg); I.render(); } catch (e) { I.toast(e.message); } }
document.addEventListener('click', async (e) => {
  const t = e.target;
  const pfa = t.closest('[data-pfa]'); if (pfa) { e.preventDefault(); return profileAction(pfa.dataset.pfa, pfa); }
  const toc = t.closest('[data-pftoc]'); if (toc) { e.preventDefault(); history.replaceState(null, '', '#profile/' + toc.dataset.pftoc); rProfile.scrolled = true; I.render(); window.scrollTo(0, 0); const h = document.querySelector('#s-' + toc.dataset.pftoc + ' h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } return; }
  const jb = t.closest('[data-jb]'); if (jb) { e.preventDefault(); return jobAction(jb.dataset.jb); }
  const wl = t.closest('[data-wa-len]'); if (wl && JOB) { e.preventDefault(); const [id, v] = wl.dataset.waLen.split(':'), x = waList(JOB).find((y) => y.id === id); if (x) { x.len = +v; waSave(JOB); } return I.render(); }
  const wa = t.closest('[data-wa-act]'); if (wa && JOB) { e.preventDefault(); return waAction(JOB, wa.dataset.waAct, wa.dataset.id); }
  const fz = t.closest('[data-freeze]'); if (fz) { e.preventDefault(); const r = (DOCS.list || []).find((x) => x.key === fz.dataset.freeze); try { await api('POST', 'api/submitted', { key: fz.dataset.freeze, company: r ? r.company : '', role: r ? r.role : '' }); DOCS.list = null; await loadDocs(); I.toast('Recorded as the version you submitted'); I.render(); } catch (err) { I.toast(err.message); } return; }
  const sd = t.closest('[data-subdl]'); if (sd) { e.preventDefault(); return subDownload(sd.dataset.subdl); }
  const sc2 = t.closest('[data-subcmp]'); if (sc2) { e.preventDefault(); const v = submittedOf((JOBS.get(JOB.key) || {}).resume); if (v) I.openDialog(diffDialog(v), 'wide'); return; }
  const pt = t.closest('[data-rspane]'); if (pt) { setPane(pt.dataset.rspane, pt.closest('.rs-flag') ? 'review' : ''); return; }
  const zt = t.closest('[data-rszoom]'); if (zt) { ST.zoom = zt.dataset.rszoom; const cv = $('.rs-canvas'); if (cv) cv.classList.toggle('actual', ST.zoom === 'actual'); $$('[data-rszoom]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rszoom === ST.zoom || (ST.zoom !== 'actual' && b.dataset.rszoom === 'fit')))); fitPaper(); return; }
  const vd = t.closest('[data-vdiff]'); if (vd) { e.preventDefault(); const v = ((JOBS.get(JOB.key) || {}).resume.versions || []).find((x) => x.id === vd.dataset.vdiff); if (v) I.dlg.innerHTML = diffDialog(v); return; }
  const vr = t.closest('[data-vrestore]'); if (vr) { e.preventDefault(); const sel = $('#rsVer'); I.dlg.close(); if (sel) { sel.value = vr.dataset.vrestore; sel.dispatchEvent(new Event('change', { bubbles: true })); } return; }
  const gt = t.closest('[data-goto]'); if (gt) { e.preventDefault(); if (gt.hasAttribute('data-close') && I.dlg && I.dlg.open) I.dlg.close(); return goTo(gt.dataset.goto); }
  const jc = t.closest('[data-jcopy]'); if (jc) { e.preventDefault(); return I.copyText(jc.dataset.jcopy).then(() => { jc.textContent = 'Copied'; setTimeout(() => { jc.textContent = 'Copy'; }, 1400); }, () => I.toast('Copy failed')); }
  const rsa = t.closest('[data-rsa]'); if (rsa) { e.preventDefault(); return rsAction(rsa.dataset.rsa, rsa); }
  const lt = t.closest('[data-lt]'); if (lt) { e.preventDefault(); return letterAction(lt.dataset.lt, lt); }
  const sum = t.closest('.pf-entry > summary'); if (sum) { const d = sum.parentElement; P.open = Object.assign({}, P.open, { [d.dataset.eid]: !d.open }); return; }
  const rsum = t.closest('.rs-sec > summary'); if (rsum) { const d = rsum.parentElement; ST.sec[d.dataset.sid] = !d.open; return; }
  const ai = t.closest('[data-ai]');
  if (ai) {
    const k = ai.dataset.ai;
    try {
      if (k === 'save') { const v = $('#aiKey').value.trim(); if (!v) return I.toast('Paste your API key first.'); AI.status = await api('POST', 'api/ai/key', { key: v }); I.render(); return I.toast('API key saved on your Mac'); }
      if (k === 'remove') {
        // Not undoable: ask for a second click, as Clear all data does.
        if (!ai.dataset.armed) { ai.dataset.armed = '1'; ai.textContent = 'Click again to remove'; setTimeout(() => { if (ai.isConnected) { delete ai.dataset.armed; ai.textContent = 'Remove'; } }, 3000); return; }
        AI.status = await api('POST', 'api/ai/key', { key: '' }); I.render(); return I.toast('API key removed');
      }
      if (k === 'cccheck') { ai.disabled = true; AI.status = await api('POST', 'api/ai/claude-check', {}); I.render(); return I.toast(ccOK() ? 'Claude Code is ready with your Claude plan' : 'Claude Code is not ready yet'); }
      if (k === 'h1bpick') { const fi = $('#h1bFile'); fi.value = ''; return fi.click(); }
      if (k === 'lcapick') { const fi = $('#lcaFile'); if (!fi) { location.hash = '#settings/claude'; return; } fi.value = ''; return fi.click(); }
      if (k === 'verify') { ai.disabled = true; const r = await api('POST', 'api/ai/verify', {}); const want = Object.values(AI.status.config.models); const miss = want.filter((m) => !r.models.includes(m)); return I.toast(miss.length ? `Key works, but these models are not available to it: ${miss.join(', ')}` : `Key works · ${r.models.length} models available`); }
    } catch (err) { I.toast(err.message); } finally { ai.disabled = false; }
  }
});
let rzT; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(fitPaper, 100); });

/* ---------- Documents: every resume and cover letter, by job ---------- */
const DOCS = { list: null, loading: false, q: '', kind: 'all' };
async function loadDocs() { if (DOCS.loading) return; DOCS.loading = true; try { DOCS.list = await api('GET', 'api/studio/docs'); } catch (_) { DOCS.list = []; } DOCS.loading = false; if (I.route() === 'docs') I.render(); }
const when = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
function rDocs() {
  if (!P.server) return `<div class="panel"><p class="empty">Documents are saved by the local server. Start it with python3 server.py.</p></div>`;
  if (!DOCS.list) { loadDocs(); return '<div class="panel"><p class="empty">Loading…</p></div>'; }
  const q = DOCS.q.toLowerCase().trim();
  /* Needs you: changed after you sent it, or never exported while the job is still open. */
  /* Needs you: changed after you sent it, never exported while the job is still open, or a draft that states something
     your Profile no longer backs. */
  const needs = (r) => ['resume', 'letter'].some((k) => r[k] && (r[k].editedSinceSubmit || (!r[k].submittedAt && !r[k].exported && (I.appForKey(r.key) || {}).status === 'saved'))) || !!(r.resume && !r.resume.submittedAt && staleCount(r.resume.current));
  const rows = DOCS.list.filter((r) => (DOCS.kind === 'all' || (DOCS.kind === 'needs' ? needs(r) : r[DOCS.kind])) && (!q || (r.company + ' ' + r.role).toLowerCase().includes(q)));
  const nR = DOCS.list.filter((r) => r.resume).length, nL = DOCS.list.filter((r) => r.letter).length;
  const cell = (r, kind) => {
    const d = r[kind]; if (!d) return `<td class="dc-c" data-label="${kind === 'letter' ? 'Cover letter' : 'Resume'}"><span class="na-s">—</span></td>`;
    /* State as one quiet text line (no chips): what it is, then facts joined by middots via CSS. */
    const tag = `<span class="dc-k">${kind === 'resume' ? (d.tailored ? 'Tailored' : 'Master') : (d.tailored ? 'Written with Claude' : 'Draft')}</span>`;
    const subd = d.submittedAt ? `<span class="dc-k">Submitted ${esc(when(d.submittedAt))}</span>${d.editedSinceSubmit ? '<span class="warn-t">edited since</span>' : ''}` : '';
    const sc = kind === 'resume' && d.current && r.fit ? C.resumeScore(d.current, { analysis: r.fit, skills: P.data ? C.skillSet(P.data, I.S.settings) : null, flagged: staleIds(d.current), unbackedSkills: skillIssues(d.current).length }) : null;
    const scs = sc && sc.total !== null ? `<span title="Resume score for this posting (wording and evidence)">score ${sc.total}</span>` : '';
    if (subd) return `<td class="dc-c" data-label="${kind === 'letter' ? 'Cover letter' : 'Resume'}"><div class="dc-st">${subd}${scs}${kind === 'resume' ? staleTag(d.submittedModel || d.current, true) : ''}</div><div class="dc-dl">${dlMenu(kind, r, !!d.submittedModel)}</div></td>`;
    return `<td class="dc-c" data-label="${kind === 'letter' ? 'Cover letter' : 'Resume'}"><div class="dc-st">${tag}${scs}${kind === 'resume' ? staleTag(d.current, false) : ''}${d.exported ? `<span>exported ${when(d.exportedAt)}</span>` : d.exportedBefore ? `<span class="warn-t">edited since export</span><span>${when(d.updatedAt)}</span>` : `<span>not exported</span><span>edited ${when(d.updatedAt)}</span>`}${d.reviewed ? '<span>reviewed</span>' : ''}</div>
      <div class="dc-dl">${dlMenu(kind, r, false)}</div></td>`;
  };
  const trackOf = (r) => { const app = I.appForKey(r.key); if (app && app.track) return app.track; const l = I.scored().find((x) => I.listingKey(x) === r.key); return (l && l.t) || I.inferTrack(r.role) || 'Other'; };
  const row = (r) => {
    const id = I.jobIdForKey(r.key), app = I.appForKey(r.key);
    return `<tr><td class="co"><b>${esc(r.company)}</b><span class="sub2">${esc(r.role)}</span></td><td class="dc-app" data-label="Application">${app ? I.stChip(app.status) : '<span class="na-s">Not saved</span>'}</td>${cell(r, 'resume')}${cell(r, 'letter')}
      <td class="acts-c">${id ? `<a class="btn sm" href="#job/${esc(encodeURIComponent(id))}/resume">Open</a>` : '<span class="na-s" title="The listing is no longer in your feed">Listing gone</span>'}</td></tr>`;
  };
  const groups = {}; rows.forEach((r) => { const t = trackOf(r); (groups[t] = groups[t] || []).push(r); });
  const order = [...I.TRACKS, 'Other'].filter((t) => groups[t]);
  const head = '<colgroup><col class="c-co"><col class="c-app"><col class="c-doc"><col class="c-doc"><col class="c-open"></colgroup><thead><tr><th scope="col">Company · Role</th><th scope="col">Application</th><th scope="col">Resume</th><th scope="col">Cover letter</th><th scope="col"><span class="sr">Open</span></th></tr></thead>';
  const tables = order.map((t) => `<section class="dgrp" aria-label="${esc(t)} documents"><h2 class="dgrp-h"><span class="chip tag">${esc(t)}</span>${esc(I.TRACK_NAME[t] || t)}<span class="cnt">${plural(groups[t].length, 'job')}</span></h2>
    <div class="tablewrap"><table class="docs-t">${head}<tbody>${groups[t].map(row).join('')}</tbody></table></div></section>`).join('');
  const targets = (I.S.settings.targets || []).filter((t) => I.TRACKS.includes(t));
  /* Base resumes as one grouped list: each row shows the full ordering, so nothing is cut off. */
  const lead = (t) => { const w = ((P.data.tracks || {})[t] || {}).leadWith; return w ? 'Leads with ' + w.split('→').map((x) => x.trim()).filter(Boolean).join(' → ') : 'Profile order'; };
  if (!TB.docs && !TB.loading) loadBases();
  const tbRow = (t) => {
    const d = tbDoc(t), on = tbTailored(t), busy = TB.busy === t;
    const st = on ? `<span class="sub"${d.notes && d.notes.model ? ` title="Tailored by Claude · ${esc(d.notes.model)}"` : ''}><b class="tb-ok">Tailored</b> · ${esc(when(d.updatedAt))}</span>${staleTag(d.current, false)}` : `<span class="sub">${esc(lead(t))}</span>`;
    const act = busy ? `<button class="btn sm" type="button" disabled>Tailoring… ${usesPro('tailor') ? '1–2 min' : '30–60 s'}</button>`
      : on ? `<button class="btn sm" type="button" data-tb="open:${t}">Review</button>`
        : `<button class="btn sm" type="button" data-tb="tailor:${t}" ${ready('tailor') && !TB.busy ? '' : 'disabled'} title="${esc(ready('tailor') ? costLabel('tailor', est('tailor', 9000, 2600)).replace(/<[^>]+>/g, '') : notReadyTip('tailor'))}">Tailor for ${t}</button>`;
    return `<li><span class="dbase-t"><b>${esc(t)}</b><span class="sub">${esc(I.TRACK_NAME[t] || t)}</span></span><span class="dbase-o">${st}</span><span class="dbase-a">${act}</span>${dlPair(`base:%:${t}`, t + ' base resume')}</li>`;
  };
  const base = P.data && P.data.basics.name && targets.length ? `<section class="panel dbase"><h2>Base resumes <small>the starting point for every job resume in a track</small></h2>
    <ul class="dbase-l">${targets.map(tbRow).join('')}</ul>
    <details class="why tb-why"><summary>How base resumes work</summary><p class="sub">Without tailoring, a base resume is your Profile in its lead-with order. Tailor one with Claude and it leads with what that track’s recruiters screen for, worded for the track, from your Profile’s facts only. Every job resume in the track then starts from it.</p></details></section>` : '';
  const nN = DOCS.list.filter(needs).length;
  const seg = [['all', `All ${DOCS.list.length}`], ['resume', `Resumes ${nR}`], ['letter', `Cover letters ${nL}`], ...(nN ? [['needs', `Needs you ${nN}`]] : [])];
  return `${base}${DOCS.list.length ? '' : `<div style="height:${base ? 16 : 0}px"></div>`}${!DOCS.list.length ? '' : `<div class="toolbar" style="margin:${base ? '16px' : '0'} 0 12px"><input type="search" id="docQ" placeholder="Search company or role" aria-label="Search documents" value="${esc(DOCS.q)}" style="max-width:280px">
      <div class="stagef" role="group" aria-label="Show">${seg.map(([k, l]) => `<button type="button" data-dockind="${k}" aria-pressed="${DOCS.kind === k}">${l}</button>`).join('')}</div><span class="grow"></span>
      <span class="hint">File names follow Profile › Basics</span></div>`}
    ${DOCS.list.length ? (rows.length ? `<div class="dgrps">${tables}</div>` : '<div class="panel"><p class="empty">Nothing matches.</p></div>')
      : `<div class="panel" style="align-items:flex-start"><h2>No job documents yet</h2><p class="empty">Open a job from New listings or Applications, then build its resume (step 2) or cover letter (step 3). Every draft shows up here, grouped by track, with one-click downloads.</p><div class="row"><a class="btn tint" href="#inbox">Go to New listings</a></div></div>`}`;
}
/* Download pair: one control, both formats equal ("Download  .docx | .pdf"). */
/* ---------- track base resumes: one Claude-tailored starting point per track ---------- */
const TB = { docs: null, loading: false, busy: '', open: null, undo: null, rev: '' };
async function loadBases() {
  TB.loading = true;
  try { TB.docs = (await api('GET', 'api/bases')).bases || {}; } catch (_) { TB.docs = TB.docs || {}; }
  finally { TB.loading = false; I.render(); }
}
const tbDoc = (t) => (TB.docs || {})[t] || null;
const tbTailored = (t) => { const d = tbDoc(t); return !!(d && d.current && d.state && d.state.generated); };
/* The resume a job in this track starts from: the tailored base when there is one, else the Profile in lead-with order. */
function masterFor(track) {
  if (!tbTailored(track)) return baseResume(P.data, track);
  const m = I.clone(tbDoc(track).current);
  m.header = { name: P.data.basics.name, contact: contactLine(P.data.basics) }; // contact details always from the Profile as it is now
  normResume(m); return m;
}
function tbPaper(m) { const keep = ST.fit; ST.fit = null; try { return paper(m); } finally { ST.fit = keep; } }
function tbDialog(t) {
  const d = tbDoc(t), n = (d && d.notes) || {}, busy = TB.busy === t, m = masterFor(t), undo = TB.undo && TB.undo.t === t;
  return `<div class="mbody tb-dlg"><div class="tb-head"><h2 id="dlgTitle">${esc(t)} base resume</h2><span class="sub">${tbTailored(t) ? `Tailored by Claude${n.model ? ' · ' + esc(n.model) : ''} · ${esc(when(d.updatedAt))}` : 'Your Profile in lead-with order'}</span><span class="grow"></span>${dlPair(`base:%:${t}`, t + ' base resume')}</div>
    <div class="tb-grid"><div class="tb-paper rs-paper">${tbPaper(m)}</div>
      <div class="tb-side">
        ${(n.changes || []).length ? `<details class="why" open><summary>What Claude did for ${esc(t)}</summary><ul class="jb-ul">${n.changes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
        ${(n.questions || []).length ? questionList(n.questions, true) : ''}
        ${(n.keywordsSkipped || []).length ? `<p class="sub">Left out (not supported by your Profile): ${n.keywordsSkipped.map(esc).join(', ')}</p>` : ''}
        <form class="revise" id="tbForm" aria-label="Ask Claude to revise the ${esc(t)} base resume">
          <label for="tbIns" class="rv-l"><b>Ask Claude to revise</b><span class="sub">Claude edits this base and keeps the rest.</span></label>
          <div class="rv-box"><textarea id="tbIns" rows="3" maxlength="1500" placeholder="e.g. Put the databases course in Education and lead Skills with SQL" ${busy ? 'disabled' : ''}>${esc(TB.rev)}</textarea>
            <button class="btn primary" type="submit" ${busy || !ready('tailor') ? 'disabled' : ''}>${busy ? 'Working…' : 'Revise'}</button></div>
          <span class="sub">${busy ? `Claude is writing. About ${usesPro('tailor') ? '1–2 min' : '30–60 s'}; you can close this and keep working.` : `${usesPro('tailor') ? 'Claude Pro · no API cost' : 'about the cost of a tailor'} · ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'}↵ to send`}</span>
        </form>
        <div class="tb-acts">${undo ? '<button class="btn sm ghost" type="button" data-tb="undo:' + t + '">Undo last change</button>' : ''}
          <button class="btn sm ghost" type="button" data-tb="retailor:${t}" ${busy || !ready('tailor') ? 'disabled' : ''} title="Claude edits this page and keeps the rest">${tbTailored(t) ? 'Update with Claude' : 'Tailor with Claude'}</button>
          ${tbTailored(t) ? `<button class="btn sm ghost" type="button" data-tb="rebuild:${t}" ${busy || !ready('tailor') ? 'disabled' : ''} title="Writes a new page from your Profile">Rebuild from Profile</button>` : ''}
          ${tbTailored(t) ? `<button class="btn sm ghost" type="button" data-tb="reset:${t}" ${busy ? 'disabled' : ''}>Back to Profile order</button>` : ''}</div>
        <p class="sub">Hand edits belong in a job’s resume (step 2). To change the facts themselves, edit your Profile, then update.</p>
      </div></div>
    <div class="mfoot"><span class="spacer"></span><button class="btn primary" type="button" data-close>Done</button></div></div>`;
}
function tbRefresh() { if (TB.open && I.dlg.open && I.dlg.classList.contains('tbd')) { const y = (I.dlg.querySelector('.tb-side') || {}).scrollTop; I.dlg.innerHTML = tbDialog(TB.open); const sd = I.dlg.querySelector('.tb-side'); if (sd && y) sd.scrollTop = y; } I.render(); }
function tbOpen(t) { TB.open = t; TB.rev = ''; I.openDialog(tbDialog(t), 'tbd wide', () => { TB.open = null; }); }
async function tbSave(t, model, label, by, notes) {
  const d = tbDoc(t);
  const r = await api('PUT', 'api/base', { track: t, resume: model, label, by, notes: notes || {}, baseUpdatedAt: d && d.updatedAt });
  TB.docs = Object.assign({}, TB.docs, { [t]: r.resume }); return r.resume;
}
async function tbRun(t, instructions, revise, fresh) {
  if (TB.busy) return;
  TB.busy = t; tbRefresh();
  try {
    const before = tbTailored(t) ? { model: I.clone(tbDoc(t).current), notes: I.clone(tbDoc(t).notes || {}) } : null;
    const cur = masterFor(t);
    const update = !!before && !revise && !fresh;
    const r = await api('POST', 'api/ai/base', { track: t, instructions, baseline: revise || update ? draftText(cur) : resumeText(baseResume(P.data, t)), revise: !!revise, update });
    AI.status = r.status;
    const model = fromAI(r.result, P.data), keep = ST.fit; model.bold = boldTerms(model, [], r.result.keywordsUsed); await fitOnePage(model, []); ST.fit = keep;
    const notes = { changes: r.result.changes, questions: r.result.questions, keywordsSkipped: r.result.keywordsSkipped, keywordsUsed: r.result.keywordsUsed, model: (AI.status.modelLabels[r.usage.model] || r.usage.model) + (r.usage.provider === 'pro' ? ' via Claude Pro' : ''), cost: r.usage.cost };
    if (revise) notes.request = instructions.trim();
    if (before) await tbSave(t, before.model, revise ? 'Before revising' : 'Before re-tailoring', 'you', before.notes);
    await tbSave(t, model, `Claude · ${notes.model}${revise ? ' · revise: ' + instructions.slice(0, 40) : update ? ' · update' : ''}`, 'ai', notes);
    TB.undo = before ? Object.assign(before, { t }) : null; if (revise) TB.rev = '';
    I.toast(`${t} base resume ${revise ? 'revised' : 'tailored'} · ${usedText(r.usage)}${TB.open !== t ? ' · open Documents to review it' : ''}`);
    if (!TB.open && !revise) tbOpen(t);
  } catch (e) { I.toast(e.message); }
  finally { TB.busy = ''; tbRefresh(); }
}
async function tbAction(act, t) {
  if (act === 'open') return tbOpen(t);
  if (act === 'tailor' || act === 'retailor') return tbRun(t, '', false);
  if (act === 'rebuild') return tbRun(t, '', false, true);
  if (act === 'reset') {
    const m = baseResume(P.data, t), keep = ST.fit; await fitOnePage(m, []); ST.fit = keep;
    TB.undo = { t, model: I.clone(tbDoc(t).current), notes: I.clone(tbDoc(t).notes || {}) };
    try { await tbSave(t, m, 'Back to Profile order', 'base', {}); I.toast(`${t} base is your Profile order again · the Claude version is kept`); } catch (e) { I.toast(e.message); }
    return tbRefresh();
  }
  if (act === 'undo') {
    const u = TB.undo; if (!u || u.t !== t) return;
    try { await tbSave(t, u.model, 'Change undone', u.notes && u.notes.model ? 'ai' : 'base', u.notes); TB.undo = null; I.toast('Undone'); } catch (e) { I.toast(e.message); }
    return tbRefresh();
  }
}
function tbSend() {
  const i = $('#tbIns'); if (!i || !TB.open) return;
  if (!i.value.trim()) { i.focus(); return I.toast('Write what you want changed first.'); }
  TB.rev = i.value; return tbRun(TB.open, i.value.trim(), true);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-tb]'); if (!b) return; e.preventDefault(); const [act, t] = b.dataset.tb.split(':'); tbAction(act, t); });
document.addEventListener('input', (e) => { if (e.target.id === 'tbIns') TB.rev = e.target.value; });
document.addEventListener('submit', (e) => { if (e.target.id === 'tbForm') { e.preventDefault(); tbSend(); } });
document.addEventListener('keydown', (e) => { if (e.target.id === 'tbIns' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); tbSend(); } });
/* Documents rows: one Download menu per cell instead of up to four links (the version you sent first, when there is one). */
const dlMenu = (kind, r, sent) => {
  const what = kind === 'letter' ? 'cover letter' : 'resume', k = esc(r.key);
  const item = (ref, label, hint) => `<button class="btn sm ghost" type="button" data-dl="${ref}" title="${esc(hint)}">${label}</button>`;
  return `<details class="rs-more dl-menu"><summary class="btn sm ghost" aria-label="Download the ${what} for ${esc(r.company)}">${IC.dl} Download</summary><div class="rs-menu" role="group" aria-label="Download ${what}">
    ${sent ? `<span class="dl-h">The version you sent</span>${item(`${kind}sent:docx:${k}`, 'Word (.docx)', 'The exact file you submitted')}${item(`${kind}sent:pdf:${k}`, 'PDF', 'The exact file you submitted')}<span class="dl-h">Current version</span>` : ''}
    ${item(`${kind}:docx:${k}`, 'Word (.docx)', 'For most application forms')}${item(`${kind}:pdf:${k}`, 'PDF', 'For email and portals that prefer it')}</div></details>`;
};
const dlPair = (ref, label) => `<div class="dlpair" role="group" aria-label="Download ${esc(label)}"><span class="dlp-l" aria-hidden="true">${IC.dl}</span><button type="button" data-dl="${esc(ref.replace('%', 'docx'))}" title="Word document, for most application forms">.docx</button><button type="button" data-dl="${esc(ref.replace('%', 'pdf'))}" title="PDF, for email and portals that prefer it">.pdf</button></div>`;
async function docDownload(kind, fmt, key) {
  let model, label, suffix = '';
  if (kind === 'base') {
    model = masterFor(key); const keep = ST.fit; await fitOnePage(model, []); ST.fit = keep; label = key;
  } else if (kind.endsWith('sent')) {
    kind = kind.slice(0, -4); const r = (DOCS.list || []).find((x) => x.key === key); if (!r || !r[kind] || !r[kind].submittedModel) return;
    model = kind === 'letter' ? letterExport(r[kind].submittedModel) : r[kind].submittedModel; label = r.company; suffix = '_submitted'; // as on the job page
  } else {
    const r = (DOCS.list || []).find((x) => x.key === key); if (!r || !r[kind]) return;
    model = kind === 'letter' ? letterExport(r[kind].current) : r[kind].current; label = r.company;
    if (kind === 'resume') { model = I.clone(model); normResume(model); }
  }
  const tpl = kind === 'letter' ? (P.data.coverLetterFileName || (P.data.resumeFileName || 'Resume_[Company]').replace(/Resume/, 'Cover_Letter')) : P.data.resumeFileName;
  const name = ((tpl || 'Resume_[Company]').replace('[Company]', label.replace(/[^A-Za-z0-9]+/g, '')) || 'Document') + suffix;
  try {
    const res = await fetch('api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resume: model, format: fmt, filename: name }) });
    if (!res.ok) { let m = 'Export failed'; try { m = (await res.json()).error; } catch (_) { /* ignore */ } throw new Error(m); }
    const blob = await res.blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${name}.${fmt}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    I.toast(`Downloaded ${name}.${fmt}`);
  } catch (e) { I.toast(e.message); }
}
document.addEventListener('click', (e) => {
  const dl = e.target.closest('[data-dl]'); if (dl) { const [kind, fmt, ...k] = dl.dataset.dl.split(':'); return docDownload(kind, fmt, k.join(':')); }
  const dk = e.target.closest('[data-dockind]'); if (dk) { DOCS.kind = dk.dataset.dockind; return I.render(); }
});
/* Keep typed-but-unsent text through background re-renders (refresh checks, saves). */
document.addEventListener('input', (e) => { if (e.target.id === 'jbPaste') ST.pasteText = e.target.value; });
/* Edits to a question, a reason or an answer are kept with the application (saved on pause); the word count follows. */
document.addEventListener('input', (e) => {
  const t = e.target; if (!JOB) return;
  const id = t.dataset.waQ || t.dataset.waR || t.dataset.waT; if (!id) return;
  const x = waList(JOB).find((y) => y.id === id); if (!x) return;
  if (t.dataset.waQ) x.q = t.value; else if (t.dataset.waR) { x.reason = t.value; if (id === 'why') setMyWhy(JOB, t.value); }
  else { x.text = t.value; const n = document.querySelector(`[data-wa-n="${id}"]`); if (n) n.textContent = `${waWords(x.text)} words${x.len ? ` · target ${x.len}` : ''}`; }
  clearTimeout(WA.t); WA.t = setTimeout(() => waSave(JOB), 600);
});
document.addEventListener('input', (e) => { if (e.target.id === 'docQ') { DOCS.q = e.target.value; clearTimeout(DOCS.t); DOCS.t = setTimeout(() => { I.render(); const i = $('#docQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 150); } });

/* ---------- register ---------- */
I.VIEWS.profile = ['Profile', () => 'Facts about you and what you want: the single source for resumes, fit and eligibility', () => I.backCrumb()];
I.VIEWS.docs = ['Documents', () => 'Every resume and cover letter you have made, by job', () => I.backCrumb()];
I.R.docs = rDocs;
I.VIEWS.job = { get 0() { const J = resolveJob(curId()); return J ? J.company : 'Job'; }, 1: () => { const J = resolveJob(curId()); return J ? J.role : ''; },
  2: () => { const J = resolveJob(curId()); return J && J.app ? ['#' + (I.S.ui.layout === 'board' ? 'board' : 'table'), 'Back to Applications'] : ['#inbox', 'Back to New listings']; } };
I.R.profile = rProfile;
I.R.job = rJob;
I.HOOKS.settings = rSettings;
I.HOOKS.dataCheck = dataCheckPanel;
/* Follow-up messages: who you are (name, email, LinkedIn) and one proof point from your confirmed Profile bullets. */
I.HOOKS.me = () => { if (!P.data) return null; const b = P.data.basics || {}; return { name: (b.name || '').replace(/\s*\(.*?\)\s*/, ' ').trim(), email: b.email || '', linkedin: b.linkedin || '' }; };
I.HOOKS.proofFor = (required, track) => (P.data ? C.proofPoint(P.data, required, track) : '');
I.HOOKS.profileIntro = () => { if (!P.data) return null; const b = P.data.basics || {}, e = (P.data.education || [])[0] || {}; return { name: (b.name || '').replace(/\s*\(.*?\)\s*/, ' ').trim(), school: e.org || '', degree: e.level ? e.level + '’s' : e.degree || '' }; };
/* The listing priority reads the same skills as the per-job fit (null until the Profile has loaded). */
I.HOOKS.profileSkills = () => (P.data ? C.profileCatalogSkills(P.data, I.S.settings) : null);
/* Listings for other degree levels (Bachelor's only for a Master's student) are left out of New listings. */
I.HOOKS.workCountries = () => (P.data && P.data.preferences ? P.data.preferences.workCountries || '' : '');
I.HOOKS.degreePursuing = () => (P.data && P.data.preferences ? P.data.preferences.degreePursuing || '' : '');
/* Eligibility of an analyzed job for the listing rows (computed from your Profile; null when not analyzed). */
I.HOOKS.verdictOf = (x) => {
  const k = I.kitOf(x); if (!k || !k.fitIn || !P.data) return null;
  try { return C.fit(P.data, k.fitIn, { settings: I.S.settings, role: x.role, track: x.track || x.t }); } catch (_) { return null; }
};
I.HOOKS.onApplied = async (a) => {
  const key = I.listingKey(a);
  try {
    const r = await api('POST', 'api/submitted', { key, company: a.company, role: a.role, url: a.url || '' });
    if (r.versions && (r.versions.resume || r.versions.letter)) {
      const st = JOBS.get(key); if (st) { try { const d = await api('GET', 'api/job?key=' + encodeURIComponent(key)); st.resume = d.resume; st.letter = d.letter; } catch (_) { /* shown on next load */ } }
      I.loadKit(); I.toast(`${a.company}: the resume${r.versions.letter ? ' and letter' : ''} you sent are saved as “Submitted”`); I.render();
    }
  } catch (_) { /* no documents for this job yet */ }
};
I.HOOKS.jobNav = () => { const J = resolveJob(curId()); return J && J.app ? 'apps' : 'inbox'; };
I.HOOKS.afterRender.push(() => {
  /* Stub mode (IAT_AI_STUB=1, for tests and the demo) must never be mistaken for real Claude output. */
  const on = !!(AI.status && AI.status.stub); let b = document.getElementById('stubBanner');
  if (on && !b) { b = document.createElement('div'); b.id = 'stubBanner'; b.className = 'stub-banner'; b.setAttribute('role', 'status'); b.textContent = 'Demo / test mode: Claude answers are local stubs (no API calls, no cost).'; document.body.prepend(b); }
  if (!on && b) b.remove();
});
I.HOOKS.afterRender.push((v) => {
  const add = $('#addBtn'); if (add) add.hidden = !['dashboard', 'board', 'table', 'inbox'].includes(v);
  if (v === 'job' || v === 'profile') autosizeAll($('#view'));
  if (v !== 'docs' && DOCS.list && !DOCS.loading) DOCS.list = null; // reload fresh next time
  if (v === 'job') { fitPaper(); if (ST.model && !ST.fit) scheduleFit(); if (LT.model && !LT.fit) letterFit(); }
  if (v === 'profile' && P.focus) { const el = $(P.focus); P.focus = null; if (el) el.focus(); }
  if (v === 'profile') { const sub = location.hash.split('/')[1]; if (sub && !rProfile.scrolled) { rProfile.scrolled = true; const el = document.getElementById('s-' + sub); if (el) el.scrollIntoView({ block: 'start' }); } }
  if (v !== 'profile') rProfile.scrolled = false;
  applyGoto();
});
/* ---------- analyze listings from New listings (one or a few, one call each) ---------- */
I.HOOKS.aiReady = () => aiReady();
/* Up to three postings at a time: each call waits mostly on the posting site and the model, so a batch of five takes about
   as long as two in a row. A billing or offline error stops new calls; the ones already running finish. */
I.HOOKS.analyzeListings = async (ls, progress) => {
  let n = 0, cost = 0, done = 0, next = 0, stop = '';
  const failed = [], failedIds = [], again = [], why = {}, tell = (l) => I.toast(ls.length > 1 ? `Analyzing ${Math.min(done + 1, ls.length)} of ${ls.length}: ${l.company}…` : `Analyzing ${l.company}…`);
  const one = (l) => api('POST', 'api/ai/analyze', { key: I.listingKey(l), company: l.company, role: l.role, url: l.url, location: l.location || (l.locations || [])[0] || '' })
    .then((r) => { AI.status = r.status; n++; cost += (r.usage && r.usage.cost) || 0; });
  /* A passing failure (rate limit, server hiccup, timeout) is retried once at the end; a page that refuses us is not. */
  const passing = (e) => !e.status || e.status === 429 || e.status >= 500;
  const worker = async () => {
    while (!stop && next < ls.length) {
      const l = ls[next++]; tell(l);
      try { await one(l); } catch (e) { if (e.status === 402 || e.offline) stop = e.message; else if (passing(e)) again.push(l); else { failed.push(l.company); failedIds.push(l.id); why[l.id] = e.message; } }
      done++; if (progress) progress(done, failedIds.splice(0), why);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, ls.length) }, worker));
  if (again.length && !stop) {
    I.toast(`Retrying ${again.length === 1 ? again[0].company : again.length + ' postings'} in a few seconds…`);
    await new Promise((r) => setTimeout(r, 4000));
    for (const l of again) { try { await one(l); } catch (e) { failed.push(l.company); failedIds.push(l.id); why[l.id] = e.message; } }
    if (progress) progress(done, failedIds.splice(0), why);
  }
  await I.loadKit();
  I.toast(`${n ? `Analyzed ${n} · ${money(cost)} · their Fit now ranks them` : 'Nothing analyzed'}${failed.length ? ` · ${failed.join(', ')} needs the description pasted (see the list)` : ''}${stop ? ' · stopped: ' + stop : ''}`);
};

/* ---------- housekeeping for the dashboard ----------
   Documents and base resumes that state something the Profile does not back now. Read from the server at most every
   two minutes (the Documents page keeps its own fresh copy). */
const TODO = { list: null, loading: false, at: 0 };
/* Days a base resume was saved, for markers on the Insights chart (loaded once, like Documents). */
I.HOOKS.changeEvents = () => {
  if (!TB.docs && !TB.loading && P.server) loadBases();
  const out = [];
  for (const [t, d] of Object.entries(TB.docs || {})) for (const v of (d && d.versions) || []) if (v && v.at) out.push({ d: String(v.at).slice(0, 10), what: `${t} base resume` });
  return out;
};
I.HOOKS.todo = () => {
  if (!P.data || !P.server) return [];
  if (!TODO.loading && (!TODO.list || Date.now() - TODO.at > 120000)) {
    TODO.loading = true;
    api('GET', 'api/studio/docs').then((l) => { TODO.list = l || []; }).catch(() => { TODO.list = TODO.list || []; })
      .finally(() => { TODO.loading = false; TODO.at = Date.now(); if (I.route() === 'dashboard') I.render(); });
  }
  const out = [], L = TODO.list || [];
  const sent = L.filter((r) => r.resume && r.resume.submittedAt && staleCount(r.resume.submittedModel || r.resume.current));
  const drafts = L.filter((r) => r.resume && !r.resume.submittedAt && staleCount(r.resume.current));
  const bases = (I.S.settings.targets || I.TRACKS).filter((t) => tbDoc(t) && staleCount(tbDoc(t).current));
  /* Short company names ("TSMC - Taiwan Semiconductor…" → "TSMC"), so a tidy line stays two lines at most. */
  const shortCo = (c) => { const x = String(c || '').split(/\s+[-–(]\s*|,\s*|\s+Inc\.?$/)[0].trim() || String(c || ''); return x.length > 22 ? x.slice(0, 21) + '…' : x; };
  const names = (rs) => rs.slice(0, 3).map((r) => shortCo(r.company)).join(', ') + (rs.length > 3 ? ` +${rs.length - 3}` : '');
  if (bases.length) out.push({ tone: 'warn', text: `${bases.length === 1 ? 'The ' + bases[0] + ' base resume states' : bases.length + ' base resumes (' + bases.join(', ') + ') state'} something your Profile no longer backs. New resumes for that track start from it.`, href: '#docs', label: 'Fix in Documents' });
  if (drafts.length) out.push({ tone: 'warn', text: `${plural(drafts.length, 'draft resume')} (${names(drafts)}) not backed by your Profile now. Fix before you send.`, href: '#docs', label: 'Review' });
  /* Informational, so it can be put away: OK hides it until another sent resume falls behind your Profile. */
  const sig = String(sent.length) + ':' + sent.map((r) => r.key || r.company + '|' + r.role).sort().join('|').split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(36);
  if (sent.length && I.S.settings.sentAck !== sig) out.push({ tone: 'info', html: `${plural(sent.length, 'sent resume')} (${I.esc(names(sent))}) say things your Profile has since changed. Check them before an interview.`,
    btn: `<span class="mini nowrap"><button class="btn sm ghost" type="button" data-action="sent-ack" data-sig="${sig}">OK</button><a class="btn sm" href="#docs">See which</a></span>` });
  /* Monthly Profile review (DESIGN.md §19): scores, eligibility and every resume come from the Profile, so a Profile
     untouched for 30 days asks for this term's courses, projects and skills. “Still accurate” waits another 30 days. */
  const touched = [P.data && P.data.updatedAt ? String(P.data.updatedAt).slice(0, 10) : '', I.S.settings.profileReviewed || ''].sort().pop();
  const ago = touched ? -I.daysFrom(touched) : null;
  if (ago !== null && ago >= 30) out.push({ tone: 'info', html: `Profile last updated ${ago} days ago. Add this term’s courses, projects and skills so scores and resumes stay current.`,
    btn: '<span class="mini nowrap"><button class="btn sm ghost" type="button" data-action="profile-ok">Still accurate</button><a class="btn sm" href="#profile">Review</a></span>' });
  return out;
};

/* Menus built on <details> (resume More): close when you click elsewhere or press Escape. */
document.addEventListener('click', (e) => { for (const d of document.querySelectorAll('details.rs-more[open]')) if (!d.contains(e.target)) d.open = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') for (const d of document.querySelectorAll('details.rs-more[open]')) { d.open = false; d.querySelector('summary').focus(); } });

/* ---------- optional: analyze the top new listings automatically ----------
   Off unless you turn it on (it spends API money). Once per day and page visit, the highest-ranked listings that are not
   analyzed yet, whose text the tracker could read and that have no hard block, are analyzed one at a time, up to your
   daily limit. The monthly budget is still checked by the server before every call; a budget stop ends the run. */
const AUTO = { running: false, triedThisVisit: false };
const autoLimit = () => Math.max(1, Math.min(20, +I.S.settings.autoAnalyzePerDay || 5));
function autoLog() {
  const today = I.iso(new Date()), L = I.S.settings.autoAnalyzeLog;
  return L && L.d === today ? L : { d: today, keys: [], cost: 0 };
}
function autoCandidates() {
  const done = new Set(autoLog().keys);
  /* Jobs outside the U.S. need a local work permit (CPT/OPT do not apply): skipped unless Profile lists that country. */
  const mine = String((P.data && P.data.preferences && P.data.preferences.workCountries) || '').toLowerCase();
  const reachable = (l) => { const f = C.foreignOnly(l.locations && l.locations.length ? l.locations : [l.location]); return !f || f.some((c) => mine.includes(c.toLowerCase())); };
  return I.visibleListings().filter((l) => l.kind === 'priority' && !l.dup && !l.hardBlock && l.textRead !== false && l.url && !done.has(I.listingKey(l)) && !(I.kitOf(l) || {}).analyzed && reachable(l))
    .sort((a, b) => b.total - a.total);
}
async function autoAnalyze() {
  if (AUTO.running || AUTO.triedThisVisit || !I.S || !I.S.settings.autoAnalyze || !aiReady() || I.Store.mode !== 'file') return;
  AUTO.triedThisVisit = true;
  const log = autoLog(), left = autoLimit() - log.keys.length; if (left <= 0) return;
  const todo = autoCandidates().slice(0, left); if (!todo.length) return;
  AUTO.running = true; let n = 0, cost = 0, stop = '';
  for (const l of todo) {
    if (ST.busy) break;                                   // you started something yourself: leave the rest for next visit
    const key = I.listingKey(l);
    log.keys.push(key); I.S.settings.autoAnalyzeLog = log; I.save();
    try {
      const r = await api('POST', 'api/ai/analyze', { key, company: l.company, role: l.role, url: l.url, location: l.location || (l.locations || [])[0] || '' });
      AI.status = r.status; n++; cost += (r.usage && r.usage.cost) || 0;
    } catch (e) { if (e.status === 402 || e.offline) { stop = e.message; break; } /* unreadable posting: counted as tried */ }
  }
  log.cost = +(((log.cost || 0) + cost).toFixed(4)); I.S.settings.autoAnalyzeLog = log; I.save();
  AUTO.running = false;
  if (n) { await I.loadKit(); I.render(); }
  if (n || stop) I.toast(`${n ? `Analyzed ${n} top listing${n > 1 ? 's' : ''} automatically (${money(cost)}). Their Fit now ranks them.` : ''}${stop ? ' Stopped: ' + stop : ''}`);
}
I.HOOKS.afterRender.push((v) => { if (['inbox', 'dashboard'].includes(v) && I.S && I.S.settings.autoAnalyze && !AUTO.triedThisVisit) setTimeout(autoAnalyze, 1500); });

/* Revise box: keep the typed request across re-renders, fill it from an idea, send with the button or ⌘↵ / Ctrl+↵. */
function sendRevise() {
  const J = JOB, i = $('#rvIns'); if (!J || !i) return;
  const text = i.value.trim();
  if (!text) { i.focus(); return I.toast('Write what you want changed first.'); }
  if (ST.busy) return;
  const track = (ST.notes && ST.notes.track) || J.track;
  ST.revText = i.value;
  return runTailor(J, track, text, true);
}
document.addEventListener('input', (e) => { if (e.target.id === 'rvIns') ST.revText = e.target.value; });
document.addEventListener('submit', (e) => { if (e.target.id === 'rvForm') { e.preventDefault(); sendRevise(); } });
document.addEventListener('keydown', (e) => { if (e.target.id === 'rvIns' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendRevise(); } });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rv]'); if (!b) return;
  const i = $('#rvIns'); if (!i) return;
  const v = i.value.trim(), add = b.dataset.rv;
  i.value = v ? (v.replace(/[.;,\s]+$/, '') + '; ' + add.charAt(0).toLowerCase() + add.slice(1)) : add;
  ST.revText = i.value; i.focus(); i.setSelectionRange(i.value.length, i.value.length);
});

window.IATStudio = { boot: async () => { await Promise.all([loadProfile(), refreshStatus()]); loadBases(); }, get P() { return P; }, get ST() { return ST; }, baseResume, fromAI, resumeText };
})();
