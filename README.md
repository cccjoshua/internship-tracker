<img src="web/mark-120.png" width="72" alt="">

# Internship Tracker

**Tells an international student whether an internship is worth an evening, and shows the sentence it went by.**

**[Open the online demo](https://cccjoshua.github.io/internship-tracker/)** (made-up data, nothing to install)

[![tests](https://github.com/cccjoshua/internship-tracker/actions/workflows/tests.yml/badge.svg)](https://github.com/cccjoshua/internship-tracker/actions/workflows/tests.yml)
[![release](https://img.shields.io/github/v/release/cccjoshua/internship-tracker)](https://github.com/cccjoshua/internship-tracker/releases)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![One job: a match score, then Right degree, Right graduation date, Can I work there and Will they sponsor later, each with an answer](docs/screenshots/job-fit.png)

Is the job open to my degree? Does my graduation date fit? Can I work there? Will they sponsor me later? Job boards answer none of these, so I built an app that does. I am an international MS student at Rice, and I use it every day for my own Summer 2027 search.

- **Finds:** narrows 18,000+ public listings to about 100 that fit, every 2 hours, and ranks them by a formula shown on every row.
- **Checks:** answers the four questions for each job, with the quote from the posting.
- **Writes:** tailors a one-page resume in which every bullet points to a fact I confirmed.
- **Tracks:** applications, deadlines, interviews and follow-ups, with a Chrome extension that adds a job in one press.

| | |
|---|---|
| **Built with** | Python standard library, plain JavaScript, a Chrome extension (Manifest V3), and the Claude API (optional) |
| **Tested with** | 300+ unit tests and full browser flows in Chromium and WebKit, on every push |
| **Runs on** | your own computer: no account, no cloud database, nothing to install but Python 3.9+ |

## Try it in a minute

Open the [online demo](https://cccjoshua.github.io/internship-tracker/), or run it on your own computer:

```bash
git clone https://github.com/cccjoshua/internship-tracker.git && cd internship-tracker
python3 server.py --demo        # made-up data, no API key, opens http://127.0.0.1:8766
```

To use it for your own search, follow the [setup guide](docs/SETUP.md).

## A look inside

| | |
|---|---|
| ![New listings with the match breakdown](docs/screenshots/listings.png)<br>**New listings.** Why each job ranks where it does. | ![A job that is not open to this student](docs/screenshots/job-not-eligible-dark.png)<br>**Not eligible.** One failed requirement decides, whatever the score. |
| ![Resume review: each required skill with the bullet that proves it](docs/screenshots/resume-review.png)<br>**Resume review.** Which bullet proves each required skill. | ![Insights: where applications stand and where they stop](docs/screenshots/insights.png)<br>**Insights.** Where applications stand and where they stop. |

*Every person, company and link in these pictures is made up.*

## Four decisions behind it

**1. Rules rank, the model reads.** The match is one formula I chose: skills 45, work authorization 15, education, experience, role and location 10 each. The same formula scores a listing from its wording alone and a posting Claude has read, and the first is checked against the second, so the app can say how far off its estimates are. It is free, repeatable and explained part by part. Claude is used where reading is the hard part: turning one messy posting into requirements with quotes.

**2. Eligibility is never averaged into fit.** A 90% skills match means nothing if the posting requires citizenship, so one failed requirement shows "Not eligible" whatever the score. What a posting does not say reads "Not stated". It is never counted as a yes or a no.

**3. The model that reads postings does not know who I am.** It extracts; the app compares the result with my Profile. The same reading therefore works for a citizen, a sophomore or a PhD student, and the prompt carries no personal data.

**4. A resume line has to point at a fact.** Claude writes only from Profile points I have confirmed and cites one for each bullet. The app then looks for what the fact does not say: a new number, a result turned around, a tool, a bigger verb, a wider scope.

## How well the checks work

I tested the rules that decide things for me, and kept the misses in the table.

| Check | Measured on | Before 1.6 | Since 1.6 |
|---|---|---|---|
| Finds postings that will not sponsor, or take only citizens or cleared candidates (free rules, no Claude) | 105 real postings I had analyzed, 17 of them closed to an international student | 8 of 17 | 17 of 17, with none of the other 88 blocked |
| Flags a resume bullet that overstates its fact | 40 labelled pairs, 20 overstated | 3 of 20 | 17 of 20, no false alarm on the 20 faithful ones |

Read these as regression numbers, not as accuracy on new data. The posting labels are Claude's reading of the same text, and the new rules were written after seeing the misses. The three overstatements still missed are ones where every word is plausible and only the meaning is wrong ("launched a program" for "drafted a proposal"). That is why the page says *read every line* before it lets you mark a resume reviewed. `node tests/claims.test.js --report` prints the current result.

## What I took out

Before 1.0 I removed three features I could not defend in an interview: an expected-salary formula built on my own rules of thumb, a monthly salary-site check that cost three quarters of my API spend, and significance tests on a few dozen applications. In 1.6 the "resume score" became a *check*, because three nonsense bullets with numbers in them also scored 100.

## How it was built

The product, the requirements, the filter rules, the scoring weights and the decisions above are mine, and I test it in daily use. Claude Code wrote much of the code as an AI pair programmer.

## Read more

| | |
|---|---|
| [Case study](docs/CASE_STUDY.md) | The problem, three versions, and the trade-offs |
| [Architecture and tests](docs/ARCHITECTURE.md) | How the parts fit together, and how to run the checks |
| [Setup guide](docs/SETUP.md) | Install, Chrome extension, Claude costs, your data |
| [Features](docs/FEATURES.md) | Everything the app does |
| [Chrome extension](extension/README.md) | Supported sites, permissions, privacy |
| [Privacy policy](PRIVACY.md) | What is stored, what leaves your computer, how to delete it |
| [Design system](docs/DESIGN.md) · [Writing standard](docs/WRITING.md) | How it looks, and the career guides behind the resume rules |
| [Changelog](CHANGELOG.md) | Milestones |

## Limitations

- **PDF fonts.** The PDF export uses the standard Times/Helvetica fonts. It refuses text they can't show (Chinese, Japanese, emoji) rather than printing "?". Use `.docx` for those. Accented Latin letters work in both formats.
- **Layout.** Line breaks match between the preview, `.docx` and `.pdf` because they share font metrics, but Word, Pages and other viewers may still differ slightly. Text in the PDF is selectable. ATS compatibility is not guaranteed.
- **Accessibility.** axe-core reports no WCAG 2.2 A/AA violations on 12 views in light, dark and increased contrast, or on the extension's popup. That is an automated scan with keyboard spot checks. No one has tested it with VoiceOver, and WebKit runs in CI, not Safari on a Mac.
- **Extension.** It reads English emails and form questions, and the page layouts of the listed sites; a redesign of a site can break its reader until it is updated. It is loaded by hand, not from the Chrome Web Store.
- **Data sources.** Listing data depends on the public SimplifyJobs feed and on each employer's page. Eligibility is only as good as the posting's wording and your Profile answers.
- **Outcome stats.** "Score vs. outcomes" is descriptive and doesn't predict interviews or offers.

## License

[MIT](LICENSE). Playwright (Apache-2.0) and axe-core (MPL-2.0) are used for development only.
