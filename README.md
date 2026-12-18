# Internship Tracker

**A local internship search assistant I built for my own Summer 2027 search. It ranks postings by rules I can explain, checks whether I am eligible before I spend time on a posting, and tailors a one-page resume from facts I have confirmed.**

[![tests](https://github.com/cccjoshua/internship-tracker/actions/workflows/tests.yml/badge.svg)](https://github.com/cccjoshua/internship-tracker/actions/workflows/tests.yml)
Python standard library · vanilla JavaScript · Chrome extension (Manifest V3) · optional Claude API · no build step, no account, no cloud database

![A short tour: today's queue, ranked listings, eligibility and fit for one job, the resume editor, insights](docs/demo.gif)

**Try it in 30 seconds** (Python 3.9+, nothing to install, no API key):

```bash
git clone https://github.com/cccjoshua/internship-tracker.git && cd internship-tracker
python3 server.py --demo        # synthetic data in a temporary folder, Claude answers stubbed, opens http://127.0.0.1:8766
```

## Why I built it

I am an international MS student. Every application took the same four detours: find postings that fit my degree and dates, check whether the employer would ever sponsor a visa, read what the role asks for, and rewrite my resume for it. Job boards sort by date and my Notion tracker got messy. I wanted one place that answers "what should I apply to today, and what do I send?" without guessing about me.

I use it every day: 99 applications tracked, 66 sent (Dec 17, 2026).

## Four ideas

**1. Find.** Every 2 hours the server pulls the public [SimplifyJobs](https://github.com/SimplifyJobs) feed (18,000+ listings) and keeps the ones that fit my Profile: Summer 2027, U.S., my degree level, my target fields, no citizenship-only roles. That leaves about 100. A Chrome extension adds a posting from any other career site in one click.

**2. Rank without AI.** A 0–100 listing priority with weights I chose: skill overlap 35, recency 25, role fit 20, location 10, sponsorship evidence 10. Each listing shows its breakdown. My first weights (Oct 2026) gave role fit 30 and degree 5, but after the feed's filters those two were nearly the same on every listing, so in December I moved the weight to skills and recency. The formula runs the same in the browser and the terminal, and a parity test checks that.

**3. Eligibility ≠ fit.** Claude reads a posting once and returns its requirements with quotes. The app then judges eligibility (degree, graduation window, CPT/OPT, sponsorship, citizenship) apart from fit, so a 90% skills match cannot hide a citizenship requirement. A requirement the posting does not state is left out of the fit score, not counted as a gap.

**4. Truthful tailoring.** The resume writer sees only facts I have confirmed in my Profile. Every bullet cites the fact behind it, and the app flags numbers, tools or "led" claims those facts do not contain. Before export, an ATS check reads the PDF's text layer the way a parser does.

Everything else (work authorization checks for F-1 students, contacts, follow-ups, Insights) is listed in [docs/FEATURES.md](docs/FEATURES.md).

| | |
|---|---|
| ![New listings with the priority breakdown](docs/screenshots/listings.png) | ![Eligibility and fit for one job](docs/screenshots/job-fit.png) |
| ![Not eligible, dark mode](docs/screenshots/job-not-eligible-dark.png) | ![Resume editor: edit on the left, the exact export on the right](docs/screenshots/resume-editor.png) |

*Screenshots use the synthetic demo data in `scripts/make_demo_data.py`. Every person, company and link in them is fictional.*

## How it evolved

| Version | What it was | Why it changed |
|---|---|---|
| v1 · Sep 2026 | A Python scraper of the SimplifyJobs feed writing into Notion | I still filtered every posting by hand |
| v2 · Sep–Oct 2026 | A scheduled AI agent with MCP connectors filtering listings into Notion | Notion got too cluttered to decide quickly, and every run cost tokens |
| v3 · Oct 27, 2026 → | This app: rules rank, Claude reads and drafts | Ranking is free and repeatable; Claude is used only where it adds something |

In v1.0 I also removed features I could not defend: an expected-salary formula, a monthly salary-site check that was three quarters of my API spend, and small-sample statistics in Insights. [CHANGELOG.md](CHANGELOG.md) has the milestones and [docs/CASE_STUDY.md](docs/CASE_STUDY.md) the decisions and trade-offs.

## How it was built

I designed the product, wrote the requirements, chose the filter rules and scoring weights, and test every change in daily use. Claude Code wrote much of the code with me as an AI pair programmer; I reviewed each change. Design notes: [docs/PRODUCT.md](docs/PRODUCT.md) and [docs/DESIGN.md](docs/DESIGN.md).

**Cost.** Every Claude call is a button with a cost estimate, checked against a monthly budget before it runs. Through Dec 17, 2026: 175 calls for about $0.78 in API fees; resume tailoring and cover letters (59 calls) ran on my Claude Pro plan at no API cost.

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

Without Claude, everything except the four Claude buttons still works: listings, priority, tracking, the master resume, editing, export and checklists.

| Button | Default model | Sent to Claude | Typical cost |
|---|---|---|---|
| Analyze posting | Haiku 5.5 | posting text with EEO/benefits boilerplate removed (≤ 14K characters) | ≈ $0.001 |
| Tailor resume | Sonnet 5.5 | confirmed Profile facts (no contact details), resume rules, the job analysis, optional 6K-character excerpt | ≈ $0.04 |
| Cover letter | Sonnet 5.5 | the same Profile block, letter rules and your past letters (style only), the job analysis | ≈ $0.03 |
| Rewrite one bullet or paragraph | Haiku 5.5 | that text, its source facts, the job keywords | < $0.001 |

- **Prices.** Per million tokens: Haiku 5.5 $0.10 in / $0.50 out (prompts up to 100K tokens), Sonnet 5.5 $2 / $10, Opus 5.5 $4 / $20. Source: [platform.claude.com pricing](https://platform.claude.com/docs/en/about-claude/pricing), checked 2026-10-31. Costs shown in the app are **estimates** from token counts and this table, not invoices.
- **Budget.** The monthly budget is this app's own limit, not an Anthropic billing cap. Before every API call, recorded spend plus calls in progress plus the new call's worst case (the full output limit) must fit, so parallel calls can't overshoot. `0` means no limit.
- **Claude Pro via Claude Code** can run tailoring and letters on your plan instead of the API. It runs `claude -p --safe-mode --tools "" --no-session-persistence` in an empty temporary folder, without `ANTHROPIC_API_KEY`. **Falling back to the API is off by default**, because it bills per token. Turn it on in Settings if you want it.
- **Outputs are checked on the server.** Answers are reshaped to the expected structure, cited fact IDs must exist, and sentences are fact-checked. Posting text is treated as data, never as instructions.
- **Not verified.** These changes were tested with a stubbed Claude, not with a paid call.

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
node --test tests/core.test.js tests/regressions.test.js tests/fixtures.test.js
npm ci && npx playwright install chromium      # once, for the browser tests
tests/e2e/run.sh                               # full flow in Chromium on throwaway demo data with stubbed Claude
npm run test:a11y                              # axe-core WCAG 2.2 AA scan of 12 views in Light, Dark and Increase Contrast
```

- `tests/fixtures/jobs.json` is a fixed set of synthetic postings: eligible, weak, ineligible for five different reasons, and too thin to score. Its labels are provisional judgments written during the review. Tests check verdicts, ranking order, score ranges, monotonicity and determinism.
- The end-to-end test runs this flow: search → save → analyze → tailor → edit → switch jobs mid-save → cover letter → review → export .docx/.pdf → edit after export → mark applied → reload.
- GitHub Actions (`.github/workflows/tests.yml`) runs all of these without secrets or network data.

## Architecture

```
server.py          local HTTP server: the page, revisioned saves, backups, corrupt-file protection, calendar feed, refresh scheduler, API
fetcher.py         feed download, Profile-driven filters, sponsorship wording and H-1B/LCA evidence, dedup, the same score as the page
ai.py              Claude calls (API, Claude Code or stub), prompts, output validation, budget, documents and export records
resume_export.py   .docx and .pdf from one layout; one-page fit; ATS check on the PDF's text layer
clips.py, jobs.py  the Chrome extension's queue; a terminal list / show / open / fetch
search.py, safeio.py  hidden-listings search; atomic file writes

web/               the page: plain scripts in load order, no framework, no build step
  internship-tracker.html   shell; styles.css   one stylesheet, design tokens on :root (light and dark)
  core.js           priority score, fit and eligibility, keyword coverage, fact checks, three-way merge (pure, unit-tested)
  app/              base (state, storage, helpers), dashboard, contacts, insights, applications, listings, settings,
                    render, dialogs, events, boot
  studio/           profile, profile-page, jobs, job-panels, job-page (analyze, resume, cover letter, apply),
                    actions, settings, events, documents, register
  search.js, palette.js, tour.js   ⌘K search and the guided tour

extension/         Tracker Clipper (Chrome, Manifest V3)
scripts/           demo data, screenshots, demo GIF, accessibility scan, macOS LaunchAgent
tests/             unit, regression, fixture, parity, browser end-to-end and extension tests
docs/              case study, features, design system, product brief, release notes
```

## Limitations

- **PDF fonts.** The PDF export uses the standard Times/Helvetica fonts. It refuses text they can't show (Chinese, Japanese, emoji) rather than printing "?". Use `.docx` for those. Accented Latin letters work in both formats.
- **Layout.** Line breaks match between the preview, `.docx` and `.pdf` because they share font metrics, but Word, Pages and other viewers may still differ slightly. Text in the PDF is selectable. No ATS compatibility is guaranteed.
- **Accessibility.** axe-core reports no WCAG 2.2 A/AA violations on the main pages at 1440, 768 and 390 px in light and dark mode. Keyboard paths were spot-checked. This is not a full WCAG audit, and Safari/WebKit was not tested in this review.
- **Data sources.** Listing data depends on the public SimplifyJobs feed and on each employer's page. Eligibility is only as good as the posting's wording and your Profile answers.
- **Outcome stats.** "Score vs. outcomes" is descriptive and doesn't predict interviews or offers.

## Licenses

- Dev only: Playwright (Apache-2.0).
- The project itself: [MIT](LICENSE).
