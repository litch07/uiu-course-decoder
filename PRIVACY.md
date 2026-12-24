# Privacy policy

UIU Course Code Decoder works in your browser. It has no analytics or advertising trackers, no account, and no server of its own. Your courses, class times, and settings stay in local extension storage and are never sent anywhere.

## What the extension reads

On an enabled website, the decoder matches page text against course codes in your catalog. It skips form fields and editable text. On UCAM’s attendance chart, it reads chart labels and counts to display them alongside course details.

For the course alerts on UCAM’s Pre Advising and Course Open Request pages, it reads the course codes in the tables of offered, taken, and requestable courses, and shows exam clashes and missing prerequisites. Nothing from this is saved. **Hide alerts** on those pages turns it off.

The extension never reads or fills in your UCAM ID or password, and never signs in for you. It opens no UIU page in the background.

### When you load your classes

Nothing is read until you choose one of these:

| You choose | What is read |
| --- | --- |
| **Load from UCAM**, or **Load into UIU Course Decoder** on the UCAM home page | The Class Routine table and the name of the current trimester. Your name, ID, contact details, bills, and results on that page are not used or kept. |
| **Load from UCAM** in Plan next, or **Load into UIU Course Decoder** on UCAM’s Pre Advising page | The codes, titles, and credits in the Taken Courses table, and the name of the registration trimester. Your name, ID, grades, CGPA, and everything else on that page are not used or kept. No button on the page is pressed. |
| **Load from UCAM** in My record, or **Load results into UIU Course Decoder** on UCAM’s Result History page | The results table and, if there is one, the waived courses table: trimester, code, title, credits, grade, and status. Also your program, batch, and degree credits. Your name, ID, photo, grade points, and CGPA are not kept. |
| **Save my exams** or **Add to calendar (.ics)** on UIU’s exam site | The exam routine table and the line above it, which names the exam and trimester. Your student ID in that line is used only to pick your room. Your name and ID are not saved and are not in the calendar file. The sign-in form is never read or filled. |
| A registration **PDF** | The file is opened on your device. Course codes, titles, sections, credits, class times, rooms, and the trimester are used. Your name, ID, and the fees are not kept, and the file is not saved. |
| **Paste** | The same details, from the text you paste. The text is not saved. |

To place its buttons, the extension looks for these tables by their name and column titles. It does not read the rows below the titles before you press a button.

A schedule, plan, or results table loaded on a UCAM page is kept on your device until you save or discard it in the review.

### When you decode selected text

**Decode course code** in the right-click menu reads only the text you selected and forgets it once the popup has opened.

## What is saved in your browser

| Data | How it is used |
| --- | --- |
| Display mode, appearance, enabled websites, whether course alerts show on UCAM, and your program | Restores your display and site preferences, and picks the prerequisite rules and academic calendar for your program. |
| My courses: trimester, sections, class times, rooms, and any faculty name or note you type | Shows your timetable, next class, and overlaps, and your section and room on UCAM and eLMS. |
| Plan next: the trimester, your planned courses, and which of them you took in UCAM | Shows credits, exam clashes, and courses your department does not offer. |
| My record: the trimester, code, title, credits, grade, and status of your courses, your program, batch, and degree credits, and courses you ticked as done | Shows what you have done, what is missing, and which courses you can take. Deleted when you select **Settings → Forget my record**. |
| Exams you saved from UIU’s exam site: course, section, date, time, and room | Shows your exams with the days left, on exam days in place of classes, and beside your courses on websites. Kept after the last exam, marked as over, until you save the next routine or remove them on the **Exams** tab. Removing a course from **This trimester** removes its saved exam too. |
| Evening reminder: on or off, its time, and the day it was last shown | Shows one notification a day about tomorrow. |
| Catalog, local additions and edits, and courses in Trash | Makes course lookup available offline and remembers changes you made. |
| Downloaded course data, program and offering lists, academic calendars, update status, and the catalog before the last update | Keeps course data current and lets you undo an update. |

Turn off **My section & rooms** and **Mark my courses** before sharing your screen if you want those details hidden on websites.

Marks and details are written into the page you are looking at, so that website’s own code could read them. On Google Sheets and other websites you enabled, these are the marks on your courses and your saved exam dates, times, and rooms. Turn off **Exam day & slot** on Home to leave the exams out on course cards. Class times and class rooms are only written on UCAM and eLMS. The line saying whether you have done, failed, or can take a course is also only written there, and never includes a grade. Turn off **Prerequisites** on Home to hide it on course cards, and select **Hide marks** to hide it on Pre Advising.

## GitHub requests

| Action | Information involved |
| --- | --- |
| Automatic update check, when the browser starts and every 12 hours, or **Check now** | Downloads a public list of files from `raw.githubusercontent.com`, and then the course catalog, the program and offering lists, or an academic calendar if they changed. The request carries none of your data. As with any download, GitHub sees your IP address. The calendar file it asks for is the undergraduate or the graduate one, depending on your program. |
| Open a **GitHub issue draft** | Opens GitHub with the course code, title, and relevant catalog details or proposed changes in the URL. GitHub receives those draft details when the page opens. You decide whether to submit the issue. |

**Open my exam routine** opens UIU’s exam site in a new tab. The extension passes nothing to it.

A **timetable image** is made on your device and saved to your downloads. It shows your courses, sections, times, and rooms.

A **calendar file** is made on your device and saved to your downloads. It holds only the parts you chose. If you import it into an online calendar, that service receives what is in the file.

An **advising sheet** is made on your device. It leaves your browser only if you print it or save it as a PDF. It shows your planned courses, their exam slots, and credits. The lines for your name and ID are empty.

A **backup file** is made on your device and saved to your downloads. It holds your courses, plan, exams, catalog edits, and settings, and your results only if you tick the box. The file is not encrypted, so keep it private. A backup you restore is read on your device.

Before sharing an issue, export, or screenshot, remove any student information you do not want to disclose.

## Browser permissions

| Permission | Why the extension uses it |
| --- | --- |
| `storage` | Saves the course catalog, your courses, and preferences in the browser profile. |
| `alarms` | Checks for new course data every 12 hours, and starts the evening reminder if you turned it on. |
| `notifications` (optional) | Shows the evening reminder. Asked for only when you turn it on. |
| `contextMenus` | Adds **Decode course code** to the right-click menu for selected text. |
| `tabs` and `activeTab` | Identifies the current site, finds an open UCAM page when you choose **Load from UCAM**, and provides access when you choose to decode the active tab. |
| `scripting` | Runs the decoder on sites you enable. |
| UIU domains and `docs.google.com` | Supports UCAM, eLMS, and routines displayed in Google Sheets or embedded in UCAM. |
| `raw.githubusercontent.com` | Downloads shared course data. |
| Optional website access | Lets you grant access to additional sites through **Settings → Enabled websites**. Review or revoke that access in your browser’s extension settings. |

## Remove saved data

- Removing a course from **My courses** also removes its section, class times, rooms, and note. **Remove all** on the This trimester or Plan next tab clears that list.
- **Forget my record** in Settings deletes your results and the courses you ticked as done.
- **Reset catalog changes** reverts local edits to shared courses and restores removed shared courses. Courses you added stay in your catalog.
- Uninstall the extension to remove its local data from that browser profile. Manage downloaded exports and submitted GitHub issues separately.

## Project website

The website saves your light or dark theme preference in your browser. **Compose in Gmail** and **Open a GitHub issue** open their respective services with report prompts for you to complete and submit there. **Copy email address** writes the maintainer’s address to your clipboard. [Project website](https://litch07.github.io/uiu-course-decoder/)

For privacy questions, contact the maintainer at [ssadidahmed01@gmail.com](mailto:ssadidahmed01@gmail.com).
