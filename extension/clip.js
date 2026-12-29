/* Shared by the popup and the background worker: which sites the two automatic features cover, what counts as a job
   posting, the short wording for work authorization, and the one shape in which a job is sent to your tracker. */
export const DEF_BASE = 'http://127.0.0.1:8765';

/* Only these sites, and only after you turn the feature on and Chrome asks you once. */
export const APPLY_SITES = ['https://*.greenhouse.io/*', 'https://*.lever.co/*', 'https://*.ashbyhq.com/*', 'https://*.myworkdayjobs.com/*', 'https://*.myworkdaysite.com/*',
  'https://*.icims.com/*', 'https://*.smartrecruiters.com/*', 'https://*.jobvite.com/*', 'https://*.workable.com/*', 'https://*.joinhandshake.com/*', 'https://www.linkedin.com/*',
  'https://*.successfactors.com/*', 'https://*.successfactors.eu/*', 'https://*.sapsf.com/*', 'https://*.oraclecloud.com/*', 'https://*.eightfold.ai/*', 'https://*.avature.net/*', 'https://*.amazon.jobs/*', 'https://apply.careers.microsoft.com/*',
  'https://*.taleo.net/*', 'https://*.brassring.com/*', 'https://ats.rippling.com/*', 'https://*.bamboohr.com/*', 'https://*.paylocity.com/*', 'https://*.ultipro.com/*', 'https://*.breezy.hr/*', 'https://*.applytojob.com/*'];
export const JOB_SITES = [...APPLY_SITES, 'https://*.indeed.com/*', 'https://www.glassdoor.com/*', 'https://simplify.jobs/*', 'https://wellfound.com/*', 'https://builtin.com/*', 'https://www.workatastartup.com/*', 'https://www.ycombinator.com/*'];
export const MAIL_SITES = ['https://mail.google.com/*', 'https://outlook.live.com/*', 'https://outlook.office.com/*', 'https://outlook.office365.com/*', 'https://outlook.cloud.microsoft/*'];

export const STAGE = { saved: 'To apply', applied: 'Applied', oa: 'Assessment', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', withdrawn: 'Withdrawn', missed: 'Missed deadline', ghosted: 'No response', expired: 'Expired' };
export const MAIL_STAGES = ['applied', 'oa', 'interview', 'offer', 'rejected'];

export const day = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };
export const isOffline = (e) => /fetch|network|Failed/i.test((e && e.message) || '');

export async function call(base, path, body) {
  const r = await fetch(base + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-IAT-Client': 'extension' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  let j = null; try { j = await r.json(); } catch (_) { /* not JSON */ }
  if (!r.ok && ![409, 422].includes(r.status)) throw Object.assign(new Error((j && j.error) || `Tracker answered ${r.status}`), { status: r.status });
  return Object.assign({ status: r.status }, j);
}

/* A page with one job on it, not a search, a list or an article. Structured job data settles it; otherwise the address
   must look like a single posting, and the title and description must have been read from the page. */
const JOBISH = /intern|engineer|developer|analyst|scientist|research|co-?op|data|software|designer|manager|associate|specialist|consultant|programmer|graduate|stagiaire|praktik|développeu|ingénieur/i;
const ONE_JOB = /\/(?:jobs?|job-detail|jobdetail|postings?|positions?|requisitions?|careers?|roles?|openings?|view|p)\/(?:[^?#]*?)\d{4,}|\/jobs\/[\w-]*\d|[?&](?:currentJobId|gh_jid|jk|vjk|jobId|jl|pid)=\w+|smartrecruiters\.com\/[^/]+\/\d{6,}|workable\.com\/.*\/j\/\w{6,}|jobvite\.com\/.*\/job\/\w{6,}|simplify\.jobs\/p\/\w+|breezy\.hr\/p\/\w{6,}|avature\.net\/.*JobDetail\/\d+|[?&]opportunityId=[\w-]{8,}|(?:lever\.co|ashbyhq\.com)\/[^/]+\/[\da-f]{8}-|myworkday(?:jobs|site)\.com\/.*\/job\//i;
export function isPosting(j) {
  if (!j || !j.role || !j.company || (j.description || '').length < 250 || !JOBISH.test(j.role)) return false;
  const how = (j.from || {}).role;
  return how === 'page data' || (ONE_JOB.test(j.pageUrl || j.url || '') && ['page', 'page label', 'heading', 'title'].includes(how));
}
/* A company's list of openings on a job board. */
export const isList = (u) => /^https:\/\/[^/]*(?:greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|smartrecruiters\.com)\/[^/?#]+\/?(?:[?#]|$)/.test(u || '') && !ONE_JOB.test(u);
export const isIntern = (j) => /\bintern(ship)?s?\b|\bco-?op\b|working student|werkstudent|stagiaire|praktik|インターン/i.test(`${j.role} ${j.employmentType || ''}`);

/* [tone, short text] for a fact row; the full sentence stays in the saved notes. */
export function authShort(a) {
  const t = (a && a[1]) || '';
  if (!t || t === 'Not stated') return ['', 'Not stated'];
  if (/No citizenship or visa/.test(t)) return ['yes', 'No visa or citizenship needed'];
  const short = /permanent residents only|U\.S\. persons only/.test(t) && /citizens,/.test(t) ? 'U.S. persons only' : /citizens or permanent/.test(t) ? 'Citizens or green card only' : /citizens only/.test(t) ? 'U.S. citizens only' : /persons only/.test(t) ? 'U.S. persons only'
    : /clearance/i.test(t) ? 'Clearance required' : /not accepted/.test(t) ? 'CPT/OPT not accepted' : /future sponsorship/.test(t) ? 'No later sponsorship' : /offered/.test(t) ? 'Sponsorship offered' : /counts/.test(t) ? 'CPT/OPT counts' : 'CPT/OPT mentioned';
  return [a[0], short];
}
/* The rows both the popup and the card show, in the order that decides: can you work there, then can you do it, then when. */
export function deciding(g, check, more = {}) {
  const c = check || {}, away = c.abroad && c.permit ? c.abroad[0] : '', a = authShort(g.auth), v = c.abroad ? null : visaShort(c.h1b, c.lca);
  return [away ? ['Work authorization', 'warn', `${away} permit needed`, `The job is in ${c.abroad.join(' and ')}. CPT and OPT cover jobs in the U.S. only.`] : c.abroad ? ['Location', '', c.abroad.join(', ')] : ['Work authorization', ...a, g.auth && g.auth[0] ? g.auth[1] : ''],
    g.language && ['Language', 'warn', `Fluent ${g.language} required`], g.year && ['Class year', 'warn', g.year], v && ['Visa history', ...v, 'H-1B approvals and Labor Department filings on record for this employer'],
    g.term && ['Term', '', g.term], more.deadline, more.pay && ['Pay', '', more.pay], g.notIntern && ['Type', 'warn', 'Looks full-time']].filter(Boolean);
}
/* "€3K EUR / monthly" -> "€3K / month"; "USD 30–45 per hour" -> "$30–45 / hour". Anything else stays as the page wrote it. */
export function payText(p) {
  let s = String(p || '').replace(/\s+/g, ' ').trim(); if (!s) return '';
  if (/[$€£¥]/.test(s)) s = s.replace(/\s*\b(?:USD|EUR|GBP|JPY)\b/g, ''); else s = s.replace(/\bUSD\s?(?=\d)/, '$').replace(/\bEUR\s?(?=\d)/, '€').replace(/\bGBP\s?(?=\d)/, '£');
  s = s.replace(/\s*(?:\/|\bper\b|\ban?\b)?\s*\b(hour|hr|day|week|wk|month|year|yr|annual|annum)(?:ly)?\b/gi, (_, u) => ` / ${{ hr: 'hour', wk: 'week', yr: 'year', annual: 'year', annum: 'year' }[u.toLowerCase()] || u.toLowerCase()}`);
  s = s.replace(/ \/ (\w+)(?=\s*(?:-|–|to)\s.* \/ \1$)/, ''); // "$27 / hour to $50 / hour"
  return s.replace(/\d{5,}/g, (n) => (+n).toLocaleString('en-US')).trim();
}
/* USCIS approvals and Labor Department filings, from the same public files the tracker uses. */
export const visaShort = (h1b, lca) => (h1b == null && lca == null ? null : (h1b || 0) + (lca || 0) > 0 ? ['yes', 'Filed before'] : ['', 'No history found']);

/* The body of POST /api/clip. v: the values as shown (and maybe edited) in the form. */
export function clipBody(job, v, more = {}) {
  const g = (job && job.signals) || {}, from = (job && job.from) || {};
  const extra = [v.jobId && !(v.notes || '').includes(v.jobId) ? `Job ID: ${v.jobId}` : '', more.embedUrl && more.embedUrl !== v.url ? `Job board link: ${more.embedUrl}` : '',
    g.term ? `Term: ${g.term}` : '', g.auth && g.auth[0] ? `Work authorization (from the posting): ${g.auth[1]}` : '', g.degree ? `Degree levels named: ${g.degree}` : '',
    v.deadline && from.deadline === 'listing expiry' && !more.deadlineEdited ? 'Deadline is the listing expiry date; the posting states none.' : ''].filter(Boolean);
  return { company: v.company, role: v.role, location: v.location || '', url: v.url || '', posted: v.posted || '', deadline: v.deadline || '', pay: v.pay || '', workMode: v.workMode || '', track: v.track || '',
    status: v.status === 'applied' ? 'applied' : 'saved', notes: [v.notes, ...extra].filter(Boolean).join('\n'), description: v.description || '', source: (job && job.source) || '', analyze: !!more.analyze };
}
