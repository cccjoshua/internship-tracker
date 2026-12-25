# Internship Tracker

**Before an international student spends an evening on an application, four things decide whether it is worth it: is the job open to your degree, does your graduation date fit, can you work it, and could you stay? Job boards answer none of them. This app does, and shows the sentence it read.**

[![tests](https://github.com/cccjoshua/internship-tracker/actions/workflows/tests.yml/badge.svg)](https://github.com/cccjoshua/internship-tracker/actions/workflows/tests.yml)

![One job: a fit score, then Right degree, Right graduation date, Can I work there and Will they sponsor later, each with an answer](docs/screenshots/job-fit.png)

I am an international MS student at Rice. I built it for my own Summer 2027 search and use it every day. It runs on your own computer, with the Python standard library, plain JavaScript and a Chrome extension. The Claude API is optional.

```bash
git clone https://github.com/cccjoshua/internship-tracker.git && cd internship-tracker
python3 server.py --demo        # synthetic data, no API key, opens http://127.0.0.1:8766
```

## Four decisions behind it

**1. Rules rank, the model reads.** Every 2 hours the server filters the public [SimplifyJobs](https://github.com/SimplifyJobs) feed (18,000+ listings) down to about 100 and orders them with a formula I chose: skill overlap 35, recency 25, role 20, location 10, sponsorship record 10. It is free, repeatable and explained on every row. Claude is used where reading is the hard part: turning one messy posting into requirements with quotes.

**2. Eligibility is never averaged into fit.** A 90% skills match means nothing if the posting requires citizenship, so one failed requirement shows "Not eligible" whatever the score. What a posting does not say reads "Not stated". It is never counted as a yes or a no.

**3. The model that reads postings does not know who I am.** It extracts; the app compares the result with my Profile. The same reading therefore works for a citizen, a sophomore or a PhD student, and the prompt carries no personal data.

**4. A resume line has to point at a fact.** Claude writes only from Profile points I have confirmed and cites one for each bullet. The app then looks for what the fact does not say: a new number, a number moved to another noun, a result turned around, a tool, a bigger verb, a wider scope.

## How well the checks work

I tested the rules that decide things for me, and kept the misses in the table.

| Check | Measured on | Before v1.6 | v1.6 |
|---|---|---|---|
| Finds postings that will not sponsor, or take only citizens or cleared candidates (free rules, no Claude) | 105 real postings I had analyzed, 17 of them closed to an international student | 8 of 17 | 17 of 17, with none of the other 88 blocked |
| Flags a resume bullet that overstates its fact | 40 labelled pairs, 20 overstated | 3 of 20 | 17 of 20, no false alarm on the 20 faithful ones |

Read these as regression numbers, not as accuracy on new data. The posting labels are Claude's reading of the same text, and I wrote the new rules after seeing the misses. The three overstatements still missed are ones where every word is plausible and only the meaning is wrong ("launched a program" for "drafted a proposal"). That is why the page says *read every line* before it lets you mark a resume reviewed. `node tests/claims.test.js --report` prints the current result.

## What I took out

Before 1.0 I removed three features I could not defend in an interview: an expected-salary formula built on my own rules of thumb, a monthly salary-site check that cost three quarters of my API spend, and significance tests on a few dozen applications. In 1.6 the "resume score" became a *check*, because three nonsense bullets with numbers in them also scored 100.

[The case study](docs/CASE_STUDY.md) has the trade-offs, [the writing standard](docs/WRITING.md) says which career guides the resume and letter rules come from, [the feature list](docs/FEATURES.md) everything else, and [the changelog](CHANGELOG.md) the milestones.

| | |
|---|---|
| ![New listings with the match breakdown](docs/screenshots/listings.png) | ![A job that is not open to this student](docs/screenshots/job-not-eligible-dark.png) |
| ![Resume editor: edit on the left, the exact export on the right](docs/screenshots/resume-editor.png) | ![Insights: where applications stand and where they stop](docs/screenshots/insights.png) |

*Synthetic demo data. Every person, company and link is fictional.*

## How it was built

The product, the requirements, the filter rules, the scoring weights and the decisions above are mine, and I test every change in daily use. Claude Code wrote much of the code as an AI pair programmer.

## Use it for your own search

Requirements: **Python 3.9 or newer** (CI runs 3.9 and 3.12; used daily on macOS). Nothing to install for the app itself.

```bash
git clone https://github.com/cccjoshua/internship-tracker.git
cd internship-tracker
python3 server.py                      # opens http://127.0.0.1:8765, data in ./data
```

Then, in about ten minutes:

1. **Profile.** Fill in *What I am looking for* (term, regions, degree level, target tracks) and *Work authorization*. The feed filters and every score read these.
2. **Your facts.** Add education, experience and projects with one bullet per point, then press *Confirm* on each point you can defend in an interview. Only confirmed points reach a tailored resume.
3. **Listings.** The first refresh runs on start and then every 2 hours. Save the jobs you want to work on.
4. **Claude (optional).** Paste an Anthropic API key in *Settings › Claude*, or sign in to Claude Code to use a Claude Pro plan. Without Claude, everything except Analyze, Tailor, Cover letter and Rewrite works.

Options: `--port 9000`, `--data /path/to/folder`, `--no-browser`, `--no-fetch` (no background refresh), `--demo` (synthetic data, stubbed Claude). `python3 jobs.py` lists, shows and opens listings from the terminal.

### Try it with demo data (no API key, no cost)

```bash
python3 server.py --demo                       # a fresh temporary folder each time
python3 server.py --demo --data demo-data      # or keep the demo in ./demo-data
```

`--demo` writes synthetic data (`scripts/make_demo_data.py`), turns the background refresh off and replaces every Claude call with a local answer, with a banner on the page. The demo cannot reach the paid API, and your real `data/` folder is never touched.

### Add the Chrome extension (optional)

It adds the posting you are looking at in one press. With its two switches on, it also recognizes internships on 25 job sites, records an application when you submit it, and updates an application from the email you open, with Undo.

Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and select the `extension/` folder. Details, supported sites and permissions: [extension/README.md](extension/README.md).

### Start automatically on macOS (optional)

Double-click **`install.command`** in Finder. It checks for Python 3.9+, sets the tracker to start at login (a LaunchAgent), and opens it. **`uninstall.command`** stops that again; your `data/` folder is never touched. If macOS says the file is from an unidentified developer, right-click it and choose *Open*. On a Mac without Python, the first `python3` asks to install the Command Line Tools; accept, or install Python from python.org.

Or do the same by hand:

Copy [scripts/launchagent.plist](scripts/launchagent.plist), replace `REPO` with the full path of your clone, and load it:

```bash
sed "s#REPO#$PWD#g" scripts/launchagent.plist > ~/Library/LaunchAgents/local.internship-tracker.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.internship-tracker.plist
launchctl kickstart -k gui/$(id -u)/local.internship-tracker      # restart after an update
launchctl bootout   gui/$(id -u)/local.internship-tracker         # stop and unload
```

Under launchd the server exits when its own code changes, so launchd restarts it with the new code.

### Use it as a Mac app (optional)

With the server running, install the page as an app: in **Safari**, *File › Add to Dock…*; in **Chrome**, the install icon at the right end of the address bar. It then opens in its own window with a Dock icon and a Dock badge for what is due within 3 days, and shortcuts such as ⌘N and ⌘1–⌘7 reach the app instead of the browser. Press `?` in the app for every shortcut.

## Claude (optional)

Without Claude, everything except the four Claude buttons still works: listings, estimated match, tracking, the starting resumes, editing, export and checklists.

| Button | Default model | Sent to Claude | Typical cost |
|---|---|---|---|
| Analyze posting | Haiku 5.5 | posting text with EEO/benefits boilerplate removed (≤ 14K characters) | ≈ $0.001 |
| Tailor resume | Sonnet 5.6 | confirmed Profile facts (no name or contact details), resume rules, the job analysis, optional 6K-character excerpt | ≈ $0.04 |
| Cover letter | Sonnet 5.6 | the same Profile block, letter rules and your past letters (style only, with name, email, phone, links and address removed), the job analysis | ≈ $0.03 |
| Rewrite one bullet or paragraph | Haiku 5.5 | that text, the Profile points behind it, the job keywords | < $0.001 |

- **Prices.** Per million tokens: Haiku 5.5 $0.10 in / $0.50 out (prompts up to 100K tokens), Sonnet 5.6 and 5.5 $2 / $10, Opus 5.5 $4 / $20. Source: [platform.claude.com pricing](https://platform.claude.com/docs/en/about-claude/pricing), checked 2026-12-23. Costs shown in the app are **estimates** from token counts and this table, not invoices.
- **Model.** Sonnet 5.6 thinks before it answers, and that counts as output, so a draft can cost more than the typical figure above. If your key or plan cannot use it, the app asks Sonnet 5.5 instead and says so. The model is a choice in *Settings › Claude*.
- **Budget.** The monthly budget is this app's own limit, not an Anthropic billing cap. Before every API call, recorded spend plus calls in progress plus the new call's worst case (the full output limit) must fit, so parallel calls can't overshoot. `0` means no limit.
- **Claude Pro via Claude Code** can run tailoring and letters on your plan instead of the API. It runs `claude -p --safe-mode --tools "" --no-session-persistence` in an empty temporary folder, without `ANTHROPIC_API_KEY`. **Falling back to the API is off by default**, because it bills per token. Turn it on in Settings if you want it.
- **Outputs are checked on the server.** Answers are reshaped to the expected structure, cited fact IDs must exist, and sentences are fact-checked. Posting text is treated as data, never as instructions.
- **Tested without spending.** The automated tests use a stubbed Claude. Changes to a prompt are tried by hand on a real posting before a release.

## Your data

Everything lives in `data/` (git-ignored). Use `--data` to keep it somewhere else.

| Path | Contents |
|---|---|
| `tracker.json` | applications, settings, dismissed listings (written by the page; revision-checked, merged field by field when two tabs edit) |
| `listings.json` | the latest refresh (written only by the refresh, so it can never overwrite your edits) |
| `profile.json` | your facts; earlier versions in `backups/profile/` |
| `resumes/`, `letters/` | drafts, up to 25 versions per job, export records |
| `exports/` | every exported file, named `<your name>__<job>-<kind>-<content hash>`, so nothing is overwritten |
| `ai/` | posting text and analysis per job, usage ledger, model settings |
| `secrets.json` | API key off a Mac (file mode 600). On a Mac the key is in the Keychain (*Internship Tracker - Anthropic API key*), and a key already in this file moves there. `ANTHROPIC_API_KEY` also works |
| `backups/` | tracker backups (all for 3 days, then daily for 60 days); `backups/corrupt/` keeps any file that could not be read |

Safety measures:
- The server listens on 127.0.0.1 only and checks the Host header (DNS rebinding) and the Origin (cross-site writes).
- It serves only the app's own files and follows posting links only to public http(s) addresses, including after redirects.
- A data file that can't be parsed is copied aside and **never overwritten**. Saves stop with an error until you restore a backup.
- Jobs from the Chrome extension are queued, and the server removes one from the queue only after `tracker.json` contains it.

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
- `submit.e2e.js` loads the real extension: postings, emails, submitted applications, Undo, and an accessibility scan of every popup state.
- The end-to-end test runs this flow: search → save → analyze → tailor → edit → switch jobs mid-save → cover letter → review → export .docx/.pdf → edit after export → mark applied → reload.
- GitHub Actions (`.github/workflows/tests.yml`) runs these without secrets or network data, in Chromium and in WebKit.

## Architecture

```
server.py          local HTTP server: the page, revisioned saves, backups, corrupt-file protection, calendar feed, refresh scheduler, API
fetcher.py         feed download, Profile-driven filters, sponsorship wording and H-1B/LCA evidence, dedup, the same score as the page
ai.py              Claude calls (API, Claude Code or stub), prompts, output validation, budget, documents and export records
resume_export.py   .docx and .pdf from one layout; one-page fit; ATS check on the PDF's text layer
clips.py, jobs.py  the Chrome extension's queue; a terminal list / show / open / fetch
mailread.py        what an email you open says about an application (rules only, nothing stored)
fullbackup.py      the full backup .zip and its restore (never the API key)
search.py, safeio.py  hidden-listings search; atomic file writes

web/               the page: plain scripts in load order, no framework, no build step
  internship-tracker.html   shell; styles.css   one stylesheet, design tokens on :root (light and dark)
  core.js           priority score, fit and eligibility, keyword coverage, fact checks, three-way merge (pure, unit-tested)
  app/              base (state, storage, helpers), dashboard, agenda, back navigation, contacts, insights, applications, listings, settings,
                    render, dialogs, events, boot
  studio/           profile, profile-page, jobs, job-panels, job-page (analyze, resume, cover letter, apply),
                    actions, prepare (several drafts in one go), settings, events, documents, register
  search.js, palette.js, tour.js   ⌘K search and the guided tour

extension/         the Chrome extension (Manifest V3)
scripts/           demo data, the online demo, screenshots, demo GIF, scans (accessibility, overflow, links, button feedback), macOS LaunchAgent
tests/             unit, regression, fixture, parity, browser end-to-end and extension tests
docs/              case study, features, design system, product brief, release notes
```

## Limitations

- **PDF fonts.** The PDF export uses the standard Times/Helvetica fonts. It refuses text they can't show (Chinese, Japanese, emoji) rather than printing "?". Use `.docx` for those. Accented Latin letters work in both formats.
- **Layout.** Line breaks match between the preview, `.docx` and `.pdf` because they share font metrics, but Word, Pages and other viewers may still differ slightly. Text in the PDF is selectable. ATS compatibility is not guaranteed.
- **Accessibility.** axe-core reports no WCAG 2.2 A/AA violations on 12 views in light, dark and increased contrast, or on the extension's popup. That is an automated scan with keyboard spot checks. No one has tested it with VoiceOver, and WebKit runs in CI, not Safari on a Mac.
- **Extension.** It reads English emails and the page layouts of the listed sites; a redesign of a site can break its reader until it is updated. It is loaded by hand, not from the Chrome Web Store.
- **Data sources.** Listing data depends on the public SimplifyJobs feed and on each employer's page. Eligibility is only as good as the posting's wording and your Profile answers.
- **Outcome stats.** "Score vs. outcomes" is descriptive and doesn't predict interviews or offers.

## Licenses

- Dev only: Playwright (Apache-2.0).
- The project itself: [MIT](LICENSE).
