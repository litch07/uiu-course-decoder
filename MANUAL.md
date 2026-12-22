# User manual

Use UIU Course Code Decoder to read routines, keep your class times and rooms at hand, look up prerequisites, and plan your next trimester. Start with the [installation instructions](README.md#install).

- [Set up the extension](#set-up-the-extension)
- [Load your classes](#load-your-classes)
- [See your timetable](#see-your-timetable)
- [Read course codes and attendance](#read-course-codes-and-attendance)
- [Look up a course](#look-up-a-course)
- [Check exams and plan your next trimester](#check-exams-and-plan-your-next-trimester)
- [Manage your catalog](#manage-your-catalog)
- [Troubleshooting](#troubleshooting)

## Set up the extension

1. Open your browser’s extensions menu and select **UIU Course Code Decoder**. On desktop, you can pin it to the toolbar.
2. On the welcome screen, choose your program so roadmaps use its prerequisite rules. You can change it later in **Settings → My program**. Then choose **Browse catalog** to look up a course or **Go to Home** to set up decoding.
3. Open UCAM or eLMS. From the popup, turn on the switch beside the website if it is disabled. Grant access to the site if the browser asks.
4. Under **Website display**, choose a mode. Use the switches below it to control whether cards show **Exam day & slot**, **Prerequisites**, or **My section & rooms**.

| Welcome | Home |
| :---: | :---: |
| <img src="assets/img/extension/light/welcome.png" width="260" alt="Welcome screen with a program picker, Browse catalog, and Go to Home" /> | <img src="assets/img/extension/light/home.png" width="260" alt="Home with the search box, the next class, the site switch, and website display modes" /> |

Press `Alt + Shift + U` to open the popup from the keyboard. If another program uses that shortcut, change it on your browser’s extension shortcuts page.

Open **Settings** from the gear icon to choose **System**, **Light**, or **Dark** under **Appearance**. Under **My program**, pick the program you study. Under **Enabled websites**, you can review which sites can use the decoder or add a site you want to decode.

<img src="assets/img/extension/light/settings.png" width="260" alt="Settings with Appearance, My program, and Enabled websites" />

### Choose your program

The built-in catalog covers all 18 UIU programs. Some courses list different prerequisites depending on the program or curriculum version. Under **Settings → My program**, choose yours, and the course roadmap and course cards use that rule. If you leave **Auto** selected, the extension guesses the program from the course you open, which can be wrong for courses that several programs share. Graduate programs also follow their own academic calendar.

## Load your classes

Open **My courses → Import my classes**. There are three ways to load this trimester’s courses, sections, and class times. All of them are read on your device.

- **UCAM.** Sign in to UCAM yourself and open its home page. Then select **Load into UIU Course Decoder** above the Class Routine table, or open the extension and select **Load from UCAM**. Only the Class Routine table and the name of the current trimester are used.
- **PDF.** Choose the registration PDF you downloaded from UCAM. It has your rooms as well as your class times. The fees in it are not read.
- **Paste.** Copy the Class Routine table, or all the text in the registration PDF, and paste it.

Check the review before you select **Save my classes**. It shows what is new and what changed, warns about classes that overlap, and lets you remove courses that are no longer in your routine. **Undo** in the notification brings your earlier courses back.

| Choose where to load from | Review before saving |
| :---: | :---: |
| <img src="assets/img/extension/light/import-classes.png" width="260" alt="Import my classes with UCAM, PDF, and Paste" /> | <img src="assets/img/extension/light/import-classes-review.png" width="260" alt="Review listing each course with its section and class times" /> |

UCAM’s Class Routine has no rooms. Load the registration PDF as well, or type them in: select **Edit** on a course to change its section, faculty, class times, rooms, or note.

| My courses | Class details |
| :---: | :---: |
| <img src="assets/img/extension/light/my-courses.png" width="260" alt="My courses with today’s classes and a card for each course" /> | <img src="assets/img/extension/light/class-edit.png" width="260" alt="Class details with the section, faculty, and a day, time, and room for each class" /> |

To remove a course, open **Edit → Remove from My courses**. Its section and class details are removed with it. The course stays in your catalog, and **Undo** restores it.

## See your timetable

Home shows your next class. **My courses** starts with today’s classes. Select **Timetable** there to see any week. Pick a day at the top, or use the arrows to change the week.

The timetable follows UIU’s academic calendar. Holidays, exam weeks, and suspended classes are marked, and a make-up day shows the classes of the day it replaces, such as Saturday’s classes held online on a Thursday. The dates that are coming up are listed below. UIU can change them, so check its website before an important date.

Select the button in the corner to open the full week in a browser tab.

| Timetable | Full week in a tab |
| :---: | :---: |
| <img src="assets/img/extension/light/timetable.png" width="260" alt="Timetable with a week strip, today’s classes, and academic calendar dates" /> | <img src="assets/img/extension/light/timetable-week.png" width="480" alt="Week grid with each class at its time and room" /> |

## Read course codes and attendance

| Mode | How to use it |
| --- | --- |
| **Highlight** | Look for a tinted background on recognized codes. Hover, focus, or tap a code for details. |
| **Tooltip** | Look for a dotted underline. Hover, focus, or tap to open the same course card. |
| **Inline** | Read the course name directly in the routine. In UCAM’s exam routine, names appear beneath the codes in their existing cells. |

| Highlight | Tooltip | Inline |
| :---: | :---: | :---: |
| <img src="assets/img/extension/ucam/highlight.png" width="245" alt="UCAM exam routine with recognized course codes highlighted" /> | <img src="assets/img/extension/ucam/tooltip.png" width="245" alt="Software Engineering course card open in the UCAM exam routine" /> | <img src="assets/img/extension/ucam/inline.png" width="245" alt="UCAM exam routine with course titles beneath their codes" /> |

On a touchscreen, tap a marked code to open its card and tap outside to dismiss it. A second tap on a linked code follows the site’s link. On a keyboard, use `Tab` to move focus and `Esc` to dismiss an open course card.

An old three-digit code, such as `CSE 315`, shows the course under its current code when UIU’s exam schedules pair the two.

To look up a code on a website you have not enabled, select it, right-click, and choose **Decode course code**.

### Your section and rooms

On UCAM and eLMS, the courses in **My courses** also show your section, class times, room, and next class. Select a room in the card to copy it. Inline mode writes the room beside each class in UCAM’s Class Routine. If a page shows another section of your course, the card names yours too. Turn off **My section & rooms** on Home to hide these details, for example before you share your screen.

| Course card | Inline |
| :---: | :---: |
| <img src="assets/img/extension/ucam/my-classes-card.png" width="330" alt="Course card with section, class times, room, and next class" /> | <img src="assets/img/extension/ucam/my-classes-inline.png" width="330" alt="Class Routine with course names and rooms" /> |

### UCAM attendance

On the attendance chart, hover over a course bar to see the course details and the chart’s **Present**, **Absent**, and **Remaining** counts. Click or tap a bar to keep its card open. Click outside or press `Esc` to close it.

<img src="assets/img/extension/ucam/attendance/attendance-bar-details.png" width="400" alt="Software Engineering attendance card with present, absent, and remaining counts" />

## Look up a course

1. Type a code or name in the search box on Home. Press `Enter` to open the first result. Open **Course catalog** to browse or filter all courses.
2. The details page shows a course’s credits, available exam information, and prerequisites.
3. Open **Course roadmap** to see the prerequisite path and courses that depend on the selected course. It shows which program it follows; change that in **Settings → My program**. Read any prerequisite notes and check which curriculum applies to you before using the roadmap for registration.

| Search from Home | Course details | Course roadmap |
| :---: | :---: | :---: |
| <img src="assets/img/extension/light/home-search.png" width="230" alt="Home search finding CSE 3715 from its old code CSE 315" /> | <img src="assets/img/extension/light/course-details.png" width="230" alt="Course details showing credits, exam information, and prerequisites" /> | <img src="assets/img/extension/light/prerequisite-roadmap.png" width="230" alt="Prerequisite roadmap arranged in stages" /> |

Use **Edit details** to correct a local record, then select **Save changes**. For a shared catalog correction, follow the [contribution guide](CONTRIBUTING.md#suggest-changes-from-the-extension).

## Check exams and plan your next trimester

**My courses** has two more tabs:

- **Exams** lists the usual exam day and slot of this trimester’s courses. For your real dates and rooms, select **Open my exam routine**, which opens UIU’s exam site.
- **Plan next** is for the courses you want to take next. Search for a course to add it, or use **Plan next** on its details page. You see the total credits and any exam clashes before you register. Use UCAM for the registration itself.

When a course adds another exam to a day already in your list, the confirmation lists the other exams. Check the times before selecting **Add anyway**. A **Time overlap** label identifies exams whose times overlap. **In-class assessments** are listed separately from scheduled slots.

| Exams | Exam clash | Clash confirmation |
| :---: | :---: | :---: |
| <img src="assets/img/extension/light/exams-tab.png" width="230" alt="Exams tab with the usual exam days and a link to UIU’s exam site" /> | <img src="assets/img/extension/light/exam-clash.png" width="230" alt="Plan next showing an exam clash on one day" /> | <img src="assets/img/extension/light/exam-clash-confirm.png" width="230" alt="Confirmation listing exams that overlap before a course is added" /> |

### Set exam slot times

Open **Settings → Exam slot times**. Match each slot to your UCAM routine and select **Save times**. The extension uses these times on the Exams and Plan next tabs and in overlap warnings. Select **Load defaults**, then **Save times**, to restore the starting values.

| Slot | Start | End |
| --- | --- | --- |
| T1 | 9:00 AM | 11:00 AM |
| T2 | 11:30 AM | 1:30 PM |
| T3 | 2:00 PM | 4:00 PM |

<img src="assets/img/extension/light/exam-slot-settings.png" width="280" alt="Exam slot settings with start and end times and a Save times button" />

## Manage your catalog

### Add a course

1. Open **Course catalog → Add courses → Add a course**.
2. Enter the course code and title. Add credits, the exam schedule, and prerequisites if you have them. Under **Schedule & Prerequisites**, choose **In-Class / Lab Viva** for an in-class evaluation or leave the exam fields blank if the schedule is pending.
3. Select **Add Course to Catalog**. You can open a GitHub draft from the success screen to suggest the course for the shared catalog.

### Import a JSON catalog

1. Open **Course catalog → Add courses → Import JSON**. Choose a JSON file or paste the data. The tab includes a sample format. The import limit is 2 MiB.
2. Select **Review import**. Check the **Additions** and **Updates** sections. Read any warnings or reasons entries were skipped. An **Issues to fix** section explains problems that block the import.
3. Select the **Apply** button, which displays the number of changes, when the review matches what you intend. An import adds new courses and updates matching codes. A full course record can clear fields left blank, so check the before and after values.

| Select a JSON file | Review changes |
| :---: | :---: |
| <img src="assets/img/extension/light/import-upload.png" width="260" alt="Import JSON tab with the file chooser and paste options" /> | <img src="assets/img/extension/light/import-review.png" width="260" alt="Import review comparing saved course details with incoming values" /> |

### Export courses

In **Course catalog**, choose **Export**. Available options include **Full catalog**, **Current results** when you have a search or filter, and **My additions and edits**. The JSON file contains course records and can be imported again.

### Use Trash

To take a course out of the catalog on this device, open its details, choose **Move to Trash**, and confirm. Use **Undo** from the notification or go to **Course catalog → menu → Trash** and select **Restore**.

**Delete permanently** clears that record’s saved catalog edits and removes it from Trash. If it came from the shared catalog, **Review reset** can bring back the shared version. To recover a custom course deleted from Trash, add it again or import it from an earlier export.

| Move to Trash confirmation | Restore from Trash |
| :---: | :---: |
| <img src="assets/img/extension/light/trash-confirm.png" width="260" alt="Confirmation before moving a course to Trash" /> | <img src="assets/img/extension/light/trash.png" width="260" alt="Trash showing controls to restore or permanently delete courses" /> |

### Course data updates

Course data and the academic calendar update by themselves. The extension checks GitHub when your browser starts and every 12 hours, and downloads a file only when it has changed. Your own courses and edits stay on top of an update.

Home shows a message when an update changes one of your courses or an upcoming date, and the toolbar icon shows a dot until you have seen it. Under **Settings → Course data** you can see the last check, choose **Check now**, read **See what changed**, or **Undo** the last catalog update.

| Message on Home | Course data in Settings |
| :---: | :---: |
| <img src="assets/img/extension/light/home-update.png" width="260" alt="Home message that the prerequisites of a course changed" /> | <img src="assets/img/extension/light/course-data.png" width="260" alt="Course data settings with Check now and Reset catalog changes" /> |

Use **Review reset** under **Reset catalog changes** to see which shared courses would be restored and which local edits would be removed. It keeps your custom courses.

## Troubleshooting

In the popup, use `Tab` and `Shift + Tab` to move between controls. Press `Esc` to close an open review, export, or confirmation dialog.

| What you see | What to check |
| --- | --- |
| No codes are marked | Open the popup on that page, check the site switch and browser permissions, then reload the page. |
| Load from UCAM finds no routine | Sign in to UCAM, open its home page, and wait until the Class Routine table shows. If the table is empty there, use the registration PDF. |
| The timetable shows no rooms | UCAM’s Class Routine has none. Load the registration PDF or type them under **Edit**. |
| Holidays are not marked | The calendar of your trimester may not be published yet. It appears by itself after an update. |
| The UCAM exam routine still shows only codes | Choose **Inline** and reload the routine. If it uses an embedded Google Sheets schedule, check that decoding is enabled for that site too. |
| Prerequisites don’t match your curriculum | Open **Settings → My program** and choose your program. If it is already correct, check the course’s prerequisite note, then [report the course](CONTRIBUTING.md#report-a-course-error) with the curriculum version. |
| One course is missing or incorrect | Search for the code in **Course catalog**. Choose **Settings → Course data → Check now**, edit your local record, or [report the course](CONTRIBUTING.md#report-a-course-error). |
| Times differ from the UCAM routine | Open **Exam slot times** and confirm the start and end time for each slot. |
| A marked code on your phone has no hover card | Tap the code once or choose **Inline** to read names in the table. Mobile installation depends on whether your browser offers the add-on for your device. |

If a problem persists, open a [GitHub issue](https://github.com/litch07/uiu-course-decoder/issues) with your browser, extension version from **Settings → About**, the affected page, and the decoding mode. Remove names, student IDs, and grades from screenshots before sharing them.
