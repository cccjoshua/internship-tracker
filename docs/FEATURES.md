# Features

The [README](../README.md) keeps the ideas that matter most. This page lists everything else the app does.

## By step

| Step | What you get |
|---|---|
| **Find** | A scheduled refresh of the public [SimplifyJobs](https://github.com/SimplifyJobs) listings feed, filtered by your Profile (term, regions, degree level) and ranked by a transparent **estimated match**. The Chrome extension adds jobs from any other site. |
| **Decide** | Per job: **eligibility** (meets / does not meet / to confirm / not applicable, each with a quote from the posting) kept separate from **candidate fit** (your Profile against the posting). A failed requirement shows "Not eligible", whatever the other scores are. |
| **Prepare** | A resume editor next to the exact export layout, the Profile fact behind every bullet, automatic fact checks, before/after versions, and a one-page fit you can undo. Cover letters are checked sentence by sentence against their sources. |
| **Send** | `.docx` and `.pdf` export. Each document records whether *this exact content* was reviewed and exported, and the version you sent is kept. |
| **Track** | Board and list views, deadlines, interview rounds, follow-ups, contacts, a company watchlist, pay and offers, a calendar feed (`/calendar.ics`), a dashboard with your progress, today's next job and a three-week calendar, a Data check, backups and undo. |
| **Learn** | Insights: where you stand, your weekly pace, where applications stop, the pay you apply to and what is waiting for a reply. |


## Four scores, kept apart

Different questions get different numbers, and none of them claims to be an employer's ATS score or a chance of an offer.

| Score | Answers | Where it comes from |
|---|---|---|
| **A. Estimated match** | Which posting should I look at first? | Freshness, the roles and places you want, skills the posting names, sponsorship signals (`core.js` `score()`; the terminal mirrors it exactly, checked by `tests/test_parity.py`) |
| **B. Match** | How well does my real background match? | Your Profile against Claude's reading of the posting: skills, education, experience level, role, location, work authorization (`core.js` `fit()`) |
| **C. Keyword coverage** | Does the resume *text* use the posting's words? | Weighted literal coverage that ignores negated mentions ("no Python experience"). Rewording can raise it, but it never changes B. |
| **D. Resume check** | Is the page clean, sourced and well built? It cannot judge whether a line persuades. | Checklists from the Rice Center for Career Development resume and cover letter guides: one page, ≥ 10 pt, action verbs, quantified bullets and so on |

How fit and eligibility stay honest:

- **Unknown isn't scored.** A component that the posting or your Profile doesn't state is left out of the total. It gets no free points and isn't counted as a gap. The page shows how much of the weight it could assess. Below 60%, it shows "not enough information" instead of a number.
- **Missing most required skills caps the fit at 50.** Degree, place and visa fit cannot lift a job whose required skills you mostly lack (fewer than 40% of three or more).
- **Eligibility is separate.** Degree level, graduation window, citizenship or clearance, CPT/OPT for the internship, and future sponsorship are each judged on their own, only from what your Profile says. Nothing is guessed from a name, school or nationality. H-1B counts are a dated, employer-wide reference only.
- **Inference is labelled.** Spelling variants match fully ("MS SQL Server" = "SQL Server"). A related skill gets half credit, is marked "inferred", and is never chained (PyTorch suggests deep learning, but not machine learning through it). `.NET` does not imply C#.
- **Fact checks are hints, not proof.** Bullets and letter sentences are flagged when they contain a number, year, tool or product name that the cited Profile facts don't contain, use one of their numbers for something else, turn a result around, claim a scale or outcome they don't mention, open with a verb bigger than they support ("Led", "Pioneered"), or "independently" where the facts describe team work. A sentence with no flag is unflagged, not verified.

Simplify publishes how its resume score and keyword matching work in general terms ([help article](https://help.simplify.jobs/help/articles/2175778-understand-resume-score-and-keyword-matching)), but not its formula. This project doesn't copy or claim to reproduce it.


## Work authorization (for F-1 students)

- Sponsorship evidence from public data: USCIS H-1B approvals and Department of Labor LCA filings in software and data occupations, matched to the employer's legal name. A posting's own "no sponsorship" wording always wins.
- One collapsed *Work authorization* card per employer: legal name, E-Verify enrollment (required for the STEM OPT extension, checked on USCIS's site in two clicks), H-1B cap status (universities and affiliated nonprofits file outside the lottery), an after-the-internship rating and the employer's usual LCA wage level. One answer covers every job at that employer.
- A CPT / OPT / STEM OPT / H-1B timeline in Settings, with reminders on the Dashboard, and ready answers for the work-authorization questions on application forms.
- A "path to stay" strategy that keeps employers you could not stay with out of today's queue.

## Applying

- Expected salary: the pay the posting states, per hour and per month, with an answer for a number box and one for a text box. When the posting states no pay, the answer stays "flexible".
- Written answers ("Why this company?", "Why this role?") built on a reason you give and a confirmed Profile fact.
- An ATS check on every exported resume: the PDF's own text layer is read back and checked for one column, standard headings, contact details in the body, one date format, 10 pt or more and one page.
- Cover letters checked sentence by sentence against their cited facts.

## Tracking

- Board and list views; an application opens in a preview beside the list, where status, next step, dates and notes are edited in place.
- On an application form, the extension shows your answer to each work-authorization question and why, and warns when the form says something else. It fills in nothing.
- The extension updates an application from the email you open: a clear one is applied with Undo, an unclear one asks. On job sites it recognizes a posting and shows the deciding facts with *Add to tracker*. Both are off until you turn them on.
- Apply starts with one person at the company: alumni and recruiter searches and a short message to copy, or *Apply without one*.
- Write several resumes: up to ten tailored drafts from one dialog, with the cost first and every draft left for you to review.
- Contacts and referrals, follow-up emails grouped by company, interview rounds with a debrief reminder, offers side by side.
- A company watchlist (at the bottom of New listings): the Dashboard says when the feed has a new internship from one.
- A saved job you never sent leaves the queue once its posting is a month old, and the Dashboard asks whether to close it (or closes it for you, if you turn that on in Settings › Goals). It also asks for a Profile review each month.
- A calendar feed (`/calendar.ics`), a Data check for missing or contradictory records, backups and undo.
- A full backup in one .zip (applications, Profile, resumes, letters, analyses; never the API key), and a restore that first sets the current data aside. The Dashboard reminds you when the last one is over 30 days old.
- Jobs that need a work permit you do not have sit in their own *Abroad* view with a country filter; the Dashboard suggests U.S. jobs only.
- The dates in a posting’s title or link are checked against your term, because the feed can tag one job with several terms.

## Insights

Six cards, in the order you ask the questions:
- **Where you stand:** sent, moved forward, rejected, no reply (30+ days) and waiting, which add up to the applications sent, and one line on what to do next.
- **Sent each week:** applications per week against your weekly goal. Select a week to see what you sent and what became of it.
- **Where applications stop:** each step (assessment, interview, offer) out of the step before, as a percentage once that step has 10 applications, and the biggest drop.
- **Pay:** what the applications you sent pay per hour (lowest, middle, highest, with the monthly equivalent), how many fall in each pay band and how many of those moved forward. Pay comes from what you entered or the posting; a range counts at its middle. Once 6 applications with pay have a result and one moved forward, it compares roles paying above and below your middle value.
- **Still open:** applications without a reply by age, cut at your follow-up and close marks.
- **With and without a contact:** sent, no longer waiting and moved forward for each group; a comparison only from 10 in each.

Definitions, data gaps and a CSV of the raw data are folded under *About these numbers*. Rates appear once 10 applications are no longer waiting. Export to PDF.

## Other

- A ⌘K search palette, a one-minute guided tour (search "tour"), a Mac notification when a refresh finds a strong match (off in Settings).
- Light and dark mode; WCAG 2.2 AA checked with axe-core on 12 views.
