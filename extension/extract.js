/* Reads a job posting from the current page. Runs inside the page (chrome.scripting.executeScript), so it must be
   self-contained: no imports and nothing from outside this function.
   Order of trust: 1) schema.org JobPosting data that most job sites publish (LinkedIn, Greenhouse, Lever, Ashby,
   SmartRecruiters, Workday, Indeed, StepStone, Welcome to the Jungle, many Japanese boards); 2) rules for sites that
   render the job in the page (LinkedIn's logged-in view, Handshake, Workday, Indeed, Glassdoor); 3) general
   heuristics (title patterns, headings, the largest text block, including open shadow roots). Text you select on the page
   wins for the description. Also returns signals for the popup (work authorization, term, degree, job ID) and the
   address of a job board embedded in an iframe (Greenhouse, Lever, Workday, iCIMS...), which the popup can read too. */
export function extractJob() {
  const T = (el) => (el ? (el.innerText || el.textContent || '').replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '');
  const one = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const q = (sel, root = document) => { for (const s of sel.split('||')) { try { const e = root.querySelector(s.trim()); if (e && one(T(e))) return e; } catch (_) { /* bad selector */ } } return null; };
  const meta = (n) => { const e = document.querySelector(`meta[property="${n}"],meta[name="${n}"]`); return e ? one(e.content) : ''; };
  const host = location.hostname.replace(/^www\./, '');
  const out = { company: '', role: '', location: '', url: location.href, posted: '', deadline: '', pay: '', workMode: '', description: '', source: '', from: {},
    jobId: '', employmentType: '', embeds: [], signals: {} };
  const set = (k, v, how) => { v = typeof v === 'string' ? (k === 'description' ? v.trim() : one(v)) : v; if (v && !out[k]) { out[k] = v; out.from[k] = how; } };
  /* innerText drops text hidden by "Show more" clamps; for a description, keep the longer of the visible and full text. */
  const fullText = (el) => { if (!el) return ''; const vis = T(el), all = htmlText(el.innerHTML); return all.length > vis.length * 1.15 ? all : vis; };
  const htmlText = (h) => { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, '').replace(/<(br|\/p|\/li|\/h\d|\/div)>/gi, '\n$&'); return T(d) || one(d.textContent); };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const toDate = (s) => {
    s = one(s); if (!s) return '';
    let m = s.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    const d = new Date(s.replace(/(\d)(st|nd|rd|th)\b/, '$1')); return isNaN(d) || d.getFullYear() < 2000 ? '' : iso(d);
  };
  const agoDate = (s) => {
    s = (s || '').toLowerCase(); const now = new Date();
    if (/just now|today|moments? ago|本日|今日/.test(s)) return iso(now);
    if (/yesterday|昨日/.test(s)) { now.setDate(now.getDate() - 1); return iso(now); }
    const m = s.match(/(\d+)\+?\s*(minute|hour|day|week|month|分|時間|日|週間|か月|ヶ月)/); if (!m) return '';
    const n = +m[1], u = m[2], days = /minute|hour|分|時間/.test(u) ? 0 : /day|日/.test(u) ? n : /week|週/.test(u) ? n * 7 : n * 30;
    now.setDate(now.getDate() - days); return iso(now);
  };

  /* 1) schema.org JobPosting */
  const nodes = [];
  const walk = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(walk); nodes.push(x); if (x['@graph']) walk(x['@graph']); };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { walk(JSON.parse(s.textContent)); } catch (_) { /* invalid JSON on the page */ } });
  const jp = nodes.find((n) => [].concat(n['@type'] || []).some((t) => /JobPosting/i.test(t)));
  if (jp) try { // one odd field must not stop the rest
    set('role', htmlText(jp.title), 'page data');
    const org = [].concat(jp.hiringOrganization || [])[0]; set('company', typeof org === 'string' ? org : org && org.name, 'page data');
    const locs = [].concat(jp.jobLocation || []).map((l) => { const a = (l && l.address) || l || {}; if (typeof a === 'string') return a; const c = a.addressCountry && typeof a.addressCountry === 'object' ? a.addressCountry.name : a.addressCountry;
      return [a.addressLocality, a.addressRegion, a.addressRegion && /^(US|USA|United States)$/i.test(c || '') ? '' : c].filter(Boolean).join(', '); }).filter(Boolean);
    if (/TELECOMMUTE/i.test(jp.jobLocationType || '')) { locs.push('Remote'); set('workMode', 'Remote', 'page data'); }
    set('location', [...new Set(locs)].slice(0, 4).join('; '), 'page data');
    set('posted', toDate(jp.datePosted), 'page data');
    set('description', htmlText(jp.description), 'page data');
    const sal = jp.baseSalary && (jp.baseSalary.value || jp.baseSalary);
    if (sal && (sal.minValue || sal.value)) { const cur = jp.baseSalary.currency || sal.currency || ''; const u = (sal.unitText || '').toLowerCase(); set('pay', `${cur} ${sal.minValue || sal.value}${sal.maxValue ? '–' + sal.maxValue : ''}${u ? ' per ' + u : ''}`.trim(), 'page data'); }
    if (jp.validThrough) { const d = toDate(jp.validThrough), days = d ? (new Date(d) - new Date()) / 864e5 : -1; if (days >= 0 && days <= 120) { out.deadline = d; out.from.deadline = 'listing expiry'; } }
    if (jp.url && /^https?:/.test(jp.url)) out.canonical = jp.url;
    const idv = [].concat(jp.identifier || [])[0]; if (idv) out.jobId = one(typeof idv === 'object' ? String(idv.value || idv.name || '') : String(idv)).slice(0, 40);
    out.employmentType = [].concat(jp.employmentType || []).join(', ');
  } catch (_) { /* read from the page instead */ }

  /* 1b) schema.org microdata (itemtype=".../JobPosting"), used by some older career sites */
  const md = document.querySelector('[itemtype*="schema.org/JobPosting" i]');
  if (md) {
    const ip = (n) => { const e = md.querySelector(`[itemprop="${n}"]`); return e ? (e.getAttribute('content') || e.getAttribute('datetime') || T(e)) : ''; };
    set('role', ip('title'), 'page data');
    const org = md.querySelector('[itemprop="hiringOrganization"]'); if (org) set('company', (org.querySelector('[itemprop="name"]') && T(org.querySelector('[itemprop="name"]'))) || org.getAttribute('content') || T(org), 'page data');
    const jl = md.querySelector('[itemprop="jobLocation"]'); if (jl) set('location', ['addressLocality', 'addressRegion', 'addressCountry'].map((n) => { const e = jl.querySelector(`[itemprop="${n}"]`); return e ? one(e.getAttribute('content') || T(e)) : ''; }).filter((v) => v && !/^(US|USA|United States)$/i.test(v)).join(', ') || T(jl).split('\n').map(one).filter(Boolean).slice(0, 3).join(', '), 'page data');
    set('posted', toDate(ip('datePosted')), 'page data');
    const de = md.querySelector('[itemprop="description"]'); if (de) set('description', fullText(de), 'page data');
    if (!out.employmentType) out.employmentType = ip('employmentType');
  }

  /* 2) sites that render the job in the page */
  const SITES = [
    [/linkedin\.com$/, 'LinkedIn', {
      role: '.job-details-jobs-unified-top-card__job-title h1 || .job-details-jobs-unified-top-card__job-title || .jobs-unified-top-card__job-title || .top-card-layout__title || h1.t-24 || main h1',
      company: '.job-details-jobs-unified-top-card__company-name a || .job-details-jobs-unified-top-card__company-name || .jobs-unified-top-card__company-name || .topcard__org-name-link || .top-card-layout__second-subline a',
      location: '.job-details-jobs-unified-top-card__primary-description-container .tvm__text || .job-details-jobs-unified-top-card__bullet || .jobs-unified-top-card__bullet || .topcard__flavor--bullet',
      posted: '.job-details-jobs-unified-top-card__primary-description-container || .jobs-unified-top-card__posted-date || .posted-time-ago__text',
      description: '#job-details || .jobs-description__content || .jobs-box__html-content || .show-more-less-html__markup || .description__text' }],
    [/joinhandshake\.com$/, 'Handshake', {
      role: '[data-hook="job-title"] || h1', company: '[data-hook="employer-name"] || a[href*="/employers/"] || a[href*="/e/"]',
      location: '[data-hook="job-location"] || [class*="location"]', description: '[data-hook="job-description"] || [class*="description"] || [class*="Description"]' }],
    [/myworkdayjobs\.com$|myworkdaysite\.com$/, 'Workday', {
      role: '[data-automation-id="jobPostingHeader"]', location: '[data-automation-id="locations"] dd || [data-automation-id="locations"]',
      posted: '[data-automation-id="postedOn"] dd || [data-automation-id="postedOn"]', description: '[data-automation-id="jobPostingDescription"]' }],
    [/greenhouse\.io$/, 'Greenhouse', { role: '.app-title || .job__title h1 || h1.section-header || h1', company: '.company-name', location: '.location || .job__location', description: '#content || .job__description || #app_body' }],
    [/lever\.co$/, 'Lever', { role: '.posting-headline h2', location: '.posting-categories .location || .location', description: '[data-qa="job-description"] || .section-wrapper.page-full-width || .posting-page' }],
    [/ashbyhq\.com$/, 'Ashby', { role: 'h1', description: '[class*="_descriptionText"] || [class*="description"]' }],
    [/indeed\.[a-z.]+$/, 'Indeed', { role: '[data-testid="jobsearch-JobInfoHeader-title"] || h1.jobsearch-JobInfoHeader-title || h1', company: '[data-testid="inlineHeader-companyName"] || [data-company-name="true"]',
      location: '[data-testid="inlineHeader-companyLocation"] || [data-testid="job-location"]', description: '#jobDescriptionText' }],
    [/glassdoor\.[a-z.]+$/, 'Glassdoor', { role: '[data-test="job-title"] || h1', company: '[data-test="employer-name"]', location: '[data-test="location"]', description: '[class*="JobDetails_jobDescription"] || [class*="jobDescription"]' }],
    [/wellfound\.com$/, 'Wellfound', { role: 'h1', description: '[class*="description"]' }],
    [/jobs\.sap\.com$|successfactors\.(com|eu)$|\.jobs2web\.com$/, 'SuccessFactors', { role: '[data-careersite-propertyid="title"] || h1', company: '[data-careersite-propertyid="customfield5"]',
      location: '[data-careersite-propertyid="city"] || [data-careersite-propertyid="location"] || .jobGeoLocation', posted: '[data-careersite-propertyid="date"]', description: '[data-careersite-propertyid="description"] || .jobdescription' }],
    [/jobvite\.com$/, 'Jobvite', { role: '.jv-header || h2.jv-header || h1', location: '.jv-job-detail-meta', description: '.jv-job-detail-description' }],
    [/icims\.com$/, 'iCIMS', { role: '.iCIMS_Header || h1', location: '.iCIMS_JobHeaderData || [class*="header-location"]', description: '.iCIMS_JobContent || .iCIMS_InfoMsg_Job' }],
    [/workable\.com$/, 'Workable', { role: 'h1', description: '[data-ui="job-description"] || section' }],
    [/simplify\.jobs$/, 'Simplify', { role: 'h1', description: 'main' }],
    [/builtin\.com$|builtin[a-z]+\.com$/, 'Built In', { role: 'h1', description: '.job-description || [class*="job-description"]' }],
    [/smartrecruiters\.com$/, 'SmartRecruiters', { role: 'h1.job-title || h1', location: '.job-detail-location || [itemprop="jobLocation"]', description: '.job-sections || [itemprop="description"]' }],
  ];
  const site = SITES.find(([re]) => re.test(host));
  out.source = site ? site[1] : (meta('og:site_name') || host.replace(/^(jobs|careers|boards|apply|job-boards)\./, ''));
  if (site) {
    const r = site[2];
    if (r.role) set('role', T(q(r.role)), 'page');
    if (r.company) set('company', T(q(r.company)).replace(/^at\s+/i, ''), 'page');
    if (r.location) set('location', T(q(r.location)).split('\n')[0].split(' · ')[0], 'page');
    if (r.posted && !out.posted) { const t = T(q(r.posted)); set('posted', agoDate(t) || toDate((t.match(/posted\s+(?:on\s+)?(.+)/i) || [])[1]), 'page'); }
    if (r.description) set('description', fullText(q(r.description)), 'page');
  }
  if (/linkedin\.com$/.test(host)) { const id = new URLSearchParams(location.search).get('currentJobId') || (location.pathname.match(/\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/) || [])[1]; if (id) out.url = `https://www.linkedin.com/jobs/view/${id}/`; }
  /* Two job systems name the employer only in the tab's title: "Job Application for X at Acme" (Greenhouse) and
     "X Job Details | Acme" (SuccessFactors, on hundreds of company career sites). */
  let portal = null;
  { const dt = one(document.title), g = dt.match(/^Job Application for (.+) at (.+)$/i), s = dt.match(/^(.+?)\s+Job Details\s+\|\s+(.+)$/i), m = g || s;
    /* SuccessFactors' own form and thank-you page: "Career Opportunities: Successfully Applied to Data Intern - Summer 2027 (8046)". No employer there. */
    portal = /(^|\.)(successfactors\.(com|eu)|sapsf\.com)$/.test(host) && dt.match(/^Career Opportunities:\s*(?:Successfully Applied to\s+)?(.+?)\s*(?:\((\d+)\))?$/i);
    if (portal) { out.role = ''; set('role', portal[1], 'title'); if (portal[2]) set('jobId', portal[2], 'title'); out.source = 'SuccessFactors'; }
    if (m) { set('role', m[1], 'page'); set('company', m[2].replace(/^[a-z]/, (c) => c.toUpperCase()), 'page'); if (s) out.source = 'SuccessFactors'; } }
  if (/lever\.co$/.test(host) && !out.company) set('company', (location.pathname.split('/')[1] || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), 'address');
  if (/myworkdayjobs\.com$/.test(host) && !out.company) set('company', meta('og:site_name') || host.split('.')[0].replace(/\b\w/g, (c) => c.toUpperCase()), 'address');

  /* 3) general heuristics */
  /* "Role - 20153 - Acme", "Role - Summer 2027 | Acme | Careers": parts that name neither the role nor the employer go first. */
  const tidy = (t) => { const p = one(t).split(/\s+[|\-–—]\s+/); return p.length < 2 ? one(t) : p.filter((x, i) => !i || !(/^[\d\W]+$|^(jobs?|careers?|job details?|job search|apply|home)$|^(summer|fall|autumn|winter|spring)\b.*\b20\d\d$|^(remote|hybrid|on-?site)$|^(linkedin|indeed(\.com)?|glassdoor|smartrecruiters|greenhouse|lever|ashby|workday|workable|jobvite|icims|simplify|handshake|built in|wellfound|bamboohr|paylocity|breezy hr)$/i.test(x))).join(' | '); };
  const titled = (t) => { t = tidy(t); return t.match(/^(.+?)\s+(?:at|@)\s+(.+?)(?:\s+[|\-–—]\s+.*)?$/i) || t.match(/^(.+?)\s+\|\s+(.+?)(?:\s+\|\s+.*)?$/) || t.match(/^(.+?)\s+[|\-–—]\s+(.+?)(?:\s+[|\-–—]\s+.*)?$/); };
  const pat = portal ? null : titled(meta('og:title')) || titled(document.title);
  if (pat) {
    const [a, b] = [one(pat[1]), one(pat[2])], jobish = (s) => /intern|engineer|developer|analyst|scientist|research|co-?op|student|graduate|software|data|インターン|エンジニア|採用/i.test(s);
    if (jobish(a) && !jobish(b)) { set('role', a, 'title'); set('company', b.replace(/\b(careers?|jobs?)\b.*$/i, ''), 'title'); }
    else if (jobish(b) && !jobish(a)) { set('role', b, 'title'); set('company', a, 'title'); }
  }
  /* Label / value pairs that job pages show ("Location  Herndon, VA", "Employer: Acme"). */
  const LABELS = { company: /^(company|employer|organi[sz]ation|hiring company|company name)$/i, location: /^(location|locations|job location|city|office|work location)$/i,
    posted: /^(posted|date posted|posted on|posting date|published)$/i, deadline: /^(deadline|application deadline|apply by|closing date|expires|expiration date)$/i,
    pay: /^(salary|pay|compensation|wage|hourly rate|pay rate|salary range)$/i, jobId: /^(job id|job number|req(uisition)? (id|number)|requisition|reference( number)?)$/i,
    employmentType: /^(position|job type|employment type|type)$/i, visa: /^(visa|visa sponsorship|sponsorship|(u\.?s\.? )?work authori[sz]ation)$/i };
  const isNoise = (e) => !!e.closest('nav,header,footer,aside,[role="dialog"],[role="navigation"],[role="banner"],[aria-modal="true"],[class*="notification" i],[class*="cookie" i],[class*="modal" i]');
  let visa = '';
  document.querySelectorAll('dt,th,label,strong,b,span,div,p,li').forEach((e) => {
    if (e.children.length > 1 || isNoise(e)) return;
    const lab = one(T(e)).replace(/[:：]\s*$/, ''); if (!lab || lab.length > 30) return;
    const k = Object.keys(LABELS).find((x) => LABELS[x].test(lab)); if (!k || out[k] || (k === 'visa' && visa)) return;
    let v = e.tagName === 'DT' ? T(e.nextElementSibling) : e.tagName === 'TH' ? T(e.nextElementSibling) : T(e.nextElementSibling);
    if (!v && e.parentElement) v = one(T(e.parentElement).replace(T(e), '')).replace(/^[:：]\s*/, '');
    v = one(v).split('\n')[0]; if (!v || v.length > 120 || LABELS[k].test(v)) return;
    if (k === 'posted' || k === 'deadline') { const d = toDate(v) || agoDate(v); if (d) set(k, d, 'page label'); }
    else if (k === 'employmentType') { if (!out.employmentType) out.employmentType = v; }
    else if (k === 'jobId') { if (!out.jobId) out.jobId = v.slice(0, 40); }
    else if (k === 'visa') visa = v;
    else set(k, v, 'page label');
  });
  /* The job title: the heading that reads like a job, not "New notifications" or a site banner. Bigger and earlier wins. */
  const JOBISH = /intern|engineer|developer|analyst|scientist|research|co-?op|student|graduate|software|data|designer|manager|associate|specialist|consultant|working student|stagiaire|\bstage\b|praktik|インターン|エンジニア|實習|实习/i;
  const heads = [...document.querySelectorAll('h1,h2,[class*="job-title" i],[class*="jobTitle"],[data-testid*="title" i]')].filter((e) => !isNoise(e)).map((e, i) => {
    const t = one(T(e)).replace(/^job title:\s*/i, ''); let fs = 0; try { fs = parseFloat(getComputedStyle(e).fontSize) || 0; } catch (_) { /* no layout */ }
    return { t, sc: (JOBISH.test(t) ? 100 : 0) + fs - i * 2 + (e.tagName === 'H1' ? 10 : 0) - (t.length > 140 ? 100 : 0) };
  }).filter((x) => x.t && x.t.length >= 4).sort((a, b) => b.sc - a.sc);
  /* A title taken from the tab's name is no longer a guess when a heading, or the line next to it, says the same. */
  const same = (a, b) => one(a).toLowerCase() === one(b).toLowerCase();
  if (out.from.role === 'title' && heads.some((h) => same(h.t, out.role))) out.from.role = 'page';
  if (out.from.company === 'title' && [...document.querySelectorAll('a,span,div,p,h2,h3,img[alt]')].some((e) => !e.children.length && !isNoise(e) && same((e.alt || e.textContent || '').split(/\s[·|•(]/)[0], out.company))) out.from.company = 'page';
  if (heads[0]) set('role', heads[0].t, JOBISH.test(heads[0].t) ? 'heading' : 'weak heading');
  set('company', meta('og:site_name').replace(/\b(careers?|jobs?)\b.*$/i, ''), 'site name');
  /* Last clues to the employer: its logo's name, then the site's own address ("careers.acme.com"). */
  if (!out.company) { const lg = [...document.querySelectorAll('img[alt]')].map((i) => one(i.alt).match(/^(.{2,40}?)\s+logo$/i)).find((m) => m && !/linkedin|twitter|facebook|instagram|youtube|glassdoor|indeed|firefox|chrome|application|company|site|our|lever|greenhouse/i.test(m[1])); if (lg) set('company', lg[1], 'site name'); }
  if (!out.company && !site) { const h = host.split('.'), n = (h.length > 2 && !/^(co|com)$/.test(h[h.length - 2]) ? h[h.length - 2] : h[0]).replace(/^(careers?|jobs?|lifeat|workat|join)-?|-?(careers?|jobs?)$/g, ''); if (n.length > 1) set('company', n.replace(/^[a-z]/, (c) => c.toUpperCase()), 'address'); }
  /* The place of the job, never the page's own search box or menu. */
  { const bad = /^(all|any|locations?|search.*|select.*|find .*|filter.*|share|apply.*)$/i, e = [...document.querySelectorAll('[class*="job-location" i],[class*="jobLocation"],[data-testid*="location"],[class*="location" i]')].find((x) => { if (x === document.documentElement || x === document.body || x.closest('form,select,label,button,[class*="search" i],[class*="filter" i]') || isNoise(x)) return false; const v = one(T(x).split('\n')[0]).replace(/^locations?:\s*/i, ''); return v.length > 1 && v.length < 90 && !bad.test(v); });
    if (e) set('location', one(T(e).split('\n')[0]).replace(/^locations?:\s*/i, '').replace(/\s+(travel|req(uisition)?|job|shift)\b[^,]*:.*$/i, ''), 'page'); }
  if (!out.description) {
    /* Also look inside open shadow roots: some career sites render the posting in web components. */
    const roots = [document], seen = new Set();
    const findRoots = (root, depth) => { if (depth > 4) return; root.querySelectorAll('*').forEach((e) => { if (e.shadowRoot && !seen.has(e.shadowRoot)) { seen.add(e.shadowRoot); roots.push(e.shadowRoot); findRoots(e.shadowRoot, depth + 1); } }); };
    try { findRoots(document, 0); } catch (_) { /* closed or odd DOM */ }
    let best = null, bestLen = 0;
    for (const r of roots) r.querySelectorAll('[class*="description"],[id*="description"],[class*="Description"],[class*="job-details"],[class*="jobDetails"],article,main,[role="main"],section').forEach((e) => { const n = T(e).length; if (n > bestLen && n < 60000) { best = e; bestLen = n; } });
    if (bestLen > 300) set('description', fullText(best), 'largest text block');
  }
  /* A job board embedded in an iframe (company career pages often embed Greenhouse, Lever, Workday or iCIMS). */
  const EMBED = /greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|icims\.com|smartrecruiters\.com|jobvite\.com|workable\.com|successfactors|taleo\.net|oraclecloud\.com|eightfold\.ai|bamboohr\.com|recruitee\.com|teamtailor\.com|personio\.(de|com)/i;
  document.querySelectorAll('iframe[src]').forEach((f) => { try { const u = new URL(f.src, location.href); const r = f.getBoundingClientRect(); if (/^https?:$/.test(u.protocol) && u.origin !== location.origin && EMBED.test(u.hostname) && r.width * r.height > 20000) out.embeds.push(u.href); } catch (_) { /* bad src */ } });
  /* Greenhouse embed (?gh_jid=123 with the board loaded by script): its public job page. */
  const ghj = new URLSearchParams(location.search).get('gh_jid'), ghs = document.querySelector('script[src*="greenhouse.io/embed/job_board/js"]');
  if (ghj && ghs) { const b = new URL(ghs.src).searchParams.get('for'); if (b) out.embeds.push(`https://job-boards.greenhouse.io/${encodeURIComponent(b)}/jobs/${encodeURIComponent(ghj)}`); }
  out.embeds = [...new Set(out.embeds)].slice(0, 3);
  const sel = one(String(window.getSelection ? window.getSelection() : '')).length > 200 ? String(window.getSelection()).trim() : '';
  if (sel) { out.description = sel; out.from.description = 'your selection'; }

  /* from the text itself */
  const text = out.description || '';
  if (!out.deadline || out.from.deadline === 'listing expiry') {
    /* "Apply by March 15, 2027", "Applications close 1/31/27", "Deadline: 15 January 2027", "Priority deadline: Nov 1".
       A date without a year is taken as its next occurrence (a deadline is never months in the past). */
    const MON = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?';
    const DATE = `((?:\\d{4}[-/.年]\\d{1,2}[-/.月]\\d{1,2})|(?:${MON}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)|(?:\\d{1,2}\\s+${MON}(?:,?\\s+\\d{4})?)|(?:\\d{1,2}\\/\\d{1,2}\\/(?:\\d{4}|\\d{2})))`;
    const KEY = '(?:(?:application|priority)\\s+)?(?:deadline|due\\s+date|apply\\s+by|applications?\\s+(?:are\\s+)?(?:due|close[sd]?|accepted\\s+(?:until|through))|closing\\s+date|submit\\s+(?:your\\s+)?applications?\\s+by|no\\s+later\\s+than|応募締切|締め切り)';
    const m = text.match(new RegExp(`${KEY}[^0-9A-Za-z\\u3040-\\u9fff]{0,12}(?:on\\s+|by\\s+|is\\s+)?${DATE}`, 'i'));
    let d = '';
    if (m) {
      const raw = m[1].replace(/(\d)(st|nd|rd|th)\b/, '$1');
      if (/\d{4}|\/\d{2}$/.test(raw)) d = toDate(raw);
      else { const now = new Date(), y = now.getFullYear(); for (const yr of [y, y + 1]) { const t = toDate(`${raw} ${yr}`); if (t && (new Date(t) - now) / 864e5 > -30) { d = t; break; } } }
    }
    if (d) { out.deadline = d; out.from.deadline = 'posting text'; }
  }
  if (!out.pay) { const U = '(?:\\/|per)\\s?(?:hour|hr|month|year|week|時間|月)', A = '(?:US\\$|CA\\$|\\$|€|£|¥)\\s?\\d[\\d,.]*\\s?[kK]?';
    const m = text.match(new RegExp(`(${A}(?:\\s?${U})?(?:\\s?(?:-|–|to)\\s?${A})?\\s?${U})`, 'i')); if (m) set('pay', m[1], 'posting text'); }
  if (!out.workMode) { const h = (out.location + ' ' + text.slice(0, 1500)).toLowerCase(); set('workMode', /\bhybrid\b/.test(h) ? 'Hybrid' : /\bremote\b/.test(h) ? 'Remote' : /\bon-?site\b|in-office/.test(h) ? 'On-site' : '', 'posting text'); }
  /* Job ID / requisition number */
  if (!out.jobId) {
    const m = (text.slice(0, 4000) + ' ' + T(q('main') || document.body).slice(0, 4000)).match(/\b(?:job\s*(?:id|number|no\.?)|req(?:uisition)?\.?\s*(?:id|number|#|no\.?)?|requisition|posting\s*id)\s*[:#]?\s*([A-Z]{0,4}[-_]?\d{3,}[-_A-Z0-9]*)/i)
      || location.href.match(/[_/-](JR|R|REQ)[-_]?(\d{4,})/i);
    if (m) out.jobId = (m[2] ? m[1] + m[2] : m[1]).toUpperCase().slice(0, 40);
  }
  /* Signals for the popup: what matters before saving, checked sentence by sentence. Mirrors the tracker's rules:
     a plain "authorized to work in the U.S." is met by CPT/OPT; only explicit wording is flagged. */
  /* Lower-case "opt"/"Opt" ("opt out", "Opt in") is a word, not OPT: mark it so the CPT/OPT rules skip it. */
  const sents = text.split(/(?<=[.!?;])\s+|\n+/).map((x) => x.replace(/\b(?:opt|Opt|cpt|Cpt)\b/g, '_$&'));
  const has = (re, not) => sents.some((x) => re.test(x) && !(not && not.test(x)));
  const OPTX = /\b(CPT|OPT|F-?1)\b[^.]{0,60}\b(not|ineligible|unable)\b[^.]{0,30}\b(eligible|accept\w*|consider\w*|sponsor\w*|support\w*)|\b(not|cannot|can't|unable to|do(es)? not|will not|won't)\s+(be\s+able\s+to\s+)?(accept|consider|support|hire|employ)\w*[^.]{0,40}\b(CPT|OPT|F-?1)\b|\bineligible\b[^.]{0,40}\b(CPT|OPT|F-?1)\b/i;
  /* Mirrors fetcher.NO_SPONSOR. */
  const NOSP = /(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(offer|provide|support|sponsor|consider)\w*[^.;]{0,60}\b(visa|immigration)\b|(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(offer|provide|support|consider)\w*[^.;]{0,30}\b(work|employment|h-?1b)\s+(\w+\s+)?sponsorship|(not|unable to|cannot|can't|won't|don't|doesn't)\s+(be able to\s+|currently\s+)?(sponsor|offer sponsorship|provide sponsorship)\b|(not|never)\s+be\s+sponsored\b|without\s+(\w+\s+){0,6}sponsorship|sponsorship\s+(is|will)\s+not\s+(be\s+)?(available|provided|offered)|not\s+(be\s+)?eligible\s+for\s+(\w+\s+){0,4}sponsorship|\bno\s+(visa\s+|immigration\s+)?sponsorship|(not|never)\s+(now\s+or\s+in\s+the\s+future\s+)?require\b[^.;]{0,40}\b(visa|immigration|employer|employment|future)\b[^.;]{0,20}sponsorship|(not|never)\s+require,?\s+(now\s+or\s+in\s+the\s+future,?\s+)?sponsorship|(requir\w+|need\w*)\s+(\w+\s+){0,3}sponsorship[^.;]{0,50}\b(not|cannot|unable|ineligible)\b|\b(permanent|unrestricted)\s+(u\.?s\.?\s+)?(work\s+)?authori[sz]ation|authori[sz]ed\s+to\s+work\s+in\s+the\s+(united\s+states|u\.?s\.?a?\.?)[^.]{0,40}\bnow\s+and\s+in\s+the\s+future|authori[sz]ed\s+to\s+work\s+in\s+the\s+(united\s+states|u\.?s\.?a?\.?)\s+on\s+a\s+permanent\s+basis|not\s+provide\s+support\s+for\s+or\s+sponsor\s+work\s+authori[sz]ation/i;
  const CIT = /(must|required to)\s+be\s+(an?\s+)?(u\.?s\.?a?\.?|united states|american)\s+(citizen|national)|(must|required to)\s+be\s+(an?\s+)?(u\.?s\.?a?\.?|united states|american)\s+persons?\b.{0,90}\b(export|ITAR|EAR|government|classified)|(u\.?s\.?a?\.?|united states|american)\s+citizenship\s+(or\s+(lawful\s+)?permanent\s+residen\w+\s+)?(is\s+|are\s+)?(required|needed|mandatory)|only\s+(u\.?s\.?a?\.?|united states|american)\s+citizens|requires?\s+(u\.?s\.?a?\.?|united states|american)\s+citizenship|\bU\.?S\.?\s+persons?\b[^.]{0,80}\b(ITAR|EAR|export)|\b(ITAR|export[- ]control\w*)\b[^.]{0,120}\bU\.?S\.?\s+persons?\b/i;
  const USP = /\bU\.?S\.?\s+persons?\b[^.]{0,80}\b(ITAR|EAR|export)|\b(ITAR|export[- ]control\w*)\b[^.]{0,120}\bU\.?S\.?\s+persons?\b/i;
  const auth = CIT.test(text) ? ['no', /permanent resident|green card/i.test(text) ? 'U.S. citizens or permanent residents only' : 'U.S. citizens only']
    : USP.test(text) ? ['no', 'U.S. persons only (export control) · F-1 does not qualify']
      : /(secret|top secret|ts\/sci|security)\s+clearance\s+(is\s+)?required|(active|current|obtain|maintain)\s+(\w+\s+){0,3}(security|secret)\s+clearance/i.test(text) ? ['no', 'Security clearance required']
        : has(OPTX) ? ['no', 'CPT/OPT not accepted']
          : has(NOSP) ? ['warn', 'No future sponsorship · workable on CPT, return-offer risk']
            : has(/\b(CPT|OPT|F-1)\b|international students|(will|can)\s+sponsor|sponsorship\s+(is\s+)?available/i, /\b(not|no|never|unable|cannot|ineligible)\b/i) ? ['yes', 'CPT/OPT or sponsorship mentioned']
              : /authori[sz]ed\s+to\s+work\s+in\s+the\s+(united states|u\.?s)/i.test(text) ? ['yes', 'Asks for U.S. work authorization · CPT/OPT counts'] : ['', 'Not stated'];
  /* The page's own field ("Visa: US citizenship/visa not required") answers when the text does not. */
  if (visa && !auth[0]) { const v = /not required|no visa (needed|required)/i.test(visa) ? ['yes', 'No citizenship or visa required (stated by the site)'] : /\bnot?\b|unavailable/i.test(visa) ? ['warn', 'No future sponsorship · workable on CPT, return-offer risk']
    : /sponsor|yes|available|provided/i.test(visa) ? ['yes', 'Visa sponsorship offered'] : /citizen|visa|authori[sz]/i.test(visa) ? ['yes', 'Asks for U.S. work authorization · CPT/OPT counts'] : null; if (v) { auth[0] = v[0]; auth[1] = v[1]; } }
  out.signals.auth = auth;
  /* A working language other than English, required (not a plus). */
  const TONGUE = '(French|German|Spanish|Italian|Portuguese|Dutch|Japanese|Korean|Polish|Swedish|Danish|Norwegian|Finnish|Hebrew|Arabic|Russian|Turkish|Czech|Hungarian|Thai|Vietnamese)';
  const tg = sents.filter((x) => !/\b(a|big|strong) plus\b|preferred|nice to have|bonus|\basset\b|advantage|desirable|not required|optional|\bor English\b/i.test(x)).map((x) => x.match(new RegExp(`\\b(?:fluent|fluency|native|proficien\\w+|business[- ]level|full professional|[BC][12])\\b[^.\\n]{0,40}\\b${TONGUE}\\b`, 'i')) || x.match(new RegExp(`\\b${TONGUE}\\b[^.\\n]{0,30}\\b(?:required|fluen\\w+|native|mandatory|proficien\\w+|speak(?:er|ing))\\b`, 'i'))).find(Boolean);
  if (tg) out.signals.language = tg[1][0].toUpperCase() + tg[1].slice(1).toLowerCase();
  if (/\bfinal[- ]year\b[^.\n]{0,40}\b(only|students?|internships?)\b/i.test(text)) out.signals.year = 'Final-year students';
  /* The role's own words come first; "Summer 2027", "2027 Summer", "Summer '27" and the French "Été 2027" are the same season. */
  const SEASON = { été: 'Summer', ete: 'Summer', automne: 'Fall', hiver: 'Winter', printemps: 'Spring', autumn: 'Fall' }, SZ = '(summer|fall|autumn|winter|spring|été|automne|hiver|printemps)', term = (t) => {
    const m = t.match(new RegExp(`(?:^|[^\\p{L}])${SZ}\\s*(?:of\\s+|,\\s*)?(?:(20\\d\\d)|['’]?(2[5-9]|3\\d))(?!\\d|-)`, 'iu')), n = !m && t.match(new RegExp(`\\b(20\\d\\d)\\s+${SZ}(?!\\p{L})`, 'iu')), w = (m ? m[1] : n ? n[2] : '').toLowerCase();
    return w && `${SEASON[w] || w[0].toUpperCase() + w.slice(1)} ${m ? m[2] || '20' + m[3] : n[1]}`; };
  const tm = term(out.role) || term(text.slice(0, 3000)); if (tm) out.signals.term = tm;
  const OFFICE = '(?!\\s+(?:Office|Excel|Word|PowerPoint|Access|SQL|Teams|Azure|Project|Visio|Outlook|Dynamics|Windows|Power BI)\\b)';
  const deg = [(/\b(bachelor'?s?|undergraduate)\b|\bb\.s\./i.test(text) || /\bBS\b/.test(text)) && "Bachelor's",
    (/\b(master'?s?|graduate student)\b|\bm\.s\./i.test(text) || new RegExp(`\\bMS\\b${OFFICE}`).test(text)) && "Master's", /\bph\.?\s?d\b|doctoral/i.test(text) && 'PhD'].filter(Boolean);
  if (deg.length) out.signals.degree = deg.join(' / ');
  const intern = /\bintern(ship)?\b|\bco-?op\b|working student|werkstudent|stagiaire|praktik|インターン|實習|实习/i.test(out.role + ' ' + out.employmentType);
  if (out.role && !intern && /FULL_TIME|full[- ]time/i.test(out.employmentType + ' ' + out.role)) out.signals.notIntern = true;
  /* "Bengaluru, KA, IN" is India, not Indiana: a country code at the end of "city, region, code" is written out. */
  out.location = out.location.replace(/\s+(?:Travel|Req(?:uisition)? ?ID|Job ID|Posted|Category|Department)\s*:.*$/i, '').replace(/\s+[-–—|]\s+(?:hybrid|remote|on-?site|in[- ]person)\b.*$/i, '');
  if (out.location.length > 3 && !/[a-z]/.test(out.location) && !/^[A-Z]{2}(?:[,-] ?[A-Z]{2,3})*$/.test(out.location)) out.location = out.location.replace(/[A-Z]{4,}/g, (w) => w[0] + w.slice(1).toLowerCase());
  out.location = out.location.split('; ').map((l) => { const m = l.match(/^(.+,.+), ?([A-Z]{2})$/); if (!m || m[2] === 'US') return l; try { const n = new Intl.DisplayNames(['en'], { type: 'region' }).of(m[2]); return n && n !== m[2] ? `${m[1]}, ${n}` : l; } catch (_) { return l; } }).join('; ');
  out.role = out.role.replace(/\s*\((?:m|f|w|d|x)\/(?:m|f|w|d|x)(?:\/(?:m|f|w|d|x))?\)\s*$/i, '').slice(0, 200);
  if (/^apple\.com$|\.apple\.com$/.test(host)) out.role = out.role.replace(/\s*\|\s*Careers$/, '').replace(/ \| /g, ' - ');
  /* "Competitive" is not a pay figure. */
  if (out.pay && !/\d/.test(out.pay)) out.pay = '';
  /* The site showed a wall, not the job. */
  if (/^(access denied|security check|just a moment\b.*|attention required\b.*|forbidden|are you a robot\??|verify(ing)? you are human.*|page not found|404\b.*|error)$/i.test(out.role)) { out.role = ''; out.company = ''; out.signals.blocked = true; }
  out.company = out.company.replace(/\s*[|·•].*$/, '').replace(/\s+(external|careers?|internships?)$/i, '').replace(/^[a-z](?=[a-z]+$)/, (c) => c.toUpperCase()).slice(0, 120);
  out.description = out.description.slice(0, 60000);
  out.canonicalUrl = out.canonical || '';
  /* The page's readable text without navigation, banners and pop-ups, for Claude to read when the rules are unsure. */
  try {
    const main = document.querySelector('main,[role="main"],article') || document.body;
    const c = main.cloneNode(true);
    c.querySelectorAll('nav,header,footer,aside,script,style,noscript,svg,iframe,form,[role="dialog"],[role="navigation"],[aria-modal="true"],[class*="cookie" i],[class*="notification" i]').forEach((e) => e.remove());
    let pt = htmlText(c.innerHTML);
    if (pt.length < 400) pt = T(document.body);
    out.pageText = (`Page title: ${document.title}\n` + pt).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').slice(0, 16000);
  } catch (_) { out.pageText = (document.title + '\n' + T(document.body)).slice(0, 16000); }
  return out;
}
