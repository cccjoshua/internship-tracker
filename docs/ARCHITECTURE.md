# Architecture and tests

One Python server, one page, one Chrome extension, and plain files. No framework, no build step, no database.

```mermaid
flowchart LR
  feed["SimplifyJobs feed<br/>18,000+ listings"] -->|every 2 hours| fetcher["fetcher.py<br/>filters, visa history, score"]
  ext["Chrome extension"] -->|one press| server
  fetcher --> server["server.py<br/>127.0.0.1 only"]
  server <--> files[("data/<br/>JSON files, backups")]
  server <--> page["web/<br/>plain JavaScript"]
  server --> ai["ai.py<br/>budget, fact IDs checked"]
  ai -.->|only when you press a button| claude["Claude"]
  server --> export["resume_export.py<br/>.docx, .pdf, ATS check"]
```

The score exists twice, in `fetcher.py` for the server and in `web/core.js` for the page. `tests/test_parity.py` runs both on the same jobs and fails on any difference.

## Files

```
server.py          local HTTP server: the page, revisioned saves, backups, corrupt-file protection, calendar feed, refresh scheduler, API
fetcher.py         feed download, Profile-driven filters, sponsorship wording and H-1B/LCA evidence, dedup, the same score as the page
ai.py              Claude calls (API, Claude Code or stub), prompts, output validation, budget, documents and export records
reach.py           who to write to: the address a posting gives, or a recruiter found by web search and checked against the page
resume_export.py   .docx and .pdf from one layout; one-page fit; ATS check on the PDF's text layer
clips.py, jobs.py  the Chrome extension's queue; a terminal list / show / open / fetch
mailread.py        what an email you open says about an application (rules only, nothing stored)
fullbackup.py      the full backup .zip and its restore (never the API key)
search.py, safeio.py  hidden-listings search; atomic file writes

web/               the page: plain scripts in load order, no framework, no build step
  internship-tracker.html   shell; styles.css   one stylesheet, design tokens on :root (light and dark)
  authq.js          work-authorization questions and their answers (the extension has the same file)
  core.js           priority score, fit and eligibility, keyword coverage, fact checks, three-way merge (pure, unit-tested)
  app/              base (state, storage, helpers), dashboard, agenda, back navigation, contacts, insights, applications, listings, settings,
                    render, dialogs, events, boot
  studio/           profile, profile-page, jobs, job-panels, job-page (analyze, resume, cover letter, apply),
                    actions, prepare (several drafts in one go), settings, events, documents, register
  search.js, palette.js, tour.js   ⌘K search and the guided tour

extension/         the Chrome extension (Manifest V3)
scripts/           demo data, the online demo, screenshots, scans (accessibility, overflow, links, button feedback), macOS LaunchAgent
tests/             unit, regression, fixture, parity, browser end-to-end and extension tests
docs/              case study, features, design system, product brief, release notes
```

## Tests

```bash
python3 -m unittest discover -s tests          # server, fetcher, Claude endpoints (stubbed), exports, regressions, JS/Python parity
node --test tests/*.test.js                    # scoring, eligibility, pay, claim checks, search
npm ci && npx playwright install chromium      # once, for the browser tests
tests/e2e/run.sh                               # full flow in Chromium on throwaway demo data with stubbed Claude
npm run test:a11y                              # axe-core WCAG 2.2 AA scan of 12 views in Light, Dark and Increase Contrast
npm run test:overflow                          # nothing cut off or sticking out, 320 to 2,200 px, every page, menu and dialog
npm run test:links                             # links, addresses, console errors, links in the docs
npm run test:feedback                          # presses every kind of button and fails on a silent one (about 10 minutes)
npm run build:demo && npm run test:demo        # the online demo: static files, made-up data
BROWSER=webkit npm run test:overflow           # the same in WebKit, Safari's engine (also test:a11y, test:links, tests/e2e/run.sh)
```

- `tests/fixtures/jobs.json` is a fixed set of synthetic postings: eligible, weak, ineligible for five different reasons, and too thin to score. Its labels are provisional judgments written during the review. Tests check verdicts, ranking order, score ranges, monotonicity and determinism.
- `submit.e2e.js` loads the real extension: postings, emails, application forms, submitted applications, Undo, and an accessibility scan of every popup state.
- The end-to-end test runs this flow: search → save → analyze → tailor → edit → switch jobs mid-save → cover letter → review → export .docx/.pdf → edit after export → mark applied → reload.
- GitHub Actions (`.github/workflows/tests.yml`) runs these without secrets or network data, in Chromium and in WebKit.
