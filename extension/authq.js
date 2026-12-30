/* Work-authorization questions on application forms: what a question asks, and your truthful answer.
   The Chrome extension shows these answers beside a form's questions and the tracker page lists them (Apply › Form
   answers), so both always say the same thing. web/authq.js and extension/authq.js are the same file; tests/authq.test.js checks that.

   Answers follow the guidance international student offices give F-1 students (Carnegie Mellon OIE, University of
   Colorado ISSS, NACE, Interstride):
   - "Are you legally authorized to work in the U.S.?" Yes: CPT (during the degree) and OPT (after it) are work
     authorization that comes with F-1 status.
   - "Will you now or in the future require sponsorship?" Yes in almost all cases: CPT and OPT end, and staying needs
     an employer-sponsored status such as H-1B.
   - "Are you authorized to work without restriction / for any employer / without sponsorship?" No: F-1 work
     authorization is limited in time and kind.
   Your own Profile answers win where you gave them (for example, "Will you need sponsorship?" = No), and a question your
   Profile does not answer stays empty. Nothing is guessed from your name, school or nationality. */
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
    ['unrestricted', new RegExp('(authori[sz]ed|eligible|permitted|able|can you|may you) (to )?(lawfully |legally )?work[^?]{0,60}(without (any )?(restriction|limitation|sponsorship|the need|(visa|employer|company) sponsorship)|for any employer|on an unrestricted basis|unrestricted)|unrestricted (work authori[sz]ation|(right|authori[sz]ation) to work)|' +
      'without (the need for )?(visa |employer |any )?sponsorship[^?]{0,40}(authori[sz]ed|eligible|able) to work')],
    ['sponsorNow', new RegExp('(require|need)s?[^?]{0,40}sponsorship[^?]{0,60}(to (begin|start|commence)|for (this|the) (internship|position|role|job))(?![^?]*(future|continue|later|at any (point|time)|ever))|' +
      'do you (currently )?(require|need) (visa |employer )?sponsorship(?![^?]*(future|continue|later|at any (point|time)|ever))\\s*\\??\\s*$')],
    ['sponsor', new RegExp('(require|need|requir\\w+)[^?]{0,60}(sponsorship|sponsor|petition|h-?1b|visa status)|sponsorship[^?]{0,40}(now or in the future|in the future|to continue)|' +
      '(will|would|do) you (now or in the future )?(require|need) (an? )?(employment )?visa')],
    ['citizen', new RegExp('(are you|is the candidate)[^?]{0,20}(an? )?' + US + ' citizen|citizen(ship)? (of|in) ' + US + '|(lawful )?permanent resident(?! (address|of (?!' + US + ')))|green card holder|' + US + ' person\\b|protected individual\\b')],
    ['status', new RegExp('(current|your|what is your|what type of|which)[^?]{0,20}(visa|immigration|work authori[sz]ation|citizenship) (status|type|category)|^(visa|immigration) status|type of (visa|work authori[sz]ation)')],
    ['optcpt', /\b(cpt|opt(?![\s-]*(in|out|to|for)\b)|practical training)\b|f-?1 (student|visa)/],
    ['authorized', new RegExp('(legally |currently |lawfully )?(authori[sz]ed|eligible|permitted|able|entitled) to (legally |lawfully )?work (in|within|for an employer in) ' + US + '|work authori[sz]ation (in|for) ' + US + '|right to work in ' + US + '|' +
      'do you have (valid |current )?(u\\.?s\\.? )?work authori[sz]ation')],
  ];
  /* Questions that ask two things at once, or are worded as a denial. A Yes or No that fits one half is wrong for the other,
     so these are shown with a warning and never answered: "Are you a citizen, a permanent resident, or otherwise authorized
     to work?" is Yes for an F-1 student, while the citizen half alone is No. */
  const DENIAL = /\b(do|does|will|would|am|are|is) not\b|\b(don|doesn|won|wouldn|isn|aren)'t\b|\bnever\b|\bno (sponsorship|visa)\b|\bnot (require|need|be)\b/;
  const ANY_WORK = /authori[sz]ed to work|work authori[sz]ation|eligible to work|right to work|legally work/;
  function twofold(t, kind) {
    if (DENIAL.test(t)) return true;
    const work = ANY_WORK.test(t), sponsor = /sponsor/.test(t), citizen = /citizen|permanent resident|green card/.test(t);
    if (kind === 'citizen') return work;
    if (kind === 'authorized' || kind === 'sponsor' || kind === 'sponsorNow') return (work && sponsor && /\b(and|or|but)\b[^?]{0,40}(sponsor|authori[sz]|will you|do you|are you)/.test(t)) || (citizen && kind === 'authorized');
    return false;
  }
  /* A question in the form's own words -> one of the kinds above, 'unclear' when it asks two things or denies something,
     or null when it is not about work authorization. */
  function classify(text) {
    const t = String(text || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
    if (t.length < 8 || t.length > 600 || /visit (our|the|us)|sponsorship (of|for) (an? |your )?(professional|tuition|education|event|training|certification|conference|club|team)/.test(t)) return null;
    for (const [k, re] of KINDS) if (re.test(t)) return k !== 'explain' && k !== 'status' && twofold(t, k) ? 'unclear' : k;
    return null;
  }

  const LABEL = { authorized: 'Authorized to work in the U.S.?', sponsor: 'Need sponsorship now or in the future?', sponsorNow: 'Need sponsorship for this internship?',
    unrestricted: 'Authorized without restriction or sponsorship?', citizen: 'U.S. citizen or permanent resident?', status: 'Visa status', optcpt: 'Working on CPT or OPT?', explain: 'Explain your work authorization' };

  /* prefs: Profile › Work authorization (usCitizen, needsSponsorship, needsCptOpt / cptOpt, stemOpt, authStatement);
     wa: the F-1 timeline (status, programEnd, stem). Returns { kind: { value, short, why } } with value null where your
     Profile does not say enough. short is "Yes" or "No"; value can be a sentence. */
  function answers(prefs, wa) {
    prefs = prefs || {}; wa = wa || {};
    const citizen = prefs.usCitizen === true;
    const optAns = typeof prefs.needsCptOpt === 'boolean' ? prefs.needsCptOpt : prefs.cptOpt;
    const f1 = !citizen && (wa.status || 'F-1') === 'F-1' && (optAns === true || !!wa.programEnd);
    const stem = !!(wa.stem || prefs.stemOpt === true);
    const needs = prefs.needsSponsorship === true ? true : prefs.needsSponsorship === false ? false : null;
    const A = {}, set = (k, short, why, note, value) => { A[k] = { kind: k, label: LABEL[k], short, value: value === undefined ? short : value, why, note: note || '' }; };
    const unknown = 'Your Profile does not say yet. Answer it in Profile › Work authorization.';
    for (const k of Object.keys(LABEL)) set(k, null, unknown);
    if (needs !== null) set('sponsor', needs ? 'Yes' : 'No', 'From your Profile.');
    if (prefs.usCitizen === false) set('citizen', 'No', 'From your Profile.');
    if (citizen) {
      const us = 'Your Profile says you are a U.S. citizen or permanent resident.';
      for (const k of ['authorized', 'unrestricted', 'citizen']) set(k, 'Yes', us);
      for (const k of ['sponsor', 'sponsorNow', 'optcpt']) set(k, 'No', us);
    } else if (f1) {
      set('unrestricted', 'No', 'F-1 work authorization is limited in time and kind.', 'F-1 has limits');
      set('citizen', 'No', 'You are on F-1 status.');
      set('status', null, 'From your Profile.', '', 'F-1');
      if (needs) set('sponsor', 'Yes', 'CPT and OPT end. Staying after them needs a sponsored status such as H-1B.', 'H-1B after OPT');
      if (optAns === true) {
        set('authorized', 'Yes', 'CPT during the degree and OPT after it are work authorization. An employer sponsors neither.', 'F-1: CPT now, OPT after graduation');
        set('sponsorNow', 'No', 'CPT covers this internship. If the form means “ever”, the answer is Yes.', 'CPT covers it');
        set('optcpt', 'Yes', `The internship would be on CPT, and work after graduation on OPT${stem ? ' with the STEM extension' : ''}.`);
      }
    }
    const line = prefs.authStatement && String(prefs.authStatement).trim() ? String(prefs.authStatement).trim()
      : f1 && optAns === true ? `I am an F-1 student: I can intern on CPT without sponsorship and work after graduating on OPT${stem ? ' (up to three years with the STEM extension)' : ''}${needs ? '; I would need H-1B sponsorship after that' : ''}.` : '';
if (line) set('explain', null, prefs.authStatement ? 'Your own wording, from your Profile.' : 'Written from your Profile. Change the wording there.', '', line);
    A.unclear = { kind: 'unclear', label: '', short: null, value: null, why: 'It asks two things, or says “not”. Read it and answer it yourself.', note: '' };
    return A;
  }

  /* A form option's text -> 'Yes', 'No' or null. "Yes, I am authorized" counts as Yes. */
  function yesNo(text) {
    const t = String(text || '').toLowerCase().trim();
    if (/^(yes|y|true)\b/.test(t)) return 'Yes';
    if (/^(no|n|false)\b/.test(t)) return 'No';
    return null;
  }
  /* Does what the form says now fit the answer? 'same', 'differs', or '' when that cannot be told: nothing chosen yet, or an
     option that says more than Yes or No ("Yes, I am a U.S. citizen" is not the Yes of an F-1 student). */
  const CLAIM = /citizen|resident|green card|h-?1b|\bopt\b|\bstem\b|\bead\b|without|unrestricted|not (require|need)|no sponsor/i;
  function compare(now, ans) {
    if (!now || !ans) return '';
    if (ans.kind === 'sponsorNow' && yesNo(now) === 'Yes') return ''; // right where the form means “ever”
    if (ans.short) { const y = yesNo(now); return !y ? '' : y !== ans.short ? 'differs' : ans.kind !== 'citizen' && CLAIM.test(now) ? '' : 'same'; }
    if (ans.kind === 'status' && ans.value === 'F-1') return /\bf-?1\b|student/i.test(now) ? 'same' : /h-?1b|citizen|resident|green card|\bj-?1\b|\bh-?4\b|\bl-?[12]\b/i.test(now) ? 'differs' : '';
    return '';
  }
  return { classify, answers, yesNo, compare, LABEL };
});
