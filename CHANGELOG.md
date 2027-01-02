# Changelog

Milestones, newest first. Every commit is in the git log, and the day-by-day notes are archived in [docs/release-notes-2026.md](docs/release-notes-2026.md).

## 1.19.0 · Who to write to, found in advance (Jan 2, 2027)

- **The first message is due 14 days after you apply**, if nobody has answered (Settings › Goals, *Suggest a follow-up after*). The suggestion to write in the first week is gone; *Write now* is still on the application. If the message gets no answer, one more is due after the same time.
- **Analyze also looks for a person.** One lookup per company, in the background: a recruiting address the posting gives for questions (free), or else at most two web searches by Claude for a campus recruiter (about 1 to 2 cents). When the message is due, it opens with that person in it. Settings › Claude › Models turns it off.
- **Only what the search supports is kept.** The page must have come back from the search, and its title must carry the person's name and the company. An email address is kept only if it is written on that page. None is ever guessed, and sites that sell contact details are not searched. Most recruiters publish no address, so many results are a LinkedIn profile, and the message becomes a LinkedIn note.
- For applications from before: *Find recruiters* on the Contacts page looks up every company still waiting, with the highest cost on the button.
- Addresses a posting gives for disability accommodation, legal notices or fraud reports are never offered.

## 1.18.0 · Polite and professional (Jan 2, 2027)

The messages were compared, line by line, with what the career and writing centers of Harvard, MIT, Stanford, Yale, UChicago and Rice teach. They were short and true, but blunt for a first contact.

- **An email opens and closes like a letter.** *Dear Dana Lee,* the first time: the full name is polite without guessing Mr. or Ms. Type *Dr. Dana Lee* and it becomes *Dear Dr. Lee,*. After a conversation it is *Dear Dana,*. It ends with *Thank you for your time.*, your sign-off (*Sincerely,* unless your Profile says another), and a signature: full name; program, school and year; email and phone; links. A LinkedIn note still says *Hi*.
- **To an alum it is about them.** What you share, their path to the company, and a talk of 15 to 20 minutes in the next two weeks, or your questions by email. No example of your work, and no request for help with the application.
- **Your name comes first**, then your program and what you applied for.
- **Questions are requests**: "Would you be the right person to contact about this role" in place of "Are you the recruiter". Nobody is told how long their answer should be.
- **The thank-you** names their time, the one thing they shared, and offers help in return. The second message starts from your first one.
- **The check also looks at manners**: no greeting, no closing, no thanks, a word that reads as an order ("ASAP", "reply by"), a word too casual for a first message, more than one "!", words in capitals. "I am writing to" is no longer flagged: writing centers teach it.

## 1.17.0 · Messages a stranger can answer (Jan 2, 2027)

The three messages were read as a strict recruiter would read them, on 14 real postings. In 13 of them, the example did not show every skill that the sentence before it had just named. None of them said who was writing.

- **The example fits the sentence before it.** The tracker picks the confirmed bullet that shows the most of what the posting asks for, and names only the skills that bullet shows. A rare skill counts for more than one that is in everything you do. A point that does not start with what you did, or that is about something you left out, is not used.
- **Who you are comes first**, in one clause: your program, your school, when you graduate. The signature has your name as it is on your resume, so a recruiter can find the application, and your GitHub link.
- **One question, for this reader.** *Recruiter*, *Alum* or *On the team*: each ends with something that person can answer in a line.
- **No answer:** the second message says when you wrote, asks a yes-or-no question, and has a place for anything new since then.
- **A check before you send**, under the message: no name, no question or several, over 125 words, the company not named, a phrase that could be in any email, a slip such as "))". It is advice and never stops you. No Claude call.
- **From the right address.** Gmail opens in the account your Profile names, and the sheet shows it. Before, it opened the browser's first account, so a message could go out from a private address. Addresses at Outlook, Yahoo and the like leave the choice to Gmail.
- Titles are said the way a person says them: no season, no second language, no company at the end.
- *Which job was it?* on the Dashboard goes away as soon as you answer, and no longer comes back for a moment.
- *Copy intro message* on an application no longer asks a stranger for a referral.

## 1.16.0 · When to write, and a note that it is done (Jan 1, 2027)

**Three messages, one sheet**
- *Contacts* opens with *When to write*: you just applied, you talked to someone, no answer. Each row names who is next and has one button.
- The sheet drafts the message from the application and your confirmed Profile bullets, as an email or a LinkedIn note. No Claude call and no cost. It follows the fields until you edit it; after that your words stay.
- It opens the draft in Gmail or Mail, or copies it. The tracker never sends anything. It asks *Did you send it?* and records the message, the person and the date only when you say yes.
- After you apply, the Dashboard suggests one message under *Also to do*, for the best match of the week, and the Apply step shows it as what comes next. *Skip* moves on to the next one.
- After a conversation, the one thing they told you is asked for and never made up. *Remind me tomorrow* keeps what you typed.
- No answer: the wait counts from your last message. A second message is a reply in the same thread; the button finds that thread in Gmail. After that the tracker suggests closing, as before.
- *Find a recruiter* in Needs attention is now *Ask for news*, and finding someone is a step in the same sheet.

**The extension says that it is done (2.5.0)**
- When it records an application, a small note slides into the corner: *Marked as Applied in your tracker*, the job, and *View*. It leaves after seven seconds and waits while you point at it. Only a question is still a full card.
- The note is put back when a page clears it while starting, and shown again when the confirmation page moves on. The icon keeps a check mark.
- On a job you track, the popup shows its name from the tracker, not the page's largest words ("Thank you for applying").
- Reload the extension once in `chrome://extensions`.

**Also**
- Two open tabs: a contact added in one is no longer lost when the other one saved first.

## 1.15.0 · Fix a line where you see it (Jan 1, 2027)

*To tidy up* said "1 draft resume not backed by your Profile now" and its *Review* led to the list of all documents. From there it took four more steps to find the line, and nothing suggested what to write.

- **One press, one sheet.** *Fix* opens the line on the Dashboard: what your resume says, with the words in question underlined; what your Profile says; and a correction from Claude. *Use this line*, *Edit*, or *It’s true, keep mine*. Several lines come one after another. It ends by saying whether the resume still fits one page.
- **Every suggestion is checked first.** One that states a number or a tool your Profile does not back is not shown. Claude is asked only after you press *Fix*, one short call for the line on screen. The page as it was is kept as a version, and *Undo last* takes back a choice.
- **A true line can be kept.** A line that was flagged by mistake could only be cleared by rewriting it. Now it stays quiet until you change it or its fact.
- **A false alarm is fixed.** A Profile fact that says "two formulas with one" now backs "2 formulas into 1". The check read *two* as 2 and did not read *one* as 1.
- **Also to do** is the new name of *To tidy up*. Each row is a title, one sentence and one button. One or two rows are shown without a fold.
- The same sheet opens from Documents, the Review tab and the Apply step. In Review, lines to check are now at the top.
- Lines in a hidden entry, which do not print, are no longer counted.

## 1.14.0 · Not analyzed, not readable, and nothing to measure are three things (Dec 31, 2026)

- **A posting nobody has read shows no number.** Some career sites (IBM, Avature, Cornerstone) show a posting only in a browser. Its row wore a dashed ring with a guess, like a posting that only waits for *Analyze*. It now shows a crossed-out page and says why.
- **One press reads it from Chrome.** Open the posting, press the Internship Tracker button, then *Analyze this posting*. The match comes back to its row in New listings, and nothing is added to your applications. The button on such a row is *Open*; pasting the description is still in the ⋯ menu.
- **A posting that names no skills keeps a number.** The job page said there was not enough information and guessed that the text was cut. It now shows the estimate and says that the posting names no tools or languages.
- The key above the list reads *Match* and *Estimate, not analyzed*.
- Two addresses of one Avature, Cornerstone or ADP posting are recognized as the same job.
- Reload the extension once in `chrome://extensions` (2.4.0).

## 1.13.0 · Apply, easier to read, and a calmer sign of work (Dec 31, 2026)

- **Apply starts with what you send.** Resume, cover letter, *Open the posting* and *I applied* are one card at the top; before, the button was the last thing on the page. Each document says where it stands in a few words, and a mark always says what still needs a look.
- **Expected salary is one line and one strip.** The sentence says how the pay compares with your other jobs; the strip shows their range, the middle half and the middle one, with this job on top. It replaces a dot for every application and a legend of four symbols. The pay is stated once.
- **A calmer sign that something is running.** The line across the top of the page is gone. A small ring turns where you pressed; when you are on another page, a capsule in the corner names the work and the company, counts the seconds, and takes you back.
- **An analyzed job shows its measured match.** When a posting names its tools in the description of the work and not in a list of requirements, the job page measured them and the lists did not: the row kept its dashed estimate, with no *Analyze* and no reason. Both now measure the same skills. A posting that truly names none says *Analyzed: too little to measure*.
- **Analyze goes down the list in the order you see.** Postings on sites that cannot be read are last in their group, under a line that says so, instead of between the rows it skips. *Analyze top 8* is now *Analyze next 8*.
- **What’s new** in *Settings › About* (and in the ⌘K menu): the changes since 1.9 in plain words, grouped by what you do with them.
- *Likely cap-exempt* now reads *Likely no H-1B lottery*, and the glossary explains it. *One-line headline* in the Profile is now *About you*, and counts toward a complete Profile.

## 1.12.1 · The middle job is named on the chart (Dec 31, 2026)

- *Insights › Your match*: the line at the middle job now says *Middle 66* on the chart itself. Its symbol in the tile above looked like the letter I and is gone.

## 1.12.0 · One standard for every match (Dec 31, 2026)

The number in a dashed ring and the number in a solid ring were worked out by two different formulas. A quarter of the first was how new the posting was. Checked against 90 jobs that had both, the estimate ranked jobs barely better than chance.

**One formula**
- Estimated or analyzed, a match is made of the same six parts with the same weights: skills 45, work authorization 15, education, experience, role and location 10 each. One table in *Settings › Scoring* sets them for both.
- The same limits apply: 35 when a requirement rules you out, 50 when most required skills are missing, 70 when the posting will not sponsor later or needs a work permit.
- How new a posting is no longer changes how well it fits. It breaks ties, and *View › Newest* still sorts by it.
- Listings and applications are on one scale and sorted together. A number kept from the old formula, with no posting text to read again, is no longer shown.

**Better estimates**
- Postings are read for 152 skills instead of 66. Skills were the source of nearly all the error.
- Estimates are checked against every job you analyzed, each one predicted from the others only. The page says how far off they are, and shows the likely range beside the number.

**See where you stand**
- *Insights › Your match*: how your analyzed jobs spread from weak to strong, which part costs the most points, and which missing skills would add the most.
- The preview, the job page and Insights draw the parts of a match the same way.

**Also**
- The Mac notification for new listings counts skills you have; it no longer uses a score of its own. The terminal list does the same.
- "C/C++" and "HTML/CSS" are met by either skill in an estimate.

## 1.11.0 · The right facts, readable at a glance (Dec 31, 2026)

Every listing of a real feed was read again and compared with what the page said about it.

**Facts that were wrong**
- Visa records of another company. "CAPITAL Services" showed Capital One's 1,833 filings and led the list; "CLEAR" showed Clear Street's. When a company's name is an ordinary word, only records under exactly that name count. Otherwise the row says *No visa record*.
- Postings for undergraduates only. When the feed names no degree but the posting says "you are an undergraduate student", the job is no longer listed for a Master's student. Look under *hidden, other degrees*.
- Work authorization wordings that were missed: "will not sponsor … including F-1 CPT, OPT", "authorized to work on a permanent basis", "cannot offer employment to F-1 visa holders who require sponsorship".
- "Application Close Date" is read as a deadline. "Excel in a team" is no longer the Excel skill.

**Estimates closer to the measured match**
- Estimates ran about 15 points above the match you got after analyzing. They are now adjusted with every job you analyzed, applications included. Before, only listings still in the feed counted, and those were too few.

**Easier to read**
- New listings: one block per skill the posting names, filled for the ones you have, and a mark beside what it says about sponsorship. Deadlines this week read *Closes in 5 days*. Nothing is cut off on a narrow window.
- How you match: every bar has the same length, so 14 of 14 looks full.
- Shorter wording on the job page, Dashboard, Contacts and Documents; tidier phone layout.
- Reload the extension once in `chrome://extensions` (2.3.1).

## 1.10.1 · More postings are read, and every row can be analyzed (Dec 31, 2026)

*Analyze* was offered only on listings whose text had been read, and nothing said so: one section had 9 new listings, a button for 2, and no action on the other 7. About a third of the list was unread.

**Five more kinds of career site are read**
- ADP Workforce Now, UKG Pro, Phenom and other sites that describe the job for search engines, Oracle under an employer's own address, and Greenhouse inside an employer's own page. Skills, deadlines and sponsorship wording now come from the posting there too.

**Every listing has its action in the same place**
- Point at a row: *Analyze*, or *Paste* when the site does not show its postings to other programs. Paste opens the job page with the box ready.
- The section's button says what it covers: *Analyze 5 of 9*.
- A posting that says "open until the role is filled" was taken for a filled one and left the list. It stays now.
- *Retrying at the next refresh* appears only when a site was busy or down. Before, it was also shown for sites that no retry could read, and the words were cut off.

## 1.10.0 · Check a form before you send it (Dec 31, 2026)

**Work-authorization questions on application forms**
- Press the extension's button on an application form. It shows each question about work authorization or sponsorship, the answer your Profile gives, and why. When the form already says something else, a warning says so.
- It reads the form and changes nothing on it. An earlier branch filled the answers in; that was dropped, because choosing Yes or No takes one press, knowing which is right is the hard part, and Workday's lists could not be filled anyway.
- A question that asks two things at once, or says "not", is marked *Your call* instead of answered.
- Form answers on the job page and the extension use the same rules (`authq.js`). Two common questions are new there: sponsorship for this internship, and working without restriction. Your own wording from Profile now comes first.
- Reload the extension once in `chrome://extensions` (2.3.0).

**Preferred places**
- A place counts only as a whole word. "CA" was found in "Chicago", "NY" in "Sunnyvale" and "CO" in "San Francisco", which raised their match. A state's name and its two letters count as the same place.

## 1.9.3 · One system (Dec 31, 2026)

Every page, pane, job step, dialog and form was measured, on a computer and a phone: 74 screens, about 4,500 pieces of text and 700 buttons.

**One size for each kind of control**
- Fields were 28, 32, 36 or 38 px high depending on the page; all are 32. Two kinds of segmented control are one. Small buttons, tags and subheads have the same corners, weight and size everywhere.
- Three leftovers of an older blue are gone. Settings and Profile cards have the same margins.
- `npm run test:consistency` measures all of it and fails on anything out of line. It runs with every change.

**Pages that did not agree**
- Insights asked to follow up on applications you had put off until a later day, and its button led to a Dashboard with nothing to do. Both use one rule now, and Insights names the day.
- The four steps on the Dashboard (*Analyze, Resume, Contact, Apply*) are the ones on the job page (*Analyze, Resume, Cover letter, Apply*).
- Roles are written in full in Profile, as everywhere else.

**Easier to read**
- The Resume column shows the part of a file name that differs, not the same first words in every row. The full name is in the tooltip.

## 1.9.2 · Every list says how it is ordered (Dec 30, 2026)

Each page was looked at with 118 applications and 150 listings, as in a real season.

**Order**
- Applications › List: interviews and steps with a date come first, then follow-ups, the longest wait first. Before, an interview in three days stood below fifteen follow-ups, and the waits (20, 18, 16, 15, 20 days) were not in order. The section says which order it uses, and so does each column of the board.
- Dashboard › Needs attention: an interview today comes before every follow-up, and all rows share one layout.
- New listings: *Newest first* groups by when a job was posted, and *Deadline soonest* by when it closes. Before, both kept the match groups, so the newest listing was not first.

**Easier to tell apart**
- *Closed* can show one ending at a time: rejected, withdrawn, no response, missed deadline or posting closed. *All* now opens the closed ones too; it looked the same as *Open*.
- Rows start with the job title. The role is plain text after it instead of a gray label in front. Dates in *Closed* are dates, not "24 days ago".
- *Resume* says what was made here (*Tailored*, *Submitted*) or nothing. "SWE base" stood there even when no resume had been made.
- A listing that closes soon names its deadline once, not twice.
- Profile has the same grouped sidebar as Settings.

**On a phone**
- Contacts has a button at the top; it could only be reached through search. The two filters share a row, and the Profile sections are one menu.

## 1.9.1 · Settings, sorted (Dec 30, 2026)

- Four groups named for what is in them: *Job search*, *Connections*, *Your data*, *App*. Before, *Every day* and *Advanced* did not say what they held, and *About* sat under *Data*.
- No setting page shares its name with a page of the app: *New listings* is now *Listings feed*. *Sponsorship data*, *Your data* and *Data check* no longer sound alike.
- Things are where their name says. The Chrome extension and the calendar have their own page. Everything about visas is together: hiding, points taken off, and the public records. Lowest pay moved from Goals to the feed, and the tour from Appearance to About.
- *Backup and export* is in four steps: back up, export, import, start over. *Add* and *Replace* say what an import does.
- One icon a row, and a number on *Data check* when something needs a look. On a phone the list is one grouped menu instead of a block of words.
- The keyboard's focus ring stays inside its row instead of touching the one above.

## 1.9.0 · Ready for other people (Dec 30, 2026)

A check of the whole app as if it were about to be published: hostile requests, damaged files, a full disk, a new user, 1,500 applications.

**Your data**
- A save has to say which version it changes. Before, a request without one replaced everything.
- Data a browser cannot read (`NaN`) is refused instead of saved, and so are two applications with one id.
- Losing five or more applications at once is always copied to the backups first. Backups are written whole or not at all, and a cut-off one is not offered.
- *Clear all data* is *Clear all applications*, says what goes and what stays, and asks in words.

**Applications Chrome saw go out**
- When the extension cannot tell which job an application was for, it asks on the job site, and that card closes with the page. The Dashboard now keeps asking (*Which job was it?*) for two weeks, and the answer counts on the day you sent it.

**When something goes wrong**
- With about 500 open applications, a request at every start grew past its limit and never ended. It now goes in parts.
- A refused upload, a full disk, a folder that cannot be written and a port in use each say what happened and what to do.
- Twenty windows asking at the same moment are all answered. Before, some were turned away.
- A stalled connection is let go after 30 seconds. A posting larger than 25 MB is refused. The log is cut at 2 MB.
- An update waits until Claude has finished what it is writing.

**New**
- Settings › About: the version, *Check for updates* (asks GitHub only when pressed), *Report a problem*, and the [privacy policy](PRIVACY.md).

**Back and Forward**
- They follow the levels of the app, as in Mac apps with a sidebar, instead of every click. A page in the sidebar is the top and dims both. From a job, Back leads to its list in one press, whatever steps or other jobs you looked at, and the top is never more than two presses away.
- Forward returns to exactly what Back left, until you open something else. ⌘[ and ⌘] do the same.
- Fix: pressing the sidebar page you were already on made the next page forget where it came from.

## 1.8.1 · One answer under the pointer (Dec 29, 2026)

- The same kind of thing now answers the pointer in the same way on every page: rows and quiet controls get one pale blue tint, links an underline. Before, links alone answered in three ways, and 18 kinds of controls (segments, disclosure lines, section headers, names in tables) did not answer at all.
- Rows under *Sent today* and *This week* are tinted, and the whole row opens the job.
- The toolbar starts with a sidebar button, Back and Forward, as in Finder and Safari. The sidebar could already be hidden, but only with ⌃⌘S; the installed app had no way forward at all.
- `npm run test:keyboard` walks every page with Tab: names, focus rings, target sizes, the reader's own text spacing, and dialogs that keep and return the focus.
- Pages, menus, dialogs and side panels arrive with one curve and two speeds. Nothing plays under Reduce Motion.
- `npm run test:hover` points at every kind of control and fails on a silent one; it runs in CI.

## 1.8 · One job, one record (Dec 29, 2026)

**The extension (2.2). Reload it after the update, then press *Allow them* once for the new sites.** The version before could add a job a second time, and did not notice applications sent on SuccessFactors.
- **A job is its requisition number, not its address.** Workday shows one job under many addresses and can put a company code before the employer's name. The number in the address now decides, on 14 application systems; two numbers are two jobs, even with one title.
- **Applications are recorded on 24 application systems instead of 10**, SuccessFactors, Oracle, Eightfold, Avature, Amazon, Microsoft and Taleo among them.
- **When the thank-you page does not name the job, it asks.** *Was it this job?* names the posting you just opened from the tracker or read in Chrome. Nothing changes until you say yes.
- SuccessFactors' "Successfully Applied to ..." is read as the job's title and matched to the saved job, also when you press the icon there.
- Buttons and confirmations inside web components (SmartRecruiters) are seen. Words that were on the page before you pressed prove nothing.
- Email: a message from the employer's application system (`name@myworkday.com`) counts as the employer's when it names the employer.

**The project page.** The README is an overview now; [setup](docs/SETUP.md) and [architecture](docs/ARCHITECTURE.md) have their own pages. The demo's made-up student has a full resume.

**The tracker.**
- *Sent today* and *This week* count a job once, even if it has two records. Settings › Data check finds such pairs and *Keep one* merges them, with Undo.
- Pressing *Sent today* or *This week* lists the jobs behind the number: match, role, status, next follow-up, posting. Goals are changed in Settings › Goals.
- *Delete* asks in words and says that nothing is deleted yet. The button used to change its own label to "Click again to delete", which looked like it was done.
- Fix: a job closed before it was sent can still become Applied when you send it after all.

## 1.7 · Easier to read (Dec 25, 2026)

- **Size.** Text is one step larger (14 px rows, 12 px at least), buttons are 28 to 32 px high, and on a phone every button answers to a 44 px touch.
- **Charts that explain themselves.** The weekly chart had four patterns, five legend entries and a "How to read this chart" note. It is now one color, with the goal named on its line. The Dashboard's 35 small boxes are seven columns.
- **Numbers that agree.** *How long you have waited* uses the same 30-day line as *Where you stand*, so the two add up. The listing count matches its tab after you save a job.
- **Plain words.** "Recency", "Sponsorship evidence", "Path unknown", "quiet 14 days" and "master resume" are now "How new it is", "Visa history", "Not clear yet", "no reply for 14 days" and "starting resume". The job page asks "Can I work there?" and "Will they sponsor later?".
- **Alignment.** Text buttons line up with the text above them, cards and settings share one spacing, and *Add application* no longer drops to a second row at 1280 px.
- Fix: "1 visas approved", "$0.0000", a filtered-out list too narrow to read that Esc did not close, and a phone button cut off at the left.
- Fix: a button in a list header jumped 14 px down while it was pressed; in Safari the press then hit the header behind it.
- The layout check now also fails on text under 12 px and on controls that are too small, or that something else covers on a phone or tablet.

## 1.6.1 · Read the real pages (Dec 25, 2026)

**The extension (2.1). Reload it after the update.** Tried on 40 live postings from my own feed.
- A job in Paris that needs fluent French and is for final-year students showed only "Not stated". Such facts now come first, in amber: work permit abroad, language, class year.
- Fix: the company was missing on every Greenhouse application page and on SuccessFactors career sites, one Lever page stopped the reader, and "Access Denied" was offered as a job.
- Reads seasons such as "2027 Summer" and "Été 2027", writes pay one way ("€3K / month"), and drops words that are not part of a place or a title.
- 25 job sites instead of 17. The card leaves when you move to another posting or add the job in the popup. Empty fields wait behind *Add deadline, job ID and more*.

**The tracker.**
- *Back* appears only on a job, and names the list it leads to. Sidebar pages have none.
- Analyzing a list is quiet: each ring shows its own progress, the title row counts and has *Stop*, and no column moves. It used to show a spinner and "Analyzing..." on every row.
- A page left open during an update says *Update ready: reload*.
- Phone: *Analyze top 8* covered the title of its list, and two rows were squeezed. The layout check now also looks for a button over a text.
- Addresses such as `#applications` and `#documents` open the right page.

## 1.6 · Four questions, and checks that hold up (Dec 25, 2026)

**The Chrome extension, redesigned (2.0). Reload it after the update.**
- Fix: since Dec 24 every *Save to tracker* from the extension was refused ("notes must be an object"). A type check meant for another endpoint caught it. A test now saves a job the way the extension does.
- The popup shows the job, the facts that decide, and one button. The 12-field form is under *Edit details*. It is brighter, and follows the tracker's light or dark setting.
- *Job postings* switch: on 17 job sites the icon says whether you track the posting, and an internship gets a card with *Add to tracker*. A list of openings gets nothing.
- *Email* switch: a clear email updates its application when you open it, with Undo; an unclear one asks. The employer must have written it, and exactly one application must fit.
- *Undo* also works after the tracker took the change.

**Simpler pages, and the last audit.**
- *Form answers* are three short lists (Visa, Experience, About you); pressing an answer copies it.
- The resume editor opens with its sections closed: select a line on the page, or *Open all*. Page format is one line.
- *Documents* opens on what needs you. It counted rejected and withdrawn jobs (13 instead of 1 in my data). Each cell is two lines, and a role shows eight jobs before *Show more*.
- Insights: *Rejected* and *No reply* were hard to tell apart; both now meet 3:1 on the panel and against each other. The selected part of a segmented control was darker than its track in dark mode.
- Text stuck out or was cut at 320 px, and long names were cut at any width. The audit now runs at six widths, on real data too.
- New checks: links and console errors, the online demo, and WebKit, the engine of Safari.
- An online demo with made-up data can be built with `npm run build:demo`.

**The four questions.** A job page now answers, in this order: Right degree? Right year? Can I work it? Could I stay? A posting that says nothing about sponsorship used to read "Not required"; it reads "Not stated".

**One name for each thing (Dec 25).**
- A status has the same name on every page: To apply, Applied, Assessment, Interview, Offer. The Dashboard said "Waiting", the board "Saved" and "Interviewing".
- One score name: *Match* (solid ring), or *Estimated match* (dashed ring) before a posting is analyzed. It was Fit, Estimate, Listing priority and Top priority.
- Insights: the weekly chart covers the period you choose, its groups say their cut-off ("Waiting, under 30 days", "No reply, 30+ days"), and the open list says that it covers every date.
- A resume has one check number on every page. The list and the job page could differ by a point, because one of them did not know the page layout.
- Plain words: role names in full instead of SWE, DE, DA, DS and BIE; "Filed for visas before (66)" and "No sponsorship history found" instead of "66 H-1B filings" and "No H-1B record"; *Starting resume*; *From your Profile*; *Likely, please confirm*. The glossary explains each.

**Today at a glance (Dec 24).**
- The Dashboard opens with your progress on one line (sent today, this week, open applications), then *Do this next*, then *Coming up*, a three-week calendar of interviews, deadlines, next steps and follow-ups. *Needs attention* appears only when something is due.
- *Write several resumes* (was *Prepare several*) sits with the list it works on, and its dialog says who does what. The steps of a job are a numbered path instead of rings that looked like choices.
- A Back button on every page returns to the page and the scroll position you left, also after a reload. *Skip to content* used to jump to the Dashboard, and an unknown address showed it without a word; both fixed.
- A job site that does not answer is not a closed job: the job stays, says "Job site is down", steps back one place in the queue and is checked again at every refresh. A failed name lookup is tried twice before a resume or letter falls back to the saved text.
- The message after writing a resume or letter is one short line; what needs your attention stays on the page.
- Fix: "2 large language models" was flagged as unsupported by a fact that says "2 LLMs", and skills named in coursework were reported as not on the page.
- *About the job* replaces *Job facts*: a grid of facts, the posting's quotes on request, keywords split into yours and not yours, and everything else folded. What the posting leaves out is one line.
- Fix: "Less than two years of experience" was read as a two-year minimum.
- Fix: a deadline that falls after the job starts (a typing error in the posting) was scheduled as real. It is shown with a note and no longer set as your deadline.
- The Claude API counts as an inferred match for "LLM APIs" and "APIs", and AWS for "Cloud platforms".

**Privacy.**
- Fix: past cover letters were sent to Claude as style samples with the name, email, phone and links in their header. All of that is removed first, and a test checks every prompt.
- The Chrome extension no longer sends an unclear page to Claude on its own. *Read with Claude* is a button; automatic reading is a setting, off by default. **If you use the extension, reload it.**
- The posting analysis no longer describes the candidate. It was written for an F-1 master's student, so its pay and red flags could be wrong for anyone else.

**Checks.**
- Work-authorization wording: the free rules missed 9 of 17 postings closed to an F-1 student in my own data, and tagged two of them *CPT/OPT friendly*. All 17 are found now. One pattern is shared by the server, the page and the extension.
- Fix: the listing preview showed "Sponsorship: Not stated" for every analyzed posting, including citizens-only ones. It now shows what the analysis found.
- Resume bullets: numbers used for something else, reversed results, unknown tools, inflated verbs and invented scale are flagged.
- "Resume score" is now "Resume check", and says how many required skills are on the page.
- Fit is capped at 50 when fewer than 40% of three or more required skills are yours.
- Fix: a housing stipend, sign-on bonus or relocation amount was averaged into the hourly pay.

**The writing standard.** Resume and letter rules now follow published guides from Harvard, MIT, CMU, Berkeley, Rice, Google, Microsoft and Amazon, listed with links in [docs/WRITING.md](docs/WRITING.md).
- Letters: 200–300 words instead of 250–380, a closing thank-you, no more than 60% of sentences starting with "I", and a warning for any `[blank]` left in.
- Resumes: a result keeps its limits (one model, one data set), and a check looks for work with other people.
- Fix: finished work inside a current project was flagged for being in the past tense.
- A Profile fact marked `HOLD:` or `(Superseded …)` is no longer sent to Claude.

**Never lose data.** Two timing bugs the browser tests had been hitting:
- *Mark reviewed* pressed while an autosave was still on its way looked like a conflict with another tab, and the mark was lost. Saves of one document now go out one at a time.
- A background redraw took the focus away from the field you were typing or pasting in. The field, its text and the cursor now stay.

**One person before you apply.**
- The Apply page starts with *First, one person at [company]*: LinkedIn searches for alumni and recruiters, and a first message to copy that asks for a talk, not a job. *Apply without one* is always there, and is remembered.
- The message and the follow-up note fit the 200 characters LinkedIn gives a free account (they were written for 300, which needs Premium).
- Insights compares applications with and without a contact, with counts only until each group has 10.

**Listings, backup and access.**
- New listings has two views, *United States* and *Abroad*, with a country filter. The Dashboard's queue stays in the United States; a search looks through both.
- Dates in a posting's title or link beat the feed's term label: "Jan - June 2027" no longer appears under Summer 2027. Year-round programs are filtered out, and an internship over 4 months shows its length.
- A title that says only "engineer" and that the feed files outside software earns half the role points until you read the posting, so "Semiconductor Equipment Engineering" no longer ranks with software jobs.
- The guided tour covers what is new (Abroad, *Allow*, stages from email, one person first, full backup), is shorter, and opens a real job for the four steps.
- Fix: the Dashboard asked you to fix old drafts for jobs you had closed. Only drafts you may still send count.
- Fix: the Data check used the UTC date, so a status set this morning in Asia read "in the future".
- Fix: a row in *How you match* could show more points than its maximum (14/13).
- Fix: the first clip failed when the data folder did not exist yet; the clip queue is now written like every other file (atomic, private), and an unreadable one is kept aside instead of replaced.
- A request with a wrong type gets a clear 400. 4,636 malformed requests caused 80+ server errors before, none now.
- "HOLD until January 11, 2027: …" on a Profile point keeps its whole entry away from Claude until that day.
- *Settings › Your data* downloads a full backup: applications, Profile, resumes, letters and analyses in one .zip, without the API key. Restoring it sets the current data aside first.
- A Chrome extension is answered only after you press *Allow* once in the tracker (extension version 1.8). Even then it can only add jobs and suggest a stage, not read your data.
- The Applications list draws about nine times faster with 1,000 applications: it was building a new date formatter for every cell.
- On the Apply page the person to write to comes first, above the documents.
- Resumes and letters use Sonnet 5.6 (same price per token), with Sonnet 5.5 as the fallback. Settings that named 5.5 move over once; choosing 5.5 again is kept. Tested with a stubbed Claude, not yet with real calls.

**Update from an email.** Open a message in Gmail or Outlook on the web and press the extension's button (version 1.7).
- It suggests a stage (received, assessment, interview, offer, rejected) and shows the sentence it went by, plus the due date of an assessment.
- An application is ticked only when it clearly fits. If the email names another role at the same company, it says so and leaves the choice to you: a rejection for one opening must not close another.
- Fixed rules on your computer, no Claude call, nothing from the email stored, no new permission. The change is one press, with Undo in the tracker.

**Prepare several.** *Prepare several…* on the Dashboard reads up to ten postings and writes a tailored draft for each, one at a time. The cost shows before you start, a job you are not eligible for is skipped before its resume is written, and every draft waits for you to read it. The weekly goal can be a range (25–30).

**What you sent stays as sent.** A submitted resume or letter opens read-only, without warnings about a page nobody can change; *Edit a copy* starts a new draft.
- Fix: opening a sent resume could adjust its bold words and save it as a new edit.
- Fix: a skill ticked in Settings long ago counted as "in your Profile". There is one list now, the Profile's; leftovers are shown there to add or drop.
- Fix: Insights called 30 days of silence a "result". Rates are now "of the N no longer waiting".

**One thing to do.** The Dashboard opens with *Do this next*: one job, why it is first, one button.
- Fix: the queue recommended saved jobs that the daily tidy-up closed a second later. A job past your age limit now leaves the queue, and nothing is closed without asking unless you turn that on.
- First-run setup asks for degree, graduation and work status, which the four questions depend on, and finds your skills in a pasted resume (read on your computer, not stored). A checklist shows the next step until your first application.

**An answer to every press.** A spinner in the pressed button, a bar at the top while the server works, and messages in the corner instead of over the list. `npm run test:feedback` presses 180+ kinds of buttons and fails on a silent one.

**Fewer words, clearer groups.** The sidebar and Settings are grouped; rarely changed options sit behind one line. Settings › Claude went from 614 words to 115. Pages stop growing at 1,240 px.

**Numbers that say what they mean.**
- Rejected and No reply are counted apart in Insights, and advice leaves out applications still waiting.
- Fix: the four-week forecast counted applications already waiting as if they were new ones.
- Fix: a lump sum ("$9,000 for the summer") was read as yearly or monthly pay. It is shown as written.
- Deadlines: 24 found in 108 real postings, up from 19 ("accepted at least until…", "submit your application by…").

**Fit you can add up.** The job page shows points that add up to the score; a longer track counts more, and the largest loss comes first. Skills are one square per requirement: shown in your work, only listed or inferred, missing. The dashed outlines and symbols are gone.
- Fix: "San Francisco", "New York City" or "San Jose, California" read as outside the United States. 18 of my 105 analyzed postings lost location points for it.
- Fix: with one rate per degree ("Undergraduate $40; Master's $50"), a master's student was told $40.
- Export-controlled work (ITAR/EAR) that depends on access without a license now reads "At risk" under *Can I work it?*, not "Yes".

**Nothing cut off.** Menu hints sit under their label. `npm run test:overflow` checks 180 pages, menus and dialogs at five widths on data with long names.

**Listings.** 68 software and data postings that one day's feed had filed under "Other" (such as "Salesforce Software Engineer Intern", caught by the word "sales") are back. U.S. citizens keep citizenship-only roles. The season follows the calendar instead of a fixed year.

**Pages.** Needs attention shows two lines before cutting text; New listings explains its two rings; Insights shows "2 of 5" instead of a percentage until a step has 10 applications, and no longer gives advice its numbers do not support. The accessibility scan now covers Documents (it had been scanning the Dashboard twice).

**Cover letters.** The rules ask for 2–3 requirements answered in detail instead of 4–5 touched, and the first paragraph may open with the company.

## 1.5 · Pay you can compare, Settings you can find (Dec 18, 2026)

**Pay, per hour everywhere.** Every posting's pay is converted to one hourly figure (2,080 work hours a year), wherever it shows: Listings, Applications (table and cards), the Dashboard's offers, Job facts and Insights. Hover a figure for the posting's own words.
- Fix: bi-weekly pay was read as monthly (a $4,154 bi-weekly range showed about $24/hr; it is $51.92/hr). Bi-weekly, semi-monthly and daily pay now convert at their own rate, and when the posting names a different period than the analysis, the posting wins.
- Yearly ranges above $100 an hour (a job-code band such as $266k–$442k, not an internship's pay) are marked and left out of Insights' Lowest / Middle / Highest, which no longer report $170/hr as your highest. Pay in another currency keeps its own symbol (CA$) and is left out of the comparison too. Insights says how many it left out, and why.
- Expected salary (Apply step) answers per hour and shows where this job sits: a bar for its range, a dot for each of your other applications with pay, a dashed line at their middle, and a sentence with the same facts for VoiceOver.
- New in Settings › Goals: the lowest pay you'd take, per hour. Pay below it is marked (↓) in Listings and Applications and drawn on the Expected salary chart. Nothing is hidden.

**Fit on every application.** Board cards say what their number is: **Fit** once Claude has analyzed the posting, **Est.** before (the listing estimate), or **Not eligible**. The List view shows a Fit column in every section, not only To apply.

**Chrome extension 1.5: record applications when you submit them.** Off by default; turn it on at the bottom of the extension's popup and Chrome asks once for the application sites (Greenhouse, Lever, Ashby, Workday, iCIMS, SmartRecruiters, Jobvite, Workable, Handshake, LinkedIn). When you press a submit button and a confirmation follows in the same tab, a saved job moves to Applied (⌘Z in the tracker undoes it), a job not yet tracked is added as Applied and its posting read in the background, and one already Applied or further along is left alone. A job description that only says "Thank you for your interest" is never taken as a submission. Turning the switch off removes the script and gives the sites back.

**Settings, regrouped.** The Claude pane had become a catch-all. Now: Listings feed (sources, places, posting checks) · Scoring (skills, fit weights) · Goals · Notifications (new-listing alerts, the daily reminder, the calendar feed) · Claude (who writes, API key, models, usage) · Sponsorship data (DOL LCA and USCIS files) · Data check · Your data · Appearance.

## 1.4.1 · One click is enough (Dec 18, 2026)

- Fix: with a preview open, a button outside it (such as Analyze 8 on a list group) needed two clicks. The preview closed as the mouse went down, the list widened under the pointer and the click missed. Beside the list (split view) the preview now stays open, as in Mail; as an overlay it closes after the button has done its job.

## 1.4 · Mist Blue on macOS (Dec 18, 2026)

Mist Blue stays the brand (colors and icon); type, controls, layout and interaction now follow Apple's platform conventions. Rules: [docs/DESIGN.md](docs/DESIGN.md).

- **Type** uses Apple's text styles as tokens: 13 px body, 12 px secondary, 11 px captions, 15 px titles and 22 px big numbers with a mouse or trackpad (macOS); 17 px body, 28 px large titles and 44 pt targets on a phone or touch screen (iOS). Every font size in `styles.css` now comes from one of six tokens. Labels are sentence case.
- **Toolbar**: each page's title, search field, filters and + Add application share one sticky bar with a hairline under it; with a preview open or under 1280 px the search and filters move to a second row, so pop-up buttons are never cut off.
- **Sidebar** as a macOS source list: 28 px rows, accent-colored symbols, a tinted current page in regular weight.
- **Controls**: rounded-rectangle buttons at 28 px (24 px small), a capsule search field, 40 × 24 switches; corners nest 12 / 8 / 6 px.
- **Menus**: right-click on any row opens its menu at the pointer (the same choices as ⋯); the highlighted item is filled with the accent color. ⌘, opens Settings.
- **Phone**: a bottom tab bar (Home, Apps, Listings, Insights, Docs) and an iOS navigation bar (icon buttons above a full-width large title); a list group's Analyze button moves under its title at 320 px instead of covering it.
- **Preview**: same-size action buttons; the score parts share one label column, so "Sponsorship evidence" no longer wraps; the job-page link ends in ›.
- **Mac app**: install from Safari (File › Add to Dock) or Chrome for a window of its own; the Dock icon shows how many items are due within 3 days. A tip at the bottom of the sidebar says how, and can be hidden.
- **Shortcuts** as in Mail and Finder: ⌘1–⌘7 pages, ⌘N new application, ⌘⇧Z redo, ⌃⌘S hide the sidebar, Space opens and closes the preview, ⌫ marks a listing not interested.
- Buttons darken while pressed; a selected row is stronger while its list has the focus; in dark mode menus, sheets and the floating preview sit one step brighter than cards.
- **New users start clean**: the built-in defaults no longer carry the author's own skills (Python, C#, Tableau …) and locations (TX, Remote). The first-run setup starts with nothing ticked; existing data keeps its saved choices.
- **Install by double-click**: `install.command` checks Python, sets up the LaunchAgent and opens the app; `uninstall.command` removes it (data kept). It refuses to add a second copy when another LaunchAgent already runs this folder.
- **API key in the Keychain** on a Mac (*Internship Tracker - Anthropic API key*, one per data folder), written through stdin rather than the command line; a key already in `secrets.json` moves there once, and the file stays the fallback when the Keychain refuses.
- **Morning reminder**: one Mac notification after 8:00 with deadlines today or tomorrow, next steps and interviews due, and follow-ups, sent by the server so it arrives with the window closed (Settings › Goals and reminders). Fix: that switch and the new-listings switch shared one id, so the reminder switch changed the other setting.
- **Assessment** shares Applied's blue and shows a stopwatch instead of a dot, so the two stages differ by symbol, not by two close blues.
- **Split view**: drag the preview's left edge to resize it; double-click resets. ⌘-click and ⇧-click select listings without entering Select mode first.
- **Weekly pace** draws the goal line only when it is within 1.25 × the tallest bar, so a far-off goal no longer squashes the bars; the sentence under the chart still names it.
- Insights has the same empty state as the other pages (symbol, title, one sentence, one button).
- **Glossary** of every term the app uses (Listing priority, Fit, Eligibility, H-1B filings, LCA, CPT/OPT …), from the shortcuts sheet (?) or by searching "glossary".
- **Columns**: right-click a column title in Applications › List to show or hide it, as in Finder; remembered.
- **Dates**: hovering a date cell or a listing's "today / 3 days ago" shows the whole date.
- **iPad width** (761–950 px): a sidebar button replaces the Menu drop-down, and the sidebar slides in from the left over a dimmed page.
- **Tour**: six stops instead of fourteen, in the order of a working day (Profile, New listings, Today's queue, Applications, one job's four steps, search).
- `docs/DESIGN.md` rewritten as "Mist Blue on macOS".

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
