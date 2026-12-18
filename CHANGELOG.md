# Changelog

Milestones, newest first. Every commit is in the git log, and the day-by-day notes are archived in [docs/release-notes-2026.md](docs/release-notes-2026.md).

## 1.3 · Launch review (Dec 18, 2026)

- Importing a DOL quarter or a USCIS file now shows its progress in place: a disabled button with a running timer while it reads (a second import waits), then the result or the error with a Try again button. Closing the window mid-import asks first.
- Insights has a **Pay** card: the lowest, middle and highest hourly pay of what you sent (with the monthly equivalent), pay bands with how many moved forward, and an above-vs-below-middle comparison once 6 applications with pay have a result. Applications without listed pay are counted and left out.
- The "Where you stand" line now starts from your own numbers ("3 of 5 applications have not moved past the resume screen yet") before the one thing that helps most at that step.
- Type is one step calmer: 15 px body, 13 px captions, 18 px card titles, 28 px page titles; tight line heights left over from the old scale are now about 1.4.
- The server sends a Content-Security-Policy (only its own scripts, no framing), X-Frame-Options, Permissions-Policy and Cross-Origin-Opener-Policy with the page; the last inline script moved to `loadcheck.js`. A bug in one request now answers with a readable 500 instead of a dropped connection.
- WCAG 2.2 checks beyond axe: every click target is at least 24 × 24 px or well spaced (2.5.8), and the sticky top bar never covers the focused control (2.4.11).
- Small fixes: the current job step is tinted like the current page; the Profile "To confirm" list no longer leaves a gap on phones; section titles stop wrapping at 320 px; the demo banner fits one line; dark-mode step numbers use the right ink.
- `docs/social-preview.png` (1280 × 640) for links to the repository, drawn by `scripts/social-preview.js`.

## 1.2 · Mist Blue (Dec 18, 2026)

- New app icon: a mist-blue folder holding a resume, with an ice-blue clip that forms a check. It is the favicon, the home-screen icon, the 40 px mark beside the name (with 2x and 3x versions) and the Chrome extension icon; the extension popup uses the same colors. The server now serves the PNG, ICO and manifest files and nothing else new.
- One palette across every page: cool gray page, white cards, steel-blue actions, green only for interview, offer and moved forward, amber only for deadlines. Interview is no longer purple.
- Flat surfaces: 1 px card borders instead of shadows, a solid sidebar, solid menus and palette. No glass blur.
- Type follows one scale: 30 px page titles, 19 px card titles, 16 px body, 14 px captions. The filled action button is 44 px tall.
- Under 950 px the sidebar becomes a top bar with a Menu button (Esc or a choice closes it), replacing the floating phone tab bar; content goes to one column with 16 px margins.
- Dashboard: Today's queue and Needs attention at 1.7 : 1; the goal strip stays on one row down to 768 px.
- Checked at 1440, 1024, 768, 390 and 320 px in light and dark with no sideways scrolling; axe-core still finds 0 WCAG 2.2 AA issues. Screenshots in the README are regenerated.

## 1.1 · Insights anyone can read (Dec 18, 2026)

- Insights is four cards: **Where you stand** (sent, moved forward, did not move on, waiting: four numbers that add up, and one line on what to do), **Weekly pace** (the chart, the goal and the next four weeks in one sentence), **Where applications stop** (one share per step) and **Waiting for a reply**.
- One name per outcome everywhere: Moved forward, Rejected, No reply, Waiting. "Decided" and "too early to tell" are gone; definitions moved under *About these numbers*.
- The separate Plan card and the Results row of five tiles were folded into the summary and the pace sentence.
- Waiting-for-a-reply bars are Applied blue on a pale track (orange past your follow-up mark, red past your close mark), so a 1 and a 0 no longer look alike.
- The phone shows the summary as a 2 × 2 grid.
- Fix: the page now starts after every script has loaded. On a slow load the app could start before the Profile and job-page code had arrived, and Profile stayed on "Loading your profile…".

## 1.0 · Focus (Dec 17, 2026)

I cut what I could not defend in an interview.

- Removed the monthly salary-site check. It ran Claude with web search, and 6 calls cost $0.60, about three quarters of all my API spend.
- Removed the expected-salary formula (aim 70% up the range, "likely offer", estimates from other postings). Its adjustments were rules of thumb. The Apply step now shows only the pay the posting states, per hour and per month, with "flexible" when it states none.
- Moved E-Verify, H-1B cap, the after-the-internship rating and DOL wage levels into one collapsed *Work authorization* card.
- Removed the Insights sections built on small-sample statistics (95% intervals, Fisher's test, Spearman's ρ). With a few dozen decided applications they mostly said "not enough data". Results, weekly pace, waiting replies, the plan and the funnel stay.
- Dashboard: today's queue and what needs attention only; the Results panel and the "Needs you" count (duplicates) left.
- New listings: an analyzed job's preview leads with its Fit, so the number matches its ring; the Watchlist moved below the listings, folded.
- Smaller fixes: no empty Visa column, one card instead of two empty ones for a job added by hand, a Settings switch whose label had split in two, and a stale line on Contacts.
- The sidebar takes the season from your Profile, so the app works for any year.
- Repository: the page moved to `web/`, the design notes to `docs/`, a LaunchAgent template to `scripts/`, and internal review notes and a one-off migration script were removed.
- Code: `app.js` and `studio.js` (about 3,000 lines each) split into 21 page-sized files under `web/app/` and `web/studio/`; two stylesheets with dated override layers became one `styles.css`, with 592 always-overridden declarations removed. Screenshots of every view are pixel-identical before and after.
- Settings: Score vs. outcomes moved into Scoring. Apply: when the posting states no pay, Expected salary is one row. Insights shows counts, not dashes, before rates are available. The job page's Analyze step explains itself in one sentence.
- Insights: the funnel uses the stage colors (Applied blue, Assessment and Interview indigo, Offer green), the same as the weekly chart and the board.
- Dashboard: an empty queue links to New listings; a quiet Needs attention says what will show there.
- `styles.css` keeps short comments that say why a rule exists (dates and version numbers removed).
- `docs/DESIGN.md` rewritten as a design system (color, type, shape, components, writing, accessibility).
- Shorter README with setup steps for your own search; the full feature list moved to [docs/FEATURES.md](docs/FEATURES.md).

## 0.9 · Apply kit and follow-ups (Dec 12–17, 2026)

- Contacts and referrals, a company watchlist, and follow-up emails grouped by company, each with one proof sentence from a confirmed Profile fact.
- Written answers ("Why this company?") as their own card, built on a reason you give.
- An ATS check on every exported resume: it reads the PDF's text layer the way a parser does (one column, standard headings, contact details in the body, 10 pt or more, one page).
- Applications open in a preview beside the list, where status, next step and notes are edited in place.
- An accessibility check (`npm run test:a11y`): axe-core scans 12 views in light, dark and Increase Contrast.

## 0.8 · Public release (Dec 11, 2026)

- Published on GitHub with a demo mode (`--demo`: synthetic data, stubbed Claude, no API key).
- Work authorization for F-1 students: legal-name lookup of sponsorship records, E-Verify and H-1B cap per employer, a CPT/OPT/STEM OPT timeline, and ready answers for the work-authorization questions on forms.
- A full design and accessibility review of every view on desktop and phone, light and dark.
- Tests run in GitHub Actions without secrets: unit, regression, Python–JavaScript parity and a Playwright end-to-end flow.

## 0.5 · Scoring v2 (Dec 10, 2026)

- Re-weighted the listing priority. After the feed's own filters, role fit and degree were nearly the same on every listing, so they could not rank anything. New weights: skill overlap 35, recency 25, role fit 20, location 10, sponsorship evidence 10; degree level became a filter.
- "Apply now" became relative (the top 15% of today's eligible listings) and needs skill evidence; freshness alone is not enough.
- One score per job: once a posting is analyzed, its Fit replaces the listing priority everywhere.
- Jobs saved from the Chrome extension are scored like feed listings.

## 0.4 · Truthful resumes (Nov 6–7, 2026)

- Tailoring cites the Profile fact behind every bullet and flags numbers, years or tools the facts do not contain.
- A resume score (match, impact, clarity, format, truth) and a Data check for missing or contradictory records.
- Marking a job applied freezes the resume that was sent.
- Better employer-name matching for USCIS H-1B data, and import of Department of Labor LCA filings.

## 0.3 · Claude and a native look (Nov 1–2, 2026)

- A macOS-style redesign with a written design system ([docs/DESIGN.md](docs/DESIGN.md)).
- The Chrome extension (Manifest V3) that saves a posting from any career site.
- Claude reads a posting into structured requirements with quotes; eligibility and fit are computed locally from that. Resume tailoring and cover letters, with a monthly budget and cost estimates, and Claude Pro through Claude Code as an alternative to the API.
- Server hardening: host and origin checks, safe link following, revision-checked saves, protection for unreadable files.

## 0.1 · Local tracker (Oct 27–28, 2026)

- A local single-page tracker on a Python standard-library server.
- A SimplifyJobs refresh every 2 hours with Profile-driven filters, H-1B approval counts and a 0–100 priority; a terminal CLI with the same formula.
- 22 applications migrated from Notion.

## Before this repository (Sep–Oct 2026)

- v1: a Python scraper of the SimplifyJobs feed writing into a Notion database.
- v2: a scheduled AI agent with MCP connectors filtering listings into Notion. Replaced because the Notion layout got too cluttered and every run cost tokens.
