/* Tracker Clipper · "I just applied" detection. Off until you turn it on in the popup (Record applications when I
   submit them); Chrome then asks once for the application sites listed there, and this script runs only on those.

   It records an application only when BOTH happen in the same tab within 15 minutes:
     1. you press a button that submits an application ("Submit application", "Submit", "Send application"...), and
     2. a confirmation appears ("Thank you for applying", "Your application was sent", "Application submitted"...),
        or the site moves to its known confirmation address (Greenhouse /confirmation, Lever /thanks...).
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
  function readJob() {
    const out = { company: '', role: '', url: location.href, strong: false };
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
    else { out.role = out.role || g('h1'); }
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
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('button, input[type="submit"], [role="button"]'); if (!b) return;
    const label = one(b.innerText || b.value || b.getAttribute('aria-label'));
    if (SUBMIT.test(label) || (/submit/i.test(label) && label.length < 40)) { remember(true); ss.set(FLAG, Date.now()); }
  }, true);
  document.addEventListener('submit', (e) => { const f = e.target; if (f && f.querySelector('input[type="file"], input[type="email"], textarea')) { remember(true); ss.set(FLAG, Date.now()); } }, true);

  /* ---- the confirmation ---- */
  const DONE = /thank(s| you) for (applying|your application|submitting)|application (has been |was )?(submitted|received|sent|complete)|we('ve| have) received your application|your application (was|has been) (sent|submitted|received)|successfully (applied|submitted)|you('ve| have) (successfully )?applied/i;
  const URLDONE = /greenhouse\.io\/.*\/confirmation|lever\.co\/.*\/thanks|ashbyhq\.com\/.*\/application\/?(submitted|success)|icims\.com\/.*(confirmation|thankyou)|myworkday(jobs|site)\.com\/.*(application\/?complete)/i;
  function confirmationText() {
    const roots = [...document.querySelectorAll('[role="dialog"], [role="alert"], [role="status"], [aria-live], main, h1, h2, h3')];
    for (const r of roots) { const t = one(r.innerText).slice(0, 600); if (DONE.test(t)) return true; }
    return false;
  }
  let sentNow = false;
  function check() {
    if (sentNow) return;
    const flag = ss.get(FLAG), recent = flag && Date.now() - flag < WINDOW;
    if (!(recent && (confirmationText() || URLDONE.test(location.href)))) return;
    const job = ss.get(KEY) || readJob(); delete job.strong; delete job.at;
    const id = job.url || location.href, sent = ss.get(SENT) || [];
    if (sent.includes(id)) return;
    sentNow = true; ss.set(SENT, sent.concat(id).slice(-20)); ss.set(FLAG, 0);
    try { chrome.runtime.sendMessage({ type: 'iat-submitted', job: { company: job.company, role: job.role, url: job.url, source: SOURCE } }); } catch (_) { /* extension reloaded */ }
  }

  remember(true); check();
  let t = 0;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { if (!ss.get(FLAG)) remember(); check(); }, 400); })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();
