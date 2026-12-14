# Tracker Clipper

A Chrome extension that adds the job posting you are looking at to your local Internship Tracker in one click, from LinkedIn, Handshake, Workday, Greenhouse, Lever, Ashby or any company career site.

![Tracker Clipper](../docs/screenshots/clipper.png)

## Install

1. Start the tracker (`python3 server.py`, default http://127.0.0.1:8765).
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select this `extension/` folder.
3. Open a job posting and click the extension, or press **Alt+Shift+J**.
4. On a list of jobs (LinkedIn or Indeed search, Handshake, Simplify, a company's job list, an email), **right-click a job link → Add this job to Internship Tracker**. It is saved without opening it, and a note in the corner confirms it (or says it is already tracked).

If the tracker runs on another port, set it under **Tracker address** at the bottom of the popup.

## What it does

1. **Reads the page** you are viewing, in this order, and labels where each field came from:
   - structured page data (`JobPosting` JSON-LD, which most career sites publish, and schema.org microdata);
   - site-specific readers for LinkedIn, Handshake, Workday, Greenhouse, Lever, Ashby, Indeed, Glassdoor, SmartRecruiters, SuccessFactors (SAP), Jobvite, iCIMS, Workable, Simplify and Built In;
   - the page title, headings and the largest text block (also inside web components) as a last resort, or the text you selected before opening the popup.
   - The full description, including text hidden behind “Show more”.
   - **Embedded job boards:** a company careers page that shows a Greenhouse, Lever, Workday, iCIMS (and similar) posting in a frame gets a **Read the embedded posting** button. Chrome asks once to allow that board’s site; the frame is then read like any posting, and its link goes into the notes.
2. **Claude reads the page when the rules are unsure:** when the company is only the site's name (an aggregator such as Interstride / GoingGlobal or Handshake), the role is a banner heading, or the description is a best guess, the popup sends the page's readable text to your tracker, and Claude (Haiku, about $0.002 a page) fills those fields and trims the description to the posting itself. Fields from structured job data and anything you typed are never replaced; each field says where it came from. A **Read with Claude** button runs it by hand; turn the automatic reading off under Tracker address.
2. **Shows what decides “apply or skip” before you save:** work authorization as an F-1 intern sees it (CPT/OPT welcome · asks for U.S. work authorization, which CPT/OPT meets · no future sponsorship, a return-offer risk · CPT/OPT not accepted · citizens or permanent residents only · U.S. persons only under export control · clearance · or “not stated”), the term (e.g. Summer 2027), the degree levels named, and a warning when the role looks full-time. When the rules find no work-authorization sentence, Claude’s page reading fills it in. The work authorization, term and degree levels are saved in the job’s notes, so the tracker shows them before Claude analyzes the posting.
   - **Deadline:** read from the posting text in the usual forms (“Apply by March 15, 2027”, “Applications close 1/31/27”, “Deadline: 15 January 2027”, “Priority deadline: Nov 1”, taken as its next occurrence). A listing expiry used as the deadline is labelled and noted as such.
3. **Lets you check the fields:** company, role, location, work mode, posted date, deadline, pay, description track, **job ID** (requisition number) and the **link** (editable, so a page Chrome cannot read can still be saved by pasting its address; the tracker reads it when Claude analyzes the job). The job ID, term and embedded board link are added to the notes. Fields it could not find, or guessed (such as a listing expiry used as a deadline), are highlighted.
4. **Warns about duplicates:** if the tracker already has this posting (same link, or same company and role), it says so instead of adding it twice.
5. **Saves** it as "Save for later" or "I applied today", and can ask Claude to analyze the posting right away (about $0.001).

6. **Fills work-authorization questions on application forms** (new in 1.5). On an application page the popup lists the questions it found, such as “Are you legally authorized to work in the U.S.?”, “Will you now or in the future require sponsorship?”, “Authorized to work without restriction?”, “U.S. citizen or permanent resident?” and “Current visa status”. Next to each one it shows your answer from Profile › Work authorization, and why that is the answer. **Fill** selects those answers in the form (radio buttons, yes/no buttons, drop-downs, and an explanation box when it is empty). It works on Greenhouse, Lever, Ashby and similar forms, including forms embedded in frames the extension may read.
   - **The answers** follow what international student offices tell F-1 students (Carnegie Mellon OIE, University of Colorado ISSS, NACE). Authorized to work: Yes, because CPT and OPT are work authorization. Sponsorship now or in the future: Yes, unless your Profile says otherwise. Authorized without restriction: No. The rules are in `authq.js`, which the tracker’s Apply page uses too, so the page and the form always agree.
   - **You stay in control.** “Do you *currently* need sponsorship?” is offered but not filled with the rest, because employers word it differently; tick it if it fits. A custom drop-down (Workday's “Select One”) gets a **Copy** button instead. Every filled field is outlined so you can check it. Nothing is ever submitted, and only these answer fields are sent from the tracker: no name, contact details or resume.

**Right-click a job link:** the extension reads the job card around the link (title, company, location, posted date; LinkedIn and Indeed links are turned into their stable job address) and saves it. The tracker then reads the posting from the link in the background, and Claude analyzes it if "Analyze with Claude after saving" is on. When the card does not show the company or the role, the extension's own popup opens under its toolbar icon with what was found (no new window), instead of saving a half-filled job. **Right-click the page → Add this page to Internship Tracker** opens the same popup for the page.

The tracker queues each clip and removes it from the queue only after it is safely in `tracker.json`, so a clip is never lost if the page is closed.

## Permissions

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Read the posting in the tab you clicked on, and fill the work-authorization answers you approve, only when you open the popup. No background access to other tabs or sites. |
| `contextMenus` | The right-click items “Add this job to Internship Tracker” (on links) and “Add this page…”. Clicking one grants access to that tab only, like opening the popup. |
| `storage` | Remember the tracker address and the "analyze after saving" choice. |
| optional `https://*/*` | Never granted up front. Asked only when you press **Read the embedded posting**, and only for that one job board’s site. Remove it any time under the extension’s Details. |
| `http://127.0.0.1/*`, `http://localhost/*` | Send the clip to your own tracker. Nothing is sent anywhere else. |

The server accepts clips only from the extension and its own page, and only on 127.0.0.1.

## Files

| File | Role |
|---|---|
| `manifest.json` | Manifest V3, permissions, shortcut |
| `background.js` | Right-click menu: reads the job card around a link, saves it, shows a note in the page |
| `extract.js` | Runs in the page: JSON-LD, site readers, fallbacks |
| `popup.html`, `popup.css`, `popup.js` | The form, duplicate check, save and status, work-authorization answers |
| `authq.js` | What a work-authorization question asks, and your answer (shared with the tracker page) |
| `formfill.js` | Runs in the page: finds those questions and fills the answers you approve |
| `icons/` | The Waypoint mark at 16–128 px |

Tests: `tests/test_extension.py` (server side of the clip queue), `tests/test_clips.py`, `tests/ext/formfill.test.js` (finding and filling the questions on Greenhouse-, Lever-, Ashby- and Workday-shaped forms) and the work-authorization rules in `tests/core.test.js`.
