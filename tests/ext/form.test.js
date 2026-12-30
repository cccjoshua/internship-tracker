/* Work-authorization questions on application forms: the extension's reader (extension/form.js) finds them on forms shaped
   like Greenhouse, Lever, Ashby and Workday, reads the current answer, and changes nothing. Fictional pages.
   Run: node tests/ext/form.test.js (needs Playwright). */
const path = require('path'), fs = require('fs'), assert = require('node:assert/strict');
const ext = path.join(__dirname, '../../extension'), rules = fs.readFileSync(path.join(ext, 'authq.js'), 'utf8');
const src = fs.readFileSync(path.join(ext, 'form.js'), 'utf8'), fn = src.slice(src.indexOf('export function readForm') + 7).trim();

const PAGE = `<!doctype html><html><body><form onsubmit="window.sent=1;return false">
  <div class="field"><label for="n">First name</label><input id="n" type="text" value="Ada"></div>
  <!-- classic Greenhouse: label and select -->
  <div class="field"><label for="q1">Are you legally authorized to work in the United States?*</label><select id="q1"><option value="">Select...</option><option value="1" selected>Yes</option><option value="0">No</option></select></div>
  <!-- Lever: the question in a div above named radios -->
  <div class="application-question"><div class="text">Will you now or in the future require sponsorship for employment visa status (e.g. H-1B)?</div>
    <ul><li><label><input type="radio" name="c0" value="Yes"> Yes</label></li><li><label><input type="radio" name="c0" value="No" checked> No</label></li></ul></div>
  <fieldset><legend>Are you a U.S. citizen or lawful permanent resident?</legend><label><input type="radio" name="cit" value="y"> Yes</label><label><input type="radio" name="cit" value="n"> No</label></fieldset>
  <!-- Ashby: label and Yes/No buttons -->
  <div class="ashby"><label>Are you authorized to work in the U.S. without restriction?</label><div><button type="button">Yes</button><button type="button" aria-pressed="true">No</button></div></div>
  <!-- ARIA radios -->
  <div role="radiogroup" aria-label="Do you currently require visa sponsorship?"><div role="radio" aria-checked="false">Yes</div><div role="radio" aria-checked="true">No</div></div>
  <div><label for="q6">If yes, please explain your sponsorship needs</label><textarea id="q6"></textarea></div>
  <!-- Workday: a button that opens a list -->
  <div data-automation-id="formField-visa"><label>What is your current visa status?</label><button type="button" aria-haspopup="listbox">Select One</button></div>
  <div data-automation-id="formField-auth"><label>Do you have work authorization in the United States?</label><button type="button" aria-haspopup="listbox">No</button></div>
  <!-- new Greenhouse: react-select -->
  <div class="field"><label id="rl">Are you a U.S. citizen, permanent resident, or otherwise authorized to work in the United States?</label><div><div class="select__single-value">Yes</div><input role="combobox" aria-labelledby="rl" type="text"></div></div>
  <!-- not about work authorization, or not certain -->
  <div><label for="q8">How did you hear about us?</label><select id="q8"><option>LinkedIn</option><option>Yes</option></select></div>
  <div><label for="q9">Would you like to opt in to text messages?</label><select id="q9"><option>Yes</option><option>No</option></select></div>
  <div style="display:none"><label for="q10">Are you authorized to work in the U.S.?</label><select id="q10"><option>Yes</option></select></div>
  <button type="submit">Submit application</button></form></body></html>`;
const WANT = [['authorized', 'select', 'Yes'], ['sponsor', 'radio', 'No'], ['citizen', 'radio', ''], ['unrestricted', 'buttons', 'No'], ['sponsorNow', 'aria', 'No'], ['explain', 'text', ''],
  ['status', 'custom', ''], ['authorized', 'custom', 'No'], ['unclear', 'custom', 'Yes']];

(async () => {
  const { chromium } = require('playwright'); const b = await chromium.launch(), p = await b.newPage();
  await p.setContent(PAGE); await p.evaluate(rules);
  const html = () => p.evaluate(() => document.documentElement.outerHTML), before = await html();
  const got = await p.evaluate(`(${fn})()`), key = (x) => x.join(':');
  assert.deepEqual(got.questions.map((q) => key([q.kind, q.type, q.now])).sort(), WANT.map(key).sort());
  assert.equal(got.questions.find((q) => q.kind === 'sponsor').question, 'Will you now or in the future require sponsorship for employment visa status (e.g. H-1B)?', 'the question whole: “No” is not cut out of “now”');
  assert.equal(await html(), before, 'the page is exactly as it was');
  assert.equal(await p.evaluate(() => window.sent), undefined);
  await p.setContent('<p>We sponsor visas. You must be authorized to work in the United States.</p><input type="text" aria-label="Search jobs"><button>Yes</button>'); await p.evaluate(rules);
  assert.deepEqual((await p.evaluate(`(${fn})()`)).questions, [], 'a posting that only mentions it is not a form');
  await b.close(); console.log(`OK ${WANT.length} form questions`);
})().catch((e) => { console.error(e); process.exit(1); });
