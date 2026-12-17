# Release notes, Oct 27 – Dec 17, 2026 (archive)

The day-by-day notes written while building. The short version is [CHANGELOG.md](../../CHANGELOG.md).

How the Internship Tracker grew, grouped by milestone. Dates are when the work landed in this repository.

## Before this repository (Sep–Oct 2026)
- **v1:** a Python scraper of the SimplifyJobs feed writing into a Notion database.
- **v2:** a scheduled AI agent with MCP connectors that filtered listings by my criteria into Notion. Replaced because the Notion layout became too cluttered and every run cost tokens.

## 0.28.0 · Pay you can check (Dec 17, 2026)
- **Market figures stay current on their own.** Once a month the server asks Claude, with web search, for this season's intern pay per track (Indeed, Glassdoor, Payscale, Salary.com, ZipRecruiter, Levels.fyi, NACE). A figure is kept only when its page really appeared in the search results, with its link and the date the page gives; a track with nothing checkable keeps its previous figures. About $0.10 a check (8 searches), within the monthly budget; one attempt a day at most, so a failure never loops. Settings › Claude: switch and "Check again". The first check (Dec 17) cost $0.096.
- **The live market from postings:** every posting the tracker has analyzed, per track (middle half), updates whenever another one is analyzed.
- **Insights › Pay is traceable:** each posting you sent is a tick on the hourly axis, all analyzed postings are a light blue band, the salary sites a gray line. Select a track to see every posting behind it: pay as written, per hour, your target, what you gave, and for each one not counted, why (no pay stated, another currency, over $150 an hour). Download pay data (.csv) has the same rows.
- **Likely offer** beside your target: from a quarter of the way up each range to its middle, since most hires are paid below the middle of a posted range (Glassdoor). "You asked" shows its answers, not a median, until there are 5.
- **Apply › Expected salary** says where each line comes from: the pay as written (and when it was read), the salary sites (and when they were checked), the likely offer, and "How this was worked out", a table of the steps that set the answer (middle 50%, Master's +15% with its source, internship +5%, the result).
- Buttons that are working or unavailable are gray, never a faded blue. While pasted text is being analyzed, its button reads "Analyzing…" and cannot be pressed again (nor can Analyze start twice); the paste link hides while an analysis runs, and a failed analysis offers Paste the description as a button.

## 0.27.0 · Expected salary, and Analyze that always answers (Dec 17, 2026)
- **Expected salary** card in the Apply step: the number to put in a form's pay box, with its basis named the way LinkedIn and Glassdoor label pay. From the posting when it states pay (blue range); else your analyzed postings at the same company; else an estimate (gray, "~") from 5 or more analyzed postings of the same track, never from a handful. Everything is compared per hour, with the monthly figure beside it, as Levels.fyi shows intern pay.
- Where to aim: the middle of the range, about 70% up for a Master's student with a past internship, the posting's own Master's rate when it sets one, never above the top or below the minimum in Profile › Pay expectations. A single posted rate is asked for as written. Answers to copy: the number per hour (and per month or year when the posting uses that), and a text-box sentence that keeps "flexible". Record it as the application's new **Expected pay you gave** field (also in the application sheet, CSV export/import, and the Offers table: "you asked $47/hr").
- Analysis reads pay as numbers: Claude's analysis now returns `payRange` (min, max, unit, currency, degree tier) beside the pay text. Older analyses are read from their text by `C.parsePay` (hourly, monthly, yearly, per-location and per-degree ranges, CAD), so no re-analysis is needed. Job facts shows yearly or monthly pay as an hourly figure with a link to the guide.
- Pay is never trimmed away: "base pay range", "USD annually", "stipend" and "wage" sentences survive the boilerplate filter, and when a long posting hits the length cap its pay sentences are kept.
- **Insights › Pay**: what the postings you applied to pay, per track on one hourly axis: each posting a dot, the middle half in blue (from 5 postings), the salary sites' range as a gray band, your target (what the guide suggests for you) and what you asked. Tiles: typical posted pay, the market for your mix of tracks, your target, what you asked, what you were offered.
- **Market reference** from salary sites, labelled and dated, never blended into one number: Levels.fyi, Indeed, Payscale, Salary.com, ZipRecruiter and NACE (checked Dec 17, 2026; `C.PAY_MARKET`, overridable as `settings.payMarket`). The Apply card shows the market band under the posted range ("this posting is above it") and links to the company on Levels.fyi. Levels.fyi's own data needs a signed-in account (its MCP server answers 401 without one), so it is linked, not fetched.
- The Apply card is quieter: the reasons, notes and similar postings fold under "Why $42/hr".
- Fix: Analyze failed every time on amazon.jobs (and any site that compresses its pages unasked): the compressed bytes read as "site code, not the job description". Pages are now decompressed.
- Tests run clean on a Mac: the new-match notification test no longer pops a real notification or fails there, and the extension test is skipped (with the install command) when Playwright's browser is missing.
- Fix: a job whose analysis failed stayed in Applications › To apply's "Analyze N" button, so clicking it repeated the failure with only a passing toast. It now leaves the button, and a notice under the section header names the job, says why, and has **Paste the description** (opens the job's paste box, focused).

## 0.26.0 · Follow-ups that can be sent (Dec 15, 2026)
- Needs attention groups follow-ups by company (one message covers every role there) and shows today's three most useful; the rest are behind Show all. Ranked by fit, by whether you have someone to write to, and by how long it has been quiet.
- One action per follow-up, chosen by the situation: "Email <name>" when a contact has an email (review, then Open in Mail); "Find a recruiter ↗" (LinkedIn search for recruiters at the company and your school) when you have nobody; "Close as no response" after 30 quiet days or a follow-up that went unanswered. The ··· menu has preview, followed up today, snooze, close, add a contact and open.
- The message is specific and short (under 90 words): the role(s), when you applied, the posting's job ID when its link has one, and one proof sentence from a confirmed Profile bullet that shows a required skill of the posting (unconfirmed points are never used; entries best for the job's track come first). No placeholder to fill in, no stock phrases. A LinkedIn note of 300 characters or less comes with it.
- Preview and edit before sending; after you copy or open it, "Mark followed up" logs it in the same dialog.
- Batch: "Mark N followed up" for the ones still worth a message, "Close N quiet ones" for the rest (Undo for both).
- Insights compares followed-up applications with ones left 14+ days without a follow-up, once there are enough of each.

## 0.25.0 · Checked before it is sent (Dec 15, 2026)
- ATS check on every resume: each tailor, revise, edit and PDF export reads the PDF's own text layer the way a parser does and checks what can trip one (all text extracts, in reading order; one column; standard headings; email and phone in the body; one date format; no icons or emoji; body text 10 pt or more; one page), plus how much of the posting's keywords and required skills the page covers. Shown in Review › ATS check; the tailor and export messages say whether it passed.
- PDF text layer: a right-aligned date or location (and the text after a bullet) now starts with a real space, so extractors that join text runs read "Rice University Houston, TX", not "UniversityHouston".
- Listing estimates: a listing that names few skills no longer gets full skill marks (one skill of prior each way: 1 of 1 = 0.67, 8 of 9 = 0.82). Once 8 or more analyzed jobs have both numbers, estimates shift by the median gap to your Fit (capped at ±15), so the two scales line up.
- Needs attention: each follow-up shows one action (Copy email); Followed up, Snooze and Open are in its ··· menu; "Mark all N followed up" logs them in one step (Undo available).
- Unread postings: a listing whose page did not load says it retries at the next refresh (up to 3 times a day), then links to the job page to paste the description. Batch Analyze retries rate-limit and server errors once before reporting a posting as unreadable.
- Mac notification when a refresh finds new strong matches (at or above your Top score, workable without a foreign permit); Settings › Listings feed turns it off.
- While Claude works (analyze, tailor, revise, cover letter, written answers): a placeholder shaped like the result, the likely stage and the seconds so far, instead of a button that only says "Writing…".

## 0.24.3 · Review fixes (Dec 15, 2026)
- A job abroad that needs a work permit you do not have is never "Apply now": relative mode's top-15% cut had let two Canada-only roles into Top priority and Today's queue.
- Your own reason for a company is written once per job and shared by the cover letter ("Why this company") and the Why <company> answer; editing either updates both.
- A listing row shows its pay as the posting states it, once the posting has been analyzed.

## 0.24.2 · The chart right under the numbers (Dec 15, 2026)
- Insights order: Results, then Applications by week sent (pace and outcomes in one chart), then Waiting for a reply, Plan and what is linked to progress.

## 0.24.1 · Written answers, a card of their own (Dec 14, 2026)
- "Why <company>?" moves out of the copy-and-paste answers into its own card, Written answers, in the Apply step's left column under your application kit: writing is a different task from copying profile facts.
- The question is the block's title, edited in place to match the form. "+ Add your own reason" opens the optional line only when you want it; length is a compact 100 · 150 · 250 control beside the one primary button.
- Once an answer exists the settings fold away: the answer, its word count, Copy and Write again are what is left.
- "+ Add question" adds Why this role?, a project you are proud of, or what you hope to learn, each written the same way. Answers are kept with the application (an earlier "Why" answer carries over).

## 0.24.0 · People before applications (Dec 14, 2026)
- "Add contact" opens a form straight away; the application is an optional field (pre-filled when the company has exactly one open application). People with no application yet (a career-fair recruiter, an alum at a company with no opening) stay on the Contacts page, saved with your data, in backups and in Undo.
- Who could refer you: your Saved and Top priority companies with nobody on your list yet, each with a LinkedIn search for alumni of your school and an Add contact button. Shown on an empty Contacts page and under the table.
- A contact's "Follow up on" date shows in Dashboard › Needs attention for people without an application too (it already did for contacts inside an application).

## 0.23.0 · Insights that wait for evidence (Dec 14, 2026)
- Order follows what you can act on: Results, Waiting for a reply, Plan, Applications by week, then what is linked to progress.
- "Where applications stop" appears once any application gets past Sent; before that it was a column of empty bars.
- "What is linked to progress" shows no table while nothing has advanced (every group would read 0%): one line with the evidence (0 of N, likely under X%), the factors it will compare, and the action cards.
- The comparison table drops the rejected-share column, which read like a success rate next to the progress rate.
- Data quality and Scoring check move into "About these numbers", closed by default, with a new Raw data download: one row per sent application (outcome, dates, days to first reply and whether it was estimated, track, source, referral, tailoring, Fit, priority score), for analysis in Python, R or a spreadsheet.

## 0.22.1 · The form answers you actually paste (Dec 14, 2026)
- Work authorization is four short answers on one line each (Authorized? Yes · Sponsorship now or later? Yes · Citizen or PR? No · Visa status F-1), with a quiet note that is never copied.
- Longer answers for text boxes (explain your authorization, CPT for the internship, authorized until) are their own group, closed by default; the duplicate profile statement and the separate OPT line are folded in.
- Every row is question, answer, Copy; long answers wrap under their question.

## 0.22.0 · Why this company, in your words (Dec 14, 2026)
- Apply step › Short answers: "Why <company>?" written by Claude from the posting (and its company description), this job's resume and your own one-line reason, in the voice of your past letters. Pick about 100, 150 or 250 words; edit it in place (kept with the application); copy it.
- Same truth rules as the cover letter: facts about you only from your Profile, facts about the company only from the posting, no copied posting phrases, no stock praise. One automatic fixing pass when a draft breaks a rule; anything left is listed under the answer.
- Without your own reason the answer says so and asks for one line; if the posting cannot be read it answers from the role and tells you to paste the description.
- Uses the cover letter's model and provider (Claude Pro when set, so no API cost).

## 0.21.2 · Measured before guessed (Dec 14, 2026)
- Priority order puts an analyzed Fit before an estimate, then the higher score, in New listings and in Today's queue. An estimated 73 no longer outranks a measured 72: they are different rulers.
- New view: Deadline soonest (open deadlines, nearest first; the rest after, by priority). A listing with a deadline says "due Dec 23" on its row, bold within 7 days.
- Batch analyze says what it does: "Analyze top 8 of 33" for the next batch and "All 33" to clear a section (at most 60, about $0.12), with the same progress.

## 0.21.1 · One mark, one meaning (Dec 14, 2026)
- Board cards show the same score mark as every list (solid ring = Fit, dashed ring = estimate) instead of priority bars; your own "high priority" is a word chip.
- A job you already applied to offers "Record the resume you sent" first; tailoring is still there for interview prep.
- Application-form answers come in three groups (work authorization open; graduation and contact one click away); a website equal to GitHub is not listed twice; the CPT question says it is about the internship, not after graduation.
- One "Edit application" on the Apply step, in the page header.
- Settings › Goals says when the daily and weekly goals disagree, with a one-click fix.
- "N filtered out ›" reads as a link with its arrow after the words.
- Documents hides its filter bar until there is a document to filter.

## 0.21.0 · Estimates look like estimates (Dec 14, 2026)
- An estimated score is a dashed ring with no arc; a measured Fit keeps its solid ring with an arc. Same size, so rows line up.
- "Analyze N" sits in every listing section that has postings to read (New since the last refresh, Top priority, Worth a look, search results), open or closed.
- A skill list that does not fit ends in an ellipsis instead of a cut-off word.

## 0.20.4 · The letter on its own desk (Dec 14, 2026)
- The cover letter preview sits on the same gray canvas as the resume, so the page's edges and size are clear in light and dark.

## 0.20.3 · A weekly chart that explains itself (Dec 14, 2026)
- The axis rounds up to 2, 4, 10, 20… with room above the tallest bar, so its number never touches a gridline or a note.
- The legend names every color shown (Rejected, No reply after 30 days, Too early, and Assessment or interview when there is one) instead of pointing to Results.
- The goal label lives only in the legend, never on the plot.
- "How to read this chart" says heights are exact counts, colors settle after 30 days, and a resume-change marker is a hint, not proof.

## 0.20.2 · Analyze answers every click (Dec 14, 2026)
- Analyze reads up to three postings at a time, so five take about as long as two did.
- The header button counts progress ("Analyzing 2 of 5…") with a turning ring, and each row being read says "Analyzing".
- A click while a run is going, or after the list changed, gets a toast instead of doing nothing.
- Postings the site would not let us read leave the header's "Analyze N" for the session (their row keeps Analyze), so one button no longer retries the same failures.
- Tests: the a11y gate builds its demo data in a temp folder; the e2e flow waits for Profile to render.

## 0.20.1 · No statistic from a handful (Dec 14, 2026)
DESIGN.md §32.
- Typical reply time waits for 5 replies; the Results share bar waits for 10 applications and says the counts in words until then.
- "See the season ›" is a button; the rate tile reads "advanced", so the tiles line up; the off-scale goal note moved to the legend.

## 0.20.0 · Key requirements in Review (Dec 14, 2026)
DESIGN.md §31.
- **Key requirements → proof.** Review now lists the posting's deciding requirements and, for each, the bullet that proves it, or what to do: name it (you have it), back it with a bullet (only in Skills), or leave it out (not in your Profile). Bullets proving a requirement in the lower half of the page are flagged. Free: computed locally.

## 0.19.0 · Find it, fix it, move on (Dec 14, 2026)
DESIGN.md §30.
- **Click a line on the page, land on its field.** The editor now scrolls the field to the middle of the window (it used to stop at the bottom edge), focuses it and outlines it in blue.
- **Suggest a fix, right in Review.** Each bullet fix in Biggest gains writes 3 options from that bullet's source facts; one click uses it, with Undo. Options that fail the fact check are never the suggested one.
- **Tailoring plans before it writes.** The 5 requirements most likely to decide an interview are each proven by a bullet in the top half of the page, and each entry leads with its most relevant bullet.

## 0.18.0 · Review fixes and an accessibility gate (Dec 14, 2026)
DESIGN.md §29.
- **Insights you can trust at a glance.** The Plan states its basis (pace from the last 4 weeks, rate from the season); "too few to tell" tiles point to Season; a period that is mostly "too early" no longer draws a bar of hatching; the weekly chart's axis fits your data and names a goal above it; outcome colors are keyed once; a resume change is marked in neutral ink.
- **Quieter lists.** Every row action is gray until hovered, straight inset dividers, three lines per queue row, and a subtitle that matches the real order.
- **Contacts.** Add a contact from the Contacts page; a centered empty state with one primary action.
- **Accessibility.** New `npm run test:a11y`: axe-core finds 0 WCAG 2.2 AA violations across 12 views in Light, Dark and Increase Contrast. Fixed accessible names that did not include the visible text, 24px minimum targets, focus rings on queue rows.
- Design tokens tidied (dead rules removed, one-off colors folded into tokens, one type scale). README screenshots regenerated.

## 0.17.0 · One accent, quiet controls (Dec 14, 2026)
DESIGN.md §28.
- **One accent color.** Apple blue is the only accent: actions, selection, focus and strong scores (blue arc with a soft blue disc). Yellow is gone; orange is back only for warnings, always with an exclamation mark or a word.
- **Quieter screens.** Secondary buttons are gray with ink labels; row actions in lists turn blue only on hover or selection. "Tailor first" is a gray chip, a date due soon is bold ink and an overdue one red, the sidebar badge is blue.
- **Icons.** Checkmark, xmark, exclamation and question glyphs are drawn as SF Symbols-style strokes instead of text characters (eligibility list, checklists, steps, the job page summary, the preview's close button).
- README screenshots regenerated.

## 0.16.0 · Apple palette, score rings and honest charts (Dec 14, 2026)
DESIGN.md §27.
- **Colors follow Apple's system palette** in Light, Dark and **Increase Contrast**. Apple's system yellow replaces orange for "needs you" (Tailor first, close deadlines, highlights), always as a fill under black text or as dark yellow words. Red no longer tints backgrounds, so nothing reads as pink. Dark cards are #1C1C1E on black.
- **Score rings redesigned.** A ring is always a measured score, drawn with rounded caps; a strong score (your Top score and up) gets a yellow coin. A listing estimate is plain "~62" with no ring, so the Fit/estimate legend is gone. Not eligible is a red xmark, not a red ring. Bands use your own Top and Minimum scores everywhere.
- **Charts.** Outcomes: indigo for assessment or interview, dark gray for rejected, gray for no reply, a hatch for too early; 2px gaps between segments. Weekly bars are solid, the current week hatched. Fit breakdown bars are one neutral color instead of green/orange/red.
- **Honest numbers.** Interview and rejection rates appear from 10 decided applications; before that the tile says "too few to tell" and the Plan does not project from a handful.
- README screenshots regenerated.

## 0.15.1 · The list fits beside the preview (Dec 12, 2026)
DESIGN.md §26.
- **No sideways scrolling with the preview open.** The Applications tables follow the width of their own section, not the window: with less room every column stays, spacing tightens and long roles wrap; when even that does not fit (under 690px, e.g. a 1280px window), every row becomes the labelled card used on a phone, with all its facts. Both sections switch together, so a page never mixes the two.
- Between 1100 and 1279px the preview no longer covers the right side of the list; the list makes room for it.
- The selected card keeps one fill across the whole card (phone too).

## 0.15.0 · Applications open beside the list (Dec 12, 2026)
DESIGN.md §26.
- **A row or board card opens the preview on the right** (the same pane as New listings) instead of a form over the page. The list stays visible and the selected row is filled; **J** / **K** move through rows or cards, **Esc** or a click outside closes.
- **Status, deadline, next step and its date, date applied and notes are edited in the preview** and saved as you change them (**⌘Z** undoes). Focus stays where you were after each save, so Tab moves through the fields.
- **Edit details** still opens the full form (company, role, link, contacts, history); **Add application** still uses the form.
- **Accessibility:** small text on the selected row is darkened (or lightened in Dark) to stay above 4.5:1.

## 0.14.3 · One standard for list sections (Dec 12, 2026)
DESIGN.md §25.
- **Applications › List sections are the same card as New listings sections:** title, count, explanation, *Analyze N* and the fold arrow in one top row. The button reads *Analyze N* on both pages.
- **Fixed:** the job page's fit breakdown (Skills, Education, …) lost its columns and bars because the Insights range plot reused its class name; long skills from a posting no longer run past the panel; on a phone, a section title with an action stays on one line.

## 0.14.2 · Analyze every saved job at once (Dec 12, 2026)
DESIGN.md §24.
- **Applications › To apply** gets *Analyze all N* (with its cost) next to the section title, like New listings: one click reads every saved posting not analyzed yet and turns its score into a Fit.
- Test: the button appears with the right count, and not at all when there is nothing to analyze.

## 0.14.1 · Click the page to edit it (Dec 12, 2026)
DESIGN.md §23.
- **Click anywhere on the resume preview to edit it.** The name, contact line, section titles, entry titles, places, dates, coursework lines, skill lines and the summary now open their field on the left, as bullets already did; a click from Review or Ask Claude switches back to Edit and opens a folded section. The focused field is shaded on the page.
- Tests: a layout unit test (every block links to its field; the title and place are side by side; letters link nowhere) and an end-to-end check (click the page, the field gets the cursor, the page marks it).

## 0.14.0 · Insights you can drill into (Dec 12, 2026)
DESIGN.md §22.
- **Open a week.** Select a bar in Applications by week sent (or press Enter on it) to list that week's applications with track, Fit, resume, day sent and outcome; Done or Escape closes it.
- **Resume change markers** on the weekly chart, so you can compare results before and after a base resume change.
- **New comparisons:** Fit when you applied (strong, fair, weak, at your own score cut-offs) and where you found the job (in-app, careers site, Notion import).
- **Only what the data supports:** comparisons without enough decided applications move to one "Not enough data yet" line, and groups say how many more they need.
- **Waiting for a reply** uses your own follow-up and close marks.
- **Export PDF** for a career advisor or mentor.
- Fixes: number labels above the bars no longer block clicks; the chart is announced as a group of buttons. No WCAG 2.2 AA issues on 14 views in light and dark mode. New unit test (Fit and source comparisons) and end-to-end test (open a week by mouse and keyboard, close with Done and Escape).

## 0.13.1 · Profile is about you, Settings is about the app (Dec 12, 2026)
DESIGN.md §21.
- **Profile** now holds every fact about you: Work authorization (eligibility answers and the F-1 timeline) and the base resume per track moved here from Settings, and *What you are after* sits with what you are looking for. Its sidebar is grouped: about you, resume content, how documents are written, import / export.
- **Settings** is only how the app works: Listings feed (was Job search), Scoring, Goals and reminders, Calendar, Claude, Data check, Your data, Appearance. Old links open the new place.
- **Dashboard:** Results adds "no response", so the cells add up to the number sent, and moves under whichever column is shorter; empty counters show a grey 0; the sent-resumes note is shorter and can be put away.

## 0.13.0 · Insights rebuilt for honest rates, and a simpler Dashboard (Dec 12, 2026)
DESIGN.md §20.
- **Results by outcome.** Each sent application is progress (assessment or interview), rejected, no reply after 30 days, or too early to tell. Rates count decided applications only and show their 95% range; with no progress yet they state an upper bound. "Replied", which counted rejections as success, is gone.
- **Plan.** Your pace over the last 4 weeks, what it adds up to in the next 4, and the range of assessments to expect at your own rate.
- **Applications by week sent.** Each week's bar is stacked by what has happened to those applications since, with your weekly goal.
- **What is linked to progress.** One table for every comparison (when you applied, referral, track, tailored resume), each rate drawn with its range, so overlapping ranges read as "could be chance". It replaces the separate By track table.
- **Data quality.** Counts the gaps that make the numbers less accurate: estimated reply dates (now left out of reply timing), missing posting dates, tracks and resumes.
- **One meaning for "quiet".** Cleanup, Tidy up and Insights now use the same "close as No response after" setting (45 days) as Needs attention, instead of 30 in some places and 45 in others.
- **Simpler screens.** Shorter queue header; Results under the queue; "advanced" instead of "moved on"; follow-up actions on their own line so company names are not cut; folded explanations on the job page; a grouped Settings sidebar; "—" for an unknown visa answer.
- Tests: a unit test for estimated dates and an end-to-end check of the new Insights page. No WCAG 2.2 AA issues on the changed pages in light or dark mode.

## 0.12.1 · Selection mark and a monthly tidy-up (Dec 12, 2026)
DESIGN.md §18–19.
- **Selected row.** The row shown in the preview keeps a filled selection mark, which follows `j`/`k` and clears when the preview closes.
- **Old saved jobs close themselves.** Once a day, saved jobs you never sent whose posting is over 30 days old (and with no future deadline) move to Closed as “Missed deadline”, with one Undo. Nothing is deleted. The limit and the automatic step are in Settings › Goals and reminders; with it off, Tidy up and Cleanup ask first.
- **Profile review.** When the Profile hasn't changed in 30 days, Tidy up asks you to add this term's courses, projects and skills, or confirm it is still accurate.

## 0.12.0 · Contacts, Watchlist, follow-ups and a guided tour (Dec 12, 2026)
What the leading trackers (Huntr, Teal, Simplify, Careerflow) do well, brought in where it fits a local, private tracker. DESIGN.md §15–17.
- **Contacts page.** Everyone from every application in one table: filter to follow-ups due or referrals, email or open a profile, and log a conversation with *Contacted today*. Contacts are searchable in ⌘K; `G C` opens the page.
- **Watchlist.** Watch a company from *View*, a listing's ⋯ menu or Search, with its usual opening date and careers page. When the feed has a new internship from it, New listings and the Dashboard say it is open; a week before the usual date, the Dashboard reminds you to check.
- **Follow-up email.** *Copy email* on a Dashboard follow-up and *Copy follow-up email* in the ⋯ menu write a short, specific note from your Profile.
- **Interview debrief.** An interview in the last three days with no notes asks for them while you remember the questions.
- **Guided tour.** Fourteen steps across the app after the first-run setup, and any time from Settings › Appearance, the shortcuts sheet or Search. Keyboard friendly; adapts to an empty account and to phones.
- **Fixes.** The Applications list's *Applied* column showed "—" for applications whose date was only in the stage history; it now shows the date and days since. Demo interview rounds used the wrong field names. "To tidy up" lines lost their side stripes (DESIGN.md rule). Resume tool tabs no longer wrap on a phone; the Watchlist stacks on a phone.
- **Checked:** axe-core finds no WCAG 2.2 AA issues on 14 views in light and dark mode or in the tour; no text box is clipped with long content at desktop or phone width; no script errors on any page at 1440, 1024 or 390 wide.
- Tests: four new end-to-end checks (watchlist, contacts, follow-up email, guided tour). All unit, backend and browser tests pass.

## 0.11.0 · Fields that show all their text, safer saving, clearer Insights (Dec 12, 2026)
- **No more cut-off text.** Every text box grows with what you type and re-measures when the window, a pane or a section changes size, so a long coursework line can no longer hide behind a one-line box. Very long text scrolls with the wheel or keyboard instead of being clipped. Fields that often hold long text (the whole resume and letter editors, Profile school / degree / title / skills, the sheet's Role and Next step) wrap onto more lines; Enter still behaves like a one-line field. Short fields show an ellipsis and the full value on hover. The resume's place/date column grows to fit ("New Taipei City, Taiwan"). An automated scan of every page and editor with long, realistic text finds no clipped text box. (DESIGN.md §13)
- **Unsaved changes are never lost silently.** Closing the application sheet with edits (Esc, Cancel, clicking outside, switching pages or closing the window) asks Save / Discard / Keep editing. The Profile status reads "Saved · 11:58 PM" instead of a file path.
- **Insights, redesigned** (DESIGN.md §14): a 30 days / 90 days / Season switch; a summary with changes against the previous period; a funnel with stage-to-stage conversion that names the biggest drop; a 12-week activity chart of applications against progress; waiting applications grouped by age with follow-up and clean-up actions; and a by-track table of reply, assessment and interview rates.
- Tests: two new end-to-end checks (long text stays visible at any window width; unsaved edits ask before closing). All unit, backend and browser tests pass.

## 0.10.0 · Consistency pass and offers (Dec 12, 2026)
A strict page-by-page audit against Apple's HIG and DESIGN.md, at 1440, 1024 and 390 wide in light and dark. Every rule is in DESIGN.md §12.
- **One look per control.** The header *Add application* is the same filled button on every page that shows it (it used to step down to tinted on some), with a plus glyph; on a phone it is a plain plus icon like the other header icons. Search, the track and sponsorship pop-ups and the View menu share one height, fill and shape; the listings search placeholder is no longer cut off.
- **Glyphs.** Navigation links end in `›` and back links start with `‹`; menu paths read "Settings › Claude API"; the View menu and disclosure rows use real chevrons instead of `▾`, `▶` and `▼`. Buttons no longer carry arrows.
- **Rows never carry a filled button.** The first queue item's Analyze is tinted like the rest, and Save / Analyze size to their label instead of 132 px pills.
- **Dashboard numbers** use one stat cell in the pace strip and in Results (caption, number, one line of context).
- **Colour.** "Tomorrow" and "in 2 days" are orange, not red; red is kept for due today, overdue and blocked. Light-mode orange is now `#AD5200`, which reads as orange beside red and still passes 4.5:1. Sidebar counts stay grey.
- **Smaller fixes.** The current job step is a tinted fill instead of an outline ring; the list's Status pop-up has the standard chevron and no stray lines; page subtitles are one short sentence (the Fit / estimate legend moved next to the listings count) and are hidden on a phone; phone list cards keep every value in the value column.
- **Pay and offers.** Applications have a Pay field (shown from the posting when you have not entered one), on board cards from Interviewing on, beside the role in the list and in CSV import/export. *Insights › Offers* compares offers side by side: pay, location, path after the internship and the date you have to answer.
- Tests: the end-to-end flow finds the listings search by its new placeholder; all unit, backend and browser tests pass.

## 0.9.0 · For F-1 students: the path after the internship (Dec 11, 2026)
For international students the question after "can I do this internship?" is "can I stay?". This release adds what decides that answer, and the paperwork around it.
- **Path after the internship.** Every employer gets a line on the job page and in the preview: *Blocked*, *Unlikely*, *Possible*, *Strong* or *Unknown*, with the reasons (posting wording, E-Verify, sponsorship records, the H-1B cap). A new strategy setting in *Job search*, "Path to stay", keeps Unlikely and Blocked listings out of today's queue and Top priority; "Experience first" (the default) shows them.
- **Legal names.** Sponsorship records are filed under the legal entity ("Lucid USA, Inc.", not "Lucid Motors"). Set it once per employer from *Employer checks*; the records are looked up under that name and every job at the employer uses them.
- **LCA wage levels.** Importing a DOL LCA disclosure file now keeps each filing's wage level, and the sponsorship evidence says where an employer usually files (for example "mostly Level II, 64% of 47 tech filings") with its weight in the wage-weighted H-1B lottery.
- **Work authorization timeline** (*Settings › Work authorization*). Enter your I-20 program end date, OPT start, STEM degree and CPT periods; the tracker lays out the OPT filing window, STEM OPT window and the H-1B registration seasons you can use, warns as full-time CPT nears 12 months (which ends OPT eligibility), and puts open windows on the dashboard 45 days ahead. Dates are estimates from the F-1 rules; your DSO and USCIS have the final word.
- **Answers for application forms.** The Apply step lists the work-authorization answers F-1 forms ask (citizen, current status, sponsorship now and later, OPT eligibility, authorization through) worked out from that timeline, each with a copy button.
- **Contacts and referrals.** A contact can be marked *Referred me* and carry *Last contacted* and *Follow up on* dates; follow-ups due within three days appear on the dashboard. *Copy intro message* writes a short note from your Profile. Insights now compares referrals, applications with a contact, and cold applications.
- **UI scan** at desktop, phone, light and dark: queue and board buttons size to their label, the drawer footer keeps Cancel beside the primary action, employer tags show in the To apply list, and a dark-mode link on the job page now passes 4.5:1. A second pass at 1024, 1190 and 1440 wide: on New listings the Save button no longer slides under the ⋯ button, sponsorship tags wrap instead of being cut, the status line reads as one line (it was broken HTML) and stacks on a phone, and columns line up row to row; Documents puts warnings on their own line and drops its nested scroll area; Profile field groups get room; the Dashboard stats go two by two when narrow.
- **Employer checks**, the first part of this release:
- **E-Verify, per employer.** The 24-month STEM OPT extension needs an employer enrolled in E-Verify. The preview and the job page have an *Employer checks* block: *Check on USCIS* copies the company name and opens USCIS's official E-Verify search (updated daily); you record *Enrolled* or *Not found*, with the date. There is no bulk download, so the tracker never guesses: a status is only what you checked.
- **H-1B cap.** Universities, their affiliated nonprofits and nonprofit research organizations file outside the lottery. A school name gives a *Likely cap-exempt* hint (for-profit schools and the College Board excluded); you can confirm *Exempt* or *Lottery*.
- One answer covers every job at that employer ("Amazon.com Inc" and "Amazon" are one employer). Tags show on New listings, the Applications list and the job page; the answers live in `settings.employers`, merge per field like other settings, and undo with ⌘Z.
- Tests: unit tests for the employer key, the cap hint and the merge; the end-to-end flow marks an employer, checks the row tag and the saved state, and undoes it.

## 0.8.0 · Launch polish (Dec 11, 2026)
A full review of every view (desktop, phone, light and dark) and the fixes it called for.
- **One vocabulary for counts:** Open (To apply + In progress), Sent (ever submitted), Top priority. The same number keeps the same name on the sidebar, Applications, Results and Insights; the stage tabs explain themselves on hover (DESIGN.md §11).
- **Score breakdowns add up:** the parts are rounded so they sum to the total shown (an 81 used to list parts adding to 82), zero-weight parts are hidden, and a cap is named when one applies. The scoring itself is unchanged.
- **Bugs:** the job page's score ring rendered as a 47×56 oval; New listings columns shifted when a row had no Analyze button; an open preview pane squeezed rows into truncated columns (rows now fold to two lines); form errors name and focus the field (aria-invalid) instead of a banner alone.
- **Design tokens:** one blue in light mode, corner radii reduced from 14 values to 4 (6 / 8 / 11 / 18 + capsule), seven type sizes with no half pixels, and three button levels (filled primary, tinted secondary, plain). The header "Add application" steps down to secondary when a page has its own primary action, so each view has one filled button. Secondary buttons pass 4.5:1 in light and dark.
- **Calmer copy and colour:** Insights shows stat tiles and one card per observation instead of red paragraphs (p-values stay in the By lever table); shorter page subtitles; "Fit unknown" and "Weak fit" in grey, red kept for what is due or blocked; base resumes show one "Tailored" line (model in the tooltip); the new-application sheet has one Cancel; Results sits beside the queue on the dashboard.
- **Phone:** Applications rows become labelled cards, the stage filter scrolls on one line, filters sit side by side, Insights joins the tab bar and Profile moves to a header icon.
- **Screenshots:** `npm run screenshots` regenerates the README images from the demo data.

## 0.7.5 · Clipper 1.4.0: visa wording and deadlines (Dec 11, 2026)
- **Work authorization read right:** "not eligible for visa sponsorship" and "we do not sponsor" are now caught (they were missed, in the clipper and in the feed's scoring); "U.S. persons" under ITAR/export control counts as citizens-only; "citizen or permanent resident" is labelled as such; a lower-case "opt out" is no longer read as OPT.
- **Deadlines from the posting text** in more forms: "Applications close 1/31/27", "Deadline: 15 January 2027", "Priority deadline: Nov 1" (next occurrence). A listing expiry used as the deadline is noted as such.
- **"MS Excel" is not a master's degree** in the degree chip.
- When the rules find no work-authorization sentence, Claude's page reading fills it in. The popup always shows the work-authorization chip ("not stated" included), and the job's notes keep it with the term and degree levels.
- A clipped job that requires citizenship, U.S.-person status or a clearance is marked "No" for sponsorship before analysis.
- Job page: the weak-fit verdict no longer repeats itself under the "anyway" link.

## 0.7.4 · Course names, clean headers, key numbers (Dec 11, 2026)
- **Course names, not codes:** tailoring writes "Probabilistic Algorithms and Data Structures, Rice University", never "COMP 580"; the resume score flags any course code left on a page. Profile, base resumes and the standing rules were updated.
- **Header links once:** a link entered as both GitHub and Website appeared twice in every base resume's header. The contact line now drops repeats, the 5 base resumes were repaired, and the resume score flags a repeated item.
- **Key-number bolding:** a team size ("7-person team") now ranks below what was produced ("3 BPM workflow forms").
- README and case study show the current scoring weights and usage (136 Claude calls, about $0.22).

## 0.7.3 · Accessibility and Apple HIG audit (Dec 11, 2026)
Every view audited in light and dark mode (contrast from computed colours, target sizes, labels, names, landmarks, 200% zoom).
- "Posting says" links were 4.28:1 (light) and 4.14:1 (dark); now pass 4.5:1 in both.
- The 7px "FIT" label inside rings (below any readable size) is gone: the ring's look says what it is, and the queue header carries a small legend (coloured arc = Fit, plain circle = estimate).
- Goal counters and the preview zoom segments are at least 24 × 24 px (WCAG 2.5.8).
- The resume "More" menu no longer opens past the right edge on narrow windows.
- Source buttons in the resume editor say "Source fact" instead of internal ids (ids stay in the tooltip).
- Result: 0 contrast failures and 0 undersized targets across 10 views in both modes; no horizontal scrolling at 200% zoom.

## 0.7.2 · One click, always the current posting (Dec 11, 2026)
- **Tailor and Cover letter refresh the posting themselves:** a posting read more than 12 hours ago is read again first (free, no AI); if it was never analyzed or its text changed, it is analyzed again (one cheap call) before anything is written. No separate Analyze click, and never a resume aimed at an old version of the posting. A page that cannot be read again keeps the stored text, and the toast says so.
- The toast reports what happened: "posting re-read, unchanged", "the posting changed: re-read and re-analyzed", or "posting analyzed first".

## 0.7.1 · Numbers that stand out (Dec 10, 2026)
Modelled on a strong one-page data resume the owner shared: every count in digits and each bullet's key figure in bold.
- **Bold key numbers:** each bullet's key figure is set in bold in the export and the preview ("**10+ Python-based ETL pipelines**", "**from 78% to 80%**", "**220-task agent benchmark**"): a from–to change first, then a percentage, then a "10+" or "$" figure, then the largest count with what it counts. Numbers in parentheses and bare years stay plain. It does not count against the two-keyword limit, and has its own switch next to "Bold posting keywords". Python and core.js are kept identical by a test.
- **Counts as digits:** tailoring writes "3 workflow forms", "4-person team"; the resume checker suggests it; both fact checkers read "three" in a Profile fact as backing "3" and still catch a wrong number.
- **Digits applied by the server:** after every Claude resume write, counts in bullets and subtitles become digits ("three BPM forms" → "3 BPM forms", "four-person" → "4-person"). An update keeps approved wording, so this mechanical fix is no longer left to the model.
- **Fix lists in narrow panels:** the question text in the base-resume dialog no longer collapses to one character per line.
- **Recognition on the subtitle line:** an award, ranking or exhibition for an entry goes on its italic line, not in a bullet.

## 0.7.0 · Strict review: scoring, tailoring, one look per number (Dec 10, 2026)
Approved by the owner after a full review against his own data (101 listings, 48 analyses, 31 resumes, 3 letters).
- **Track rules:** optical, photonic, device, component and low/high-voltage engineering roles are no longer "SWE" (Anduril *Optical Engineer* ranked 66 as software). "Reinforcement learning" roles are Data Science.
- **Undergraduate-only titles hidden:** "Sophomore", "Freshman", "Undergraduate intern", UK "Placement Student/Year" count as Bachelor's only when the listing names no degree level.
- **Listing priority:** a posting that names none of your skills (or was not read) now scores skills at 0.35, not 0.5, so it no longer ties a 6-of-8 match on freshness. "Apply now" weighs the *share* of skills missing (2 of 7 is still strong; 2 of 3 is not): Apply now went from 5 to 9 of 101.
- **Candidate Fit reweighted:** skills 45 (was 35), education 10 (15), role 10 (15). Education and role are almost always full after the feed's filters, so they had handed a 1-of-4 skills match a passing 60 (Paccar: now 53).
- **Partial skills:** a requirement more specific than your skill ("React Native" for React, "Azure Data Factory" for Azure) is weighed like an inferred skill and is never offered as something to claim. Filler words ("Python programming") still count as the skill.
- **Resume score is stricter** (31 resumes: twelve scored a flat 100; now 77–98, each with fixes): results vs scale (a third of bullets should say what changed), -ing openers and present tense on finished work, Technical Skills listed once each, tools not phrases, at most ~30 items.
- **Prompts:** tailoring asks for results over scale and a clean skills section; bullet rewrites follow the entry's tense; cover letters avoid machine-sounding wording and em dashes, and open with something specific to the company. The letter checklist flags those phrases by name.
- **No over-editing:** a job resume still starts from your approved page (this job's draft, else the track's base) and only updates it. The prompt now sets an edit budget (skills reordered, about a third of bullets at most, no rewording for style), and the server flags any update that changed more than half the bullets, pointing you to the saved "Before updating" version.
- **Screens:** listing priority is an outlined circle and Fit keeps the coloured arc, so the two never look alike. Dashboard shows Results (waiting / moved on / rejected / offers) instead of repeating the Insights pipeline chart. Next-step buttons say what they do ("Analyze", "Write resume"). The same company and role listed per city is one row with every place, dismissed together. Insights no longer calls rejections "replies"; the scoring check is folded away.

## 0.6.2 · Degree tags: unknown is not "other" (Dec 10, 2026)
- A feed tag that is not a degree level ("Incomplete", meaning unknown) no longer hides a listing, in the refresh and on the page.
- Verified on the live refresh: 185 listings hidden for degree level (164 Bachelor's only, 15 PhD only, 4 MBA only), all listed in the new dialog. Spot check of three Bachelor's-only postings (Smartsheet, Emerson Collective, iCapital): all three really were undergraduate-only.

## 0.6.1 · Job page clean-up (Dec 10, 2026)
- **No more "SWE" by default:** a job with no track was treated as Software Engineering on its job page, inflating role fit (the Amazon data-center role read Fit 37; with the right track it is 19). It is now "Other". A track guessed for a job added from Chrome follows the current rules until you pick one in Edit.
- **One score, once:** the Candidate fit panel no longer repeats the ring under the verdict; it explains how the score is made up.
- **Weak fit (below 55):** "Not applying" comes first and "build the resume anyway" is a link, instead of a primary button that nudged toward a poor match. The skills line names what is missing ("missing AWS") and drops empty counts ("0/0 preferred").
- **Keywords:** most important first, yours marked ✓ with a count ("0 of 24 in your Profile"), 12 shown and the rest behind "N more".

## 0.6.0 · Insights page, cleanup, hidden listings, next steps (Dec 10, 2026)
- **Hidden for degree level:** New listings links to the listings left out for naming other degree levels, including those the refresh dropped (kept in listings.json as `degreeHidden`). Open the posting, show one in New listings, or save it anyway: the feed's degree tags can be wrong.
- **Clean up your data** (Insights tip, Settings › Data check): applications with no reply 30+ days after applying can be closed as No response in one step with Undo (ones you chose to keep stay unticked); open applications with no saved posting text are listed with a link to add the description.
- **Not enough information** on a job page now says why (Profile has no skills, the posting text names none, or what share could be assessed) and offers Paste the full description / Re-read and analyze / Open the posting.
- **Dashboard** is about today: status strip, Today's queue, Needs attention and a pipeline summary. **Insights** (new page, G I, ⌘K) has the pipeline, applications per week, What is working and By track.
- **Listing rows:** the second line of the fit column shows what decides it (a degree warning, the skills you lack, or the ones you have) instead of "Master's listed" on every row.
- **Checked:** WCAG AA contrast measured on every page in light and dark (one failure fixed: the completed-step check in dark mode, 2.0:1 → 9:1); no overflow at 1440, 1100, 960 and 375 px in either theme (the job page's "What they value" heading was clipped on phones, fixed).

## 0.5.3 · Display fixes (Dec 10, 2026)
- **Listing rows:** a long role no longer runs under the next column; company and role wrap to two lines, then an ellipsis, with the full title in the tooltip.
- **FIT ring:** the label sits inside the ring instead of spilling below it.
- **Narrow windows (≤ 1100 px):** the Applications tables drop Saved / Resume / Sponsors visa instead of pushing the action buttons off-screen; empty board columns fit their header.
- **Tracks:** feed listings follow the current classification rules (a stored track no longer lags until the next refresh).
- **Sponsorship on applications** follows the analysis's corrected reading unless you set it yourself; the old "Sponsorship: no" from the misread authorization sentence is cleared (Samsung Research America).

## 0.5.2 · Apply now needs skill evidence (Dec 10, 2026)
- After the new readers (visible listings with posting text: 75 of 108 → 100 of 106; without skills: 43 → 18), single-skill matches (Renesas lab roles, 1/1) reached "Apply now". "Apply now" now needs two or more skills found in the posting.
- Failure-analysis, reliability/stress-lab and test-integration roles are classified as Other, not Software Engineering.

## 0.5.1 · Reading more postings, more skills (Dec 10, 2026)
- 33 of the 43 listings without skills had no readable posting text. New readers use the boards' public JSON APIs: **Ashby** (one call per board), **Oracle Recruiting Cloud**, **BambooHR**, **Workable**.
- **Workday 429s:** at most two requests at a time per site, and a 429 is retried after a pause. A read that failed for a passing reason is tried again on the next refresh (up to 3 times a day) instead of the next day.
- **Skill catalog +19:** Computer vision, Reinforcement learning, CUDA, Go, Swift, Kotlin, Android, iOS, Node.js, REST APIs, NoSQL, MATLAB, Bash, CI/CD, Data structures, Time series, Clustering, HTML/CSS, .NET (core.js and fetcher.py, kept in parity). Already-read postings pick them up at their daily recheck.

## 0.5.0 · Scoring v2: scores that separate, one score per job (Dec 10, 2026)
- **Listing priority v2** (core.js and fetcher.py): weights fit 20 · skills 35 · sponsorship 10 · recency 25 · location 10 · degree 0 (role fit and degree were near-constant after the feed's own filters); recency half-life 7 days; skill match with half a skill of prior each way. Weights still at the old defaults move to the new ones once; changed weights are kept.
- **Relative labels:** "Apply now" is the top 15% of today's eligible listings and "Low priority" the bottom 25% (Settings › Scoring), because listing priorities bunch together. A listing whose skills could not be read is never "Apply now" on freshness alone. On the current 108 listings: 8 Apply now / 73 Tailor first / 27 Low (was 9 / 86 / 13, with half of all scores inside 60–69).
- **One score per job:** once a job is analyzed, its Fit (your Profile against the posting) replaces the listing priority in rings, groups, sorting and labels, marked "FIT". Fit keeps absolute bands (Strong fit from 75, Weak below 55).

## 0.4.7 · Jobs from Chrome are scored like feed listings (Dec 10, 2026)
- A job added from Chrome (or by hand, once its posting text is saved) gets the same raw facts as a feed listing: skills found in the posting, degree levels, H-1B record, sponsorship wording. The page scores it with the same formula and settings, shows the ring, the score breakdown, skills and flags in Quick view, and keeps the score current when settings, Profile skills or the track change. Existing jobs are filled in once on load (`/api/facts`).
- Clipper: Claude keeps the qualifications and benefits when it trims a description; a trimmed description that lost the qualifications is never used.
- Data-center infrastructure / facilities roles are no longer read as Software Engineering.

## 0.4.6 · Claude reads pages, degree filter, row menus (Dec 10, 2026)
- **Clipper 1.3:** when its rules are unsure (company = site name, role = a banner heading, description = best guess), Claude reads the page text and fills the form (`/api/clip/extract`, Haiku, ≈ $0.002); structured data and your edits are never overwritten. Better rules too: the job-like heading wins over "New notifications", and label/value pairs (Location, Position, Salary, Job ID...) are read. The right-click menu opens the toolbar popup instead of a new window.
- **Degree filter:** listings that name degree levels other than the one you are pursuing (Bachelor's only, PhD only) are left out of New listings and of the refresh; an analyzed posting for Bachelor's students only is "Not eligible".
- **Row menus:** company and role in the header; grouped as decide (Save / Mark applied, or Move to stage / Log follow-up / Reopen), look (Quick view, Job page, Original posting, Copy link), edit, and leave (Not interested, Unsave, Not applying, Close as…) with submenus; opens aligned to the ⋯ button.

## 0.4.5 · Clipper 1.2: right-click a job link (Dec 10, 2026)
- **Right-click any job link → Add this job to Internship Tracker:** reads the job card around the link (LinkedIn, Indeed, Glassdoor, Handshake, Simplify, company job lists), saves it without opening it, and confirms with a note in the page. LinkedIn and Indeed links become their stable job addresses.
- The tracker then reads the posting from the link in the background and analyzes it if that option is on. A card without company or role opens the form instead.
- **Right-click the page → Add this page…** opens the form in its own window.

## 0.4.4 · Clipper 1.1 (Dec 10, 2026)
- **Signals before saving:** work authorization as an F-1 intern sees it (same rules as the tracker), term, degree levels, and a "looks full-time" warning.
- **More fields:** job ID (JSON-LD identifier, "Job ID / Req ID" text or the Workday address) and an editable link; job ID, term and an embedded board's link go into the notes.
- **Reads more pages:** schema.org microdata; SuccessFactors, Jobvite, iCIMS, Workable, Simplify and Built In; the full description behind "Show more"; web components (open shadow roots); job boards embedded in an iframe, after a one-time, per-site permission (optional host permission, never granted up front).
- **Clearer when a page cannot be read** (Chrome pages, the PDF viewer, local files, the Web Store), with the link field as the way to still save it.

## 0.4.3 · What is working, Profile skills, per-company load (Dec 10, 2026)
- **What is working** (Dashboard, from 10 applications): reply and assessment rates by resume (tailored or not), how soon you applied after posting, referral or cold, and track, with plain tips. Groups compare on reaching an assessment, not on replies (a rejection is a reply), and only when each has 5+ applications.
- **Listing skills come from the Profile** by default, the same skills the per-job fit reads (direct or implied: PyTorch → Deep learning, Tableau → Data visualization, SQL Server → Databases, Claude API → LLMs). Ticking by hand is still one click away.
- **Open applications per company:** a listing shows “N open at Company” when you already have saved or active applications there.
- **Listing rows:** “No future sponsorship” (amber, workable on CPT) is told apart from “CPT/OPT not accepted”.
- **Resume and cover letter:** the analysis now also records what the team values beyond skills and what the team or product is; both writers use them, and the job page shows them. Analyze again to fill them for older jobs.
- **Fix:** a hand-named copy in `data/backups/profile/` (e.g. `profile-before-claude-2026-12-08.json`) made every Profile save fail.

## 0.4.2 · Work authorization for an F-1 intern (Dec 10, 2026)
- **Plain "legally authorized to work in the United States" is met** by an F-1 student on CPT/OPT. It no longer reads as "no sponsorship": the analysis prompt says so, `ai.check_sponsorship` corrects the model when the posting has no sponsorship wording, and `core.authStatus` fixes older saved analyses without re-running Claude (with their red flags).
- **Two separate questions.** *Work authorization for this internship*: blocked only by CPT/OPT not accepted, citizenship or clearance. *Sponsorship after graduation (return offer)*: "no sponsorship now or in the future" is a **risk**, not a blocker, for an internship (still a blocker for a full-time role).
- **Score:** a job with a sponsorship risk stays eligible but is capped at 70 (below "strong fit"); silence on sponsorship is neither a gap nor a bonus. Listings: an internship that refuses future sponsorship gets an 8-point penalty and a cap of 70 ("Tailor first", never "Apply now"); CPT/OPT turned away keeps the 20-point penalty and the cap of 40.
- **Profile:** new "STEM-designated degree (STEM OPT)" question. **Apply kit:** "Legally authorized to work in the U.S.?" answer added next to the sponsorship question.

## 0.4.1 · Apple reference styling (Nov 7, 2026)
- Visual pass against the Apple `DESIGN.md` from [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) (copy in `docs/reference/apple-DESIGN.md`). Mostly stylesheets; the Documents table markup changed too. No logic or data changes.
- One Action Blue (`#0066CC`, `#2997FF` on dark) for links, buttons and selection; solid 2px focus ring in `#0071E3`.
- Cards and panels on a 1px hairline instead of drop shadows; radii reduced to 8 / 11 / 18 and the capsule.
- Weight ladder 400 / 600 (no 500 or 700); headlines at 600 with Apple-tight tracking.
- Buttons: blue primary pill, outline secondary pill, capsule segmented controls and search field, press = scale(.95).
- Dark mode: true black canvas with `#272729` panels.
- Documents table: status chips became one quiet text line (`Submitted Nov 7 · edited since · score 98`); downloads are blue `.docx` / `.pdf` links with the current and sent copies on one line. Every row is the same height. Checked with the Impeccable detector: fixes a dark-mode contrast failure on the old download chips (3.8:1) and an over-long line in the Base resumes note. The same pass fixed dark-mode contrast on tinted buttons (`--tint-text`), capped helper notes at about 75 characters (60ch) and stopped single-word last lines. All seven views now scan clean.
- New listings: each row now shows the two things that decide "apply or skip" without opening it. **Fit**: track, skills matched ("5 of 6 skills") and degree ("Bachelor's only" and "PhD only" flagged). **Work authorization**: what the posting says (No sponsorship / CPT/OPT friendly / not stated, or "Outside the U.S." where CPT and OPT do not apply) and the employer's H-1B record, with the source in the tooltip. Columns line up on a wide window and fold into two short lines when the preview pane is docked (container query). U.S. locations are listed first. Display only: listing score, ranking and filters are unchanged. Impeccable: 0 findings at 1680, 1280, 900 and 390 px.

## 0.4 · Truthful resumes and correct data (Nov 6, 2026)
- **Resume standard** based on Rice Center for Career Development guidance: one page, a reference layout, bolded posting keywords, Professional Experience under Skills, tailoring that updates the current page instead of rewriting it.
- **Resume score** (match, impact, clarity, format, truth) with the biggest fixes and links to the exact bullet or Profile fact to change; evidence-weighted skill match.
- **Track briefs:** what employers look for in SWE, data engineering, data analyst/BI and data science internships, used to order each base resume.
- **Resume page:** edit on the left, the exact export on the right with Fit/100% zoom; Edit, Review and Ask Claude on one segmented control; focusing a bullet marks it on the page.
- **Submitted versions:** marking a job applied freezes the resume you sent; Documents shows Submitted, edited since, and score per resume.
- **Data check:** missing or out-of-order dates, duplicates, applied jobs without a submitted resume, unconfirmed Profile points, stale refreshes or sponsorship data.
- **Sponsorship data:** better employer-name matching for USCIS H-1B approvals (aliases, organization words, labelled approximate matches) and import of Department of Labor LCA filings as the current signal.
- **Tracker Clipper:** restyled to match the app (Apple-style controls, light and dark).
- Release polish from an accessibility and design audit: drawn icons, no emoji or decorative stripes, AA contrast.

## 0.3 · A native-feeling app with Claude (Nov 1–2, 2026)
- Redesign as a macOS-style app with a written design system (`DESIGN.md`) and product brief (`PRODUCT.md`): Dashboard, Applications (board and list), New listings, Documents, Profile, Settings, a ⌘K search palette.
- **Tracker Clipper**, a Chrome extension (Manifest V3) that reads the posting you are viewing (page data, then site-specific readers for LinkedIn, Workday, Greenhouse, Lever and Ashby) and queues it for the tracker.
- **Claude features:** posting analysis into structured requirements with quotes; eligibility and fit computed locally; resume tailoring from confirmed Profile facts; "Ask Claude to revise"; base resumes per track; cover letters; a budget and cost estimates; Claude Pro through Claude Code as an alternative to the API.
- Backend hardening: host and origin checks, safe link following, corrupt-file protection, revision-checked saves.
- Fixes: long postings cut off during analysis, page scripts leaking into posting text, soft skills counted as skills.

## 0.2 · Listings and a daily workflow (Oct 28, 2026)
- Scheduled SimplifyJobs refresh every 2 hours with Profile-driven filters, H-1B approval counts and an evidence-based 0–100 priority; a terminal CLI that uses the same formula.
- Daily checks for closed postings, today's queue and goals, deadlines, follow-ups, one-click Applied, file backups.
- Migrated 22 applications from Notion.

## 0.1 · Local tracker (Oct 27, 2026)
- First version: a local single-page tracker served by a Python standard-library server, with fictional example data and data-safety fixes.
