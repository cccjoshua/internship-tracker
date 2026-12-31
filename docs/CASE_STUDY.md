# Case study: building an honest internship search assistant

*Chia-Chun (Joshua) Chang · Rice University MCS · Sep–Dec 2026*

This note explains the problem, the main design decisions and their trade-offs, and what I would do next. The [README](../README.md) is the overview; [SETUP.md](SETUP.md) covers installation.

## 1. Problem

An international MS student applying for Summer 2027 internships repeats the same work for every posting:

1. **Find** postings that match the degree, dates, region and field, out of 18,000+ public listings.
2. **Check eligibility** before investing time: graduation window, degree level, CPT/OPT, U.S. citizenship or clearance, and whether the employer will sponsor a visa later.
3. **Prepare** a one-page resume that uses the posting's words without claiming anything untrue.
4. **Track** what was sent, to whom, and what happens next.

Job boards sort by recency, spreadsheets and Notion get messy, and an LLM asked to "rank these jobs for me" gives answers that are hard to check and cost tokens on every run.

## 2. Iterations

| | Approach | What I learned |
|---|---|---|
| v1 (Sep 2026) | Python scraper of the SimplifyJobs feed → Notion | Collecting data is easy; deciding is the hard part |
| v2 (Sep–Oct 2026) | Scheduled AI agent with MCP connectors filtering into Notion | Automation helped, but Notion became cluttered and each run cost tokens |
| v3 (Oct 27, 2026 →) | Local web app + Chrome extension; rules rank, Claude reads and drafts | Separate what must be explainable (ranking, eligibility) from what benefits from a language model (reading postings, writing) |

v3 itself took about 150 commits over seven weeks (Oct 27 – Dec 17, 2026): a data-safety pass, the scheduled refresh and scoring, a macOS-style redesign, Claude features, a resume standard based on Rice career-center guidance, scoring v2, work authorization for F-1 students, and a pass that removed features before 1.0. Versions 1.4 to 1.8 followed by Dec 29: a new look, the checks measured below, a redesigned Chrome extension, larger and plainer pages, and one record per job (see [CHANGELOG.md](../CHANGELOG.md)).

## 3. Key decisions and trade-offs

### Rules rank, the model reads
- **Decision.** The listing priority is a fixed, weighted formula that I chose and can explain: first role fit 30, skill overlap 25, sponsorship evidence 20, recency 15, degree 5, location 5; since Dec 2026 skill overlap 35, recency 25, role fit 20, location 10, sponsorship 10, because the feed's own filters made role fit and degree nearly constant (degree level became a filter). On Dec 31, 2026 I checked that formula against 90 jobs that also had a full analysis: its rank correlation with the measured match was about 0.2, and always guessing the middle score was as accurate. The separate listing formula is gone. Listings now go through the same formula as analyzed jobs, postings are read for 152 skills instead of 66, and on 83 jobs the average error fell from about 12 points to 9 (8 of 10 within 13). It is still an estimate, and the page says so. Claude is used only to turn one posting into structured data, without being told who is applying, (requirements, keywords, eligibility rules with quotes) and to draft text.
- **Why.** A ranking must be repeatable and free to recompute for 100+ postings every two hours. Reading messy job descriptions is where a model is genuinely better than regular expressions.
- **Trade-off.** The formula cannot "understand" a posting; it relies on detected skills and wording. That is why the per-job page re-reads the posting with Claude on demand.

### Eligibility is never averaged into fit
- **Decision.** Degree level, graduation window, CPT/OPT, citizenship or clearance, and future sponsorship are judged one by one as meets / does not meet / to confirm / not applicable, each with the quote that decided it. A single "does not meet" shows **Not eligible**, whatever the fit score is.
- **Why.** A 90% skills match is worthless if the posting requires U.S. citizenship. Averaging would hide exactly the information that saves the most time.
- **Unknown is not zero.** A requirement the posting does not state is left out of the score instead of counted as a gap, and the page shows how much of the weight it could assess.

### Truthful tailoring
- **Decision.** The resume writer only receives facts I have confirmed in my Profile. Every bullet cites the fact IDs it came from, and the app flags numbers, tools or "led" claims that the cited facts do not contain. Unconfirmed points are never sent.
- **Why.** The most expensive resume mistake is a claim you cannot defend in an interview.
- **Trade-off.** Tailored resumes are more conservative than what an unconstrained model would write. Missing facts come back as questions ("Do you have row counts for that SQL work?") instead of invented numbers.

### Checking the rules against my own data
- **What I found (Dec 23, 2026).** I compared the free wording rules with Claude's reading of the 105 postings I had analyzed. The rules had found 8 of the 15 that will not sponsor and none of the 2 limited to U.S. persons or cleared candidates. Two of the misses were worse than misses: "without requiring immigration sponsorship ... includes holders of OPT, CPT" was tagged *CPT/OPT friendly*, because the rule saw the letters and not the exclusion.
- **Decision.** Rewrite the pattern from the wordings employers really use, keep one copy shared by the server, the page and the extension (a test compares them), and store each wording as a labelled test. The new rules agree on all 17 and block none of the other 88.
- **Limit.** I wrote the rules after seeing these misses, so this is a regression set. New postings will bring new wordings.

### Sponsorship evidence from public data
- **Decision.** Two employer-level signals: USCIS H-1B approvals (FY2023, the last year USCIS published an employer file) and Department of Labor LCA filings in computer and math occupations over the last 12 months. The listing uses the stronger of the two; the posting's own "no sponsorship" wording overrides both.
- **Hard part.** Employer names differ between job boards and government files ("AMD" vs. "Advanced Micro Devices", "PNNL" vs. "Battelle Memorial Institute"). Matching uses a small alias table, drops only organization words ("BancShares", "Holdings"), and never shortens a name to a generic word, because a wrong match is worse than no match. Approximate matches are labelled as such.

### Local-first
- **Decision.** One Python standard-library server on 127.0.0.1 and plain files in `data/`. No account, no cloud database, no framework or build step.
- **Why.** The data is personal (Profile, applications, resumes). Keeping it local removed whole classes of problems: authentication, hosting cost, and sending personal data to third parties.
- **Trade-off.** There is no hosted version to sign in to. `python3 server.py --demo` runs it on synthetic data with stubbed Claude answers, and an [online demo](https://cccjoshua.github.io/internship-tracker/) shows a static copy with the same made-up data.

### Cost control
- Every Claude call is a button with a cost estimate, checked against a monthly budget before it runs. Posting analysis uses the cheapest model on boilerplate-trimmed text and is cached per job. Tailoring can run on a Claude Pro plan through Claude Code at no API cost.
- In my own use by Dec 17, 2026: 175 calls (96 analyses, 44 tailorings, 15 cover letters, 7 page readings, 7 rewrites, 6 salary-site checks) for about $0.78 in API fees; the 59 tailoring and letter calls ran on Claude Pro at no API cost.
- The ledger also showed a mistake: the 6 monthly salary-site checks (Claude with web search) cost $0.60, about three quarters of the total, for figures I rarely used. I removed the feature in 1.0.

## 4. What I removed, and why

Before 1.0 I went through every feature and asked whether I could explain and defend it in an interview. Three did not pass:

- **An expected-salary formula.** It aimed 70% up a posted range for a Master's student with a past internship and showed a "likely offer" band. Each step had a citation, but the multipliers were my own rules of thumb. Now the Apply step shows only the pay the posting states.
- **A monthly salary-site check.** Claude searched salary sites once a month. It was the single biggest API cost and fed the formula above.
- **Small-sample statistics in Insights.** Wilson intervals, Fisher's exact test and Spearman's ρ are correct (tested against SciPy values), but on a few dozen decided applications they mostly printed "not enough data" and made the page harder to read.

E-Verify, H-1B cap and the after-the-internship rating stayed, folded into one *Work authorization* card, because they answer a real question for an F-1 student.

## 5. Results (Dec 2026)

- 18,223 listings in the feed narrowed to 105 that fit my Profile (Dec 17), refreshed every 2 hours.
- In daily use for my own search since October 2026; 22 earlier applications were migrated from Notion.
- Each tailored resume is one page, cites its sources, passes the ATS check, and the version sent is kept for interview prep.
- 203 Python and 112 JavaScript tests (version 1.8), plus browser flows in Chromium and WebKit, run in GitHub Actions without secrets.

## 6. How it was built

I designed the product, wrote the requirements, chose the filtering rules and scoring weights, and test the app in daily use. The code was written with Claude Code as an AI pair programmer.

## 7. What I would do next

- **Calibrate the weights** against real outcomes once enough applications have replies (the app already logs score vs. outcome).
- **More sources** than one public feed, through the Chrome extension's queue or official job-board APIs.
- **Measure the eligibility rules on new postings**, with labels made by a person. The current set was used to write the rules, so it cannot show how they do on wording they have not seen.
