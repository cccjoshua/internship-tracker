/* Work-authorization questions on application forms: what a question asks, and your truthful answer.
   One file for the Chrome extension (it reads and fills the form) and the tracker page (Apply › Answers for the
   application form), so both always say the same thing. The page loads it from /authq.js; the extension from its own
   folder; Node tests require() it.

   Answers follow the guidance international student offices give F-1 students (Carnegie Mellon OIE, University of
   Colorado ISSS, NACE, Interstride):
   - "Are you legally authorized to work in the U.S.?" Yes: CPT (during the degree) and OPT (after it) are work
     authorization that comes with F-1 status.
   - "Will you now or in the future require sponsorship?" Yes in almost all cases: CPT and OPT end, and staying needs
     an employer-sponsored status such as H-1B.
   - "Are you authorized to work without restriction / for any employer / without sponsorship?" No: F-1 work
     authorization is limited in time and kind.
   Your own Profile answers win where you gave them (for example, "Will you need sponsorship?" = No). Nothing is
   guessed from your name, school or nationality, and nothing is ever submitted for you. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IATAuthQ = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* "the country where this job is located" is left out on purpose: the extension cannot be sure that is the U.S. */
  const US = '(?:the\\s+)?(?:u\\.?\\s?s\\.?a?\\.?|united\\s+states(?:\\s+of\\s+america)?|us|usa)';
  /* Order matters: the more specific question is tried first. Each test sees the question in lower case with
     spaces collapsed. */
  const KINDS = [
    ['explain', new RegExp('(if (yes|so)|please (explain|describe|specify|provide)|describe your|explain your)[^?]{0,80}(sponsor|visa|work authori[sz]ation|immigration status)')],
    ['unrestricted', new RegExp('(authori[sz]ed|eligible|permitted|able) to (lawfully )?work[^?]{0,60}(without (any )?(restriction|limitation|sponsorship|the need)|for any employer|on an unrestricted basis|unrestricted)|unrestricted (right|authori[sz]ation) to work|' +
      'without (the need for )?(visa |employer |any )?sponsorship[^?]{0,40}(authori[sz]ed|eligible|able) to work')],
    ['sponsorNow', new RegExp('(require|need)s?[^?]{0,40}sponsorship[^?]{0,60}(to (begin|start|commence)|for (this|the) (internship|position|role|job))(?![^?]*(future|continue|later|at any (point|time)|ever))|' +
      'do you (currently )?(require|need) (visa |employer )?sponsorship(?![^?]*(future|continue|later|at any (point|time)|ever))\\s*\\??\\s*$')],
    ['sponsor', new RegExp('(require|need|requir\\w+)[^?]{0,60}(sponsorship|sponsor|petition|h-?1b|visa status)|sponsorship[^?]{0,40}(now or in the future|in the future|to continue)|' +
      '(will|would|do) you (now or in the future )?(require|need) (an? )?(employment )?visa')],
    ['citizen', new RegExp('(are you|is the candidate)[^?]{0,20}(an? )?(' + US + ' )?citizen|citizen(ship)? (of|in) ' + US + '|(lawful )?permanent resident|green card holder|' + US + ' person|protected individual')],
    ['status', new RegExp('(current|your|what is your|what type of|which)[^?]{0,20}(visa|immigration|work authori[sz]ation|citizenship) (status|type|category)|^(visa|immigration) status|type of (visa|work authori[sz]ation)')],
    ['optcpt', /\b(cpt|opt|practical training)\b|f-?1 (student|visa)/],
    ['authorized', new RegExp('(legally |currently |lawfully )?(authori[sz]ed|eligible|permitted|able|entitled) to (legally |lawfully )?work (in|within|for an employer in) ' + US + '|work authori[sz]ation (in|for) ' + US + '|right to work in ' + US + '|' +
      'do you have (valid |current )?(u\\.?s\\.? )?work authori[sz]ation')],
  ];
  /* A question in the form's own words -> one of the kinds above, or null when it is not about work authorization. */
  function classify(text) {
    const t = String(text || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
    if (t.length < 8 || t.length > 600) return null;
    for (const [k, re] of KINDS) if (re.test(t)) return k;
    return null;
  }

  const LABEL = { authorized: 'Legally authorized to work in the U.S.?', unrestricted: 'Authorized to work without restriction or sponsorship?',
    sponsor: 'Will you now or in the future require sponsorship?', sponsorNow: 'Do you need sponsorship for this internship?',
    citizen: 'U.S. citizen or permanent resident?', status: 'Current immigration status', optcpt: 'Will you work on CPT or OPT?', explain: 'Explain your work authorization' };

  /* prefs: Profile › Work authorization (usCitizen, needsSponsorship, needsCptOpt / cptOpt, stemOpt, authStatement);
     wa: the F-1 timeline (status, programEnd, stem). Returns { kind: { value, short, why } } with value null where your
     Profile does not say enough. short is "Yes" / "No" (what a yes/no control should get); value can be a sentence. */
  function answers(prefs, wa) {
    prefs = prefs || {}; wa = wa || {};
    const citizen = prefs.usCitizen === true;
    const optAns = prefs.needsCptOpt !== undefined ? prefs.needsCptOpt : prefs.cptOpt;
    const f1 = !citizen && (wa.status || 'F-1') === 'F-1' && (optAns === true || !!wa.programEnd);
    const stem = !!(wa.stem || prefs.stemOpt === true);
    const needs = prefs.needsSponsorship === true ? true : prefs.needsSponsorship === false ? false : null;
    const A = {}, set = (k, short, value, why) => { A[k] = { kind: k, label: LABEL[k], short, value: value === undefined ? short : value, why }; };
    const unknown = 'Your Profile does not say yet: answer it in Profile › Work authorization.';
    if (citizen) {
      set('authorized', 'Yes', 'Yes', 'You are a U.S. citizen (Profile).');
      set('unrestricted', 'Yes', 'Yes', 'You are a U.S. citizen (Profile).');
      set('sponsor', 'No', 'No', 'U.S. citizens never need sponsorship.');
      set('sponsorNow', 'No', 'No', 'U.S. citizens never need sponsorship.');
      set('citizen', 'Yes', 'Yes', 'From your Profile.');
      set('status', null, 'U.S. citizen', 'From your Profile.');
      set('optcpt', 'No', 'No', 'CPT and OPT are for F-1 students.');
    } else if (f1) {
      set('authorized', 'Yes', 'Yes', 'F-1 students are authorized to work through CPT (during the degree) and OPT (after it); employers do not sponsor either.');
      set('unrestricted', 'No', 'No', 'F-1 work authorization is limited in time and kind, so it is not unrestricted.');
      set('sponsor', needs === false ? 'No' : 'Yes', undefined, needs === false ? 'Your Profile says you will not need sponsorship.'
        : 'CPT and OPT end; staying after them needs an employer-sponsored status such as H-1B. International offices advise Yes in almost all cases.');
      set('sponsorNow', 'No', 'No', `This internship is covered by CPT${stem ? ' (and later OPT and the STEM extension)' : ' (and later OPT)'}, so no sponsorship is needed to start. If the form means “ever”, the answer is Yes.`);
      set('citizen', 'No', 'No', 'You are on F-1 status (Profile).');
      set('status', null, 'F-1 student (CPT during the degree, OPT after graduation)', 'From your Profile.');
      set('optcpt', 'Yes', 'Yes', `The internship would be on CPT; after graduation, OPT${stem ? ' plus the 24-month STEM extension' : ''}.`);
    } else {
      for (const k of Object.keys(LABEL)) if (k !== 'explain') set(k, null, null, unknown);
      if (needs !== null) set('sponsor', needs ? 'Yes' : 'No', undefined, 'From your Profile.');
      if (prefs.usCitizen === false) set('citizen', 'No', 'No', 'From your Profile.');
    }
    const line = prefs.authStatement && String(prefs.authStatement).trim() ? String(prefs.authStatement).trim()
      : f1 ? `I am an F-1 student: I can intern on CPT without sponsorship and work after graduating on OPT${stem ? ' (up to three years with the STEM extension)' : ''}; I would need H-1B sponsorship after that.` : '';
    set('explain', null, line || null, prefs.authStatement ? 'Your own wording (Profile › How I answer authorization questions).' : line ? 'Written from your Profile; edit it in Profile › How I answer authorization questions.' : unknown);
    return A;
  }

  /* A form option's text -> 'Yes' / 'No' / null, for choosing a yes/no control. "Yes, I am authorized" counts as Yes. */
  function yesNo(text) {
    const t = String(text || '').toLowerCase().trim();
    if (/^(yes|y|true)\b/.test(t)) return 'Yes';
    if (/^(no|n|false)\b/.test(t)) return 'No';
    return null;
  }
  /* The option to pick for an answer among a control's option texts: its index, or -1. */
  function pick(options, ans, kind) {
    const opts = (options || []).map((o) => String(o || ''));
    if (!ans) return -1;
    if (ans.short) { const i = opts.findIndex((o) => yesNo(o) === ans.short); if (i >= 0) return i; }
    if (kind === 'status' && ans.value) {
      const want = /f-?1/i.test(ans.value) ? /\bf-?1\b|student visa|cpt|opt/i : /citizen/i;
      const i = opts.findIndex((o) => want.test(o)); if (i >= 0) return i;
    }
    return -1;
  }
  /* Kinds whose wording varies enough that the answer is offered, never filled with the rest: "Do you currently need
     sponsorship?" is No for an internship on CPT, but some employers mean "ever". */
  const CONFIRM = ['sponsorNow'];
  return { classify, answers, yesNo, pick, LABEL, CONFIRM };
});
