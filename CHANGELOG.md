# Changelog

## [v3.0.0](https://github.com/litch07/uiu-course-decoder/releases/tag/v3.0.0)

### Your classes

- **Import my classes** loads this trimester’s courses, sections, and class times: from UCAM with one click, from the registration PDF (which adds the rooms), or by pasting the routine. You review the changes before they are saved, and can undo them.
- The new **My courses** has three tabs. **This trimester** shows each course with its class times, room, faculty, and note. **Exams** keeps your real dates and rooms from UIU’s exam site, and shows the usual exam days until you save them. **Plan next** checks credits and exam clashes for the courses you want to take next.
- **Load from UCAM** in **Plan next** takes the courses you picked on UCAM’s Pre Advising page. You review them first, courses you added yourself stay, and you can undo it.
- **Timetable** shows any week, with holidays, exam weeks, and make-up days from UIU’s academic calendar. It names the calendar in use and says whether UIU revised it, and days with online classes only say so. Open it in a tab to see the whole week. Overlapping classes are pointed out. No classes are shown before the trimester starts, even while its calendar is not published yet.
- Home and **My courses** show your next class and its room.
- The **Tomorrow** card on Home names your first class and room, exams, holidays, make-up days, and deadlines that are close. **Settings → Evening reminder** sends the same as one notification a day, at a time you choose.
- **Save as image** on the timetable makes a picture of your week for your lock screen or to share, in light or dark.
- Your own courses are marked on UCAM, eLMS, and exam routines, with an outline beside your own section.
- On UCAM and eLMS, your own courses show their section, class times, room, and next class, in every display mode. Select a room in the card to copy it.

### Exams and your calendar

- On UIU’s exam site, **Save my exams** keeps your exams in the extension with their dates, times, and your own room, and opens the **Exams** tab. It says whether they are the mid-terms or the finals and marks the ones that are over. You can remove one exam or all of them. Your name, ID, and password are never saved.
- On an exam day, Today and the timetable show your exams and rooms instead of classes, and Home names the next one.
- Your courses show the saved exam date, time, and room in place of the usual day and slot, in **My courses**, on course details, and wherever codes are decoded.
- Removing a course from **This trimester** warns you about its saved exam, which is removed with it. **Undo** brings both back.
- **Add to my calendar** makes a calendar file with your classes, exams, and academic dates, with reminders for exams and deadlines. A guide shows how to add it to Google, Apple, Outlook, and Samsung calendars.
- **Timetable** and **Add to my calendar** show which academic calendar is in use and when it was last checked, with **Check now** to look for a newer one. The current calendars are part of the extension, so they are there right after installing.

### Your program by trimester

- **Course catalog → By program** lists a program’s courses by trimester with their credits, then its electives. Programs without a published plan are listed by category. The catalog looks the same for every student.
- Choose a major, concentration, or track to see only its electives. Eight programs have them: CSE, EEE, BBA, Economics (before Fall 2026), English, MBA, Executive MBA, and M.Sc. in CSE. Programs are grouped by department.
- Courses say whether they are in the department’s newest list of offered courses, and you can show only those. **Plan next** points out a planned course that is not in the list.
- Course details name the course’s place in your program and the other programs that use it.

### Your record and what to take next

- **My record** loads your results from UCAM’s Result History page and shows what is done, running, failed, withdrawn, or dropped, with your completed credits. Your results stay on your device, and you can delete them in Settings.
- **My progress** in My record lists the courses of your program up to your current trimester that you have not done yet, and counts the electives of your major. You can also tick courses as done by hand.
- Search results, course details, the roadmap, and course cards on UCAM and eLMS say whether you can take a course or what is still missing.
- **Plan next** suggests courses you can take, lists the electives of your major, and points out a planned course with a missing prerequisite.
- **Course alerts** on UCAM’s Pre Advising and Course Open Request pages show exam clashes, missing prerequisites, and courses you did before, under the course titles. **Hide alerts** on the page turns them off.
- **Advising sheet** puts your planned courses in one table with their exam slots, credits, and the total, to print or save as a PDF for your advisor.

### Backup

- **Settings → Backup and restore** saves your courses, plan, exams, edits, and settings as a file, and restores them on another computer. Your results are only included if you tick the box.

### Quick lookup

- Search from Home, with the results in place.
- Select a code on any page, right-click, and choose **Decode course code**.
- Old three-digit codes, such as CSE 315, show the course under its current code.
- Press Alt+Shift+U to open the extension.

### Automatic course data updates

- Course data and the academic calendar now update by themselves: the extension checks GitHub when the browser starts and every 12 hours, downloads a file only when it changed, and checks it before use. Your own courses and edits stay on top. If a new prerequisite and one of your own would lead in a circle, the shared ones are used and Home tells you.
- Home shows a message when an update changes the prerequisites, credits, or exam slot of a course in **My courses** or a date in the academic calendar, when UIU revises the calendar or the next trimester’s calendar arrives, and for announcements. The toolbar icon shows a dot until you have seen it.
- **Settings → Course data** shows the last check and the last update, with **Check now**, **See what changed**, and **Undo**.
- The catalog is now kept as one file per department and one per program, with [readable pages](catalog/README.md) that show each program’s courses by trimester and category and what is offered.
- Added INT 4399, the internship or project course of the BBA program.
- Shortened the prerequisite notes of 44 courses to what a student needs. Remarks about mistakes in UIU’s documents are on the program pages now.

### Fixes

- **Add a course** no longer replaces a course that is already in the catalog. It offers to open that course, or Trash, instead.
- Switching the decoder off on a website that a wider entry such as `*.uiu.ac.bd` keeps on now says so and opens Settings.
- Switching the decoder off puts back the hints a page shows on its own course codes.

### Under the hood

- Chrome, Edge, Brave, and Opera need version 123 of Chromium or newer.
- Rebuilt the extension code as small ES modules for the popup, the page scripts, and the background, with shared logic and tests in one place. Settings, saved courses, class details, and catalog edits carry over when you update from v2.2.0.
- Removed the Markdown export of the exam routine and the exam slot times in Settings. An exam clash is now two exams on the same day in the same slot. Your real dates, times, and rooms come from UIU’s exam site.
- Two new permissions without an install warning: `alarms` for the update check and `contextMenus` for the right-click entry. `notifications` is optional and asked for only when you turn on the evening reminder.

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
