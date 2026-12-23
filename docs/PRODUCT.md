# Product brief

## Who it is for
A student applying for internships in the U.S., often an international student on an F-1 visa, who checks postings several times a day for a few minutes and spends longer sessions tailoring a resume. It is desktop-first, keyboard-friendly, and has a phone layout.

## What it must do
1. Show what to apply to today in under a minute.
2. Keep the pipeline current: Saved → Applied → Assessment → Interview → Offer or Closed.
3. Prepare a resume and cover letter from one Profile, without claims the Profile does not support.

## Constraints
- Runs on your own computer: Python standard library, plain JavaScript, no build step, no account. Data stays in `data/`.
- Ranking is a formula you can read and change in Settings. Claude reads postings and drafts text only when you press a button, with the cost shown first.
- Profile data is personal: it is never logged and never sent anywhere except to Claude for a call you start, without your name or contact details (past letters are stripped of them first).
- Example data in the repository uses fictional people and companies only.

## Principles
- The next action is visible without scrolling.
- One primary action per view.
- Color only when it carries meaning.
- Unknown is shown as unknown, never as a guess.
- Never lose data: revision-checked saves, backups, and files that cannot be read are copied aside, not overwritten.

## Accessibility
WCAG 2.2 AA (contrast, keyboard, visible focus, reduced motion), checked with axe-core. Chinese and Japanese names render correctly.

The design system is in [DESIGN.md](DESIGN.md).
