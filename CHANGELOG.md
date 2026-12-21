# Changelog

## v3.0.0 (unreleased)

### Automatic course data updates

- Course data now updates by itself: the extension checks GitHub when the browser starts and every 12 hours, downloads the catalog only when it changed, and checks it before use. Your own courses and edits stay on top.
- Home shows a message when an update changes the prerequisites, credits, or exam slot of a course in **My courses**, and for announcements. The toolbar icon shows a dot until you have seen it.
- **Settings → Course data** shows the last check and the last update, with **Check now**, **See what changed**, and **Undo**.

### Under the hood

- Rebuilt the extension code as small ES modules for the popup, the page scripts, and the background, with shared logic and tests in one place. Settings, saved courses, class details, and catalog edits carry over when you update from v2.2.0.
- Removed the Markdown export of the exam routine.

## [v2.2.0](https://github.com/litch07/uiu-course-decoder/releases/tag/v2.2.0)

### Course catalog

- The built-in catalog now covers all 18 UIU programs, undergraduate and graduate, with 1,365 courses (up from 315). Course names, credits, prerequisites, and exam days and slots come from each department's newest published curriculum.
- When programs share a course but list different prerequisites, the catalog keeps each program's own rule.

### Choose your program

- Pick your program on the welcome screen or in **Settings → My program**. Roadmaps and course cards on websites then use your program's prerequisites. If you skip it, the extension guesses from the course, as before.
- The roadmap shows which program's prerequisites it is using.
- Refreshed the welcome screen.

## [v2.1.0](https://github.com/litch07/uiu-course-decoder/releases/tag/v2.1.0)

### Course and exam planning

- Set the start and end times for T1, T2, and T3 in **Settings → Exam slot times**. The planner uses them when checking exam overlaps and exporting a routine.
- Review the other exams on a day before adding a course. The planner distinguishes exams on the same day from exams with overlapping times.
- Confirm removals from **My courses & exams**, including from course details. **Undo** restores the course and its saved section and room while the notification is available.

### Reading routines and using the popup

- Tap a marked course code to open its details on touchscreens. On UCAM’s exam routine, Inline adds course names inside the existing table cells.
- Updated the welcome screen, light and dark themes, and the compact popup layout. Routine notifications dismiss automatically, with a visible timer for actions that can be undone.
- Chromium and Firefox packages use their own background configuration. The version in **Settings → About** comes from the manifest.
- Extension upgrades preserve an empty list of enabled websites.

### Catalog changes and documentation

- Import, update, and reset reviews show the specific course fields that will change. Reset restores shared courses and reverts local edits to them while keeping courses you added.
- Shared catalog updates are checked against local edits before applying prerequisite changes.
- Updated the [README](README.md), [user manual](MANUAL.md), and [contribution guide](CONTRIBUTING.md) with installation and workflow screenshots.

## Earlier releases

See the [release history](https://github.com/litch07/uiu-course-decoder/releases).
