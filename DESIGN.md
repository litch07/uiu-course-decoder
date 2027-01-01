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
| `--accent-tint` | #fff0e4 | #3c2a20 | Current destination or selection, and the count a student can act on |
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

- Give each task one primary action. Use secondary buttons for alternatives and quiet text buttons for utilities. Keep destructive actions separate and preserve confirmations. Put what removes everything on a page (Clear plan, Delete my results, Remove all saved exams, Remove all courses) last in the header's `⋮` menu, in the danger color, at every width. Keep removal of one item in its row or on its own page. In My courses, here and in the course catalog, the button is a quiet `.remove-btn` (a bin and Remove, the bin alone below 600px), and a question says where the course came from before it goes.
- Keep mode selectors separate from actions. Use one Export button to open a preview. Place preview controls and direct file downloads in an Export options sidebar that stacks on narrow screens and is hidden on paper. Offer Print / Save as PDF through the native print dialog with a short hint. For the regular class routine, route PNG to the image options and use a day-by-day list as the alternative to the visual grid.
- Below 960px a bar at the bottom of Results changes the trimester, once the row of trimesters is out of sight. The same bar moves along the trimesters while courses are marked.
- Use the shared menu behavior with labelled triggers, expanded state, keyboard navigation, Escape and focus return. Keep menus inside the visible scroll area. Preserve visible keyboard focus and reduced motion.
- Place check results directly beside or below the triggering control in a live status region. Pair a short outcome with supporting detail. In My exams, keep saving help with the routine, removal in the `⋮` menu and search and calendar in the supporting column. On narrow screens the search comes first. Link UCAM overrides to Course data with the previous and current values. Preview UCAM plans and results before importing them. Keep website settings in an in-flow Home disclosure so the schedule stays visible.
- Build every page that imports, reviews or restores from the parts under `.import-flow` in `workspace.css`: one panel of notices on top, a `.flow-card` for the task, and a supporting column with what can be chosen and what is saved now. A review is one list with a sticky band above each group, and the grade, room or outcome at the end of the row. Cancel and the primary action stand in the bar at the bottom, which starts with the local-only line. An import page has that line at the end of its card.
- Import buttons on UIU's pages never save. They open the review page of the extension, and every group there opens and closes, and an open trimester ends with its GPA and CGPA. A closed one is one line. Where the supporting column has no room, an info button in the header says what it says.
- Outline Import and Export beside a title, Export first, each with its icon (`i-import` into the tray, `i-export` out of it). In a `⋮` menu they are plain rows. A page without data shows them in its empty state instead: Import is the filled button there, and the way by hand (Add course, Mark completed courses) is the outlined one beside it (`.empty-actions`). On My courses the two main actions stand beside the title, and in a row of their own below it on narrow screens (`.header-buttons`).
- An update never replaces what the student typed. When the catalog has another exam slot than theirs, both stand in Exam slots to review on Course data, with Keep my slot and Use catalog slot, and theirs stays in use until they choose.
- Every info text is listed in `docs/INFO_COPY.md` with its page and where it shows. Change it there and in `src/shared/guide.js` together.
- A message about something that failed can be closed, and it ends with a reload or another page.
- Keep the dark card of Results free of empty space: the credits, a bar of what is completed, running and planned, and the CGPA at 32px beside the illustration. Where it has the whole width, the CGPA stands beside the credits.
- Results has two views behind one switch, Results and Degree plan, with the same layout: the dark card beside a bordered card of trimesters to choose from (`.term-picker`), and below them one card with the courses (`.term-card`). Results shows a tile for each recorded trimester with its GPA, and All first. One trimester has Previous and Next in its heading, which stays at the top while the courses pass. All shows the groups of the review page (`ui/result-groups.js`), each as a card of its own with 12px between them, and a group that is closed from its name at the top stays in sight (`showOpened`). Grading system is a quiet link below the CGPA. It opens on the newest trimester. The tiles to choose from are all one size, All too, in up to three rows beside the dark card; on a phone they are one strip with All held at its start. A tile has no color of its own for its GPA: only the chosen one is orange, and a running trimester says Running. The courses of a trimester are one column, below the key of their signs. Under All only the newest group is open, and every group names its GPA, or Running, beside the number of courses.
- My week and Export my week show seven days that begin today, with one date range and an arrow at each side of it. Never add a second way to choose the days.
- On a week grid a day without classes is only tinted, with a few words below its date (Suspended, Christmas Day). Never put text where the classes stand. The lists, and the notes below an exported grid, have the full sentence.
- Ask before a course leaves My courses or My plan, with two labelled facts: Source, and What happens (`removalFacts`).
- Show the list of My week as one column in a wide tab: the day at the left, its classes at the right, a divider between days. Do not put days beside each other, because their lengths differ.
- Leave out a summary card of an export when its count is zero. The others fill the row.
- Build a card with a count from `figureParts` (`.figure-card`): the name on a tinted band, the number at 28px with what it counts beside it, and a bar with one part for each course in the signs of the key. The band is blue for the courses of a list and orange for what a student can choose now. Cards beside each other share their rows, so numbers and bars line up. Put a single fact on a row with its number on a tile (`showFigures`), amber when something is still open. Give a list of courses a grey band with its name. An exported routine is one table with a tinted header row and a stronger line above each day.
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
