# Internship Tracker for Chrome

One press adds the job you are looking at to your own Internship Tracker. Two switches, both off until you turn them on, do more of it for you.

![The popup on a posting, and the card it shows on a job site](../docs/screenshots/clipper.png)

## Install

1. Start the tracker (`python3 server.py`, default http://127.0.0.1:8765).
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select this `extension/` folder.
3. Open a job posting and press the icon, or **Alt+Shift+J**. The first time, the tracker asks whether to allow the extension. Check that the ID ending matches and press **Allow**. Take it back in *Settings › Your data*.

After an update, press the reload arrow on the extension's card in `chrome://extensions`.

## What the popup shows

- **On a posting:** the role, the company, and what decides whether it is worth your time: work authorization, visa history, term, deadline and pay. *Add to tracker* or *Already applied* saves it. Everything it read is under *Edit details*, which opens by itself when the company or role is missing.
- **On a posting from New listings whose site the tracker cannot read:** *Analyze this posting*. The description on the page goes to your tracker and on to Claude (about $0.002), and the match appears on its row. It is not added to your applications.
- **On a job you track:** its stage, *Open in tracker*, and *Mark as Applied*.
- **On an application form:** each question about work authorization, the answer your Profile gives and why, and a warning when the form says something else. It reads the form and never fills in or sends anything. It knows radio buttons, Yes/No buttons, lists, Workday's own lists and text boxes, on questions asked in English.
- **On an email in Gmail or Outlook:** what it says, with the sentence it went by, and the application it means. One press updates it, and *Undo* takes it back.
- **When its rules are unsure:** *Read with Claude* fills in what is missing (about $0.002). Nothing goes to Claude until you press it, unless you turn on *Read unclear pages*.
- **When a company page shows its job board in a frame:** *Read it*. Chrome asks once to allow that one site.

**Right-click a job link** to save it without opening it. The tracker reads the posting from the link in the background.

## The two switches

Press the sliders icon. Chrome asks you once which sites to allow. Turning a switch off gives them back.

**Job postings.** On the job sites below, the icon shows **+** on a posting you do not track and **✓** on one you do. For an internship, a small card shows the deciding facts with *Add to tracker*. What can rule you out comes first and in amber: a work permit for a job abroad, a language, a class year, no sponsorship. Close it and it stays away for that posting. It never adds a job by itself: opening a posting is not a decision to apply. It does record an application when you press Submit **and** the site confirms it in the same tab within 15 minutes. The job is matched by its requisition number first, then by company and title. If the confirmation does not name the job, the card asks *Was it this job?* about the posting you came from, and records nothing until you say yes.

**Email.** When you open a message, the tracker's rules read it. The update is applied only when all of these hold, and the note has *Undo*:

- the employer wrote it (its name is in the sender's name or address, or its application system sent a message that names it; a personal address never counts),
- exactly one of your applications fits, by job number or by title,
- it moves that application forward or closes it, and the email is not older than the application.

Anything else that looks like news asks you to choose. A message without words about applications is not even sent to your own tracker. It cannot read your inbox, only the message on your screen.

## Sites

- **Job postings:** LinkedIn, Handshake, Indeed, Glassdoor, Greenhouse, Lever, Ashby, Workday, iCIMS, SmartRecruiters, Jobvite, Workable, SuccessFactors, Oracle Cloud, Eightfold, Avature, Amazon, Microsoft, Taleo, BrassRing, Rippling, BambooHR, Paylocity, UKG, Breezy, JazzHR, Wellfound, Work at a Startup, Y Combinator, Built In, Simplify. Applications are recorded on all of them except Indeed, Glassdoor, Wellfound, Work at a Startup, Y Combinator, Built In and Simplify.
- **Email:** Gmail and Outlook on the web.
- **By pressing the icon:** any page. It reads the job data most career sites publish, then the site's own layout, then headings and the main text.

## Privacy

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Read the page you pressed the icon on |
| `contextMenus` | The right-click items |
| `storage` | Your switches, the tracker's address, and a short fingerprint of the last 400 cards answered, so none comes back. Until Chrome closes, the company, title and link of the last posting read in each tab. No page or email is kept |
| `http://127.0.0.1/*`, `http://localhost/*` | Your own tracker. The extension talks to nothing else |
| optional `https://*/*` | Never granted up front. Asked for the sites above when you turn a switch on, or for one job board in a frame |

The tracker answers only the extensions you allowed. An allowed one can add jobs, change a stage and read your work-authorization answers. It cannot read your applications, the rest of your Profile or your backups. A web page cannot press the card's buttons: only a real press counts. The full policy is in [PRIVACY.md](../PRIVACY.md).

## Files

| File | Role |
|---|---|
| `popup.html`, `popup.css`, `popup.js`, `look.js` | The popup. It follows the tracker's light or dark setting |
| `background.js` | Right-click, the two switches, the card in the page |
| `watch.js` | On allowed sites: notices another posting or email |
| `submitted.js` | On application sites: a submit, then its confirmation |
| `extract.js`, `email.js` | Read one posting, or the open message |
| `form.js`, `authq.js` | Read the work-authorization questions on a form, and the rules that answer them (the same file as `web/authq.js`) |
| `clip.js` | What they share: sites, what counts as a posting, wording, the shape of a saved job |

Tests: `tests/e2e/submit.e2e.js` loads this extension into Chromium; `tests/ext/` has 25 page layouts and a form with nine questions; `tests/test_clips.py` covers the server's side.
