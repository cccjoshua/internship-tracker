/* Internship Tracker page · Messages: the three short messages around an application, in one sheet.
   Plain scripts loaded in order (see internship-tracker.html) that share one scope; no build step. */
'use strict';
/* ---------- when to write, and what ----------
   applied  two weeks after you applied (Settings › Goals) and no answer: the first message;
   chat     you talked to someone: a thank-you, the same day or the next;
   nudge    no answer to your message after the same time again: once, in the same thread.
   Who to write to was looked up when the job was analyzed (reach.py), so the sheet opens with a person in it.
   Every message is a template filled from your application and your confirmed Profile bullets: no Claude call, no cost.
   The tracker never sends anything. It opens the draft, and asks whether you sent it, so the next reminder is right. */
const MSG = { k: '', a: null, c: null, ch: 'email', dirty: false, g: null };
const fuDays = () => +S.settings.followUpDays || 14;
const lastMsg = (a, c) => (a && a.msgs || []).filter((m) => !c || !m.c || m.c === c.id).slice(-1)[0] || null;
const appliedDay = (a) => ((a.history || []).filter((h) => h.s === 'applied').map((h) => h.d).sort()[0]) || a.applied || '';
/* Applications with no answer long enough, nobody written to yet, and the ones where your message got no answer. */
const fuFirst = () => fuGroups().filter((G) => !G.close && !lastMsg(G.g[0]));
const fuAgain = () => fuGroups().filter((G) => !G.close && lastMsg(G.g[0]));
/* People found for this application: the posting's own address first, then who the web search found for the company. Each
   has one way to be reached. Nothing here is a contact of yours until you write. */
function reachOf(a) {
  const k = companyKey(a && a.company), web = REACH.get(k), out = [], add = (o) => { if (o.addr && !out.some((x) => x.addr === o.addr)) out.push(o); };
  for (const x of [a, ...S.apps.filter((y) => y !== a && k && companyKey(y.company) === k)]) { const e = x && (kitOf(x) || {}).inbox; if (e) add({ name: '', title: 'Recruiting inbox', addr: e, src: 'in the posting' }); }
  if (web) { for (const p of [...web.people].sort((x, y) => !!y.email - !!x.email)) add({ name: p.name, title: p.title, addr: p.email || p.link, link: p.link, src: /linkedin\.com/.test(p.link) ? 'on LinkedIn' : 'on the web' }); if (web.inbox) add({ name: '', title: 'Recruiting inbox', addr: web.inbox.email, link: web.inbox.link, src: 'on their site' }); }
  return { list: out.slice(0, 4), looked: web ? web.at : '' };
}
const reachWord = (x) => x.name || x.addr;
/* People you said you talked to and have not thanked yet. */
const toThank = () => [...S.apps.flatMap((a) => (a.contacts || []).map((c) => ({ c, a }))), ...(S.people || []).map((c) => ({ c, a: null }))].filter(({ c }) => c.talk && !c.talk.sent);
/* The guide on the Contacts page: when, what, and the one that is waiting now. */
function msgGuide() {
  const w = fuFirst(), th = toThank(), nu = fuAgain(), who = w.length ? reachOf(w[0].g[0]).list[0] : null, miss = reachMissing();
  const row = (n, when, what, now, btn) => `<li><span class="mg-n" aria-hidden="true">${n}</span><div class="mg-t"><b>${when}</b><span>${what}</span></div><span class="mg-now">${now}</span>${btn}</li>`;
  const b = (ref, label, t) => `<button class="btn sm" type="button" data-msg="${esc(ref)}"${t ? ` title="${esc(t)}"` : ''}>${label}</button>`;
  return `<section class="panel msg-guide"><h2>When to write <small>each takes about a minute; you send it yourself</small></h2><ol>
    ${row(1, `${fuDays()} days after you apply`, 'No answer yet? One message to a recruiter or an alum.', w.length ? `<b>${esc(w[0].g[0].company)}</b>${w.length > 1 ? ` and ${w.length - 1} more` : ''}${who ? `<br>To ${esc(reachWord(who))}` : ''}` : 'Nothing due', w.length ? b('nudge:' + w[0].g[0].id, 'Write', `${w[0].g[0].company}: no reply for ${w[0].q} days`) : '')}
    ${row(2, 'You talked to someone', 'A thank-you, the same day or the next. Name one thing they told you.', th.length ? `<b>${esc(th[0].c.name || 'Someone')}</b>${th.length > 1 ? ` and ${th.length - 1} more` : ''}` : '', th.length ? b(`chat:${th[0].a ? th[0].a.id : 'p'}:${th[0].c.id}`, 'Thank') : b('chat:', 'We just talked'))}
    ${row(3, 'No answer to your message', `Once more, ${fuDays()} days later, in the same thread. Then let it go.`, nu.length ? `<b>${esc(nu[0].g[0].company)}</b>${nu.length > 1 ? ` and ${nu.length - 1} more` : ''}` : 'Nothing due', nu.length ? b('nudge:' + nu[0].g[0].id, 'Ask', `${nu[0].g[0].company}: no reply for ${nu[0].q} days`) : '')}</ol>${miss.length ? `<div class="mg-miss"><span>${miss.length === 1 ? `Nobody found yet at <b>${esc(miss[0])}</b>.` : `Nobody looked up yet at <b>${miss.length} companies</b> you applied to.`}</span><button class="btn sm" type="button" data-reach-all>Find recruiters · up to ${reachCost(miss.length)}</button></div>` : ''}</section>`;
}
/* On the job page after you applied: what comes next, or what you did and when the tracker reminds you. */
function msgStep(a) {
  if (!a || a.status !== 'applied') return '';
  const m = lastMsg(a), q = quietDays(a), G = fuGroups().find((x) => x.g.some((y) => y.id === a.id)), who = reachOf(a).list[0];
  if (G && !G.close) return `<section class="panel ct-step"><h2>No answer for ${q} days</h2><p class="sub">${m ? `You wrote on ${fmt(m.d)}. Ask once more in the same thread.` : who ? `${esc(reachWord(who))}${who.name ? `, ${esc(who.title)},` : ''} was found ${who.src}.` : 'Time for one short message to a recruiter or an alum.'}</p><div class="row"><button class="btn sm" type="button" data-msg="nudge:${esc(a.id)}">${m ? 'Ask for news' : 'Write the message'}</button></div></section>`;
  if (m) return `<section class="panel ct-step"><h2>You wrote ${m.to ? `to ${esc(m.to)} ` : ''}on ${fmt(m.d)}</h2><p class="sub">${m.k === 'nudge' ? 'That was the second message. If nothing comes, let this one go.' : `No answer by ${fmt(addDays(maxDate(m.d, a.followedUp || ''), fuDays()))}? The Dashboard will remind you.`}</p></section>`;
  const day = appliedDay(a); if (a.contactSkip || !day || -daysFrom(day) >= fuDays()) return '';
  return `<section class="panel ct-step"><h2>Next: write on ${fmt(addDays(day, fuDays()))} <small>if nobody has answered</small></h2><p class="sub">${who ? `To ${esc(reachWord(who))}${who.name ? `, ${esc(who.title)}` : ''}, found ${who.src}.` : 'The Dashboard will remind you.'}</p><div class="row"><button class="btn sm ghost" type="button" data-msg="applied:${esc(a.id)}">Write now</button></div></section>`;
}
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); };
/* ---------- the sheet ---------- */
function msgOpen(ref) {
  let [k, id, cid] = ref.split(':'); const a = S.apps.find((x) => x.id === id) || null;
  const own = a ? (a.contacts || []) : [], c = (cid && [...own, ...(S.people || [])].find((x) => x.id === cid)) || (a && k !== 'chat' ? fuContact([a]) : null);
  const late = k === 'nudge' && a && !lastMsg(a); // nobody was written to yet: this is the first message
  const G = k === 'nudge' && a ? fuGroups().find((x) => x.g.some((y) => y.id === a.id)) : null, t = (c && c.talk) || {}; if (late) k = 'applied';
  const R = a && !c ? reachOf(a) : { list: [], looked: '' }, x = R.list[0];
  Object.assign(MSG, { k, a, c, g: G ? G.g : a ? [a] : [], dirty: false, sent: false, late, found: R, name: c ? c.name || '' : x ? x.name : '', addr: c ? c.email || c.link || '' : x ? x.addr : '', co: a ? a.company : c ? c.company || '' : '', where: t.where || '', detail: t.detail || '', team: t.team || '', news: '', sub: null, reader: C.readerOf(c ? c.title : x ? x.title : '') });
  MSG.ch = /linkedin\.com/i.test(MSG.addr) ? 'note' : 'email';
  openDialog('', 'msg'); msgDraw(); const f = $('#mgName'); if (f && !MSG.name) f.focus();
}
function msgText() {
  const { k, a, g } = MSG, me = HOOKS.me ? HOOKS.me() : null, c = { name: MSG.name, linkedin: /linkedin\.com/i.test(MSG.addr) ? MSG.addr : (((a || {}).contacts || []).find((x) => x.id === MSG.c) || {}).linkedin || '' };
  const prior = k === 'nudge' && a ? lastMsg(a) : null, app = a && a.status !== 'saved' ? a : k === 'chat' ? S.apps.find((x) => x.status === 'applied' && companyKey(x.company) === companyKey(MSG.co)) : null;
  if (MSG.late && MSG.reader === 'recruiter') return fuMessage(g, c);
  return C.outreach(k, { company: MSG.co, role: (app || a || {}).role || '', url: (a || {}).url, appliedOn: app ? appliedDay(app) : '', reader: MSG.reader, news: MSG.news, proof: HOOKS.proofFor && a && k === 'applied' ? HOOKS.proofFor(asksFor([a]), a.track) : '', where: MSG.where, detail: MSG.detail, team: MSG.team, prior }, me, c);
}
const msgLeft = () => (MSG.k === 'chat' && !MSG.detail.trim() && !MSG.dirty ? 'Add one thing they told you first.' : /\[[^\]]+\]/.test(($('#mgBody') || {}).value || '') ? 'Fill in the words in [brackets] first.' : '');
function msgDraw() {
  const { k, a, co } = MSG, m = msgText(), note = MSG.ch === 'note', school = mySchool(), prior = k === 'nudge' && a ? lastMsg(a) : null;
  const H = { applied: [`Write to someone at ${co}`, MSG.late ? `No reply for ${quietDays(a)} days. Who you are, one true example, one question.` : 'Who you are, one true example, one question.'], chat: [MSG.name ? `Thank ${MSG.name.split(/\s+/)[0]}` : 'Thank someone you talked to', 'Best on the same day or the next.'], nudge: [`Ask ${co} for news`, prior ? `You wrote on ${fmt(prior.d)}. Reply in the same thread.` : ''] }[k];
  const inp = (id, key, label, ph, extra = '') => `<label class="field${extra}"><span>${label}</span><input id="${id}" type="text" data-mg="${key}" autocomplete="off" value="${esc(MSG[key])}" placeholder="${esc(ph)}"></label>`;
  const F = MSG.found, pick = F.list.length ? `<div class="mg-found" role="group" aria-label="Found for you"><span class="sub">Found for you. Check that the person still works there.</span>${F.list.map((x, i) => `<div class="mg-f"><button type="button" data-mgf="${i}" aria-pressed="${x.addr === MSG.addr}"><b>${esc(reachWord(x))}</b><span>${esc([x.title, x.src].join(', '))}</span></button>${safeUrl(x.link) ? `<a class="linkbtn" href="${esc(safeUrl(x.link))}" target="_blank" rel="noopener noreferrer" aria-label="Check ${esc(reachWord(x))} (new tab)">Check ↗</a>` : ''}</div>`).join('')}</div>` : '';
  const look = k !== 'chat' && a && !MSG.addr && !F.list.length ? (F.looked ? `<span class="sub">No public contact was found on ${fmt(F.looked)}.</span>` : `<button class="btn sm" type="button" data-reach="${esc(a.id)}">Find a recruiter for me · up to ${reachCost(1)}</button>`) : '';
  const find = co && !MSG.addr ? `<div class="mg-find">${look || '<span class="sub">Nobody yet?</span>'}<a class="linkbtn" href="${esc(liSearch(co, 'university recruiter'))}" target="_blank" rel="noopener noreferrer">Search LinkedIn ↗</a>${school ? `<a class="linkbtn" href="${esc(liSearch(co, school))}" target="_blank" rel="noopener noreferrer">Find alumni ↗</a>` : ''}</div>` : '';
  I_dlg().innerHTML = `<div class="mbody"><div><h2 id="dlgTitle">${esc(H[0])}</h2><p class="sub">${esc(H[1])}</p></div>${pick}
    <div class="mg-to">${inp('mgName', 'name', 'Name', 'Dana Lee, or Dr. Dana Lee')}${k === 'chat' ? inp('mgCo', 'co', 'Company', 'Acme') : ''}${inp('mgAddr', 'addr', 'Email or LinkedIn link', 'dana@acme.com', k === 'chat' ? ' full' : '')}</div>${find}
    ${k === 'applied' ? `<div class="mg-who"><span id="mgWhoL">They are</span><div class="stagef" role="group" aria-labelledby="mgWhoL">${Object.entries(READERS).map(([r, l]) => `<button type="button" data-mgr="${r}" aria-pressed="${r === MSG.reader}">${l}</button>`).join('')}</div></div>` : ''}
    ${prior ? `<div class="mg-to">${inp('mgNews', 'news', 'Anything new since then? <span class="hint">optional</span>', 'finished a data visualization course', ' full')}</div>` : ''}
    ${k === 'chat' ? `<div class="mg-to">${inp('mgWhere', 'where', 'Where you talked <span class="hint">optional</span>', 'the fall career fair')}${inp('mgTeam', 'team', 'Team or work that interests you <span class="hint">optional</span>', 'the data platform team')}${inp('mgDetail', 'detail', 'One thing they told you', 'how your team tests a new ranking', ' full')}</div>` : ''}
    <section class="mg-m"><div class="mg-h"><h3>Message</h3><div class="stagef" role="group" aria-label="Kind of message"><button type="button" data-mgch="email" aria-pressed="${!note}">Email</button><button type="button" data-mgch="note" aria-pressed="${note}">LinkedIn note</button></div></div>
      ${note ? '' : `<p class="sub mg-from" id="mgFrom"></p><label class="field"><span class="sr">Subject</span><input id="mgSub" type="text" value="${esc(MSG.sub === null ? m.subject : MSG.sub)}"></label>`}
      <label class="field"><span class="sr">Message</span><textarea id="mgBody" rows="${note ? 4 : 10}">${esc(note ? m.note : m.body)}</textarea><span class="hint" id="mgHint" role="status"></span></label><ul class="mg-check" id="mgCheck" aria-label="Before you send"></ul></section>
    <div class="mfoot" id="mgFoot"></div></div>`;
  msgFoot();
}
const I_dlg = () => $('#dlg');
/* ---------- finding someone ----------
   One lookup per company: at most two web searches by Claude (about 1 to 2 cents), only when you press. */
const reachCost = (n) => '$' + (n * 0.025).toFixed(2);
const reachAsk = (company) => HOOKS.api('POST', 'api/ai/reach', { company }).then((r) => { setReach(r.found); return r; });
/* Companies you applied to, still waiting, with nobody on your list and never looked up. */
function reachMissing() {
  if (Store.mode !== 'file' || !HOOKS.api) return [];
  const by = new Map(); for (const a of S.apps) if (a.status === 'applied' && quietDays(a) < 30 && !(a.msgs || []).length && !fuContact([a])) { const k = companyKey(a.company), r = reachOf(a); if (k && !by.has(k) && !r.looked && !r.list.length) by.set(k, a.company); }
  return [...by.values()];
}
async function reachFind(btn) {
  const a = MSG.a; btn.disabled = true; btn.textContent = 'Searching the web…';
  try { await reachAsk(a.company); } catch (e) { toast(e.message); if (MSG.a === a && $('#mgFoot')) msgDraw(); return; }
  if (MSG.a !== a || !$('#mgFoot')) return;
  MSG.found = reachOf(a); const x = MSG.found.list[0];
  if (x && !MSG.addr && !MSG.name && !MSG.dirty) Object.assign(MSG, { name: x.name, addr: x.addr, reader: C.readerOf(x.title), ch: /linkedin\.com/i.test(x.addr) ? 'note' : 'email' });
  msgDraw(); const f = $('[data-mgf]') || $('#mgName'); if (f) f.focus();
}
async function reachAll(btn) {
  const L = reachMissing(); let n = 0, cost = 0, stop = ''; btn.disabled = true;
  for (const [i, co] of L.entries()) { btn.textContent = `Searching ${i + 1} of ${L.length}…`; try { const r = await reachAsk(co); cost += (r.usage && r.usage.cost) || 0; if (r.reach.people.length || r.reach.inbox) n++; } catch (e) { if (e.status === 402 || e.status === 412 || e.offline) { stop = e.message; break; } } }
  render(); toast(stop || `Found someone at ${n} of ${L.length} companies, for $${cost.toFixed(2)}.`);
}
/* The address on your Profile is the one you write from. */
const myMail = () => { const me = HOOKS.me ? HOOKS.me() : null; return (me && me.email) || ''; };
/* Who reads it decides the question at the end. */
const READERS = { recruiter: 'Recruiter', alum: 'Alum', team: 'On the team' };
/* What a strict reader would stop at, as the message stands now. Advice: it never blocks sending. */
function msgCheck(body) {
  const L = C.messageCheck(MSG.k, { body, subject: ($('#mgSub') || {}).value || '' }, { company: MSG.co, note: MSG.ch === 'note' }), u = $('#mgCheck'), h = L.map((t) => `<li>${esc(t)}</li>`).join('');
  if (u.innerHTML !== h) u.innerHTML = h; u.hidden = !L.length; return L.length;
}
function msgFoot() {
  const note = MSG.ch === 'note', body = ($('#mgBody') || {}).value || '', mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(MSG.addr.trim()), li = safeUrl(MSG.addr.trim()), prior = MSG.k === 'nudge' && MSG.a ? lastMsg(MSG.a) : null, left = msgLeft();
  const n = msgCheck(body);
  $('#mgHint').textContent = left || (n ? '' : '✓ ') + (note ? `${body.length} of ${C.NOTE_MAX} characters, the limit on a free account` : `${body.trim().split(/\s+/).filter(Boolean).length} words`);
  const from = $('#mgFrom'), as = C.gmailAs(myMail()); if (from) from.innerHTML = S.settings.mailApp !== 'mail' && as ? `From <b>${esc(as)}</b>` : '';
  const app = S.settings.mailApp === 'mail' ? 'Mail' : 'Gmail', off = left ? 'disabled' : '';
  const go = note ? `<button class="btn primary" type="button" data-mgo="note" ${off}>${li ? 'Copy and open profile ↗' : 'Copy note'}</button>`
    : prior && app === 'Gmail' && prior.s ? `<button class="btn primary" type="button" data-mgo="thread" ${off}>Copy and open the thread ↗</button>`
      : mail ? `<button class="btn" type="button" data-mgo="copy" ${off}>Copy</button><button class="btn primary" type="button" data-mgo="mail" ${off}>Open in ${app}${app === 'Gmail' ? ' ↗' : ''}</button>` : `<button class="btn primary" type="button" data-mgo="copy" ${off}>Copy email</button>`;
  $('#mgFoot').innerHTML = MSG.sent ? `<span class="mg-q">Did you send it?</span><span class="spacer"></span><button class="btn ghost" type="button" data-mgo="notyet">Not yet</button><button class="btn primary" type="button" data-mgo="sent">Yes, I sent it</button>`
    : `${!note && mail ? `<button class="btn ghost" type="button" data-mgo="app">Use ${app === 'Gmail' ? 'Mail' : 'Gmail'} instead</button>` : ''}${MSG.k === 'chat' ? '<button class="btn ghost" type="button" data-mgo="later">Remind me tomorrow</button>' : ''}<span class="spacer"></span>${go}`;
}
/* The person you typed, kept where this message belongs: on the application, or on the Contacts page before there is one. */
function msgPerson(make) {
  const v = MSG.addr.trim(), link = /@/.test(v) && !/^https?:/i.test(v) ? '' : safeUrl(v) || (/^(www\.)?linkedin\.com\//i.test(v) ? safeUrl('https://' + v) : ''), email = link ? '' : v;
  const a = MSG.a || (MSG.k === 'chat' && MSG.co ? S.apps.find((x) => !CLOSED.includes(x.status) && companyKey(x.company) === companyKey(MSG.co)) : null) || null;
  let c = MSG.c;
  if (c) { c = [...S.apps.flatMap((x) => x.contacts || []), ...(S.people || [])].find((x) => x.id === c.id) || c; }
  else { if (!make && !MSG.name.trim() && !v) return { a, c: null }; if (!MSG.name.trim() && !v) return { a, c: null };
    c = { id: uid(), name: '', title: '', email: '', link: '', note: '', contacted: '', followUp: '', referred: false }; if (a) (a.contacts = a.contacts || []).push(c); else (S.people = S.people || []).push(Object.assign(c, { company: MSG.co.trim() })); }
  if (MSG.k === 'applied' && !(c.title || '').trim() && MSG.reader !== 'team') c.title = MSG.reader === 'alum' ? 'Alum' : 'Recruiter';
  if (MSG.name.trim()) c.name = MSG.name.trim(); if (email) c.email = email; if (link) c.link = link;
  const hit = MSG.found && MSG.found.list.find((x) => x.addr === v); if (hit) { if (hit.link && !c.link) c.link = hit.link; if (hit.name && (!c.title || c.title === 'Recruiter')) c.title = hit.title; }
  if (MSG.k === 'chat') { c.talk = Object.assign({}, c.talk, { d: (c.talk && c.talk.d) || iso(TODAY), where: MSG.where.trim(), detail: MSG.detail.trim(), team: MSG.team.trim() }); if (!c.note) c.note = [MSG.where && `Talked at ${MSG.where.trim()}`, MSG.detail.trim()].filter(Boolean).join(': '); }
  return { a, c };
}
function msgSent() {
  checkpoint(); const { a, c } = msgPerson(true), d = iso(TODAY), s = MSG.subject || '';
  if (c) { c.contacted = d; if (c.followUp && daysFrom(c.followUp) <= 3) c.followUp = ''; if (MSG.k === 'chat') c.talk.sent = d; }
  const rec = { k: MSG.k, d, c: c ? c.id : '', to: c ? (c.name || '').split(/\s+/)[0] : '', s };
  for (const x of MSG.k === 'nudge' || MSG.late ? MSG.g : a ? [a] : []) { const y = S.apps.find((z) => z.id === x.id); if (!y) continue; (y.msgs = y.msgs || []).push(Object.assign({}, rec)); if (MSG.k === 'nudge') { logFollowUp(y, d); y.snoozeUntil = ''; } }
  save(); dlg.close(); render();
  const due = MSG.k !== 'nudge' && a && a.status === 'applied' ? ` No answer by ${fmt(addDays(d, fuDays()))}? You will see it on the Dashboard.` : '';
  toast(`${MSG.k === 'nudge' ? `${MSG.co}: follow-up logged.` : `Saved: you wrote to ${rec.to || 'them'}.`}${due}`, true);
}
function msgGo(w) {
  const body = ($('#mgBody') || {}).value || '', sub = ($('#mgSub') || {}).value || '', to = MSG.addr.trim();
  const asked = () => { MSG.sent = true; msgFoot(); const b = $('[data-mgo="sent"]'); if (b) b.focus(); };
  const copied = (what, then) => copyText(what).then(() => { toast('Copied'); if (then) then(); asked(); }, () => toast('Could not copy. Select the text and copy it.'));
  const tab = (u) => window.open(u, '_blank', 'noopener');
  if (w === 'notyet') { MSG.sent = false; return msgFoot(); }
  if (w === 'sent') return msgSent();
  if (w === 'app') { S.settings.mailApp = S.settings.mailApp === 'mail' ? 'gmail' : 'mail'; save(); return msgFoot(); }
  if (w === 'later') {
    if (!MSG.name.trim() && !to) { $('#mgName').focus(); return toast('Add a name first.'); }
    checkpoint(); const { c } = msgPerson(true); c.followUp = rel(1); save(); dlg.close(); render(); return toast(`Tomorrow: thank ${(c.name || 'them').split(/\s+/)[0]}`, true);
  }
  MSG.subject = sub || (msgText().subject || '');
  if (w === 'note') { const u = safeUrl(to); return copied(body, u ? () => tab(u) : null); }
  if (w === 'thread') { const s = lastMsg(MSG.a).s.replace(/^Re:\s*/i, '').replace(/( application) (?:·|-) .*$/, '$1'); return copied(body, () => tab(C.gmailUrl(myMail(), { search: `in:sent subject:"${s.replace(/"/g, '')}"` }))); }
  if (w === 'copy') return copied(`Subject: ${sub}\n\n${body}`);
  if (S.settings.mailApp === 'mail') location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
  else tab(C.gmailUrl(myMail(), { to, subject: sub, body }));
  return asked();
}
document.addEventListener('click', (e) => {
  const o = e.target.closest('[data-msg]'); if (o) { e.preventDefault(); return msgOpen(o.dataset.msg); }
  const h = e.target.closest('[data-mgch]'); if (h) { MSG.ch = h.dataset.mgch; MSG.dirty = false; MSG.sent = false; msgDraw(); const b = $(`[data-mgch="${MSG.ch}"]`); if (b) b.focus(); return; }
  const f = e.target.closest('[data-mgf]'); if (f) { const x = MSG.found.list[+f.dataset.mgf]; Object.assign(MSG, { name: x.name, addr: x.addr, reader: C.readerOf(x.title), ch: /linkedin\.com/i.test(x.addr) ? 'note' : 'email', dirty: false, sent: false }); msgDraw(); const b = $(`[data-mgf="${f.dataset.mgf}"]`); if (b) b.focus(); return; }
  const w = e.target.closest('[data-reach]'); if (w) return reachFind(w);
  if (e.target.closest('[data-reach-all]')) return reachAll(e.target.closest('[data-reach-all]'));
  const r = e.target.closest('[data-mgr]'); if (r) { MSG.reader = r.dataset.mgr; $$('[data-mgr]').forEach((b) => b.setAttribute('aria-pressed', b === r)); return msgFill(); }
  const g = e.target.closest('[data-mgo]'); if (g) { e.preventDefault(); msgGo(g.dataset.mgo); }
});
document.addEventListener('input', (e) => {
  const t = e.target; if (t.id === 'mgBody') { MSG.dirty = true; return msgFoot(); } if (t.id === 'mgSub') { MSG.sub = t.value; return msgFoot(); }
  const k = t.dataset && t.dataset.mg; if (!k) return; MSG[k] = t.value; if (k === 'addr') $$('[data-mgf]').forEach((b) => b.setAttribute('aria-pressed', MSG.found.list[+b.dataset.mgf].addr === t.value.trim()));
  msgFill();
});
/* The message follows the fields until you edit it yourself; then it is yours, and only the buttons change. */
function msgFill() {
  if (!MSG.dirty) { const m = msgText(); $('#mgBody').value = MSG.ch === 'note' ? m.note : m.body; if ($('#mgSub') && MSG.sub === null) $('#mgSub').value = m.subject; }
  msgFoot();
}
/* A LinkedIn address switches the message to a note, an email address back, once you leave the field. */
document.addEventListener('change', (e) => { if (e.target.id !== 'mgAddr' || MSG.dirty) return; const ch = /linkedin\.com/i.test(MSG.addr) ? 'note' : 'email'; if (ch !== MSG.ch) { MSG.ch = ch; msgDraw(); } });
