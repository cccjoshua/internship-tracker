# Internship Tracker — Design System

A personal, single-user internship tracker that runs locally on a Mac (127.0.0.1:8765).
It should feel like a native macOS app — Mail, Reminders, System Settings — not a web dashboard.

## 1. Context

| | |
|---|---|
| User | One person (the owner), daily during recruiting season |
| Core jobs | Decide what to apply to today in under a minute · keep the pipeline current · prepare tailored resumes |
| Surfaces | Dashboard, Applications (board + list), New listings, Documents, Profile, Settings, ⌘K palette |
| Platform | Desktop-first, keyboard-first, light + dark. Phone layout is a fallback, not a target |
| Tone | Quiet, precise, native. Information over decoration |
| Avoid | Marketing-page patterns (hero numbers, big cards, pill badges everywhere), gradients, decorative color, ALL-filled buttons, emoji, sparkle/"AI" imagery |

## 2. Current system (as of 2026-11-01, before the redesign)

Captured from `base.css` + `apple.css` so the changes below are measurable.

- **Two style layers.** `base.css` (773 lines) is the original; `apple.css` (397 lines) restyles on top. Tokens live only in `apple.css`.
- **Type.** System font stack. 20+ distinct sizes in use (11, 11.5, 12, 12.5, 13, 13.5, 14, 15, 16, 18, 20, 22, 28…). Body 14px. Half-pixel sizes dominate in `base.css` (12.5px ×36, 11.5px ×12).
- **Color.** Accent `#0064D2` in both light and dark (dark does not switch to `#0A84FF`). Score rings green/orange/grey by band; most visible scores are ≥ 75 so nearly all rings are green. Status colors per stage (grey/blue/indigo/purple/green).
- **Radii.** 2, 3, 4, 6, 8, 12, 14, 18, 22 and 999 (capsule). Cards 18–22px.
- **Elevation.** Soft shadows on every card in light mode; flat in dark.
- **Buttons.** Capsule. Filled blue primary used per row (Apply / Prepare / Save), so a dashboard shows 6+ filled buttons at once.
- **Selection.** Sidebar uses `--fill` grey; base layer uses an accent-soft fill; focus ring is a 4px accent halo.
- **Badges.** Capsule badges for Saved, Analyzed, Tailored resume, Letter, Instant, Next refresh, Within 5 min…
- **Logo.** Blue square with a check mark (favicon only). Replaced by the Waypoint mark (§9).

## 3. Type

Font stack (UI): `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`, followed by `"PingFang TC", "Hiragino Sans"` for CJK names. Numbers use `font-variant-numeric: tabular-nums`. Code / keycaps: `ui-monospace, "SF Mono", Menlo, monospace`.

Seven sizes only. No half pixels.

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `--t-caption2` | 11 / 13 | 500 | Keycaps, section headers in lists (uppercase off), tiny counts |
| `--t-caption` | 12 / 16 | 400 | Secondary metadata, footers, hints |
| `--t-body` | 13 / 18 | 400 · 590 emphasis | Default UI text, rows, controls (macOS body size) |
| `--t-callout` | 15 / 20 | 590 | Row titles that lead a list, drawer field labels |
| `--t-title3` | 17 / 22 | 600 | Panel / section titles |
| `--t-title2` | 22 / 28 | 700 | Drawer and dialog titles, palette input is 17 |
| `--t-title1` | 28 / 34 | 700 | Page title (one per view) |

Hierarchy comes from weight and color (label → secondaryLabel → tertiaryLabel), not from size jumps or boxes. Letter-spacing: −0.022em at 28, −0.016em at 17–22, default below.

## 4. Color

Semantic tokens only; components never use raw hex.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--label` | `#1D1D1F` | `#F5F5F7` | Primary text |
| `--secondary-label` | `rgba(60,60,67,.72)` | `rgba(235,235,245,.68)` | Metadata |
| `--tertiary-label` | `rgba(60,60,67,.52)` | `rgba(235,235,245,.42)` | Hints, placeholders, disabled (≥ 4.5:1 checked on `--background` where it carries meaning; decorative only otherwise) |
| `--separator` | `rgba(60,60,67,.14)` | `rgba(84,84,88,.6)` | Hairlines (0.5px on 2× screens) |
| `--fill` | `rgba(120,120,128,.12)` | `rgba(118,118,128,.24)` | Control backgrounds, hover |
| `--fill-secondary` | `rgba(120,120,128,.08)` | `rgba(118,118,128,.16)` | Quiet wells |
| `--background` | `#FFFFFF` | `#242426` (panels on `#1A1A1C`) | Content area |
| `--grouped-background` | `#F2F2F7` | `#000000` | Behind inset grouped rows (Settings, Profile) |
| `--sidebar` | material `rgba(246,246,248,.8)` + blur | `rgba(40,40,42,.7)` + blur | Source list |
| `--tint` | `#007AFF` | `#0A84FF` | Selection tint, focus ring, icons, meters, chart bars (never text on white: 4.0:1) |
| `--accent` | `#0071E3` | `#0071E3` | Filled primary button (4.7:1 with white text; system blue fails AA there) |
| `--accent-text` | `#0062C4` | `#64B5FF` | Accent used as text on white/black (AA) |
| `--sel` | tint @ 12% | tint @ 22% | Selected row / sidebar item fill, tinted buttons |

**Status colors carry meaning only.** `--red` (`#FF3B30` / `#FF453A`) = overdue, blocked, error. `--orange` (`#FF9500` / `#FF9F0A`) = due soon, needs action. `--green` (`#34C759` / `#30D158`) = offer, success. Stage dots: neutral grey for Saved/Closed; accent for Applied; one shared indigo for OA/Interview; green for Offer. No other decorative color.

**Scores.** The number is the information; a colored ring is not. Default: the score as tabular text in `--label` with a thin neutral track. Only the top band (≥ 85, or top-N of today's queue) gets the accent; blocked/not eligible shows "—" with a red dot. This keeps color rare enough to mean something.

## 5. Space, shape, depth

- **Grid:** 4/8. Tokens `--s1:4 --s2:8 --s3:12 --s4:16 --s5:24 --s6:32 --s7:48`. Row padding 8×12, panel padding 16–24, page gutter 24 (32 at ≥ 1280px).
- **Radii:** `--r-sm:6` (controls, badges, keycaps, selection fill), `--r-md:10` (rows, menus, inputs, cards), `--r-lg:14` (panels, dialogs, palette). Capsules only for the segmented control and the search field.
- **Lines over boxes:** lists are rows separated by hairlines inside one grouped container, not a card per item. Light-mode shadow only on floating layers (menus, popovers, palette, drawer).
- **Density:** row height 36–44px; list rows never wrap metadata to 2 lines — truncate with a tooltip, or move detail to the preview pane.

## 6. Components

**Buttons.** Exactly one filled primary per view (e.g. "Add application" or the drawer's main action). Row-level actions are **plain** (text in `--accent-text`) or **tinted** (accent @ 12% fill, accent text) — never filled. Destructive: plain red text, confirmation in a dialog. Sizes: regular 28px tall, small 22px. Radius `--r-sm`.

**Badges.** At most one status badge per row, and only when it changes what you do (Overdue, Closing soon, Not eligible). Informational states (Saved, Analyzed, Tailored, Letter) become small line icons with tooltips, or move into the preview pane. Timing hints ("Next refresh", "Within 5 min") go to the footer/status area, not rows.

**Metadata lines.** Max two facts joined by " · ". The rest goes in a second column (aligned, tabular) or the preview pane.

**Sidebar (source list).** Translucent material. Item 28px tall, radius 6, icon 16px in `--accent`. **Selected = `--selection` tinted fill + label weight 590 — no outline ring.** Counts right-aligned in `--secondary-label`. Footer shows save state in `--caption`, never truncated (short text: "Saved" + time; full path in tooltip).

**Inset grouped rows (Settings, Profile).** System Settings pattern: groups on `--grouped-background`, rows on `--background` with radius 10 per group, hairline separators inset 12px, label left, compact control right (stepper / 80px numeric field / switch / pop-up). No full-width numeric inputs.

**Board (Applications).** Columns shrink to content when empty (a header and a quiet "None" line, not a "Drop a card here" box); horizontal scroll with all columns reachable; cards carry no full-width buttons — actions on hover or in the context menu.

**Navigation.** Top-level pages have no back crumb. Crumbs appear only inside nested views (a job page opened from New listings).

**Palette (⌘K).** 640px, 15vh from top, radius 14, `backdrop-filter: blur(30px) saturate(180%)`, hairline border, layered shadow, overlay `rgba(0,0,0,.15)`. Input 52px / 17px. Rows 36–44px, active row = `--selection` fill (no saturated bar). Full spec in the redesign plan, Phase 3.

**Focus.** `:focus-visible` only: 3px ring `accent @ 50%` offset 1px, following the element radius. Mouse clicks show no ring.

## 7. Motion

150–250ms, `cubic-bezier(.2,.8,.2,1)` (ease-out). Opacity and transform only — no animating width/height/color for layout. Enter 160–200ms, exit 120ms. `prefers-reduced-motion: reduce` → opacity only, ≤ 100ms. No looping animation, no "press squish".

## 8. Dark mode

Every token has a dark value (§4). Dark uses lighter separators instead of shadows, the brighter accent `#0A84FF`, and `--background #1E1E1E` with the sidebar material darker than content. Checked at WCAG AA for text and 3:1 for meaningful UI (focus, selection, status dots).

## 9. Logo — "Waypoint"

`icon.svg` (≥ 24px) and `favicon.svg` (16–32px). A macOS squircle (radius 22.3% of size) in system blue with a white path through three stops — Saved → Applied → Interview — rising to a target ring: the offer. The dip after the second stop is deliberate: progress is real but not a straight line. Flat color, no gradient, white at 60% for the path so the stops read first.

- Use the full mark in the sidebar (28px) and as the touch icon; the simplified mark for favicons and the 16/32px extension icons.
- Keep clear space of 1/8 of the size. Never recolor the stops, add a gradient, or put text inside.
- The mark is the only place the brand blue appears as a large fill.

## 10. Reference alignment — Apple DESIGN.md (Nov 7, 2026)

Source: `docs/reference/apple-DESIGN.md` (VoltAgent/awesome-design-md). Applied as tokens at the top of `apple.css` and a final "Reference alignment" layer at its end. Where Apple's marketing site and a desktop tool disagree, the tool wins:

| Area | Taken from the Apple reference | Kept from this system (and why) |
|---|---|---|
| Color | Single Action Blue `#0066CC` (fill, links, outline buttons); `#2997FF` on dark; `#0071E3` 2px solid focus ring; hairline `#E0E0E0`; dark = `#000000` canvas + `#272729` / `#2A2A2C` tiles, `#CCCCCC` secondary text | Status colors (red / orange / green / indigo) — they carry meaning, not decoration |
| Depth | No shadow on cards or panels: 1px `rgba(0,0,0,.08)` hairline. Shadow only on floating layers (menus, palette, drawer, dialogs) | Backdrop blur on the sidebar, menus and palette |
| Shape | Radii 8 (controls) · 11 (rows, board cards, menus) · 18 (panels, sheets, dialogs) · capsule (all buttons, segmented controls, search, toast) | — |
| Type | Weights 400 / 600 only; headlines 600, h1 tracking −0.374px | Body 13px, not Apple.com's 17px: this is a dense desktop tool (macOS body size), not a reading page |
| Buttons | Primary = filled blue pill; every other button = outline "secondary pill"; `.ghost` / `.plain` stay text-only; `.tint` stays a tinted fill; press `scale(.95)` | One filled primary per view |
| Tables (Documents) | Status as one text line in `--muted` with the key fact in `--ink` 600; facts joined by middots; download links as Action Blue text, not chips | Orange "edited since" — it asks for action |
| Lists (New listings) | One row = job · fit · work authorization, aligned like Mail's columns; two text lines per column, no chips; color only on facts that change the decision (red No sponsorship, orange Outside the U.S. / Bachelor's only, green CPT/OPT friendly) | Score ring stays first: it orders the list; the columns explain the decision |
| Not adopted | Black global nav bar, full-bleed alternating tiles, 56px hero headlines, product-photo shadow | Marketing-page patterns that would cost density (see §1 "Avoid") |

## 11. Counts vocabulary (Dec 11, 2026)

Every count uses one of these words, so the same number never changes name between pages:

| Word | Means | Where |
|---|---|---|
| **Open** | To apply + In progress (not closed) | Applications sidebar badge, board header, the Open tab |
| **To apply** | Saved, not sent yet | Dashboard "To apply", the To apply tab |
| **In progress** | Sent and still open (Applied, Assessment, Interviewing, Offer) | The In progress tab |
| **Sent** | Ever submitted, closed ones included | Dashboard Results, Insights pipeline and summary |
| **Top priority** | Listings in today's top band | New listings sidebar badge and section |

## 12. Consistency rules (Dec 12, 2026)

From a page-by-page audit at 1440, 1024 and 390 wide, light and dark. Each rule replaces a place where the same thing looked different on different pages.

| Rule | Before | Now |
|---|---|---|
| **Header Add** is the same filled button wherever it appears (Dashboard, Applications, New listings), with a plus glyph. On a phone it is a plain 44 pt plus icon in the accent colour, like the other three header icons | Filled on some pages, tinted on others; a filled circle on the phone beside plain icons | One style; rows never carry a filled button, so it stays the only filled button in those views |
| **Toolbar controls** (search, pop-up buttons, view menu) share one height (30), one grey fill and the capsule shape | Grey capsule search beside white bordered pop-ups; the listings placeholder was cut off | Same fill and shape; placeholders are short ("Search listings", "Search applications") |
| **Glyphs.** Text links that navigate end in `›`; back links start with `‹`; menu paths use `›` ("Settings › Claude API"); pull-downs end in a chevron icon; disclosure rows use the rotating `›`. Buttons carry no arrow | `→`, `←`, `▾`, `▶/▼` mixed | One set. `→` stays only where it means a change of state ("Company → Applied") and before a card's next step |
| **Row actions** are tinted, sized to their label (76 px minimum so a column lines up) | The first queue row was filled; every Save was a 132 px pill | Compact and never filled (§6) |
| **Stat cells.** The Dashboard pace strip and Results use one cell: caption, 22 pt number, one line of context, equal columns split by hairlines | A sentence-like strip ("Needs you 2 within 3 days") above grey number tiles | One component in both places |
| **Due colours.** Red = due today or overdue (and blocked); orange = within 3 days or needs a next step. Light-mode orange is `#AD5200` (4.72:1 on grey cards) so it no longer reads as red | "Tomorrow" was red; `#C93400` looked red beside `#D70015` | Two colours you can tell apart |
| **Sidebar counts** are always secondary grey | Dashboard count turned orange on other pages and grey when selected | Grey, like Mail; urgency lives on the Dashboard |
| **Current job step** is a tinted fill | 2 px blue outline ring | Tinted fill (§6) |
| **Pop-up buttons** all use the up/down chevron, including the Status pop-up in the list | ▼ triangle with stray inset lines | Same control everywhere |
| **Page subtitles** are one short sentence; legends sit next to what they explain (New listings' status line); subtitles are hidden on a phone | "plain circle = estimate, blue ring = Fit · select a row to see why" | "Ranked by your own rules. Select a row to see why." |

**Pay and offers.** Each application has a **Pay** field (text, as written: "$46/hr"). When it is empty, the pay from Claude's reading of the posting is shown instead, labelled as such, and never written back. Pay appears on board cards from Interviewing on, beside the role in the list, in CSV import/export, and in **Insights › Offers**, a side-by-side table (pay, location, path after the internship, answer-by date) shown only when you hold at least one offer.

## 13. Text fields never hide their text (Dec 12, 2026)

- **Every textarea grows with its content.** One engine in `app.js` (`FIT`) re-measures on typing, on render, whenever the field's width changes (window resize, the resume preview, a section opening) and once fonts load. Beyond `min(60vh, 640px)` it scrolls with the wheel and keyboard; `overflow:hidden` is never used on a text field.
- **One-line fields that wrap** (`textarea.one`) for text that is often long: every field in the resume and cover-letter editors; Profile text fields (school, degree, job title, team, project name, preferences, skill lines); the sheet's Role, Next step and Resume version. Enter behaves as in a single-line field (submits the form or does nothing; IME composition is respected) and pasted line breaks become spaces.
- **Single-line fields** stay for identifiers and short values (email, phone, links, dates, GPA, file names, API key). They show an ellipsis at rest and the whole value on hover when it does not fit; focus scrolls with the caret.
- **Resume entry header:** the place/date column takes up to 36% and wraps ("New Taipei City, Taiwan"), instead of a fixed 150 px that cut text off.
- **Saving.** Profile, resume and cover letter autosave (0.7–0.9 s) with a status line ("Saved · 11:58 PM", or "Not saved … retrying"); Settings apply immediately with ⌘Z. The application sheet saves explicitly, and leaving it with edits (Esc, Cancel, a click outside, another page, closing the window) asks **Save / Discard / Keep editing** first.

## 14. Insights (Dec 12, 2026)

Top to bottom, each section answers one question:

| Section | Question | Notes |
|---|---|---|
| Period: 30 days · 90 days · Season | — | Everything below counts applications *sent* in the period; 30/90 compare with the period of the same length before it |
| Offers | Which offer? | Only when you hold one |
| Summary | Am I doing better? | Sent, replied %, reached an interview %, median days to the first reply, waiting. Deltas are neutral grey ("↑ 8 pts vs. previous"): a change is information, not praise or blame. Notes when recent applications may still reply, and when the sample is small |
| Where applications stop | Which stage loses them? | Each stage as % of sent and % of the stage before; the largest drop (from a stage with 3+) is named with one practical next step |
| Activity | Is effort turning into results? | 12 weeks: bars = sent, line = reached an assessment or interview that week (stage colour), dashed = weekly goal |
| Waiting for a reply | What do I act on now? | All open applications by age: 0–7, 8–14, 15–30, 30+ days; orange past the follow-up mark, red past 30 days; links to follow up and to close quiet ones |
| By track | Where should the next applications go? | Sent, replied, assessment+, interview, days to reply, saved-not-sent. Rates only from 5 applications; the best track by assessment+ is highlighted only when two tracks qualify |
| What is working | Which habits help? | Season-wide levers (tailored resume, referral, …) with 95% ranges and Fisher's test, unchanged |
| Scoring check | Is the ranking right? | For tuning settings, unchanged |

## 15. Watchlist (Dec 12, 2026)

Companies you want the moment they open, after Simplify's open alerts and the opening-date trackers students keep. Stored in `settings.watch` by employer key (merges per field, undoes with ⌘Z). A company is **open** when the feed has a listing from it that is not already in Applications.
- **New listings:** a *Watchlist* section above the ranked groups (collapsible like the others): name and note, status (*Open now · N listings* in green, *Usually opens Jul 15 · in 5 days* in orange within a week, *Not open yet*), *Show listings* (searches the company), *Careers page ↗*, ⋯ to edit. Add from *View › Watch a company…*, a listing's ⋯ menu, or Search.
- **Dashboard › To tidy up:** one line when a watched company opens, or when its usual opening date is within 7 days or up to 3 weeks past with nothing in the feed.
- Rows from watched companies carry a *Watching* tag (accent text, like the other employer tags).

## 16. Contacts, follow-up email, debrief (Dec 12, 2026)

- **Contacts page** (sidebar, `G C`; on a phone from Search): every contact from every application in the Applications-list table style. Filters: All · Follow up (due within 3 days or past) · Referred me. *Contacted today* sets the date and clears a due follow-up (undo with ⌘Z). People are edited inside their application, so each fact lives in one place. Contacts are searchable in ⌘K.
- **Follow-up email:** *Copy email* on a Dashboard follow-up and *Copy follow-up email* in a sent application's ⋯ menu. Written from the Profile, with one bracketed line to personalise; copied, never sent.
- **Debrief:** an interview round 1–3 days ago with no notes appears in Needs attention with *Add notes*.

## 17. Guided tour (Dec 12, 2026)

`tour.js`. Fourteen coach marks across Dashboard, New listings, Applications, Contacts, Insights, Profile and Search. The highlighted element stays visible through a cut-out ring (tint, 12 px radius); the card is a floating layer (radius 18, layered shadow) placed beside, below or above the element, or centred when the element is hidden (phone, empty account). Steps with no element on an empty account show an alternative (Needs attention → Get started). Keyboard: → / Enter next, ← back, Esc ends, focus stays in the card. Starts after the first-run setup; again from Settings › Appearance, the shortcuts sheet (?) or Search (“tour”). Reduced motion: no ring animation.

## 18. Selection in a list with a preview (Dec 12, 2026)

The row shown in the preview pane (New listings, the Dashboard queue and to-do list) keeps a filled selection: `--sel-strong` background, primary-colour title, the hairlines above and below hidden so the fill reads as one shape. Hover on that row tints it slightly instead of replacing the fill. Its buttons switch to a surface fill so they stay legible on the tint. The mark follows `j`/`k`, and the row scrolls into view; closing the preview clears it. Increased contrast adds a 2 px accent ring. Row buttons that open the preview carry `aria-expanded`.

## 19. Freshness: closing old saved jobs, Profile review (Dec 12, 2026)

New listings expire on their own: each refresh keeps only postings from the last *windowDays* (default 10) and drops closed postings and passed deadlines. Saved applications that were never sent are what piles up, and a posting's chance of an interview falls as it ages. So once a day, on load, a saved job whose posting (or saved date, when the posting date is unknown) is older than *maxPostAge* (default 30, range 7–120) and has no future deadline is closed as “Missed deadline” with a note. It is never deleted. One toast reports the count, and Undo (⌘Z) reopens them all. With *Do it automatically* off, the Dashboard's Tidy up shows a line instead, and Cleanup lists them as checkboxes. Both settings are in Settings › Goals and reminders.

The Profile drives every score and resume. When it hasn't changed in 30 days, Tidy up asks for new courses, projects, skills and results: *Review Profile* opens it, *Still accurate* waits another 30 days.

## 20. Insights read like an analyst's report; one meaning for "quiet" (Dec 12, 2026)

**Outcomes, not replies.** Every sent application has one current outcome: reached an assessment or interview (progress), rejected, no reply after 30 days (or closed without one), or too early to tell (sent under 30 days ago, no reply yet). A rejection is a reply but not progress, so progress is the headline and "replied" no longer appears.

**Decided applications only.** Rates divide by decided applications (everything except "too early"), so a burst of new applications does not pull the rates down. Each rate shows its 95% Wilson range; with no successes the statement is an upper bound ("0 of 37 · likely under 9%").

**Page order** answers, top to bottom: how am I doing (Results, with one outcome bar), what will the next month bring (Plan: the last 4 weeks' pace and the expected number of assessments, as a range), how each week's applications turned out (Applications by week sent: stacked by outcome, with the weekly goal), where they stop (the progress funnel, without a "replied" stage), what is linked to progress (tips, then one table with every comparison drawn as a rate with its range on a 0–100% scale; the separate By track table is folded into it), what is waiting, and Data quality (estimated reply dates, missing posting dates, tracks and resumes, each with what it costs). Scoring check stays last, folded.

**Estimated dates.** A reply date marked `est` in the history, or a Notion import whose reply falls on the day it was sent, is left out of reply timing and counted.

**One meaning for "quiet".** Follow-ups run from *followUpDays* (14) to *staleDays* (45); from *staleDays* on, Needs attention offers to close as No response, and Cleanup, Tidy up and Insights use the same number. The 30 days that decide when a result counts in Insights is a separate idea and is named as such.

**Simplified elsewhere.** The Dashboard queue header keeps only "N picks · deadlines first" (the ring legend is in its tooltip). Results sits under the queue, and "moved on" is now "advanced". A Needs attention row with three actions puts them on a second line. The job page folds "How skill credit works" and "How to check E-Verify". The Applications list shows "—" for an unknown visa answer under a shorter "Visa" heading. The Settings sidebar is grouped like System Settings: search, scoring, routine, the app.

## 21. Profile is about you, Settings is about the app (Dec 12, 2026)

**The rule.** Profile holds facts about you and what you want: the single source for resumes, fit and eligibility. Settings holds how the app works for you. A field that would still be true if you used a different tracker belongs in Profile.

**Profile**, grouped: About you (Basics; What I am looking for, now including *What you are after*; Work authorization: the eligibility answers, how you answer authorization questions and the F-1 timeline, moved from Settings) · What goes on a resume (Education, Experience, Projects, Leadership, Skills) · How documents are written (Resume rules, now including the base resume per track, moved from Settings; Cover letters) · Import / export.

**Settings**, grouped: Listings feed (was Job search: which listings come in and how often) · Scoring and Score vs. outcomes · Goals and reminders, Calendar, Claude · Data check, Your data, Appearance. Old links (`#settings/workauth`, `#settings/resumes`) open the Profile section.

**Dashboard.** Results uses the same outcomes as Insights, so its cells add up to the number sent (waiting, advanced, rejected, no response). It sits under whichever column is shorter. Empty counters show a grey 0 like every other cell instead of a sentence. The "sent resumes differ from your Profile" note shortens company names and can be put away with OK until another sent resume differs.

## 22. Insights you can drill into (Dec 12, 2026)

**A week opens its applications.** Each week's bar in *Applications by week sent* is a button (Enter or Space from the keyboard). It opens the week below the chart: company and role, track, Fit, resume (tailored or base), the day sent and the outcome, with each company opening its application. The other weeks dim; *Done*, Escape or the same bar closes it, and focus returns to the bar. On a phone the list shows company and outcome only.

**Resume changes are marked.** A small marker sits on each week in which a base resume was saved (Documents), so results before and after a change can be compared. The legend names it only when there is one.

**Two more comparisons.** *Fit when you applied* splits decided applications at your own Top and Minimum scores (Settings › Scoring; analyzed postings only, the rest counted as unknown). *Where you found it* splits New listings or added by hand, clipped from a careers site, and the Notion import.

**Comparisons wait for data.** A comparison appears in the table only when at least two of its groups have 5 decided applications; a group short of that says how many more it needs. The rest are listed in one line under the table ("Not enough data yet: …"). Below 10 decided applications the panel says how many more are needed instead of showing an empty table.

**Waiting for a reply** cuts its buckets at your own marks (follow-up after *followUpDays*, close after *staleDays*) instead of fixed 15/30 days.

**Export PDF** prints the page without the sidebar, controls and open week, with a one-line header (app, page, period, date); every panel stays on one page.

## 23. The resume page links back to the editor (Dec 12, 2026)

Every block on the resume preview opens the field that writes it: the name, the contact line, section titles, an entry's title and its place, the line under it and its dates (left and right halves are separate targets), detail lines such as coursework, skill lines, the summary and every bullet. A click switches the left side to Edit if Review or Ask Claude was showing, opens a folded section, scrolls the field into view, puts the cursor at the end and flashes it. The reverse holds too: a focused field is shaded on the page. The pointer is a text cursor and each box says what it edits ("Edit the dates").

The server's layout records the box of each block with the editor path it came from (`rs:<path>` or `bul:<bullet id>`), so the boxes follow the real line breaks of the .docx and .pdf. Cover letters have their own editor, so their pages carry no links.

## 24. Analyze every saved job at once (Dec 12, 2026)

Applications › To apply has the same button as a New listings section: *Analyze all N* with its cost, at the right of the section title, for saved jobs with a posting link that have not been read yet (up to 8 at a time, like New listings). It reads each posting in turn, shows progress in a toast, then replaces the listing priority with the Fit (the blue ring); a posting that cannot be read is named in the toast so it can be pasted on its job page. It appears only when Claude is set up.

## 25. One standard for list sections (Dec 12, 2026)

A list section is one card. Its top row holds, left to right: the title, the count, a short explanation, the section's action (such as *Analyze N | cost*) and the fold arrow. New listings already worked this way; Applications › List now uses the same card instead of a large title above a separate table, so the action reads as part of its section and the two pages look alike. When only one section is shown there is nothing to fold, so the arrow is left out. On a phone a row with an action hides its explanation and keeps the title on one line. The analyze button reads *Analyze N* everywhere (no "all").

Fixes in this round: the Insights range plot had reused the class name of the job page's fit rows, which turned those rows into a plain line (label, percentage and note out of line, no bars); the range plot now has its own names. A long skill from a posting wraps inside its chip instead of running past the panel.

## 26. Applications open beside the list (Dec 12, 2026)

A row in Applications › List, or a card on the Board, opens the same right-hand preview as New listings, not a modal form. This is the pattern of Mail, Reminders and Linear: the list stays in view, the selected row is filled with the selection color, J and K step through rows (cards in board order), Esc or a click outside closes. On a phone the preview is the bottom sheet.

The preview edits what changes most often, each field saved when it changes (one Undo step each): status, deadline, next step and its date, date applied (not shown for saved jobs) and notes. A status change goes through the same path as the row's status menu, so history and the reopened flag stay right. After a save the page is redrawn and focus returns to the field you moved to. Everything else (company, role, link, location, contacts, history) stays in *Edit details*, which opens the full form; *Add application* keeps the form because a new entry needs all of it at once.

On the selected fill, small grey and orange text is mixed halfway toward the ink color, which keeps it above 4.5:1 in Light and Dark; with Increase Contrast the selected row also gets an accent line.

The tables fit the space beside the preview. Each section is a size container, so the table responds to its own width rather than the window's: under 900px it keeps every column with tighter spacing and wrapping roles; under 690px (the narrowest width In progress needs as a table) each row becomes the labelled phone card. All sections share that breakpoint, so one page never mixes tables and cards. The earlier rule that hid Saved, Resume and Visa below a 1100px window is gone: nothing is hidden, it only changes shape. From 1100px the list makes room for the preview (padding equal to its width); below 1100px the preview stays a sheet over the list. A test checks 1280, 1440 and 1600px with the preview open.


## 27. Apple palette, score rings and honest charts (Dec 14, 2026)

**Color.** Blue means "you can act here" (buttons, links, selection, focus). Apple's system yellow means "look here first" and replaces orange, which measured 1.02:1 against danger red. Yellow is only ever a fill under black text (`#FFCC00` light, 11.1:1; `#FFD60A` dark) or yellow ink for words (`#6B4C00`, 7.9:1), never a thin line or text on white. Green, red and indigo appear only as small status marks. Red never tints a background, because a red tint reads as pink: red chips and notices use a gray fill with red words. Grays follow apple.com and macOS; dark cards are `#1C1C1E` on black. Every color has light, dark and Increase Contrast values (`@media (prefers-contrast: more)`), the last from Apple's accessible variants. Target share of a screen: about 84% neutral surfaces, 12% ink and gray marks, 3% blue, 1% yellow and status.

**Score rings.** One shape, one meaning. A ring is a measured score (Fit, keyword coverage, resume score): an SVG arc with rounded caps from 12 o'clock over a quiet track, so its length is the score. Arc color is the band, from your own Top and Minimum scores and never today's relative cut-offs: ink (strong), secondary gray (okay), tertiary gray (low); each is at least 3:1 on its surface. A strong score adds a filled disc behind the figures, so "strong" still reads in grayscale (filled vs hollow); see §28 for its color. An estimate from the listing alone never wears a ring: it is "~62" in secondary text, and the old Fit/estimate legend is gone. Not eligible is a red xmark and not enough information is an em dash; neither is a ring.

**Charts.** Gray by default; color marks the one comparison a chart exists for. Outcomes use one hue for the outcome you want (indigo, the same as its stage chip), dark gray for rejected (a rejection is information, not an error), mid gray for no reply, and a hatch for "too early" because it is not an outcome yet. Segments are separated by 2px. In the weekly chart past weeks are solid (no washed-out bars below 3:1) and the unfinished week is hatched. Every color pair was checked with a color-blind validator.

**Numbers.** A rate appears only from 10 decided applications; below that the tile shows "—" with "2 of 3 decided · too few to tell", and the Plan says when a projection will appear instead of projecting from a handful. Rates keep their base ("9 of 47") and a plain-words range ("likely 10–33%"); the statistics and definitions live in the tooltip.

## 28. One accent, quiet controls (Dec 14, 2026)

Reviewed against Apple's own apps and well-regarded product sites, the yellow of §27 added a second loud color without adding meaning. The palette now has **one accent**: Apple blue marks every action, the selection, focus and a strong score (blue arc, soft blue disc behind the figures, 4.9:1). Everything else is neutral. Orange returns only for warnings (`#B25000` light, `#FF9F0A` dark) and always comes with an exclamation glyph or a word, because at equal text contrast it cannot differ from red by lightness.

**Quiet controls.** Secondary buttons are gray with ink labels, as in macOS; only the one primary action per view is blue. Row actions in lists are gray until the row is hovered or selected, so a list of rows is not a column of blue capsules. "Tailor first" is a gray chip, "New" and "keywords you can add" are soft blue, a date due soon is bold ink (as in Reminders) and an overdue one is red. The sidebar's attention badge is blue.

**Icons.** Status glyphs (checkmark, xmark, exclamationmark, questionmark, minus) are SF Symbols-style strokes of one weight, drawn as SVG or CSS masks, never text characters whose shape depends on the font. Each status keeps one glyph everywhere, and a word sits beside it.

## 29. Review fixes and the accessibility gate (Dec 14, 2026)

A design review (usability, hierarchy, consistency) and two audits (WCAG 2.2 AA, design tokens) before release.

**Insights.** One page, one stated basis per number: Results follow the 30 days / 90 days / Season control; the Plan says outright that its pace is the last 4 weeks and its rate the whole season, with the decided count. A "too few to tell" tile points to Season when the season has enough. When most of a period is "too early", the Results bar shows only what has a result and says the rest in words, instead of a bar of hatching. The weekly chart's axis fits the data; a goal far above it is named ("Goal 30/week, above this scale") instead of squashing the bars, and its legend entry appears only when the line is drawn. Outcome colors are keyed once, in Results. The reading note is a "How to read this chart" disclosure. A base-resume change is marked in neutral ink: it is an event, not a warning.

**Lists.** Every row action is gray until its row is hovered or open, the next step for a saved job included. Dividers are straight hairlines inset to the text. Every queue row has the same three lines (company, role, then deadline, saved date or location), and the queue's subtitle says how it is actually ordered.

**Empty states.** Centered: an outline icon, one line of purpose, one primary action. Contacts can be added from the Contacts page: pick the application, and its contact form opens.

**Accessibility gate.** `npm run test:a11y` runs axe-core (WCAG 2.0–2.2 A/AA) over 12 views in Light, Dark and Increase Contrast and fails on any violation. Accessible names contain the visible text (2.5.3); controls are at least 24px (2.5.8); every row control shows a focus ring; nothing scrolls sideways at 200% zoom.

**Tokens.** Dead rules for the old legend and outlined rings are removed; one-off dark blues are the `--tint-text` token; the type scale is 11 / 12 / 13 / 15 / 17 / 22 / 28.

## 30. Tailoring review: find it, fix it, move on (Dec 14, 2026)

**Page to editor.** Clicking a line on the page opens its field in the editor, centered in the window, focused and briefly outlined in blue. The scroll now waits for focus to settle: a focus change during a smooth scroll cancelled it and left the field at the bottom edge. The editor ends with room to spare, so its last bullets can reach the middle of the window too.

**Fix from Review.** Every "Biggest gains" item about a bullet has **Suggest a fix**: three rewrites written from that bullet's own source facts with the fix as the instruction, shown in the list itself. The first option that passes the fact check is the suggested one; an option that states something its facts do not show says "Use anyway". **Use** replaces the bullet and leaves an Undo at the top of Review, so a whole list of fixes can be worked through without leaving the tab.

**Tailoring prompt.** Before writing, Claude picks the 5 requirements most likely to decide an interview; each one the Profile truthfully supports must be proven by a bullet in the top half of the page, and inside each entry the bullet proving the most important requirement comes first (a recruiter skims the first bullet of each entry).

## 31. Key requirements → the bullet that proves each (Dec 14, 2026)

Review opens with the posting's deciding requirements (required skills first, then preferred, then its most important tools; at most 10), each with one of four states: **Proven** (green check, the first bullet on the page that says it, with Go ›), **Only in Skills** (listed but no bullet shows the work), **Not on the page** (orange: it is in your Profile, so name it where you used it), **Not in your Profile** (left out on purpose; add the fact if you have it). A proving bullet in the lower half of the page is marked, since recruiters skim the top. The summary line counts required requirements proven by a bullet. Computed locally with the same term matching as the Match score (`C.requirementMap`), no Claude call. The score breakdown now opens only when the score is under 70.

## 32. Insights: no statistic from a handful (Dec 14, 2026)

The same minimum-sample rule now covers every summary number. Rates wait for 10 decided applications (§27); the typical reply time waits for 5 replies (one fast reply was the whole "3 days"); the Results share bar waits for 10 applications behind it (one rejection drawn full width read as "everything fails"), and until then a sentence gives the counts. "See the season ›" is a real button to the Season view. The rate tile is labelled "advanced" (as on the Dashboard; the tooltip says it means an online assessment or an interview) so the five tiles keep one line each and their numbers line up. A goal above the weekly chart's scale is said in the legend, where it cannot collide with bar labels.

## 34. Expected salary: one figure, its basis, honest estimates (Dec 17, 2026)

A card in the Apply step, after Written answers. **One figure** in 28 px ink (the answer to type), its unit, and the basis in words: *From the posting* (employer-provided, as LinkedIn and Glassdoor label it), *N other postings at Company*, or *Estimate from N Data Analyst postings you analyzed*. An estimate is gray and starts with "~", like the listing estimate that never wears a ring (§27); it needs 5 postings (§32). **Meter:** one hourly scale; the posted range is the one blue mark (an estimate's is gray), your answer is an ink tick labelled "You $47", an estimate's median a gray tick. Reasons are short bullets; answers use the form-answer rows (question, answer, Copy). *Postings you analyzed* is folded, with the same chevron as the form-answer groups. The source (Glassdoor's finding that most hires land below the middle of a range) is a one-line note, not a banner.

**Analyses that need you.** When an analysis cannot run (the page cannot be read), the job leaves the section's Analyze button and a quiet gray notice under the header names it, gives the reason and one action, *Paste the description*, which opens the paste box focused. A toast is not enough for something you must act on.

## 35. Pay in Insights, and the market beside your postings (Dec 17, 2026)

**Insights › Pay** follows the Glassdoor/LinkedIn rule of naming every number's source. Five tiles (typical posted pay, market for your tracks, your target, you asked, offered), then one row per track on a shared hourly axis: hollow blue dots are postings (every one, so a handful stays honest), a blue bar is their middle half only from 5 postings (§32), a gray band is the salary sites' range, an ink tick your target and an ink caret what you asked. Two lines of numbers per row. "Other" sorts last. Sources are one disclosure under the legend.

**Market band.** On the Apply card the market is a thin gray line under the posted range, not behind it (a band behind the blue range disappeared). Its key is the same thin line. Sites disagree by design (self-reported vs postings vs surveys), so the app shows their spread and never averages them into one "market rate"; your own postings come first.

## 36. Pay you can check (Dec 17, 2026)

Four rules for every pay number. **Fair:** the answer stays inside the posted range, and each adjustment for your background is a visible step with its source (NACE for degree level). **Objective:** salary sites are shown as a spread with their names, never averaged into one market rate; a site figure is kept only with a page that was in the search results. **Clear:** one figure, then one line per source with a small key (outline box = as written, gray line = sites, light blue = likely offer). **Traceable:** every Insights row opens its postings (as written, per hour, target, what you gave, or why not counted), the same rows download as CSV, and every market figure links to its page and shows its date; figures over 45 days old say so.

Insights rows: ticks for postings you sent (blue), a light blue band for all analyzed postings, a gray line for the sites, an ink tick for your target, an ink caret for what you asked. A row is a disclosure (chevron after the track name). Tables inside Pay override the app-wide 860px table width so they never scroll sideways in a card.

Busy and disabled buttons are gray fill with secondary-label text (opacity 1): a faded blue still looked pressable.
