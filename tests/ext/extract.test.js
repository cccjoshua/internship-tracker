/* Extension page-reader tests: each fixture is served at a real job-site address, so the site rules run as they would in Chrome.
   Run: node tests/ext/extract.test.js   (needs Playwright; the Python suite runs it when available) */
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const src = fs.readFileSync(path.join(__dirname, '../../extension/extract.js'), 'utf8').replace('export function', 'function');

const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const CASES = [
  /* The thank-you page of SuccessFactors (Dec 29): the title names the job, nothing names the employer. */
  ['https://career2.successfactors.eu/portalcareer?_s.crb=x', `<html><head><title>Career Opportunities: Successfully Applied to Intern, Data Science &amp; Analytics - Summer 2027 (8046)</title></head><body><div>${'You have applied. We will review it and be in touch. '.repeat(8)}</div></body></html>`,
    { role: 'Intern, Data Science & Analytics - Summer 2027', company: '', jobId: '8046', source: 'SuccessFactors', sigTerm: 'Summer 2027' }],
  /* Work-authorization wording and deadlines an F-1 student needs before saving (added in clipper 1.4.0). */
  ['https://careers.northwind-data.com/jobs/481', `<html><head><title>Data Analyst Intern - Northwind Data Careers</title></head><body><main><h1>Data Analyst Intern</h1>
    <section class="description"><p>Analyze product data with SQL.</p><p>This position is not eligible for visa sponsorship.</p><p>Applications close 1/31/27.</p>${'<p>Work with the analytics team on dashboards and reports.</p>'.repeat(8)}</section></main></body></html>`,
    { role: 'Data Analyst Intern', sigAuth: 'warn', deadline: '2027-01-31', fromDeadline: 'posting text' }],
  /* Found on real postings, Dec 25: seasons in other orders, extra words after the place, "Competitive pay", a page that blocks the visit. */
  ['https://careers.northwind-data.com/jobs/482', `<html><head><title>2027 Summer Intern, Data - Northwind Data Careers</title></head><body><main><h1>2027 Summer Intern, Data</h1><div><div>Location</div><div>Chicago, IL - Hybrid (Remote And In Person)</div></div><div><div>Salary</div><div>Competitive pay</div></div>
    <section class="description">${'<p>Work with the analytics team on dashboards and reports.</p>'.repeat(8)}</section></main></body></html>`, { sigTerm: 'Summer 2027', location: 'Chicago, IL', pay: '' }],
  ['https://careers.northwind-data.com/jobs/483', `<html><head><title>Stagiaire en développement logiciel - Été 2027 - Northwind Data Careers</title></head><body><main><h1>Stagiaire en développement logiciel - Été 2027</h1><div><div>Location</div><div>BOSTON, PITTSBURGH</div></div>
    <section class="description">${'<p>Offered in Winter 2027 too. Work with the analytics team on dashboards.</p>'.repeat(8)}</section></main></body></html>`, { sigTerm: 'Summer 2027', location: 'Boston, Pittsburgh' }],
  ['https://careers.northwind-data.com/jobs/484', `<html><head><title>Access Denied</title></head><body><h1>Access Denied</h1><p>You don't have permission to access this page.</p></body></html>`, { role: '', company: '' }],
  ['https://careers.contoso-labs.com/jobs/77', `<html><head><title>Software Intern - Contoso Labs Careers</title></head><body><main><h1>Software Intern</h1>
    <section class="description"><p>Proficiency in MS Excel. Currently pursuing a BS in Computer Science.</p><p>You may opt out of recruiting emails at any time.</p><p>Deadline: 15 January 2027</p>${'<p>Build internal tools with Python and React.</p>'.repeat(8)}</section></main></body></html>`,
    { sigAuth: '', sigDegree: "Bachelor's", deadline: '2027-01-15' }],
  ['https://careers.fabrikam-aero.com/jobs/12', `<html><head><title>Embedded Software Intern - Fabrikam Aero Careers</title></head><body><main><h1>Embedded Software Intern</h1>
    <section class="description"><p>Due to ITAR, candidates must be U.S. persons.</p>${'<p>Write flight software in C++ for test rigs.</p>'.repeat(8)}</section></main></body></html>`,
    { sigAuth: 'no' }],
  ['https://boards.greenhouse.io/acme/jobs/4455?gh_src=x', `<html><head><title>Job Application for Data Engineer Intern at Acme</title>${ld({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Data Engineer Intern', hiringOrganization: { '@type': 'Organization', name: 'Acme Robotics' },
    jobLocation: [{ '@type': 'Place', address: { addressLocality: 'Austin', addressRegion: 'TX', addressCountry: 'US' } }], datePosted: '2026-10-20', validThrough: '2099-01-01',
    description: '<p>Build pipelines in <b>Python</b> and SQL.</p><p>Application deadline: November 15, 2026.</p>' + '<p>More text about the role and the team.</p>'.repeat(8), baseSalary: { currency: 'USD', value: { minValue: 30, maxValue: 45, unitText: 'HOUR' } } })}</head><body><h1 class="app-title">Data Engineer Intern</h1></body></html>`,
    { company: 'Acme Robotics', role: 'Data Engineer Intern', location: 'Austin, TX', posted: '2026-10-20', deadline: '2026-11-15', pay: 'USD 30–45 per hour', source: 'Greenhouse', fromDeadline: 'posting text' }],
  ['https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=intern', `<html><head><title>(3) Software Engineer Intern | T-Mobile | LinkedIn</title></head><body><main>
    <div class="job-details-jobs-unified-top-card__job-title"><h1>Software Engineer Intern</h1></div>
    <div class="job-details-jobs-unified-top-card__company-name"><a href="/company/t-mobile/">T-Mobile</a></div>
    <div class="job-details-jobs-unified-top-card__primary-description-container"><span class="tvm__text">Overland Park, KS</span> · <span>2 days ago</span> · 87 applicants</div>
    <div id="job-details"><p>About the job</p><p>Implement IVR self-service experiences. Hybrid schedule. Intern wages range from $27/hour to $50/hour.</p>${'<p>Responsibilities and requirements for the internship.</p>'.repeat(8)}</div></main></body></html>`,
    { company: 'T-Mobile', role: 'Software Engineer Intern', location: 'Overland Park, KS', url: 'https://www.linkedin.com/jobs/view/4012345678/', source: 'LinkedIn', workMode: 'Hybrid', pay: '$27/hour to $50/hour', postedDaysAgo: 2 }],
  ['https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite/job/US-CA-Santa-Clara/Systems-Software-Intern_JR123', `<html><head><title>Systems Software Intern</title><meta property="og:site_name" content="NVIDIA"></head><body>
    <h2 data-automation-id="jobPostingHeader">Systems Software Intern - Aerial PHY</h2><div data-automation-id="locations"><dt>locations</dt><dd>US, CA, Santa Clara</dd></div>
    <div data-automation-id="postedOn"><dt>posted on</dt><dd>Posted 10 Days Ago</dd></div><div data-automation-id="jobPostingDescription">${'<p>Develop 5G/6G physical-layer software in C++ and CUDA.</p>'.repeat(10)}</div></body></html>`,
    { company: 'NVIDIA', role: 'Systems Software Intern - Aerial PHY', location: 'US, CA, Santa Clara', source: 'Workday', postedDaysAgo: 10 }],
  ['https://jobs.lever.co/acme-ai/abc-123?lever-source=LinkedIn', `<html><head><title>Acme AI - Machine Learning Intern</title></head><body><div class="posting-headline"><h2>Machine Learning Intern</h2><div class="posting-categories"><div class="location">Berlin, Germany</div></div></div>
    <div data-qa="job-description">${'<p>Train models with PyTorch. Remote friendly.</p>'.repeat(10)}</div></body></html>`,
    { company: 'Acme Ai', role: 'Machine Learning Intern', location: 'Berlin, Germany', source: 'Lever' }],
  ['https://www.tokyodev.com/companies/mercari/jobs/backend-intern', `<html lang="ja"><head><title>Backend Engineer Intern at Mercari | TokyoDev</title><meta property="og:site_name" content="TokyoDev">${ld({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'バックエンドエンジニア インターン', hiringOrganization: 'Mercari, Inc.',
    jobLocation: { address: { addressLocality: '港区', addressRegion: '東京都', addressCountry: 'JP' } }, datePosted: '2026-10-25T09:00:00+09:00', description: '<p>Go と Kubernetes を使ったバックエンド開発。応募締切 2026年11月30日</p>' + '<p>詳細</p>'.repeat(60) })}</head><body><h1>Backend Engineer Intern</h1></body></html>`,
    { company: 'Mercari, Inc.', role: 'バックエンドエンジニア インターン', location: '港区, 東京都, Japan', posted: '2026-10-25', deadline: '2026-11-30', source: 'TokyoDev' }],
  /* Seen on real sites on Dec 25, 2026: what each gives and what the reader made of it before. */
  ['https://job-boards.greenhouse.io/point72/jobs/8999284002', `<html><head><title>Job Application for Quantitative Researcher Intern at Point72</title><meta property="og:title" content="Quantitative Researcher Intern"></head><body><img alt="Point72  Logo"><h1 class="section-header">Quantitative Researcher Intern</h1>
    <div class="job__location">London, Paris, Hong Kong</div><div class="job__description">${'<p>Research signals with Python and statistics.</p>'.repeat(10)}</div></body></html>`,
    { company: 'Point72', role: 'Quantitative Researcher Intern' }],
  ['https://jobs.lever.co/mirego/a23beae1-116c-4cd0-8282-2986ca069ebf', `<html><head><title>Mirego - Software Developer Intern - Summer 2027</title>${ld({ '@type': 'JobPosting', title: 'Software Developer Intern - Summer 2027', hiringOrganization: { name: 'Mirego' }, jobLocation: [{ address: { addressLocality: 'Montréal, QC', addressRegion: null, addressCountry: null } }], description: '<p>Build apps.</p>'.repeat(40) })}</head><body><h2>x</h2></body></html>`,
    { company: 'Mirego', role: 'Software Developer Intern - Summer 2027', location: 'Montréal, QC' }],
  ['https://seagatecareers.example.com/job/Bloomington/1438719100/', `<html><head><title>Summer Intern - AFM Software Job Details | Seagate Technology</title><meta property="og:title" content="Summer Intern - AFM Software"></head><body><form><div class="locationField">All</div></form><h1>Job Title:  Summer Intern - AFM Software</h1>
    <div class="jobdescription"><script>var junk = 1;</script>${'<p>Write software for atomic force microscopes in Python.</p>'.repeat(10)}</div></body></html>`,
    { company: 'Seagate Technology', role: 'Summer Intern - AFM Software', location: '', noText: 'var junk' }],
  ['https://jobs.smartrecruiters.com/TheWonderfulCompany/744000168300968', `<html><head><title>The Wonderful Company Wonderful CSR Internship, Data | SmartRecruiters</title><meta property="og:title" content="Wonderful CSR Internship, Data"><meta property="og:site_name" content="The Wonderful Company"></head><body><div itemscope itemtype="http://schema.org/JobPosting"><h1 itemprop="title">Wonderful CSR Internship, Data</h1>
    <span itemprop="jobLocation"><span itemprop="address"><meta itemprop="addressLocality" content="Los Angeles"><meta itemprop="addressRegion" content="California"><meta itemprop="addressCountry" content="United States"></span></span><div itemprop="description">${'<p>Analyze health program data.</p>'.repeat(15)}</div></div></body></html>`,
    { company: 'The Wonderful Company', role: 'Wonderful CSR Internship, Data', location: 'Los Angeles, California' }],
  ['https://synopsys.avature.net/careers/JobDetail/20153', `<html><head><title>Agentic AI Intern - 20153 - 20153 - Synopsys</title><meta property="og:title" content="Agentic AI Intern - 20153"><meta property="og:site_name" content="Synopsys"></head><body><h1>Synopsys</h1><main>${'<p>Build agents for chip design.</p>'.repeat(20)}</main></body></html>`,
    { company: 'Synopsys', role: 'Agentic AI Intern' }],
  ['https://www.workatastartup.com/jobs/123533', `<html><head><title>Forward Deployed Engineer Intern at Netter | Y Combinator's Work at a Startup</title></head><body><main><span>Netter · P26</span><h1>Forward Deployed Engineer Intern</h1><div><div>Location</div><div>Paris, Île-de-France, FR</div></div><div><div>Salary</div><div>€3K EUR / monthly</div></div><div><div>Visa</div><div>US citizenship/visa not required</div></div>
    <section class="description"><p>Fluent spoken French is required for this role.</p><p>Final-year internships only.</p><p>Knowledge of German is a plus.</p>${'<p>Prepare customer data with Python and SQL.</p>'.repeat(10)}</section></main></body></html>`,
    { company: 'Netter', role: 'Forward Deployed Engineer Intern', location: 'Paris, Île-de-France, France', sigAuth: 'yes', language: 'French', year: 'Final-year students', fromRole: 'page', fromCompany: 'page' }],
  ['https://careers.example-bank.de/stellen/working-student-data-analytics', `<html><head><title>Working Student Data Analytics (m/w/d) - Example Bank Careers</title></head><body><main><h1>Working Student Data Analytics (m/w/d)</h1>
    <div class="job-location">Frankfurt am Main, Germany</div><section class="description">${'<p>Analyse data with SQL and Power BI. Apply by 2026-12-01.</p>'.repeat(8)}</section></main></body></html>`,
    { company: 'Example Bank', role: 'Working Student Data Analytics', location: 'Frankfurt am Main, Germany', deadline: '2026-12-01' }],
  // F-1 signals: plain authorization is met by CPT/OPT; explicit refusal of future sponsorship is a risk; term, degree, job ID
  ['https://boards.greenhouse.io/acme/jobs/8971522002', `<html><head><title>ML Research Intern at Acme</title>${ld({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Machine Learning Research Engineer Intern', hiringOrganization: { name: 'Acme Research' },
    identifier: { '@type': 'PropertyValue', value: 'R-10442' }, employmentType: 'INTERN', datePosted: '2026-12-01',
    description: '<p>Summer 2027 internship. Currently pursuing a MS or Ph.D. in Computer Science.</p><p>This position is open to candidates who are legally authorized to work in the United States.</p>' + '<p>Build a benchmark and train detection models.</p>'.repeat(8) })}</head><body><h1>Machine Learning Research Engineer Intern</h1></body></html>`,
    { company: 'Acme Research', jobId: 'R-10442', employmentType: 'INTERN', sigAuth: 'yes', sigTerm: 'Summer 2027', sigDegree: "Master's / PhD" }],
  ['https://careers.example.com/jobs/123', `<html><head><title>Data Analyst Intern - Example</title></head><body><main><h1>Data Analyst Intern</h1>
    <div class="job-description">${'<p>Analyze data with SQL.</p>'.repeat(10)}<p>Applicants must be authorized to work in the U.S. now and in the future without sponsorship.</p><p>Job ID: 2026-4471</p></div></main></body></html>`,
    { role: 'Data Analyst Intern', jobId: '2026-4471', sigAuth: 'warn' }],
  // schema.org microdata
  ['https://jobs.example.org/posting/77', `<html><head><title>Careers</title></head><body><div itemscope itemtype="https://schema.org/JobPosting"><h1 itemprop="title">Software Engineering Intern</h1>
    <span itemprop="hiringOrganization" itemscope itemtype="https://schema.org/Organization"><span itemprop="name">Example Org</span></span><div itemprop="jobLocation">Houston, TX</div>
    <meta itemprop="datePosted" content="2026-11-30"><div itemprop="description">${'<p>Write Java services. CPT students welcome.</p>'.repeat(10)}</div></div></body></html>`,
    { company: 'Example Org', role: 'Software Engineering Intern', location: 'Houston, TX', posted: '2026-11-30', sigAuth: 'yes' }],
  // "Show more" clamp: the hidden half of the description is kept
  ['https://www.linkedin.com/jobs/view/4099999999/', `<html><head><title>Data Science Intern | Beta | LinkedIn</title></head><body><main><div class="job-details-jobs-unified-top-card__job-title"><h1>Data Science Intern</h1></div>
    <div class="job-details-jobs-unified-top-card__company-name"><a>Beta</a></div><div id="job-details"><p>${'Visible part of the description. '.repeat(12)}</p><p style="display:none">${'Hidden requirements: Python, SQL, statistics. '.repeat(12)}</p></div></main></body></html>`,
    { company: 'Beta', role: 'Data Science Intern', descIncludes: 'Hidden requirements' }],
  // a company page that embeds Greenhouse
  ['https://www.example-co.com/careers/?gh_jid=4455667', `<html><head><title>Careers at Example Co</title><script src="https://boards.greenhouse.io/embed/job_board/js?for=exampleco"></script></head><body><h1>Join us</h1>
    <iframe src="https://job-boards.greenhouse.io/embed/job_app?for=exampleco&token=4455667" style="width:800px;height:900px"></iframe></body></html>`,
    { embed0: 'https://job-boards.greenhouse.io/embed/job_app?for=exampleco&token=4455667', embedHas: 'https://job-boards.greenhouse.io/exampleco/jobs/4455667' }],
  // an aggregator page (GoingGlobal / Interstride): a notifications heading in the banner, label/value pairs, company not labelled
  ['https://student.goingglobal.com/jobs/detail/211533939', `<html><head><title>Jobs | GoingGlobal</title><meta property="og:site_name" content="Interstride"></head><body>
    <header><h1>New Notifications</h1></header><main><h1 style="font-size:32px">Data Center Infrastructure Engineer Intern, Summer 2027 - East</h1>
    <div><span>Position</span><span>Internship</span></div><div><span>Experience</span><span>Entry-level</span></div><div><span>Location</span><span>Herndon, VA</span></div>
    <div><img alt="logo"><h3>Amazon.com Inc</h3></div><h2>Job Description</h2><div class="job-description">${'<p>At Amazon, our engineers work on scalable systems and data center infrastructure.</p>'.repeat(8)}</div></main></body></html>`,
    { role: 'Data Center Infrastructure Engineer Intern, Summer 2027 - East', location: 'Herndon, VA', employmentType: 'Internship', sigTerm: 'Summer 2027' }],
];

(async () => {
  const b = await chromium.launch(); let fail = 0;
  for (const [url, html, want] of CASES) {
    const p = await b.newPage();
    await p.route('**/*', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
    await p.goto(url);
    const got = await p.evaluate(`(${src.match(/function extractJob[\s\S]*$/)[0]})()`);
    const today = new Date();
    for (const [k, v] of Object.entries(want)) {
      let ok, actual;
      if (k === 'postedDaysAgo') { const d = new Date(); d.setDate(today.getDate() - v); const exp = d.toISOString().slice(0, 10); actual = got.posted; ok = Math.abs(new Date(actual) - new Date(exp)) <= 864e5 * 1.01; }
      else if (k === 'fromDeadline') { actual = got.from.deadline; ok = actual === v; }
      else if (k === 'sigAuth') { actual = (got.signals.auth || [])[0]; ok = actual === v; }
      else if (k === 'language' || k === 'year') { actual = got.signals[k]; ok = actual === v; }
      else if (k === 'fromRole' || k === 'fromCompany') { actual = got.from[k.slice(4).toLowerCase()]; ok = actual === v; }
      else if (k === 'noText') { actual = got.description.includes(v) ? v + ' found' : ''; ok = !actual; }
      else if (k === 'sigTerm') { actual = got.signals.term; ok = actual === v; }
      else if (k === 'sigDegree') { actual = got.signals.degree; ok = actual === v; }
      else if (k === 'descIncludes') { actual = got.description.slice(0, 80) + '…'; ok = got.description.includes(v); }
      else if (k === 'embed0') { actual = got.embeds[0]; ok = actual === v; }
      else if (k === 'embedHas') { actual = got.embeds; ok = got.embeds.includes(v); }
      else { actual = got[k]; ok = actual === v; }
      if (!ok) { fail++; console.log(`FAIL ${new URL(url).hostname} ${k}: got ${JSON.stringify(actual)} want ${JSON.stringify(v)}`); }
    }
    if (!want.embed0 && want.role !== '' && !/portalcareer/.test(url) && got.description.length < 200) { fail++; console.log(`FAIL ${new URL(url).hostname} description too short (${got.description.length})`); }
    await p.close();
  }
  await b.close();
  console.log(fail ? `${fail} failures` : `OK ${CASES.length} sites`); process.exit(fail ? 1 : 0);
})();
