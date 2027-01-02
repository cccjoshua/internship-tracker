# Design system: Mist Blue on macOS

Two layers decide how the tracker looks.

- **Mist Blue is the brand**: the colors and the icon. Nothing else carries the brand, so the colors never change
  per page and the icon is never redrawn, recolored or cropped.
- **Apple's platform conventions decide everything else**: type, control sizes, layout, symbols, menus and
  interaction. With a mouse or trackpad the app follows macOS; on a phone or other touch screen it follows iOS.
  When a Mist Blue guideline and a platform convention disagree on anything but color or the icon, the platform wins.

The brand promise is "every application knows its next step", so a visit should answer three questions fast: which
job needs me, which resume did I send, and where does each application stand. Company, role, status, deadline and
next step come first; trends and decoration come after. Light and depth stay in the icon; the pages use flat color,
white space and 1 px dividers: no large gradients, no glass blur, no neon, no thick shadows, no cards inside cards.

The values live in [`web/styles.css`](../web/styles.css): the colors in the **Mist Blue layer**, everything in this
document from Type down in the **macOS layer** that closes the file. Dark values sit under `prefers-color-scheme: dark`
and `[data-theme="dark"]` (a manual choice in Settings wins over the system); higher-contrast values under
`prefers-contrast: more`.

## Color

| Role | Token | Light | Dark | Used for |
|---|---|---|---|---|
| Page | `--bg` | #F3F6F9 | #12202D | window and sidebar background |
| Surface | `--surface` | #FFFFFF | #1C2D3B | cards, menus, the preview |
| Text | `--ink` | #182F43 | #EFF6FB | primary text |
| Secondary text | `--muted` | #50677B | #B0C5D5 | captions, hints |
| Action | `--accent`, `--link` | #245A83 | #ACDBFF | the one filled button per area, links, focus |
| Selection | `--sel` | #DFEDF7 | #263F53 | the current page, the selected row |
| Dividers | `--line` | #D6E1EA | #395164 | card borders, row dividers |
| Progress | `--good`, `--st-interview`, `--st-offer` | #1B705D | #8CE1C6 | interview, offer, moved forward |
| Deadline | `--warn`, `--hl` | #925117 | #FFCA8A | due soon, never the status itself |
| Problem | `--bad` | #D70015 | #FF9A92 | not eligible, overdue |

**Stages** keep their names and always show their text; color only supports it. Saved, Rejected and Withdrawn are
neutral slate, Applied and Assessment are the action blue, Interview and Offer green. Assessment is told apart from
Applied by its symbol (a stopwatch where other stages show a dot), not by a second blue, so it reads the same with
color-blindness; there are no free hues left that stay apart from blue, green, amber and slate for every viewer.
A deadline is marked on its own (amber date), so it never hides the stage.

**Outcomes** have one name each everywhere, in this order: Moved forward (green), No reply (gray), Rejected (dark slate),
Waiting (a pale tint with an outline: not an outcome yet). Any two neighbors differ in lightness, so the bar reads
without color. A rejection is information, not an alarm, so it is never red.
Charts are mostly blue and slate; green appears only for progress. A silence is never called a result.

**A goal** in a chart is a dashed line, or a band when it is a range. It is drawn only when it is at most twice the
tallest week; otherwise it would flatten every bar.

**Sent is read-only.** What an employer has is shown as a page, centered, with no fields and no warnings. The one action is
*Edit a copy*.

Rules:
- One filled (default) button per area, in the action color with surface-colored text. Other actions are quiet fills or text links; the rest go into the ⋯ menu and the right-click menu.
- Amber and red only for something you must act on; never for decoration.
- Dark mode is not inverted light mode: surfaces step up from #12202D (window) to #1C2D3B (cards) to #243849 (menus, sheets, the palette and a floating preview), with lines instead of shadows.
- Text meets 4.5:1 in all four appearances; `npm run test:a11y` checks it.
- Every click target is at least 24 × 24 px or has that much clear space around it (WCAG 2.2, 2.5.8); on touch screens, 44 × 44 pt.

## Type

The system font: `-apple-system, BlinkMacSystemFont, system-ui, "PingFang TC", sans-serif`. It is the font the
system already has (SF Pro on Apple devices); the SF font files are never bundled, which their license forbids.

Sizes are Apple's text styles, as tokens. A pointer gets the macOS sizes; `pointer: coarse` or a width under 761 px
gets the iOS sizes. Change a token, never a rule.

| Token | macOS | iOS / touch | Style | Used for |
|---|---|---|---|---|
| `--t-large` | 24 px | 28 px | Title 1 | big numbers in stat tiles; the large page title on a phone |
| `--t-title` | 20 px | 22 px | Title 2 | Settings and Profile pane titles, sheet and dialog titles |
| `--t-headline` | 16 px | 17 px | Title 3 | the toolbar title, card and list-group titles |
| `--t-body` | 14 px | 17 px | Body | rows, table cells, buttons, fields, menus |
| `--t-callout` | 13 px | 15 px | Callout | secondary lines, small buttons, card qualifiers |
| `--t-caption` | 12 px | 13 px | Caption | the toolbar subtitle, chart axes, counts, keyboard keys |

- These are the macOS sizes, one step larger: the app is read in a browser window, not in a native one.
- 12 px is the smallest text anywhere, checked on every screen by `npm run test:overflow`. The one exception is the phone tab bar's 10 pt labels, which is iOS's own size.
- Headings 600; body 400; 500 only for buttons with a fill, the selected segment and tab-bar labels. No bold for
  selection: a selected row or sidebar item is shown by its tint.
- Body line height about 1.4. Numbers use tabular figures.
- Labels are sentence case. No all-caps labels with letter spacing.
- A card title is followed by a gray qualifier (`h2 small`) that says what the numbers cover; it replaces
  explanatory paragraphs.

## Shape, size and space

Corners are concentric: an inner shape is rounder than nothing and less round than what holds it.

| Token | Value | Used for |
|---|---|---|
| `--r` | 12 px | cards, list groups, tables, stat strips |
| `--r-ctl` | 8 px (10 px on touch) | buttons, fields, pop-up buttons, segmented controls, board cards, the preview's job-page link |
| `--r-row` | 6 px (10 px on touch) | a selected row, a sidebar item |
| `--r-sm` | 6 px | small buttons, segments inside a segmented control |
| 999 px | | the search field (a capsule), switches, tags |
| 14 px / 10 px | | sheets and dialogs / menus |

| Token | macOS | Touch | Used for |
|---|---|---|---|
| `--h-ctl` | 32 px | 44 pt | buttons, fields, pop-up buttons, icon buttons |
| `--h-ctl-sm` | 28 px | 36 pt | small row buttons |
| `--h-bar` | 56 px | | the toolbar |

- One height for each kind of control, wherever it stands: a button or field 32, a small button 28, a row's text button (`xs`) 24,
  a segment 26. On touch: 44, 36, 36, 36, and 40 for a row's icon button. Checked on every page by `npm run test:consistency`.
- 4 px grid. Sidebar 232 px; content padding 28 px (16 px under 951 px); 16 px between sections; card padding 16 px.
- Cards are white with a 1 px `--line` border and no shadow. Only sheets, menus, the palette and the preview float.

## Brand mark (Mist Blue)

`web/mark-40.png` with `mark-80.png` and `mark-120.png` for 2x and 3x, 12 px from the name, top left, linking to the
Dashboard. Never cropped, recolored or given a shadow. `favicon.ico` (16 and 32 px, simplified: no folded corner or
lines), `icon-180.png` for the home screen, and `icon-192.png` / `icon-512.png` in `site.webmanifest`. The Chrome
extension uses the same artwork.

## Layout and components

**Window (951 px and wider).** A source-list sidebar on the left and the content on the right, like Mail or Notes.

- **Sidebar**: the brand mark and name, a search field (⌘K), then Dashboard, Applications, New listings, Contacts,
  Insights, Documents, Profile; Settings at the bottom; the save state and `?` under it. Rows are 32 px, 14 px text,
  16 px line symbols in the accent color. The current page is a 6 px tinted shape (`--sel`) in regular weight.
  Counts are gray.
- **Toolbar**: one bar at the top of the content that stays put while the page scrolls, with a hairline under it.
  On the left, the page title (20 px, 600) with a subtitle (13 px gray) or a ‹ back link above it; on the right, the
  page's capsule search field, its filter pop-up buttons and the one action (+ Add application). When the window is
  narrower than 1280 px, or a preview is open, the title and the action share the first row and the search field and
  filters move to a second row. Page-level controls that are not filters (Board / List, 30 / 90 days, Export) sit in
  the first row of the content, under the toolbar.
- **Preview** (inspector): opens on the right beside a list; the list keeps its place and stays usable. J / K move,
  Esc closes. Its left edge is a split-view divider: drag it (320 px up to what leaves the list 560 px), double-click
  to reset; the width is remembered. Its actions are same-size buttons: the next step, one secondary, the posting ↗, then ⋯.

**As a Mac app.** Installed from Safari (*File › Add to Dock*) or Chrome (*Install*), the tracker runs in its own
window with its Dock icon; the icon's badge is the number due within 3 days (the same number as Dashboard's count).
In a browser tab on a Mac, a one-line tip at the bottom of the sidebar explains how; it can be hidden for good.
The toolbar starts with three buttons, as in Finder and Safari: **sidebar** (also ⌃⌘S; the choice is remembered), **Back** and
**Forward**. They stay in the same place on every page, and are dimmed when there is nowhere to go (see Back and Forward below). The sidebar slides in 0.2 s; nothing in
a hidden sidebar takes the keyboard focus. If a save fails while it is hidden, the message above the page still says so.

**Phone (760 px and narrower).** iOS layout.

- A **tab bar** at the bottom: Home, Apps, Listings, Insights, Docs (24 pt symbols, 10 pt labels, 49 pt tall,
  current tab in the accent color). Contacts opens from search (⌘K or the search button).
- The **navigation bar**: search, Profile, Settings and + as 44 pt icon buttons on their own row, then the large
  page title (28 px, 700) at full width, then the search field and filters at full width.
- **iPad width** (761–950 px): a top bar with a sidebar button; the sidebar slides in from the left (280 px) over a
  dimmed page, as on iPadOS. Esc, a choice or the dimmed area closes it.

**Controls.**

- **Push buttons** are rounded rectangles (`--r-ctl`); there are no pill-shaped buttons. One default button per area
  is filled with the action color; the rest are quiet fills. Small buttons (28 px) only inside rows.
- **Pop-up buttons** for filters show the up-down chevron and size to their longest choice, so a choice is never cut off.
- **Segmented controls** for views (Board / List, 30 days / 90 days / Season): a gray track, the selected segment white.
- **Switches** for settings that act right away (40 × 24 px, accent when on).
- **Menus** (the ⋯ button and right-click): the company and role as the title, groups split by dividers, gray hints
  on the right, 24 px rows; the highlighted item is filled with the accent color, white text. Right-click anywhere on
  a row opens the same menu at the pointer; text fields and outside links keep the browser's own menu.
- **Keyboard**, as in Mail and Finder: ⌘1–⌘7 the sidebar pages in order, ⌘N new application, ⌘K search, ⌘F filter,
  ⌘, Settings, ⌘Z / ⌘⇧Z undo and redo, ⌃⌘S hide or show the sidebar, Space opens the focused row in the preview and
  closes it (Quick Look), J / K next and previous, ⌫ or X marks a listing not interested, Esc, `?` for the list. Keys
  are shown with Mac symbols (⌘ ⇧ ⌥ ⌃ ↩ ⎋) on a Mac and spelled out (Ctrl) elsewhere. In a browser tab the browser
  may keep ⌘N and ⌘1–⌘9; in the installed app window they reach the page.
- **Pressed state**: a held button darkens (88 % for the default button, 92 % for the rest), as on macOS.
- **Selection** has two strengths: `--sel-strong` while the list has the keyboard focus, `--sel` when the focus is
  elsewhere (usually the preview), so it is always clear where the keys will act.

**Content.**

- **Dashboard**: progress first, as one line (sent today, this week, open applications), then the work. One outlined mark
  is one application still to send, one filled mark is one sent, in both the day and the week. One pace is named, the
  daily goal the user set; never a second, higher number. Below it *Do this next* holds the only filled button, *Then*
  lists as many jobs as the goal still asks for, and *Coming up* shows three weeks of dates. *Needs attention* exists only
  when something is due today or overdue. A date is shown in one panel only.
- **Steps** are a joined, numbered path with a check for what is done. Separate rings are not used for steps: they read
  as options to choose from.
- **Back and Forward** move between levels, as in a Mac app with a sidebar; they are not a list of everything clicked.
  A page chosen in the sidebar is the top, and both are dimmed. A job is one level down: Back leads to the list it was
  opened from, at the scroll position you left. A job's steps, and other jobs, sit side by side on that level. A page
  opened from a link on a job is one more level and leads back to that job. Forward returns to what Back just left, until
  something else is opened. So the top is never more than two presses away. ⌘[ and ⌘] do the same, and pointing at a
  button names where it leads. Under 951 px the way back is a named link, "‹ New listings". The browser's own Back still
  retraces every step. A link to another site always opens its own tab and ends in ↗.
- **Messages** that fade say the result and how many things to review, in one line. Anything the user must act on later
  is written on the page instead.
- **Date marks** differ in shape as well as color: square interview, filled diamond deadline, hollow diamond a listing
  that closes and is not saved, ring next step, dot follow-up.
- **About the job**: what the reader decides on is on screen (summary, warnings, facts, three duties); evidence and
  bookkeeping are one step away (Show quotes, folded rows). What a posting leaves out is one line, not a row each.
- **List group**: a card with a title row (title, gray count, gray qualifier, one action, a fold chevron) and rows
  separated by inset hairlines. New listings and Applications use the same group. On a phone the group's action moves
  under its title.
- **Score ring**: a circular gauge, as in Apple's own gauges. A solid ring is a measured Fit (the posting was
  analyzed); a dashed ring is an estimate from the listing alone. The number inside is the one shown in the preview.
  The preview lists the parts of the score as label, bar and points, with one label column so the bars line up.
- **Stat tile**: a colored dot and caption, the value (22 px, 600), one gray line of context. Tiles in one row add
  up when they split a whole. A rate appears only once 10 applications have a result; before that, the count.
- **Takeaway line**: one sentence in a soft gray box under the numbers it comes from, saying what to do. One per card at most.
- **Empty state**: centered in a card: one line symbol, a title, one sentence on what will appear and when, one
  button that gets there. Every page uses it, so a new user never meets a blank page.
- **Order**: every list has one rule a person can check by reading down the column, and it is written on the page (a section's
  gray qualifier, a board column's second line, the page subtitle). What has a date comes first, then what waits, the longest
  wait first. Groups follow the chosen order: a list sorted by newest is grouped by posting date, never by match.
- **Tables** (Applications › List): sortable column titles; right-click a title to show or hide columns (Company · Role
  always shows). A date cell shows the short form ("Jan 31", "3d ago") and the whole date on hover.
- **Glossary**: every term a new user may not know, in one sheet (? › Glossary, or search "glossary"). Add a term
  there whenever the app introduces one.
- **Tour**: six stops in the order of a working day; anything else is named, not toured. The stop about one job opens a real one.
- **Collapsed card** (`details`) for detail most visits do not need, such as Work authorization or About these numbers.
- **Charts** follow Swift Charts: bars with exact counts on top, three light gridlines, 12 px axis labels. One chart answers one
  question, in one color, so it needs no legend and no notes on how to read it; more detail is one press away (select a
  week). A goal is a dashed line with its name on it, only when it is within
  2 × the tallest bar, so short bars are never squashed under it; otherwise the sentence under the chart names it. No pie charts, no dual axes, no 3D.

**Symbols.** 16 px line icons drawn for this app (1.5 px stroke, round caps and joins, `currentColor`), in the
spirit of SF Symbols. SF Symbols themselves are licensed only for apps on Apple platforms, so the web app never
uses or traces them. One meaning has one symbol everywhere, always beside a word.

## The four questions

An international student decides on a posting in this order, so the job page answers in this order, across the foot of
the verdict: **Right degree? · Right graduation date? · Can I work there? · Will they sponsor later?** It is the one element that belongs only to
this app; everything around it stays plain.

- Each answer is the worst of the checks behind it (`gates()` in `job-panels.js`): Yes, No, At risk, Check, Not stated.
- An answer is a word with a symbol, never color alone. Amber and red appear only for At risk, Check and No.
- "Not stated" is set in regular weight and muted. Silence is never drawn as good news.
- Divided by 1 px lines, two by two on a phone. No boxes, no percentages, no fifth question.

A solid ring is a measured Fit and a dashed ring an estimate; New listings says so once, beside the View menu.

## Numbers: pay

- One unit everywhere: **per hour**, converted at 2,080 hours a year (40 h × 52 w). Monthly ×12, bi-weekly ×26, semi-monthly ×24, weekly ×52, daily ÷8. The posting's own words stay one hover away (title), and the Expected salary card prints them as "As written".
- Cents below $100 an hour ($37.50), whole dollars at or above it. A range uses an en dash: $45–$49/hr. Other currencies keep their symbol (CA$29–CA$69/hr) and are never mixed into a USD comparison.
- Never let one outlier speak for the set: yearly ranges above $100/hr are job-code bands, marked with a dotted underline and left out of comparisons; whatever is left out is counted in the sentence under the chart.
- Charts are HTML positioned by percent, not a scaled SVG, so labels stay at the caption size at any width. Every chart has a sentence that says what it shows.
- The user's floor (Settings › Listings feed) marks, it never filters: a ↓ after the figure in --warn, and a solid --warn line on the chart.

The Apply step answers "is this good pay?" in a sentence, then shows it in one strip: the light bar runs from your lowest
to your highest other job with pay, the darker part is the middle half, the tick is the middle one, and this job lies on
top. Fewer than five to compare: no strip. One mark per application was tried and read as noise at fifty.

## Work in progress

One small ring, where you pressed. A job that takes longer has a card that says what Claude is doing. Only when neither
is on the screen does a capsule appear in the corner: what is running, for which company, the seconds after five, and a
press takes you there. There is no bar across the page: nobody knows how far along a reply is, and a moving line says
"page loading".

## One thing to do

The Dashboard answers "what do I do now?" before anything else.

- **Do this next** is the first job of the queue, with the reason it is first in one sentence and the page's one filled
  button. It wears the icon's folder: a tab, and the job on the paper inside. No other card uses that shape.
- The reason always restates the real sort rule (deadline, then score, then longest waiting), never a compliment.
- A job the tidy-up would close is never recommended.
- Housekeeping comes after the work, under *Also to do*: a title, one sentence, one button a row. One or two rows are shown;
  three or more wait behind one closed line. Bulk actions share one menu, *Do several at once*.
- Until the first application is sent, *Get started* shows five steps and explains only the next one. A step ticks itself
  from the data.

## Fixing a line

A resume line the Profile does not show is put right in one sheet (`fix-lines.js`), opened from wherever it is named:
Dashboard, Documents, Review, Apply. Never a link to a list where it has to be found again.

- It reads top to bottom as the decision does: your resume says, your Profile says, Claude suggests. One line at a time.
- It is called *a line to check*, never an error: the check reads words, not meaning, and can be wrong. So *It’s true, keep mine* is
  always there, except for something on the *do not claim* list. It holds for these words and these facts only.
- Claude is asked after the press, not before. A suggestion the free check does not pass is not shown.
- Nothing is saved until a button is pressed; the page as it was is kept as a version.

## When to write

Three moments, one sheet (`messages.js`): two weeks after applying with no answer, just talked, no answer to a message.

- Nothing is asked for in the first two weeks. Two weeks without an answer is the moment, and one message covers every role at the company.
- The person is looked up when the job is analyzed, while the company is in front of you, and is there when the message is due. Found is not known: the sheet says where the person was found and asks you to check.
- Never guess an address. A wrong one reaches nobody, or the wrong person.
- A message says one true thing from the Profile. What only the person knows (what they were told) is asked for, in a field.
- Who is writing, one example, one question. The example must show the skill the sentence before it names; a message that claims a fit it does not show is worse than one that claims none.
- An email to a stranger is a letter: Dear and a name, who is writing, a request and not a demand, thanks, a sign-off. Short is good; curt is not.
- The reader decides the question. A recruiter can say who handles the role, an alum can say yes to two questions, someone on the team can say what an intern should know. Nobody is asked for a referral in a first message.
- The check under the message advises and never blocks: it is the writer's message.
- Nothing is recorded because a draft was opened. *Did you send it?* is the only thing that counts.
- At most two messages to a company for one application: the first, and one reply in the same thread.

## Under the pointer

One kind of thing answers in one way, on every page. `npm run test:hover` points at every kind of control, fails on a
silent one, and checks that rows take the same tint everywhere.

| What it is | Pointing at it | Pressing it |
|---|---|---|
| A row that opens something (listings, applications, Up next, Sent today) | pale tint of the action color, `--row-hover` | selection color, `--sel` |
| A quiet control (sidebar, segments, filters, disclosure lines, column heads, the numbers on the Dashboard) | the same pale tint; without padding of its own, it reaches 4 px past the words | `--fill-2` |
| A button | one step darker | darker, and 3 % smaller |
| A text link | underline | |
| A board card | lifted by a shadow, it can be dragged | |
| What is selected or off | no change | |

Effects take 0.15 s (`--t-quick`), sheets and dialogs arrive in 0.2 s (`--t-move`, `--ease-out`). Nothing moves or changes
size when pointed at. On touch screens the effects stay away, so none sticks after a tap.

## An answer to every press

Within 0.4 seconds, something a person can see changes. `npm run test:feedback` presses every kind of button on 23 pages
and fails on a silent one, or on a disabled button that does not say why.

| How long it takes | What shows |
|---|---|
| At once | the row, switch or page itself changes; a message in the corner says what happened, with Undo when it can be undone |
| Over 0.2 s | a spinner in the button that was pressed |
| Over 0.3 s | a thin bar along the top of the window |
| Claude at work | a card with the current step, the seconds so far and the usual time |
| It failed | an amber mark, what went wrong and what to do; it stays longer than a success |

Motion only shows what changed (a message arriving, a sheet opening, a bar filling), 0.1 to 0.35 s, and none of it plays
under Reduce Motion.

## Color on a job page

Four meanings, and nothing else gets a color:

| Color | Means |
|---|---|
| Blue | yours: points earned, skills shown in your work (lighter: only listed or inferred) |
| Green | met: a requirement you meet, a keyword you have |
| Amber | needs an answer from you |
| Red | rules you out |

Missing is an empty outline or plain gray, never a color. Tags have no outline, solid or dashed. A symbol is used only
beside a word that says the same thing.

## Fewer words

- One sentence under a title, at most. A setting gets a hint only when its label cannot say it.
- Options most people never change sit behind one closed line (`more()` in `web/app/base.js`), which stays open while
  you work in it.
- The page keeps 1,240 px at most, so a row's button stays near its name on a large display.
- The sidebar has three groups: an overview, the jobs, and you. Settings has four (below).

## Settings layout

Four groups, each named for what is in it:

| Group | Panes |
|---|---|
| Job search | Listings feed, Scoring, Visa sponsorship, Goals |
| Connections | Claude, Chrome extension, Calendar |
| Your data | Backup and export, Data check |
| App | Notifications, Appearance, About |

- A setting lives in exactly one pane, the one its name promises. Everything about visas is in Visa sponsorship, whether it hides, deducts or counts.
- A group is never called *Advanced*, *General* or *Other*: those say who a setting is for, not what it is.
- No pane has the name of a page in the app's sidebar, since both lists are on screen together.
- One line icon a row, in the accent color. The only number is on Data check, for what needs a look.
- 701 to 1,080 px: the groups stand side by side above the pane. A phone: one menu with the same groups.
- Profile uses the same component (`sectionNav`): You, On your resume, How Claude writes, Your data.

## Form answers

- Three short lists (Visa, Experience, About you) instead of one long one, because a form asks for them at different steps.
- A row is question, answer, copy. The whole row copies, and the row says *Copied*; the word is not repeated on each line.
- A long answer goes under its question. No fold inside a fold.
- The extension shows the same answers beside a form's questions: question, answer, then what the form says (green when it agrees, amber when not), then why. It never writes on the form.
- The rules are in `authq.js`. A question that is not certain gets *Your call*, not a guess.

## One standard

- `C.fit` in `web/core.js` is the only formula for a match. After an analysis it reads what Claude found; before one,
  `C.score` hands it the facts of the listing (`factsOf`). Same six parts, one table of weights (`FIT_WEIGHTS`, changed in
  Settings › Scoring), same limits (35 ruled out, 50 most required skills missing, 70 visa question open).
- No second formula anywhere: the server and the terminal use counts (`fetcher.signals`), never a score of their own.
- How new a posting is says nothing about how well it fits. It breaks ties and sorts *Newest*.
- An estimate is always marked: dashed ring, the word *Estimated*, a likely range. The range is measured, not chosen: every
  job that has both numbers is predicted from the others (`C.calibration`), and 8 of 10 fell inside it.
- What was tried on 83 real jobs, each company left out in turn, and not kept because it did not help: telling required from
  preferred skills by headings, and a fitted line in place of the median shift. What helped was reading more skills.
- Weights are a choice, not a finding. None of the applications sent so far moved forward, so results cannot yet say which
  weights predict a reply. The page says that too.

## Listing rows and match bars

- A row answers three questions in the same three places: how well it fits (ring), which skills it asks for (one block per
  skill, filled for yours, then *2 of 3 skills* and what is missing), and what it says about sponsorship (✓, ! or × and words).
- A mark or color never stands alone; the words are always there.
- Bars in one list have one length. A full bar means full marks, whatever the row is worth; the points stand beside it.
- *No visa record* is not *does not sponsor*. A number is shown only when the record is surely this employer's.

## Read, not read, nothing to measure

Three states, three pictures, never mixed: a solid ring is a measured match; a dashed ring is an estimate from wording we
have read; a crossed-out page is a posting nobody has read, with no number at all. A posting that names no skills keeps
its dashed ring after the analysis and says so, and its bars are the estimate's, so they add up to the number above them.

## Analyzing a list

- Every row that can still be measured has one action in the same place: *Analyze*, or *Paste* when its site cannot be read.
  When a section holds some of each, its button says so: *Analyze 5 of 9*. An action that is missing must have its reason on the row.
- The ring that will hold the score is the progress: dashed while it waits, turning while it is read, a check when done,
  then the measured score draws in. No spinner and no word per row, and no column moves.
- One place counts: "Analyzing 3 of 8" in the list's title row, filling as it goes, with *Stop* beside it. The thin bar at
  the top of the window stays off, so nothing is said twice.
- When it ends, the rows glide to their new rank once. Under Reduce Motion they change place without moving.

## The extension

- It shows one thing: the job here, what this email means, or that there is nothing to do. One filled button. Details and
  settings are one press away, and the details open by themselves only when something needed is missing.
- Same blue as the app, one step lighter, on the pale sky of the icon. It follows the tracker's appearance, not the
  Mac's, so the two match side by side.
- What can rule you out comes first, in amber: a work permit abroad, a required language, a class year, no sponsorship.
- Facts are a grouped list, label left and value right, as in System Settings. Only facts it found are listed, plus work
  authorization, which is worth a line even when it is "Not stated".
- The card in a page sits top right, away from chat boxes and compose windows. A note leaves by itself; a question stays.
- It acts alone only when nothing is left to judge, and then with Undo. Otherwise it asks.
- *Done* is a note, not a card: one line, the job, one quiet action, 16 px from the corner, at most 400 px wide, gone after
  seven seconds, paused while pointed at. It never covers the page's own message and never asks for anything.

## Segmented controls and outcome colors

- One look everywhere: 8 px track, 6 px selected part, and the selected part lighter than the track, in dark too.
- Rejected and No reply are at least 3:1 on the panel and about 3:1 from each other (`tests/regressions.test.js`).

## Writing

- Say what a number is and what it covers, in the caption, once.
- One name per thing, on every page. Status: To apply, Applied, Assessment, Interview, Offer ("In progress" is the last
  four together, "Open" adds To apply). Score: Match, or Estimated match before analysis; "resume score" is about the page,
  never about the person. The cut-off stands under the number: "No reply, after 30 days", "Waiting, sent under 30 days ago".
- Words a stranger knows: "no reply for 14 days", not "quiet"; "How new it is", not "Recency"; "about $0.03", not "≈";
  "starting resume", never "master" or "base". The unit of a setting is in its name.
- Role names, visa records and Profile links are written for someone who has never seen the app: no SWE, DS or BIE, and
  the technical term (H-1B, LCA, CPT) comes second, in the tooltip or the glossary.
- Unknown is "not stated" or "—", never 0 and never a guess.
- Buttons are verbs ("Analyze", "Save", "Mark applied"); links that leave the app end in ↗, links inside it in ›.
- No emoji, no exclamation marks, no "AI-powered".

## Motion and accessibility

- Transitions are `--t-quick` (0.15 s) with `--ease`, entrances `--t-move` (0.2 s) with `--ease-out`; all motion stops under `prefers-reduced-motion`.
- Every view works from the keyboard, with a visible focus ring in the action color.
- WCAG 2.2 AA, checked by `npm run test:a11y` (axe-core, 12 views × light, dark, increased contrast), plus 2.5.8
  (targets) and 2.4.11 (the sticky toolbar and top bar never cover the focused control: the page keeps scroll padding
  under them).
- Layouts are checked at 2200, 1440, 1100, 820, 390 and 320 px in light and dark: no sideways scrolling, no clipped
  text or buttons, no button over a text.

The history of how the design got here is in [release-notes-2026.md](release-notes-2026.md).
