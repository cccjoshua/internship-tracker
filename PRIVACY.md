# Privacy policy

Internship Tracker and its Chrome extension. Last changed December 31, 2026.

**In short:** the tracker runs on your own computer. There is no account, no server of ours, no analytics and no ads. Nobody but you can see your data, and it is never sold or shared.

## What is stored, and where

| What | Where |
|---|---|
| Applications, contacts, notes, settings | `data/tracker.json` on your computer |
| Your Profile: education, experience, contact details, work authorization | `data/profile.json` |
| Job postings you opened, resumes, cover letters, exported files | `data/ai/`, `data/resumes/`, `data/letters/`, `data/exports/` |
| Backups of the above | `data/backups/` |
| Recruiters found on the web: name, job title, public page, and an address only if that page states it | `data/ai/reach.json` |
| An Anthropic API key, if you add one | the macOS Keychain, or `data/secrets.json` readable by you only |

The files are not encrypted by the tracker. FileVault on your Mac protects them when the computer is off.

## What leaves your computer

| When | What is sent | To |
|---|---|---|
| Listings refresh | a request for public files, nothing about you | GitHub (the SimplifyJobs lists) |
| You analyze a job, or its posting is checked once a day | a request for that posting | the employer's job site |
| You press an analyze, write or rewrite button | the posting, and the parts of your Profile the task needs | Anthropic, with your own key or Claude plan, under [Anthropic's terms](https://www.anthropic.com/legal/privacy) |
| You analyze a job, or press *Find a recruiter* | the company's name, for at most two web searches; nothing about you. Settings › Claude turns it off | Anthropic, with your own key. A page it names may be opened once to check an address |
| The first listings refresh | a request for a public file of H-1B records | USCIS |
| You press *Open in Gmail* or *Open the thread* on a message | that draft, its address and yours (so the right account opens), or the words to search for | Google, in your own Gmail tab |
| You press *Check for updates* | a request for the newest version | GitHub |

Nothing else is sent. If you never connect Claude, no text of yours leaves the computer.

## The Chrome extension

- **What it handles:** the page you press its button on; and, only if you turn on the two switches, job postings and submitted applications on the job sites listed in [its README](extension/README.md), and the email you open in Gmail or Outlook on the web.
- **On an application form**, when you press its button, it also reads the questions about work authorization and the answer chosen for each, and compares them with your Profile. That happens in your browser. The questions and answers are not stored or sent anywhere, not even to your tracker, and nothing on the form is changed.
- **What it is for:** adding that job to your tracker, updating an application, or checking those answers. Nothing else.
- **Where it goes:** to the tracker on your own computer (`127.0.0.1`). The extension talks to no other address.
- **What it keeps:** your switches, the tracker's address, and short fingerprints of the last 400 cards you answered. Until Chrome closes, also the company, title and link of the last posting in each tab. Emails are read once to suggest a status, and never stored or sent to Claude.
- Its use of what it reads follows the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Seeing, moving and deleting your data

- **See or move it:** Settings › Backup and export › *Download full backup* (.zip), or *Export CSV*.
- **Delete the applications:** Settings › Backup and export › *Clear all applications*. Backups stay in `data/backups/` until you delete them.
- **Delete everything:** double-click `uninstall.command`, move the folder to the Trash, and remove the extension in Chrome. No copy exists anywhere else.

## Questions

Open an issue at https://github.com/cccjoshua/internship-tracker/issues. Please leave out private details: issues are public. A change to this policy is listed in the [changelog](CHANGELOG.md).
