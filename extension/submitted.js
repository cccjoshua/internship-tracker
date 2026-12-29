/* Tracker Clipper · "I just applied" detection. Off until you turn it on in the popup (Record applications when I
   submit them); Chrome then asks once for the application sites listed there, and this script runs only on those.

   It records an application only when BOTH happen in the same tab within 15 minutes:
     1. you press a button that submits an application ("Submit application", "Submit", "Send application"...), and
     2. a confirmation appears that was not on the page when you pressed ("Thank you for applying", "Application
        submitted"...), or the site moves to its known confirmation address (Greenhouse /confirmation, Lever /thanks...).
   A job description that merely says "Thank you for your interest" is never enough on its own.

   While you read a posting it remembers which job it is (company, role, link) in this tab's sessionStorage, because
   the confirmation page usually no longer shows them. Nothing is sent anywhere except your own tracker, through the
   extension's background worker. Self-contained: no imports. */
(() => {
  if (window.__iatSubmitted) return; window.__iatSubmitted = true;
  const KEY = 'iat-job', FLAG = 'iat-submitting', SENT = 'iat-sent', WINDOW = 15 * 60 * 1000;
  const one = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const ss = { get: (k) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (_) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* full or blocked */ } } };
  const host = location.hostname.replace(/^www\./, '');
  const SOURCE = /greenhouse\.io$/.test(host) ? 'Greenhouse' : /lever\.co$/.test(host) ? 'Lever' : /ashbyhq\.com$/.test(host) ? 'Ashby' : /myworkday(jobs|site)\.com$/.test(host) ? 'Workday'
    : /icims\.com$/.test(host) ? 'iCIMS' : /smartrecruiters\.com$/.test(host) ? 'SmartRecruiters' : /jobvite\.com$/.test(host) ? 'Jobvite' : /workable\.com$/.test(host) ? 'Workable'
    : /joinhandshake\.com$/.test(host) ? 'Handshake' : /linkedin\.com$/.test(host) ? 'LinkedIn' : host;

  /* ---- which job is this? ---- */
  /* The posting's own address, without the step of the form you are on. */
  const posting = () => (/myworkday(jobs|site)\.com$/.test(host) ? location.origin + location.pathname.replace(/\/apply(\/.*)?$/i, '') : location.href);
  function readJob() {
    const out = { company: '', role: '', url: posting(), strong: false };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o['@graph']) walk(o['@graph']);
          if (/JobPosting/.test(o['@type'])) { if (o.title) out.strong = true; out.role = out.role || one(o.title); const h = o.hiringOrganization; out.company = out.company || one(h && (h.name || h)); if (o.url) out.url = o.url; } };
        walk(JSON.parse(s.textContent));
      } catch (_) { /* bad JSON */ }
    }
    /* t(): a site's own job-title element (trusted); g(): a generic heading, used only when nothing better is known. */
    const t = (sel) => { const e = document.querySelector(sel); const v = e ? one(e.innerText || e.textContent) : ''; if (v) out.strong = true; return v; };
    const g = (sel) => { const e = document.querySelector(sel); return e ? one(e.innerText || e.textContent) : ''; };
    const seg = (i) => (location.pathname.split('/').filter(Boolean)[i] || '').replace(/[-_]+/g, ' ');
    if (/greenhouse\.io$/.test(host)) { out.role = out.role || t('h1.app-title, .job__title h1, .job-title') || g('h1'); out.company = out.company || t('.company-name').replace(/^at\s+/i, '') || seg(0); }
    else if (/lever\.co$/.test(host)) { out.role = out.role || t('.posting-headline h2') || g('h2'); out.company = out.company || seg(0); }
    else if (/ashbyhq\.com$/.test(host)) { out.role = out.role || t('[class*="_jobPostingTitle"], [class*="job-posting-title"]') || g('h1'); out.company = out.company || seg(0); }
    else if (/myworkday(jobs|site)\.com$/.test(host)) { out.role = out.role || t('[data-automation-id="jobPostingHeader"]'); out.company = out.company || host.split('.')[0]; }
    else if (/linkedin\.com$/.test(host)) {
      out.role = out.role || t('.job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, .top-card-layout__title') || g('h1');
      out.company = out.company || t('.job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name');
      const id = location.pathname.match(/\/jobs\/view\/(\d{6,})/) || [null, new URLSearchParams(location.search).get('currentJobId')];
      if (id[1]) out.url = `https://www.linkedin.com/jobs/view/${id[1]}/`;
    } else if (/joinhandshake\.com$/.test(host)) { out.role = out.role || g('h1'); out.company = out.company || t('[data-hook="employer-name"], a[href*="/employers/"]'); }
    else if (/(^|\.)(successfactors\.(com|eu)|sapsf\.com)$/.test(host)) {
      const m = one(document.title).match(/^Career Opportunities:\s*(?:Successfully Applied to\s+)?(.+?)\s*(?:\(\d+\))?$/i);
      if (m) { out.role = m[1]; out.strong = true; } return Object.assign(out, { company: '' }); // these pages never name the employer
    } else { out.role = out.role || g('h1'); }
    if (!out.company) out.company = one((document.querySelector('meta[property="og:site_name"]') || {}).content || '').replace(/\b(careers?|jobs?)\b.*$/i, '').trim();
    out.company = out.company.replace(/\s*[|·•].*$/, '').replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 120);
    out.role = out.role.split('\n')[0].slice(0, 200);
    return out;
  }
  /* A trusted reading (job data or the site's own title element) replaces what is remembered; a generic heading only
     fills in when nothing is remembered yet or it is over 30 minutes old, so a form step such as Workday's
     "My Information" never replaces the job title. */
  let lastHref = '', lastAt = 0;
  function remember(force) {
    if (/confirmation|thanks|thank-you|submitted|success/i.test(location.pathname)) return; // keep the posting, not the thank-you page
    if (!force && location.href === lastHref && Date.now() - lastAt < 5000) return;
    lastHref = location.href; lastAt = Date.now();
    const j = readJob(), had = ss.get(KEY);
    if (!j.role || j.role.length < 4 || /^(my information|my experience|application questions|voluntary disclosures|self identify|review|apply|application)$/i.test(j.role)) return;
    if (j.strong || !had || Date.now() - (had.at || 0) > 30 * 60 * 1000) ss.set(KEY, Object.assign(j, { at: Date.now() }));
  }

  /* ---- the submit press ---- */
  const SUBMIT = /^(submit( (my |your )?application)?|send( (my )?application)?|apply( now)?|complete application|finish|submit and continue)$/i;
  const BUTTON = 'button, input[type="submit"], input[type="button"], [role="button"], a';
  /* had: the words of a confirmation were already on this page (a description that quotes them), so they prove nothing here. */
  function pressed() { remember(true); ss.set(FLAG, { at: Date.now(), had: confirmationText() ? location.href : '' }); watch(); }
  document.addEventListener('click', (e) => {
    /* composedPath sees through the web components some sites build their buttons from (SmartRecruiters). */
    const b = (e.composedPath ? e.composedPath() : [e.target]).find((x) => x && x.matches && x.matches(BUTTON)); if (!b) return;
    const label = one(b.innerText || b.value || b.getAttribute('aria-label'));
    if (b.tagName === 'A' ? /^(submit|send)\b/i.test(label) && label.length < 40 : SUBMIT.test(label) || (/submit/i.test(label) && label.length < 40)) pressed();
  }, true);
  document.addEventListener('submit', (e) => { const f = e.target; if (f && f.querySelector('input[type="file"], input[type="email"], textarea')) pressed(); }, true);

  /* ---- the confirmation ---- */
  const DONE = /thank(s| you) for (applying|your (job |online )?application|submitting your)|application (has been |was |is now )?(successfully )?(submitted|received|sent)\b|application complete\b|(we('ve| have)|have) (successfully )?received your (job |online )?application|successfully (applied|submitted (your|the) application)|you('ve| have) (successfully )?(applied\b|submitted your application)/i;
  const URLDONE = /greenhouse\.io\/.*\/confirmation|lever\.co\/.*\/thanks|ashbyhq\.com\/.*\/application\/?(submitted|success)|icims\.com\/.*(confirmation|thankyou)|myworkday(jobs|site)\.com\/.*(application\/?complete)/i;
  /* Every open shadow root too: a page built from web components keeps its text there, out of reach of innerText. */
  function docs() {
    const out = [document]; let n = 0;
    for (let i = 0; i < out.length && n < 6000; i++) for (const e of out[i].querySelectorAll('*')) { if (++n > 6000) break; if (e.shadowRoot && e.id !== 'iat-toast') out.push(e.shadowRoot); }
    return out;
  }
  function confirmationText() {
    if (DONE.test(document.title)) return true;
    for (const d of docs()) for (const r of d.querySelectorAll('[role="dialog"], [role="alert"], [role="status"], [aria-live], main, h1, h2, h3, h4')) if (DONE.test(one(r.innerText).slice(0, 600))) return true;
    /* Older systems have no headings or landmarks at all: then the start of the page itself. */
    return !document.querySelector('main, h1, h2, h3') && DONE.test(one(document.body && document.body.innerText).slice(0, 2500));
  }
  let sentNow = false;
  function check() {
    if (sentNow || document.visibilityState === 'prerender') return;
    const flag = ss.get(FLAG), recent = flag && Date.now() - flag.at < WINDOW;
    if (!(recent && (URLDONE.test(location.href) || (flag.had !== location.href && confirmationText())))) return;
    const job = ss.get(KEY) || readJob(); delete job.strong; delete job.at;
    const id = job.url || location.href, sent = ss.get(SENT) || [];
    if (sent.includes(id)) return;
    sentNow = true; ss.set(SENT, sent.concat(id).slice(-20)); ss.set(FLAG, 0);
    try { chrome.runtime.sendMessage({ type: 'iat-submitted', job: { company: job.company, role: job.role, url: job.url, source: SOURCE } }); } catch (_) { /* extension reloaded */ }
  }

  /* Shadow roots change without telling the page's observer, so for two minutes after a press this also looks by itself. */
  let timer = 0;
  function watch() { clearInterval(timer); const until = Date.now() + 2 * 60 * 1000; timer = setInterval(() => { check(); if (sentNow || Date.now() > until) clearInterval(timer); }, 1500); }

  remember(true); check(); if (ss.get(FLAG)) watch();
  let t = 0;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { if (!ss.get(FLAG)) remember(); check(); }, 400); })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();
