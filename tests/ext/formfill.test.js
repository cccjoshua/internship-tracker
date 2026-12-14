/* Work-authorization questions on application forms: the extension's scanner finds them on forms shaped like
   Greenhouse, Lever, Ashby and Workday, and the filler chooses your Profile's answers without submitting anything.
   Synthetic pages, fictional employer. Run: node tests/ext/formfill.test.js (Playwright needed). */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const EXT = path.join(__dirname, '..', '..', 'extension');
const authq = fs.readFileSync(path.join(EXT, 'authq.js'), 'utf8');
const ff = fs.readFileSync(path.join(EXT, 'formfill.js'), 'utf8').replace(/^export /gm, '');
const Q = require(path.join(EXT, 'authq.js'));

const PAGE = `<!doctype html><html><body><form id="app" onsubmit="window.submitted=(window.submitted||0)+1;return false">
  <!-- Greenhouse: label + select -->
  <div class="field"><label for="q1">Are you legally authorized to work in the United States?*</label>
    <select id="q1"><option value="">Select...</option><option value="1">Yes</option><option value="0">No</option></select></div>
  <!-- Lever: the question in a div above named radios -->
  <div class="application-question"><div class="text">Will you now or in the future require sponsorship for employment visa status (e.g. H-1B)?</div>
    <ul><li><label><input type="radio" name="cards[0]" value="Yes"> Yes</label></li><li><label><input type="radio" name="cards[0]" value="No"> No</label></li></ul></div>
  <!-- fieldset + legend -->
  <fieldset><legend>Are you a U.S. citizen or lawful permanent resident?</legend>
    <label><input type="radio" name="cit" value="y"> Yes</label><label><input type="radio" name="cit" value="n"> No</label></fieldset>
  <!-- Ashby: label + Yes/No buttons -->
  <div class="ashby"><label>Are you authorized to work in the U.S. without restriction?</label>
    <div class="yn"><button type="button" onclick="this.setAttribute('aria-pressed','true');window.ashby='yes'">Yes</button><button type="button" onclick="this.setAttribute('aria-pressed','true');window.ashby='no'">No</button></div></div>
  <!-- asks only about now: offered, not filled with the rest -->
  <div><label for="q5">Do you currently require visa sponsorship?</label><select id="q5"><option></option><option>Yes</option><option>No</option></select></div>
  <!-- explain: typed text -->
  <div><label for="q6">If yes, please explain your sponsorship needs</label><textarea id="q6"></textarea></div>
  <!-- Workday-like custom dropdown: copy only -->
  <div data-automation-id="formField-visa"><label>What is your current visa status?</label><button type="button" aria-haspopup="listbox">Select One</button></div>
  <!-- not about work authorization: ignored -->
  <div><label for="q8">How did you hear about us?</label><select id="q8"><option>LinkedIn</option><option>Yes</option></select></div>
  <button type="submit">Submit application</button></form></body></html>`;

(async () => {
  const b = await chromium.launch(); let fail = 0;
  const check = (ok, msg) => { if (!ok) { fail++; console.log('FAIL', msg); } };
  const p = await b.newPage();
  await p.setContent(PAGE);
  await p.addScriptTag({ content: authq });
  await p.addScriptTag({ content: ff });
  const scan = await p.evaluate('scanAuthQuestions()');
  const kinds = scan.questions.map((q) => q.kind + ':' + q.type);
  const want = ['authorized:select', 'sponsor:radio', 'citizen:radio', 'unrestricted:buttons', 'sponsorNow:select', 'explain:text', 'status:custom'];
  for (const k of want) check(kinds.includes(k), `found ${k} (got ${kinds.join(', ')})`);
  check(scan.questions.length === want.length, `exactly ${want.length} questions, got ${scan.questions.length}: ${kinds.join(', ')}`);

  const A = Q.answers({ cptOpt: true }, { status: 'F-1', programEnd: '2028-05-15', stem: true });
  const todo = scan.questions.filter((q) => q.type !== 'custom' && !Q.CONFIRM.includes(q.kind)).map((q) => ({ id: q.id, kind: q.kind, type: q.type, short: A[q.kind].short, value: A[q.kind].value }));
  const res = await p.evaluate((x) => fillAuthAnswers(x), todo);
  check(res.every((r) => r.ok), 'every answer filled: ' + JSON.stringify(res.filter((r) => !r.ok)));
  const st = await p.evaluate(() => ({ q1: document.querySelector('#q1').selectedOptions[0].text, spons: (document.querySelector('input[name="cards[0]"]:checked') || {}).value,
    cit: (document.querySelector('input[name="cit"]:checked') || {}).value, ashby: window.ashby, q5: document.querySelector('#q5').value, q6: document.querySelector('#q6').value, submitted: window.submitted || 0 }));
  check(st.q1 === 'Yes', 'authorized: Yes, got ' + st.q1);
  check(st.spons === 'Yes', 'sponsorship now or in the future: Yes, got ' + st.spons);
  check(st.cit === 'n', 'citizen: No, got ' + st.cit);
  check(st.ashby === 'no', 'without restriction: No, got ' + st.ashby);
  check(st.q5 === '', '"currently require" is left for you to confirm, got ' + st.q5);
  check(/F-1 student/.test(st.q6), 'explanation typed, got ' + st.q6);
  check(st.submitted === 0, 'nothing submitted');
  // a filled text field is never overwritten
  const again = await p.evaluate((x) => fillAuthAnswers(x), todo.filter((t) => t.type === 'text'));
  check(again[0] && !again[0].ok, 'an already filled text field is left alone');
  await b.close();
  console.log(fail ? `${fail} failures` : `OK ${want.length} questions`); process.exit(fail ? 1 : 0);
})();
