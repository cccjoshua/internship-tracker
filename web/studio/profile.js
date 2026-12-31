/* Internship Tracker studio · Server calls and the Profile: its data, checks and jump links.
   Loaded after app/; shares its scope (window.IAT is the same interface, for older call sites). */
'use strict';
const I = window.IAT;

const money = (c) => c === null || c === undefined ? '—' : c > 0 && c < 0.01 ? '$' + c.toFixed(3) : '$' + c.toFixed(2);
const sid = () => Math.random().toString(36).slice(2, 8);
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);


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
const aiReady = () => !!(AI.status && (AI.status.configured || AI.status.stub));
const prov = (task) => (AI.status && AI.status.config.providers && AI.status.config.providers[task]) || 'api';
const ccOK = () => { const c = AI.status && AI.status.claudeCode; return !!(c && c.found && c.loggedIn && c.subscription); };
/* Can this task run? Claude Pro needs Claude Code signed in (or the API as fallback); the API needs a key. */
const ready = (task) => !!(AI.status && AI.status.stub) || (prov(task) === 'pro' ? (ccOK() || (AI.status.config.fallback && aiReady())) : aiReady());
const usesPro = (task) => prov(task) === 'pro' && ccOK();
function costLabel(task, e) { return usesPro(task) ? `${esc(modelName(task))} · Claude Pro · no API cost` : `${esc(modelName(task))} · about ${money(e)}`; }
const notReadyTip = (task) => prov(task) === 'pro' ? 'Claude Code is not signed in with your Claude plan (Settings › Claude)' : 'Add an API key in Settings › Claude';
/* Toast text for a finished call: what it cost, or that Claude Pro did it. */
function usedText(u) {
  if (!u) return '';
  if (u.provider === 'stub') return 'sample answer · free';
  const old = u.olderModel ? ` · ${u.olderModel} answered, the newer model was not available` : '';
  if (u.provider === 'pro') return `via Claude Pro · no API cost (about ${money(u.apiEquivalent)} on the API)${old}`;
  return `${money(u.cost)}${u.fellBack ? ' on the API (Claude Pro was unavailable)' : ''}${old}`;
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
  /* The sidebar names the season from Profile › What I am looking for (e.g. "Summer 2027 season"). */
  const term = String(((P.data || {}).preferences || {}).terms || '').split(/[,;]/)[0].trim(), el = document.getElementById('brandSeason');
  if (el && term) el.textContent = `${term} season`;
}
function saveProfile(now) {
  I.UI.scoredRev++; // every match reads the Profile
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
  const checks = [['Name', b.name], ['Email', b.email], ['Phone', b.phone], ['LinkedIn', b.linkedin], ['About you', pr.headline], ['Graduation date', pr.graduation], ['Roles you want', S.targets.length],
    ['Preferred places', S.places.length], ['Education', p.education.length], ['Experience or projects', p.experience.length + p.projects.length], ['Skills (3+ lines)', p.skills.filter((s) => s.value).length >= 3],
    ['Resume bullets', [...p.experience, ...p.projects].some((e) => e.points.some((x) => x.kind === 'bullet'))], ['Track playbook', TRACKS.some((t) => (p.tracks[t] || {}).leadWith)]];
  const missing = checks.filter(([, ok]) => !ok).map(([l]) => l);
  const confirm = ['education', 'experience', 'projects', 'leadership'].reduce((n, k) => n + p[k].reduce((m, e) => m + e.points.filter((x) => x.confirm).length, 0), 0);
  return { pct: Math.round((checks.length - missing.length) / checks.length * 100), total: checks.length, missing, confirm };
}
/* Profile is facts about you and what you want; Settings is how the app works (DESIGN.md §21). Grouped: about you,
   what goes on a resume, how resumes and letters are written, your file. */
const PF_SECTIONS = [['basics', 'Basics', 'You'], ['prefs', 'What I am looking for'], ['auth', 'Work authorization'], ['education', 'Education', 'On your resume'], ['experience', 'Experience'], ['projects', 'Projects'], ['leadership', 'Leadership'], ['skills', 'Skills'], ['rules', 'Resume rules', 'How Claude writes'], ['cover', 'Cover letters'], ['tools', 'Import / export', 'Your data']];
const PF_ICON = {
  basics: '<circle cx="8" cy="5.5" r="2.7"/><path d="M2.8 14c.6-2.7 2.7-4.2 5.2-4.2s4.6 1.5 5.2 4.2"/>',
  prefs: '<circle cx="8" cy="8" r="5.8"/><circle cx="8" cy="8" r="2.4"/>',
  auth: '<rect x="3" y="1.9" width="10" height="12.2" rx="1.5"/><circle cx="8" cy="6.8" r="2.2"/><path d="M6 11.5h4"/>',
  education: '<path d="M1.6 6.2 8 3.2l6.4 3L8 9.2z"/><path d="M4.4 7.6v3.3c1 1 2.2 1.5 3.6 1.5s2.600-.5 3.600-1.500V7.600"/>',
  experience: '<rect x="2" y="5" width="12" height="8.300" rx="1.300"/><path d="M5.700 5V3.700A1.100 1.100 0 0 1 6.800 2.600h2.400a1.100 1.100 0 0 1 1.100 1.100V5M2 8.800h12"/>',
  projects: '<path d="M2 12.700V3.800h4.200l1.500 1.700H14v7.200z"/>',
  leadership: '<path d="M4 14V2.500h7.800L10.200 5.500l1.600 3H4"/>',
  skills: '<path d="M5.500 4.500 2 8l3.500 3.500M10.500 4.500 14 8l-3.500 3.500"/>',
  rules: '<path d="m2.300 4.300 1.100 1.100 1.900-2.100M2.300 10.700l1.100 1.100 1.900-2.100M7.800 4.500h5.900M7.800 11h5.900"/>',
  cover: '<rect x="2" y="3.500" width="12" height="9" rx="1.300"/><path d="m2.500 4.600 5.500 4.100 5.500-4.100"/>',
  tools: '<path d="M5 13V3.500M2.500 6 5 3.500 7.500 6M11 3v9.500M8.500 10l2.500 2.500 2.500-2.500"/>',
};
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
      ${k !== 'education' ? `<div class="field"><span>Best for roles <span class="hint">used to order entries on a starting resume</span></span>${(() => { const cur = e.bestFor || []; return `<div class="checks sm">${TRACKS.map((t) => `<label><input type="checkbox" data-pf-in="${k}.${i}.bestFor" value="${t}" ${cur.includes(t) ? 'checked' : ''}> ${I.TRACK_NAME[t]}</label>`).join('')}</div>`; })()}</div>` : ''}
      <div class="field"><span>${d.pointName}s <span class="hint">Bullets go on resumes as written; facts are details Claude may use to write new bullets.</span></span>
        <ul class="pts">${e.points.map((x, j) => pointRow(k, i, j, x, e.points.length)).join('')}</ul>
        <div class="row"><button class="btn sm" type="button" data-pfa="addp:${k}:${i}:bullet">+ Bullet</button><button class="btn sm ghost" type="button" data-pfa="addp:${k}:${i}:fact">+ Fact</button></div></div>
      <div class="row pf-eacts"><span class="mono pt-id">id ${esc(e.id)}</span><span class="grow"></span>
        <label class="switch" title="Include on the free starting resume"><input type="checkbox" data-pf="${k}.${i}.master" data-pft="bool" ${e.master !== false ? 'checked' : ''}> On starting resume</label>
        <button class="btn sm ghost" type="button" data-pfa="hide:${k}:${i}" title="Hidden entries are left off every resume and never sent to Claude">${e.hidden ? 'Show to Claude' : 'Hide from Claude'}</button>
        <button class="btn sm ghost" type="button" data-pfa="mve:${k}:${i}:-1" ${i ? '' : 'disabled'}>Move up</button><button class="btn sm ghost" type="button" data-pfa="mve:${k}:${i}:1" ${i < n - 1 ? '' : 'disabled'}>Move down</button>
        <button class="btn sm ghost danger" type="button" data-pfa="dele:${k}:${i}">Delete</button></div></div></details>`;
}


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
  const t = e.target.closest && e.target.closest('.rs-tabs [data-rspane],.ans-t [data-anstab]'); if (!t || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  const all = $$(t.dataset.anstab ? '.ans-t [data-anstab]' : '.rs-tabs [data-rspane]').filter((b) => b.offsetParent !== null), i = all.indexOf(t);
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
  e.preventDefault(); if (t.dataset.anstab) { all[n].click(); return; }
  all[n].focus(); setPane(all[n].dataset.rspane);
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
  'Roles you want': 'sec:prefs', 'Preferred places': 'el:#p-places', 'Education': 'sec:education', 'Experience or projects': 'sec:experience', 'Skills (3+ lines)': 'sec:skills', 'Resume bullets': 'sec:experience', 'Track playbook': 'sec:rules' };
