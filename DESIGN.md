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


## 27. Two scores, two shapes; rates only where the sample allows (Dec 14, 2026)

**Fit and priority never look alike.** Fit (your Profile against the full posting, after analysis) stays a ring whose coloured arc shows the value. Listing priority (an estimate from the listing alone) is now a grey rounded square with no arc. Before, both were circles and only the line weight differed, so in Today's queue an 85 Fit sat beside 79/77/75 priorities that read as the same kind of number. The Dashboard queue now carries the same legend as New listings (*Fit · Priority (estimate)*), and the Top priority group says *Fit or priority 75+*, because an analyzed listing is placed by its Fit.

**Commands read as commands.** *Applied ✓* looked like a status ("you applied") next to *Save*; it is the action *Mark applied*.

**Small samples show counts.** Under 10 decided applications, Results shows *2 of 3* instead of a headline *67%* (whose 95% range is 21–94%), the Plan makes no projection, and the period comparison is not drawn. *Where applications stop* now divides by decided applications, like Results, so the page no longer shows 67% in one panel and 40% in the next for the same thing, and the *Biggest drop* no longer counts last week's applications as failures. The Plan's hint says *assessments or interviews*, which is the rate it uses.

**Comparisons are corrected for how many were made.** *What is linked to progress* tests up to six levers, each picking its best and worst group. A lead is now named only after a Bonferroni factor for the group pairs and Holm's correction across levers; six uncorrected tests at p < 0.05 would name a chance "lead" about a quarter of the time.

**Places match as places.** A preferred place matches whole words, and a two-letter state code only as a state (", CA" or "California"). Before, "CA" matched Chicago, "NY" Sunnyvale, "CO" San Francisco and "IN" every "Remote in USA". The Fit's region check finds the country first, so "London, UK" is no longer inside a "United States" region. Page and terminal share the rule (parity-tested).

**An extraction that contradicts its own quote is a question, not a verdict.** If Claude lists only Bachelor's but its quote names your level ("Pursuing a BS or MS"), the degree check is *to confirm*, never *Not eligible* on the list alone. The demo's Cobalt Payments example had exactly this contradiction; its quote now says Bachelor's only.

Smaller: the priority breakdown on a job page hides components with weight 0 (Degree showed "0/0") and uses the same labels as New listings; the *Waiting for a reply* bars were grey on a near-identical grey track, so a 0 looked filled.

## 28. OPT days, form answers and sponsorship data (Dec 14, 2026)

**OPT unemployment** sits in Profile › Work authorization, under the timeline it belongs to. One meter, the way Screen Time shows a limit: the used count large on the left, what is left on the right, and a single bar. Amber means 30 days or fewer are left; red means 10 or fewer, or the limit is reached. On STEM OPT a tick marks the 90 that apply on OPT. The jobs are entered the way they are reported in the SEVP Portal: employer, dates, hours a week, paid, and E-Verify on STEM. Each job takes two lines, so the employer name is never cut off. The count follows the SEVIS counter: from the EAD start date, every calendar day without 20 or more hours of qualifying work. Paid or unpaid work counts on OPT; only paid E-Verify work counts on STEM. The limit is 90 days, or 150 in total. The panel says it is an estimate, that the SEVP Portal counter is the record, and that the DSO has the final word.

**Work authorization on the Dashboard** is its own group in Needs attention, above *To tidy up*. Staying in status is not housekeeping. A status risk is the only row with a red fill.

**Form answers** come from one rule file, `extension/authq.js`, used by both the extension and the Apply page, so they never disagree. The popup lists each question it found on the form, with your answer and one line on why, then a single **Fill N answers** button. Answers stay in the ink colour, because "Yes" to sponsorship is neither good nor bad. A question whose meaning varies (*Do you currently need sponsorship?*) is offered with a checkbox instead of being filled with the rest. A custom drop-down gets **Copy**. Filled fields are outlined in the page, and nothing is ever submitted.

**Sponsorship data** has its own Settings pane next to Listings feed. It used to sit inside the Claude pane, but it has nothing to do with Claude. The pane is laid out like Software Update: one row per record, showing what it is, how current it is (green when recent, amber when old) and, only when something newer exists, a single **Update** button. **Check for newer data** reads one DOL page and probes a few addresses, and downloads nothing. Importing a file by hand is folded below.
