# Design system: Mist Blue

The tracker should feel like a macOS productivity app: clear hierarchy, quiet color and one way to do each thing.
The brand promise is "every application knows its next step", so a visit should answer three questions fast: which
job needs me, which resume did I send, and where does each application stand. Company, role, status, deadline and
next step come first; trends and decoration come after.

The icon carries the brand: a mist-blue folder (the application record), a white page (the resume) and an ice-blue
clip whose edge forms a check (progress). Light and depth stay in the icon. The pages use flat color, white space and
1 px dividers: no large gradients, no glass blur, no neon, no thick shadows, no cards inside cards.

Every value below is a custom property in the Mist Blue layer at the end of [`web/styles.css`](../web/styles.css),
with dark values under `prefers-color-scheme: dark` and `[data-theme="dark"]` (a manual choice in Settings wins over
the system), and higher-contrast values under `prefers-contrast: more`.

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
neutral slate, Applied is the action blue, Assessment a deeper teal blue (`--st-oa`), Interview and Offer green.
A deadline is marked on its own (amber date), so it never hides the stage.

**Outcomes** have one name each everywhere: Moved forward (green), Rejected (dark slate), No reply (light slate),
Waiting (hatched). Charts are mostly blue and slate; green appears only for progress.

Rules:
- One filled button per area, in the action color with surface-colored text. Other actions are quiet fills or text links; the rest go into the ⋯ menu.
- Amber and red only for something you must act on; never for decoration.
- Dark mode is not inverted light mode: surfaces step up from #12202D to #1C2D3B, with lines instead of shadows.
- Text meets 4.5:1 in all four appearances; `npm run test:a11y` checks it.
- Every click target is at least 24 × 24 px or has that much clear space around it (WCAG 2.2, 2.5.8); the filled action is 44 px.

## Type

The system font: `-apple-system, BlinkMacSystemFont, system-ui, "PingFang TC", sans-serif`.

| Size | Weight | Use |
|---|---|---|
| 28 px (26 on small screens) | 600 | page title |
| 24–28 px | 600 | big numbers in stat tiles |
| 18 px | 600 | section and card titles |
| 15 px | 400 / 600 | body text, rows, table cells, buttons, inputs |
| 13 px | 400 | captions, secondary lines, counts |
| 12–13 px | 500 | chart axes, keyboard hints |

15 px sits between the Mac's 13 pt system text and the 16 px web default: dense enough for a table of
applications, large enough to read at arm's length. Multi-line text keeps a line height of about 1.4.
Headings are 600, body 400. Numbers use tabular figures. A card title is followed by a gray qualifier
(`h2 small`) that says what the numbers cover; it replaces explanatory paragraphs.

## Shape and space

- 4 px grid. Sidebar 232 px, content padding 28 px (16 px under 950 px), 16 px between sections.
- Cards: white, 1 px `--line` border, 18 px radius (`--r`), 20 px padding, no shadow. Board cards 12 px. A selected row or nav item is a 10 px tinted shape (`--r-row`).
- Buttons: the filled action is at least 44 px tall; quiet buttons 36 px; small row buttons 30 px.
- Only dialogs, menus and the palette float (`--shadow`); they are solid, not translucent.

## Brand mark

`web/mark-40.png` with `mark-80.png` and `mark-120.png` for 2x and 3x, 12 px from the name, top left, linking to the
Dashboard. Never cropped, recolored or given a shadow. `favicon.ico` (16 and 32 px, simplified: no folded corner or
lines), `icon-180.png` for the home screen, and `icon-192.png` / `icon-512.png` in `site.webmanifest`. The Chrome
extension uses the same artwork.

## Components

- **Sidebar** (232 px) on wide screens; under 950 px it becomes a **top bar** with the brand and a Menu button that unfolds the same list (Esc or a choice closes it). Dashboard, Applications, New listings, Contacts, Insights, Documents, Profile; Settings at the bottom. The current page has a tinted background and a heavier weight. Counts are gray: urgency lives on the Dashboard.
- **Dashboard**: the goal strip on one row, then Today’s queue on the left and Needs attention on the right (1.7 : 1). On small screens the queue comes first.
- **List group**: a card with a title row (title, gray count, gray qualifier, one action, a fold chevron) and rows separated by inset hairlines. New listings and Applications use the same group.
- **Score ring**: a solid ring is a measured Fit (the posting was analyzed); a dashed ring is an estimate from the listing alone. The number inside is the one shown in the preview header.
- **Preview**: opens beside a list; the list keeps its place. J / K move, Esc closes.
- **Stat tile**: a colored dot and caption, the value, one gray line of context. Tiles in one row add up when they split a whole (Insights › Where you stand). A rate appears only once 10 applications have a result; before that the tile shows the count.
- **Takeaway line**: one sentence in a soft gray box under the numbers it comes from, saying what to do. One per card at most.
- **Segmented control** for views (Board / List, 30 days / 90 days / Season); **pop-up buttons** for filters.
- **Collapsed card** (`details`) for detail most visits do not need, such as Work authorization or About these numbers. The summary line shows the answer, so opening it is optional.
- **Charts**: bars with exact counts on top, a legend in the same order as the stack, three gridlines, and a "How to read this chart" fold. A goal is a dashed line when it fits within twice the tallest bar; otherwise the sentence under the chart names it, so the bars stay readable. No pie charts and no dual axes.

## Writing

- Say what a number is and what it covers, in the caption, once.
- Unknown is "not stated" or "—", never 0 and never a guess.
- Buttons are verbs ("Analyze", "Save", "Mark applied"); links that leave the app end in ↗, links inside it in ›.
- No emoji, no exclamation marks, no "AI-powered".

## Motion and accessibility

- Transitions are 150–200 ms with `--ease`; all motion stops under `prefers-reduced-motion`.
- Every view works from the keyboard (⌘K search, J / K, Esc), with a visible focus ring.
- WCAG 2.2 AA, checked by `npm run test:a11y` (axe-core, 12 views × light, dark, increased contrast).
- The sticky top bar never hides the focused control (WCAG 2.2, 2.4.11): the page keeps 72 px of scroll padding under it.
- Layouts are checked at 1440, 1024, 768, 390 and 320 px in light and dark: no sideways scrolling, no clipped buttons.

The history of how the design got here is in [release-notes-2026.md](release-notes-2026.md).
