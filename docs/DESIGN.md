# Design system

The tracker should feel like a native macOS app (Mail, Reminders, System Settings): quiet, dense where it helps, and
calm. Information comes before decoration. Every value below is a custom property on `:root` in
[`web/styles.css`](../web/styles.css), with dark values under `prefers-color-scheme: dark` and `[data-theme="dark"]`,
and higher-contrast values under `prefers-contrast: more`.

## Color

Color carries meaning. Everything else is gray.

| Role | Token | Light | Dark | Used for |
|---|---|---|---|---|
| Page | `--bg` | #F5F5F7 | #000000 | window background |
| Surface | `--surface` | #FFFFFF | #1C1C1E | cards, panels, the preview |
| Sunken | `--sunk` | #F0F0F3 | #2C2C2E | inputs, inset areas |
| Text | `--ink` | #1D1D1F | #F5F5F7 | primary text |
| Secondary text | `--muted` | #5E5E63 | #AEAEB2 | captions, hints (4.5:1 or better) |
| Lines | `--line`, `--line-strong` | #E0E0E0, #C7C7CC | #38383A, #48484A | dividers, control borders |
| Accent | `--accent`, `--link` | #0066CC | #0071E3 / #2997FF | the one primary button per view, links, focus |
| Good | `--good` | #1E7A34 | #30D158 | eligible, offer, a goal met |
| Bad | `--bad` | #D70015 | #FF6961 | not eligible, overdue |
| Highlight | `--hl` | #FF9F0A | #FF9F0A | due within 3 days |

**Outcomes** have one name each everywhere: Moved forward (indigo), Rejected (dark gray), No reply (gray), Waiting (hatched).

**Stages** use one color each, everywhere (board, list, charts): Saved and Rejected gray, Applied blue
(`--st-applied`), Assessment and Interview indigo (`--st-oa`, `--st-interview`), Offer green (`--st-offer`).
Charts add `--ch-rej` (rejected, dark gray) and `--ch-none` (no reply, mid gray); "too early to tell" is a hatch,
not a color, so it never reads as a result.

Rules:
- One filled accent button per view. Other buttons are gray fills or text links.
- Red and orange only for something you must act on; never for decoration.
- Dark mode is not inverted light mode: surfaces step up in lightness (#000 → #1C1C1E → #2C2C2E) instead of using shadows.
- Increase Contrast darkens secondary text and lines and uses deeper accents; axe-core checks all four appearances.

## Type

The system font (SF Pro on a Mac, then Helvetica Neue, PingFang TC and Hiragino Sans for Chinese and Japanese names).

| Size | Weight | Use |
|---|---|---|
| 28 px | 600 | page title |
| 22 px | 600 | big numbers (stat tiles) |
| 17 px | 600 | panel titles on the phone |
| 15 px | 600 | panel titles, the main value in a row |
| 13 px | 400 / 600 | body text, table cells, buttons |
| 12 px | 400 | captions, hints, secondary lines |
| 11 px | 500 | chart axes, keyboard hints |

Numbers use tabular figures. A panel title is followed by a small gray qualifier (`h2 small`) that says what the
numbers cover ("season · rates from 10 decided applications"); it replaces explanatory paragraphs.

## Shape and space

- Radii: 18 px cards (`--r`), 11 px rows and list groups (`--r-row`), 8 px controls (`--r-ctl`), 6 px chips, capsules for segmented controls and tags.
- Spacing on a 4 px grid: 8 inside controls, 12 between rows, 16 inside cards, 24 between sections.
- Cards have a hairline (`--card-shadow`) in light mode and no shadow in dark mode. Only dialogs and the palette float (`--shadow`).
- Targets are at least 24 × 24 px; phone header buttons are 44 × 44.

## Components

- **Sidebar** (desktop) and **tab bar** (phone): Dashboard, Applications, New listings, Contacts, Insights, Documents, Profile; Settings at the bottom. Counts are gray: urgency lives on the Dashboard, not in the sidebar.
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

The history of how the design got here is in [release-notes-2026.md](release-notes-2026.md).
