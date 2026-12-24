/* Right-click menu: reading the job card around a link. Run: node tests/ext/card.test.js (needs Playwright). */
const path = require('path'), fs = require('fs');
const src = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
const fn = src.slice(src.indexOf('function readCard'), src.indexOf('/* Runs in the page: one small card')).trim();
const CASES = [
  ['https://www.linkedin.com/jobs/search/?keywords=data%20intern', `<html><body><ul>
    <li data-occludable-job-id="4111111111"><div class="job-card-container"><a class="job-card-list__title" href="/jobs/view/4111111111/?refId=x" aria-label="Data Engineer Intern with verification">Data Engineer Intern</a>
      <div class="artdeco-entity-lockup__subtitle"><span>Acme Robotics</span></div><ul><li class="job-card-container__metadata-item">Austin, TX (Hybrid)</li></ul><time datetime="2026-12-08">2 days ago</time></div></li>
    <li data-occludable-job-id="4222222222"><div class="job-card-container"><a href="/jobs/view/4222222222/">Software Engineer Intern</a><div class="artdeco-entity-lockup__subtitle">Beta</div></div></li></ul></body></html>`,
    'https://www.linkedin.com/jobs/view/4111111111/?refId=x', { role: 'Data Engineer Intern', company: 'Acme Robotics', location: 'Austin, TX', posted: '2026-12-08', url: 'https://www.linkedin.com/jobs/view/4111111111/', source: 'LinkedIn' }],
  ['https://www.indeed.com/jobs?q=intern', `<html><body><div class="job_seen_beacon"><h2><a href="/rc/clk?jk=zzz999">Software Intern</a></h2><span data-testid="company-name">Other Co</span></div><div class="job_seen_beacon"><h2><a href="/rc/clk?jk=abc123">Data Analyst Intern</a></h2><span data-testid="company-name">Gamma Health</span><div data-testid="text-location">Houston, TX</div></div></body></html>`,
    'https://www.indeed.com/rc/clk?jk=abc123', { role: 'Data Analyst Intern', company: 'Gamma Health', location: 'Houston, TX', source: 'Indeed', url: 'https://www.indeed.com/viewjob?jk=abc123' }],
  ['https://careers.delta-energy.com/jobs', `<html><head><meta property="og:site_name" content="Delta Energy Careers"></head><body><table><tr><td><a href="/jobs/55">Machine Learning Intern</a></td><td>Remote</td></tr></table></body></html>`,
    'https://careers.delta-energy.com/jobs/55', { role: 'Machine Learning Intern', company: 'Delta Energy' }],
];
module.exports = { CASES, fn };
if (require.main === module) (async () => {
  const { chromium } = require('playwright'); const b = await chromium.launch(); let fail = 0;
  for (const [page, html, link, want] of CASES) {
    const p = await b.newPage(); await p.route('**/*', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: html })); await p.goto(page);
    const got = await p.evaluate(`(${fn})(${JSON.stringify(link)})`);
    for (const [k, v] of Object.entries(want)) if (got[k] !== v) { fail++; console.log(`FAIL ${new URL(page).hostname} ${k}: got ${JSON.stringify(got[k])} want ${JSON.stringify(v)}`); }
    await p.close();
  }
  await b.close(); console.log(fail ? `${fail} failures` : `OK ${CASES.length} cards`); process.exit(fail ? 1 : 0);
})();
