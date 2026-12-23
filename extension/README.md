# Tracker Clipper

A Chrome extension that adds the job posting you are looking at to your local Internship Tracker in one click, from LinkedIn, Handshake, Workday, Greenhouse, Lever, Ashby or any company career site.

![Tracker Clipper](../docs/screenshots/clipper.png)

## Install

1. Start the tracker (`python3 server.py`, default http://127.0.0.1:8765).
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select this `extension/` folder.
3. Open a job posting and click the extension, or press **Alt+Shift+J**.
4. On a list of jobs (LinkedIn or Indeed search, Handshake, Simplify, a company's job list, an email), **right-click a job link → Add this job to Internship Tracker**. It is saved without opening it, and a note in the corner confirms it (or says it is already tracked).

**The first time**, the tracker page asks whether to allow the extension and shows the last six characters of its ID; the popup shows the same six. Press **Allow** once. Take it back any time in *Settings › Your data*.

If the tracker runs on another port, set it under **Tracker address** at the bottom of the popup.

## What it does

1. **Reads the page** you are viewing, in this order, and labels where each field came from:
   - structured page data (`JobPosting` JSON-LD, which most career sites publish, and schema.org microdata);
   - site-specific readers for LinkedIn, Handshake, Workday, Greenhouse, Lever, Ashby, Indeed, Glassdoor, SmartRecruiters, SuccessFactors (SAP), Jobvite, iCIMS, Workable, Simplify and Built In;
   - the page title, headings and the largest text block (also inside web components) as a last resort, or the text you selected before opening the popup.
   - The full description, including text hidden behind “Show more”.
   - **Embedded job boards:** a company careers page that shows a Greenhouse, Lever, Workday, iCIMS (and similar) posting in a frame gets a **Read the embedded posting** button. Chrome asks once to allow that board’s site; the frame is then read like any posting, and its link goes into the notes.
2. **Claude reads the page when the rules are unsure:** when the company is only the site's name (an aggregator such as Interstride / GoingGlobal or Handshake), the role is a banner heading, or the description is a best guess, a **Read with Claude** button appears. Press it and the page's readable text goes to your tracker and from there to the Claude API (Haiku, about $0.002 a page), which fills those fields and trims the description to the posting itself. Fields from structured job data and anything you typed are never replaced; each field says where it came from. Nothing is sent to Claude until you press it. To have unclear pages read without asking, turn that on under Tracker address (off by default).
3. **Shows what decides “apply or skip” before you save:** work authorization as an F-1 intern sees it (CPT/OPT welcome · asks for U.S. work authorization, which CPT/OPT meets · no future sponsorship, a return-offer risk · CPT/OPT not accepted · citizens or permanent residents only · U.S. persons only under export control · clearance · or “not stated”), the term (e.g. Summer 2027), the degree levels named, and a warning when the role looks full-time. When the rules find no work-authorization sentence, Claude’s page reading fills it in. The work authorization, term and degree levels are saved in the job’s notes, so the tracker shows them before Claude analyzes the posting.
   - **Deadline:** read from the posting text in the usual forms (“Apply by March 15, 2027”, “Applications close 1/31/27”, “Deadline: 15 January 2027”, “Priority deadline: Nov 1”, taken as its next occurrence). A listing expiry used as the deadline is labelled and noted as such.
4. **Lets you check the fields:** company, role, location, work mode, posted date, deadline, pay, description track, **job ID** (requisition number) and the **link** (editable, so a page Chrome cannot read can still be saved by pasting its address; the tracker reads it when Claude analyzes the job). The job ID, term and embedded board link are added to the notes. Fields it could not find, or guessed (such as a listing expiry used as a deadline), are highlighted.
5. **Warns about duplicates:** if the tracker already has this posting (same link, or same company and role), it says so instead of adding it twice.
6. **Saves** it as "Save for later" or "I applied today", and can ask Claude to analyze the posting right away (about $0.001).

**Record applications when you submit them** (off until you turn it on under Tracker address): Chrome asks once for Greenhouse, Lever, Ashby, Workday, iCIMS, SmartRecruiters, Jobvite, Workable, Handshake and LinkedIn, and `submitted.js` runs there. It remembers which posting you are on, and records an application only when you press a submit button **and** a confirmation follows in the same tab within 15 minutes ("Thank you for applying", "Your application was sent", or the site's own confirmation address). A saved job moves to Applied, a job not in the tracker is added as Applied, a job already Applied is left alone, and a note in the corner says which. When the page does not show which job it was, the note asks you to click the extension icon, which opens the form set to "I applied today".

**Update from this email:** with a message open in Gmail or Outlook on the web, press the extension's button. It reads that one message (or the text you selected), and the tracker answers with a suggestion: received, assessment (with its due date), interview, offer or rejected, the sentence it went by, and the application it means. An application is ticked for you only when the job number matches, or it is the only one at that company whose title agrees with the email. Nothing changes until you press the button, and the tracker page can undo it. The rules cover English emails; the message is neither stored nor sent to Claude.

**Right-click a job link:** the extension reads the job card around the link (title, company, location, posted date; LinkedIn and Indeed links are turned into their stable job address) and saves it. The tracker then reads the posting from the link in the background, and Claude analyzes it if "Analyze with Claude after saving" is on. When the card does not show the company or the role, the extension's own popup opens under its toolbar icon with what was found (no new window), instead of saving a half-filled job. **Right-click the page → Add this page to Internship Tracker** opens the same popup for the page.

The tracker queues each clip and removes it from the queue only after it is safely in `tracker.json`, so a clip is never lost if the page is closed.

## Permissions

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Read the posting or email in the tab you clicked on, only when you open the popup. No background access to other tabs or sites. |
| `contextMenus` | The right-click items “Add this job to Internship Tracker” (on links) and “Add this page…”. Clicking one grants access to that tab only, like opening the popup. |
| optional application sites | Only after you turn on **Record applications when I submit them**: the ten sites listed there, so `submitted.js` can notice a submit and its confirmation. Turning it off gives them back. |
| `storage` | Remember the tracker address and the "analyze after saving" choice. |
| optional `https://*/*` | Never granted up front. Asked only when you press **Read the embedded posting**, and only for that one job board’s site. Remove it any time under the extension’s Details. |
| `http://127.0.0.1/*`, `http://localhost/*` | Send the clip to your own tracker. The extension talks to nothing else; the tracker sends page text to the Claude API only for **Read with Claude** and **Analyze**. |

The server accepts clips only from its own page and from an extension you allowed, and only on 127.0.0.1. An allowed extension can add jobs and suggest a stage; it cannot read your applications, Profile or backups.

## Files

| File | Role |
|---|---|
| `manifest.json` | Manifest V3, permissions, shortcut |
| `background.js` | Right-click menu: reads the job card around a link, saves it, shows a note in the page |
| `extract.js` | Runs in the page: JSON-LD, site readers, fallbacks |
| `email.js` | Runs in an open email (Gmail, Outlook on the web) when you press the button: subject, sender, date, text |
| `submitted.js` | Optional: notices a submitted application (submit press, then confirmation) and tells the tracker |
| `popup.html`, `popup.css`, `popup.js` | The form, duplicate check, save and status |
| `icons/` | The Waypoint mark at 16–128 px |

Tests: `tests/test_extension.py` (server side of the clip queue) and `tests/test_clips.py`.
