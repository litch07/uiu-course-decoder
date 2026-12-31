# UIU Course Code Decoder

Start with the student's next task. Show the course, time, result or decision first. Use a short heading and one line of context. Put longer instructions in a disclosure beside the action they explain.

## Color and type

Use the custom properties in `src/popup/styles/tokens.css`. The app follows the system theme unless the student chooses one. Use `light-dark()` pairs and the existing theme switch. Keep the same hierarchy in both themes.

| Token | Light | Dark | Purpose |
| --- | --- | --- | --- |
| `--bg` | #f7f7f8 | #131417 | Page |
| `--surface` | #ffffff | #1d1e22 | Headers, cards, menus |
| `--surface-2` | #eeeef1 | #292b31 | Secondary groups and status |
| `--text` | #23232a | #f7f7fa | Titles and values |
| `--muted` | #535560 | #babcc6 | Supporting copy |
| `--border` | #e2e2e6 | #383a42 | Dividers |
| `--accent` | #9f3900 | #ffa866 | UIU orange text and icons |
| `--accent-tint` | #fff0e4 | #3c2a20 | Current destination or selection |
| `--accent-edge` | #f3c6a5 | #865033 | Selection outlines and map paths |
| `--action` | #b54300 | #b54500 | Primary fill with white `--on-action` |
| `--action-hover` | #9c3700 | #a13b00 | Primary hover |
| `--action-press` | #872e00 | #8e3200 | Primary press |

Target at least 5.3:1 for orange text and primary labels. Reserve bright orange for decoration. Use semantic warning, danger and success tokens with a label or icon so color never carries meaning alone.

Use the system UI stack. Set page headings at 22px on narrow screens and 24–32px on wide screens. Use 15–16px section titles, 14px body text and 12–13px metadata. Prefer medium or semibold emphasis. Allow long course names to wrap.

## Shell and navigation

- Use `icons/icon.png` for the brand. Pair it with UIU Course Code Decoder in popup Home. In full-tab navigation, put UIU Course Code above DECODER using the same icon, and make the lockup a Home button. Every view uses the same surface header and bottom divider.
- Put Back before the title and page-wide actions at the trailing edge. On narrow screens wrap actions onto a second row. Preserve scroll, filters, focus and open groups on return.
- Open course details as a full page at `#catalog/<code>`. Keep search results on the catalog page. Open `#prerequisite-map/<code>` as a dedicated view in the current shell. Give popup users an Open full map action. Show prerequisite stages, the selected course and the courses it unlocks in reading order.
- Keep the default 4px rhythm. Use 4–8px within controls, 12px inside and between compact groups and 16px page edges. Wide pages use 18px card padding, 20px gaps and fluid gutters. Use 14px card corners, 10px controls and 6px tags.

## Controls and information

- Give each task one primary action. Use secondary buttons for alternatives and quiet text buttons for utilities. Keep destructive actions separate and preserve confirmations. Put what removes everything on a page (Clear plan, Delete my results, Remove all saved exams, Remove all courses) last in the header's `⋮` menu, in the danger color, at every width. Keep removal of one item in its row or on its own page.
- Keep mode selectors separate from actions. Use one Export button to open a preview. Place preview controls and direct file downloads in an Export options sidebar that stacks on narrow screens and is hidden on paper. Offer Print / Save as PDF through the native print dialog with a short hint. For the regular class routine, route PNG to the image options and use a day-by-day list as the alternative to the visual grid.
- Use the shared menu behavior with labelled triggers, expanded state, keyboard navigation, Escape and focus return. Keep menus inside the visible scroll area. Preserve visible keyboard focus and reduced motion.
- Place check results directly beside or below the triggering control in a live status region. Pair a short outcome with supporting detail. In My exams, keep saving help with the routine, removal in the `⋮` menu and search and calendar in the supporting column. On narrow screens the search comes first. Link UCAM overrides to Course data with the previous and current values. Preview UCAM plans and results before importing them. Keep website settings in an in-flow Home disclosure so the schedule stays visible.
- Group related rows on one surface with fine dividers. Align numbers and times, give names flexible width and reserve space for row actions. Use sticky headers inside long scroll regions. Contain wide timetables and tables in their own scrollers or use a compact list. Never scroll the whole page sideways.

## Responsive checks

| Context | Layout |
| --- | --- |
| Desktop, 1140px and up | Horizontal navigation with wordmark. Center the workspace and separate primary content from supporting tools. Test at 1280 and 1440px. |
| Tablet and split screen, 760–1139px | Stack navigation icons over labels. Below 960px move supporting columns below the main content. Check 768, 960 and 1024px. |
| Narrow tab or phone, below 760px | Single column with bottom navigation. Keep touch controls at least 44px high and allow safe-area space. Test at 360 × 740. |
| Compact extension popup | Keep Home, Today and All tools accessible. Use compact controls and open larger tasks through the shared tab router. Check a 360px wide popup with limited height. |

## Implementation

Use vanilla HTML, CSS and JavaScript compatible with Manifest V3. No build step, HTML string injection, inline handlers or PDF libraries. Use DOM helpers and text nodes. Keep screen layouts in `workspace.css` separate from paper and export styles. Preserve data flow, route compatibility, IDs, test hooks and released feature labels. Run `node --test` and inspect both themes across the sizes above with populated and empty data.
