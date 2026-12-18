# User manual

Use UIU Course Code Decoder to read routines, look up prerequisites, and plan your courses and exams. Start with the [installation instructions](README.md#install).

- [Set up the extension](#set-up-the-extension)
- [Read course codes and attendance](#read-course-codes-and-attendance)
- [Look up a course](#look-up-a-course)
- [Plan your courses and exams](#plan-your-courses-and-exams)
- [Manage your catalog](#manage-your-catalog)
- [Troubleshooting](#troubleshooting)

## Set up the extension

1. Open your browser’s extensions menu and select **UIU Course Code Decoder**. On desktop, you can pin it to the toolbar.
2. On the welcome screen, choose your program so roadmaps use its prerequisite rules. You can change it later in **Settings → My program**. Then choose **Browse catalog** to look up a course or **Go to Home** to set up decoding.
3. Open UCAM or eLMS. From the popup, turn on the switch beside the website if it is disabled. Grant access to the site if the browser asks.
4. Under **Website display**, choose a mode. Use the switches below it to control whether cards show exam day and slot, prerequisites, or section and classroom details where available.

| Welcome | Home |
| :---: | :---: |
| <img src="assets/img/extension/light/welcome.png" width="260" alt="Welcome screen with a program picker, Browse catalog, and Go to Home" /> | <img src="assets/img/extension/light/home.png" width="260" alt="Home with the site switch and website display modes" /> |

Open **Settings** from the gear icon to choose **System**, **Light**, or **Dark** under **Appearance**. Under **My program**, pick the program you study. Under **Enabled websites**, you can review which sites can use the decoder or add a site you want to decode.

<img src="assets/img/extension/light/settings.png" width="260" alt="Settings with Appearance, My program, and Enabled websites" />

### Choose your program

The built-in catalog covers all 18 UIU programs. Some courses list different prerequisites depending on the program or curriculum version. Under **Settings → My program**, choose yours, and the course roadmap and course cards use that rule. If you leave **Auto** selected, the extension guesses the program from the course you open, which can be wrong for courses that several programs share.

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

### UCAM attendance

On the attendance chart, hover over a course bar to see the course details and the chart’s **Present**, **Absent**, and **Remaining** counts. Click or tap a bar to keep its card open. Click outside or press `Esc` to close it.

<img src="assets/img/extension/ucam/attendance/attendance-bar-details.png" width="400" alt="Software Engineering attendance card with present, absent, and remaining counts" />

## Look up a course

1. Open **Course catalog** and search by code or title.
2. Select a result to see its credits, available exam information, and prerequisites. **In-class assessments** are listed separately from scheduled slots in your plan.
3. Open **Course roadmap** to see the prerequisite path and courses that depend on the selected course. The line under the course name shows which program the roadmap follows; change it in **Settings → My program**. Read any prerequisite notes and check which curriculum applies to you before using the roadmap for registration.

| Course details | Course roadmap |
| :---: | :---: |
| <img src="assets/img/extension/light/course-details.png" width="260" alt="Course details showing credits, exam information, and prerequisites" /> | <img src="assets/img/extension/light/prerequisite-roadmap.png" width="260" alt="Prerequisite roadmap arranged in stages" /> |

Use **Edit details** to correct a local record, then select **Save changes**. For a shared catalog correction, follow the [contribution guide](CONTRIBUTING.md#suggest-changes-from-the-extension).

## Plan your courses and exams

Open **My courses & exams** and search for the courses you’re considering. You can also add a course from its details page. The plan is saved in this browser. Use UCAM to manage official registration and verify dates and times.

- When a course adds another exam to a day already in your plan, the confirmation lists the other exams. Check the times before selecting **Add anyway**.
- A same-day notice helps you spot a busy day. A **Time overlap** label identifies exams whose times overlap. The check uses the saved start and end times, so different slots can overlap if their times do.
- Use **Add section or room** on a planned course to save its class details. Select **Export** in **My courses & exams** to download the exam routine as a Markdown file.

| Same-day notice | Exam time overlap |
| :---: | :---: |
| <img src="assets/img/extension/light/exam-same-day.png" width="260" alt="My courses and exams showing separate exams on the same day" /> | <img src="assets/img/extension/light/exam-clash-confirm.png" width="260" alt="Confirmation listing exams that overlap before a course is added" /> |

### Set exam slot times

Open **Settings → Exam slot times**. Match each slot to your UCAM routine and select **Save times**. The planner uses these times in the routine, overlap warnings, and exports. Select **Load defaults**, then **Save times**, to restore the starting values.

| Slot | Start | End |
| --- | --- | --- |
| T1 | 9:00 AM | 11:00 AM |
| T2 | 11:30 AM | 1:30 PM |
| T3 | 2:00 PM | 4:00 PM |

<img src="assets/img/extension/light/exam-slot-settings.png" width="280" alt="Exam slot settings with start and end times and a Save times button" />

### Remove a course from your plan

Use the remove button in **My courses & exams** or the plan button in the course details. Review the confirmation. Removing a course from your plan also removes its saved section and room. The course remains available in your catalog. Select **Undo** in the notification to restore the course and its class details.

<img src="assets/img/extension/light/plan-remove-confirm.png" width="280" alt="Remove course confirmation that lists the saved section and room being removed" />

## Manage your catalog

### Add a course

1. Open **Course catalog → Add courses → Add a course**.
2. Enter the course code and title. Add credits, the exam schedule, and prerequisites if you have them. Select **In-class** for an in-class evaluation or leave the exam fields blank if the schedule is pending.
3. Select **Add course**. You can open a GitHub draft from the success screen to suggest the course for the shared catalog.

### Import a JSON catalog

1. Open **Course catalog → Add courses → Import JSON**. Choose a JSON file or paste the data. The tab includes a sample format. The import limit is 2 MiB.
2. Select the review button. Check the **Additions** and **Updates** sections. Read any warnings or reasons entries were skipped. An **Issues to fix** section explains problems that block the import.
3. Select the **Apply** button, which displays the number of changes, when the review matches what you intend. An import adds new courses and updates matching codes. A full course record can clear fields left blank, so check the before and after values.

| Select a JSON file | Review changes |
| :---: | :---: |
| <img src="assets/img/extension/light/import-upload.png" width="260" alt="Import JSON tab with the file chooser and paste options" /> | <img src="assets/img/extension/light/import-review.png" width="260" alt="Import review comparing saved course details with incoming values" /> |

### Export courses

In **Course catalog**, choose **Export**. Available options include **Full catalog**, **Current results** when you have a search or filter, and **My additions and edits**. The JSON file contains course records and can be imported again. To export an exam routine, use **Export** in **My courses & exams**.

### Use Trash

To take a course out of the catalog on this device, open its details, choose **Move to Trash**, and confirm. Use **Undo** from the notification or go to **Course catalog → menu → Trash** and select **Restore**.

**Delete permanently** clears that record’s saved catalog edits and removes it from Trash. If it came from the shared catalog, **Review reset** can bring back the shared version. To recover a custom course deleted from Trash, add it again or import it from an earlier export.

| Move to Trash confirmation | Restore from Trash |
| :---: | :---: |
| <img src="assets/img/extension/light/trash-confirm.png" width="260" alt="Confirmation before moving a course to Trash" /> | <img src="assets/img/extension/light/trash.png" width="260" alt="Trash showing controls to restore or permanently delete courses" /> |

### Check for updates or reset catalog changes

Open **Settings → Catalog maintenance → Check for updates**. Review the changes in the latest shared catalog and choose **Apply update** if you want them. Your local additions and edits are kept when you apply a shared update.

Use **Review reset** under **Reset catalog changes** to see which shared courses would be restored and which local edits would be removed. Reset uses the bundled catalog plus any shared updates you’ve applied. It keeps your custom courses.

## Troubleshooting

In the popup, use `Tab` and `Shift + Tab` to move between controls. Press `Esc` to close an open review, export, or confirmation dialog.

| What you see | What to check |
| --- | --- |
| No codes are marked | Open the popup on that page, check the site switch and browser permissions, then reload the page. |
| The UCAM exam routine still shows only codes | Choose **Inline** and reload the routine. If it uses an embedded Google Sheets schedule, check that decoding is enabled for that site too. |
| Prerequisites don’t match your curriculum | Open **Settings → My program** and choose your program. If it is already correct, check the course’s prerequisite note, then [report the course](CONTRIBUTING.md#report-a-course-error) with the curriculum version. |
| One course is missing or incorrect | Search for the code in **Course catalog**. Check for catalog updates, edit your local record, or [report the course](CONTRIBUTING.md#report-a-course-error). |
| Times differ from the UCAM routine | Open **Exam slot times** and confirm the start and end time for each slot. |
| A marked code on your phone has no hover card | Tap the code once or choose **Inline** to read names in the table. Mobile installation depends on whether your browser offers the add-on for your device. |

If a problem persists, open a [GitHub issue](https://github.com/litch07/uiu-course-decoder/issues) with your browser, extension version from **Settings → About**, the affected page, and the decoding mode. Remove names, student IDs, and grades from screenshots before sharing them.
