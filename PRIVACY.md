# Privacy policy

UIU Course Code Decoder works in your browser. It has no analytics or advertising trackers, no account, and no server of its own. Your courses, class times, and settings stay in local extension storage and are never sent anywhere.

## What the extension reads

On an enabled website, the decoder matches page text against course codes in your catalog. It skips form fields and editable text. On UCAM’s attendance chart, it reads chart labels and counts to display them alongside course details.

For the course alerts on UCAM’s Pre Advising and Course Open Request pages, it reads the course codes in the tables of offered, taken, and requestable courses, and shows exam clashes and missing prerequisites. Nothing from this is saved. If your results are not saved yet, it also reads the address of UCAM’s own menu link to Result History, to link to it. **Hide** beside the alerts turns them off.

When you open UCAM’s exam routine page while UCAM is on, the extension loads UIU’s public exam routines, as described [below](#exam-routine-requests), and compares them with the tentative exam slots you see. If a slot differs, a line at the top of the page says so. It can name your courses with their exam slots. Nothing is saved until you press **Update exam slots**.

The extension never reads or fills in your UCAM ID or password, and never signs in for you. It opens a UIU page by itself only after you press a save button in the extension, as described [below](#when-the-extension-opens-a-uiu-page).

### When you load your classes

Nothing is read until you choose one of these:

| You choose | What is read |
| --- | --- |
| **Save my classes** in the extension, or the same button or **Update** on the UCAM home page | The Class Routine table and the name of the current trimester. Your name, ID, contact details, bills, and results on that page are not used or kept. |
| **Save my plan** in the extension, or the same button or **Update** on UCAM’s Pre Advising page | The codes, titles, and credits in the Taken Courses table, and the name of the registration trimester. Your name, ID, grades, CGPA, and everything else on that page are not used or kept. No button on the page is pressed. |
| **Save my results** in the extension, or the same button or **Update** on UCAM’s Result History page | The results table and, if there is one, the waived courses table: trimester, code, title, credits, grade, grade point, and status. Also the credits and GPA of each trimester, your CGPA, your completed, attempted, waived, and required credits, your program, and your batch. Your name and student ID are read too, only so that you can include them in an export of your results. The extension says so, and you can leave them out: untick the box on the review page, or press **Leave them out** on UCAM. Later updates then do not save them either. Your photo, probation, account status, and everything else on that page are not used or kept. |
| **Save my exams** or **Update** on the page **My exams**, or **Save my exams**, **Update**, or **Add to calendar** on UIU’s exam site | The exam routine table and the line above it, which names the exam and trimester. Your student ID in that line is used only to pick your room. Your name and ID are not saved and are not in the calendar file. The sign-in form is never read or filled. |
| A registration **PDF** | The file is opened on your device. Course codes, titles, sections, credits, class times, rooms, and the trimester are used. Your name, ID, and the fees are not kept, and the file is not saved. |
| **Paste** | The same details, from the text you paste. The text is not saved. |

To place its buttons, the extension looks for these tables by their name and column titles. It does not read the rows below the titles before you press a button.

If a save needs a closer look, **Review** keeps what was read from the page on your device until you save or discard it in the review.

For **Undo**, the browser keeps what your last save replaced until you close the browser. No website can read it.

### When the extension opens a UIU page

This happens only after you press **Save my classes**, **Save my plan**, **Save my results**, or **Save my exams** in the extension, or **Update** on the page **My exams**. It never happens on a schedule or by itself.

1. The extension looks at your open tabs of UCAM, or of the exam site. If one shows the right page, it reads the table listed above there. On any other UCAM page, it only takes the address of UCAM’s own menu link to the right page, or to the Registration page that leads there, and checks whether the page is a sign-in form.
2. If the right page is not open, the extension opens it in a new tab behind the one you are looking at. When no open tab leads there, it opens UCAM’s home page and follows the menu links from there. Result History and Pre Advising are reached through the Registration page. Your own tabs stay on their pages.
3. It reads the table there and closes that tab again. This also finishes if you close the popup in the meantime.
4. If UIU asks for a sign-in, nothing is read or saved. The tab stays open, and the extension tells you to sign in there yourself and which button to press afterwards. If the page is too slow, its tab stays open too.

For UIU, this is a normal visit to its page with the sign-in your browser already has. The extension adds nothing to the request. What it reads stays on your device.

### When you decode selected text

**Decode course code** in the right-click menu reads only the text you selected and forgets it once the popup has opened.

## What is saved in your browser

| Data | How it is used |
| --- | --- |
| Display mode, appearance, the layout of the pages to print, enabled websites, websites whose access message you closed, whether course alerts show on UCAM, your program with its batch and major, and the majors you dismissed as a suggestion | Restores your display and site preferences, picks the prerequisite rules and academic calendar for your program, and counts the courses of your major. The major is suggested on your device from your completed, running, and planned courses. One you dismissed or removed is not suggested again. |
| My courses: trimester, sections, class times, rooms, and any faculty name or note you type | Shows your class routine, next class, and overlaps, and your section and room on UCAM and eLMS. |
| My plan: the trimester, your planned courses, and which of them you took in UCAM | Shows credits, exam clashes, and courses your department does not offer. |
| Advising sheet: a trimester, your name, and your student ID, only if you type them there | Printed at the top of your advising sheet, and of the other pages to print unless you untick them there. Kept on this device until you empty the boxes. They are not in a backup file. |
| My results: the trimester, code, title, credits, grade, grade point, and status of your courses, the credits and GPA of each trimester, your CGPA and credit totals, your program and batch, and courses you marked as completed with any grade you gave them | Shows your completed and remaining courses, and which prerequisites you have met. Deleted when you select **More**, then **Delete my results** on **Results**. |
| Your name and student ID from UCAM’s Result History page, or what you typed in their place in **Export options** of your results | Kept apart from your results. Included in a PDF, HTML, or Markdown export of your results only if you tick **Include student name** or **Include student ID**, which are off at first, and never in the CSV or a backup file. Deleted with **Delete my results**, and when you restore a backup with results, so they never stand beside the results of someone else. |
| Exams you saved from UIU’s exam site: course, section, date, time, and room | Shows your exams with the days left, on exam days in place of classes, and beside your courses on websites. Kept after the last exam, marked as finished, until you save another routine or remove them in **My exams**. Finished midterm exams stay beside the final exams of the same trimester. Removing a course from **My courses** removes its saved exam too. |
| Evening reminder: on or off, its time, and the day it was last shown | Shows one notification a day about tomorrow. |
| Catalog, local additions and edits, tentative exam slots you updated from UCAM, and courses in Trash | Makes course lookup available offline and remembers changes you made. |
| Downloaded course data, program and offering lists, academic calendars, update status, and the catalog before the last update | Keeps course data current and lets you undo an update. |

Turn off **My section and rooms** and **My courses** under **Website settings** before sharing your screen if you want those details hidden on websites.

Tags and details are written into the page you are looking at, so that website’s own code could read them. On Google Sheets and other websites you enabled, these are the tags on your courses and your saved exam dates, times, and rooms. Turn off **Exam details** in **Website settings** to leave the exams out on course cards. Class times and class rooms are only written on UCAM and eLMS. The line saying whether you have done, failed, or can take a course is also only written there, and never includes a grade. Turn off **Prerequisites** in **Website settings** to hide it on course cards, and select **Hide** beside the course alerts to hide it on Pre Advising.

## GitHub requests

| Action | Information involved |
| --- | --- |
| Automatic update check, when the browser starts and every 12 hours, or **Check now** | Downloads a public list of files from `raw.githubusercontent.com`, and then the course catalog, the program and offering lists, or an academic calendar if they changed. The request carries none of your data. As with any download, GitHub sees your IP address. The calendar file it asks for is the undergraduate or the graduate one, depending on your program. |
| Open a **GitHub issue draft** | Opens GitHub with the course code, title, and relevant catalog details or proposed changes in the URL. GitHub receives those draft details when the page opens. You decide whether to submit the issue. |

## Exam routine requests

The extension contacts UCAM and Google Sheets for UIU’s public exam routines in two cases: when you press **Check UCAM for changes** on **My exams**, and when you open UCAM’s exam routine page while UCAM is on. It downloads them without your sign-in, so UIU and Google see your IP address but none of your data. The comparison is made on your device.

## Links and files

**Open the exam site** and **Open UCAM** open these websites in a new tab. The extension passes nothing to them.

The picture from **Routine as image** is made on your device and saved to your downloads. It shows your courses, sections, times, and rooms.

A **calendar file** is made on your device and saved to your downloads. It holds only the parts you chose. If you import it into an online calendar, that service receives what is in the file.

The **pages to print** of My week, your class routine, My exams, and the Academic calendar are made on your device. They leave your browser only if you print them, save them as a PDF, or download them as a picture or a web page. A downloaded file goes to your downloads and loads nothing from the internet. The pages show your courses, sections, times, rooms, and exams, or UIU’s dates, and your name and student ID if you typed them on the advising sheet and leave them ticked.

An **advising sheet** is made on your device. It leaves your browser only if you print it, save it as a PDF, or download it as a picture or a web page. A downloaded file goes to your downloads and loads nothing from the internet. The sheet shows your planned courses, their exam slots, and credits, and your name and student ID if you typed them.

A **backup file** is made on your device and saved to your downloads. It holds your courses, plan, exams, catalog edits, and settings, and your results only if you tick the box. The file is not encrypted, so keep it private. A backup you restore is read on your device, and you see what it changes and removes first.

Before sharing an issue, export, or screenshot, remove any student information you do not want to disclose.

## Browser permissions

| Permission | Why the extension uses it |
| --- | --- |
| `storage` | Saves the course catalog, your courses, and preferences in the browser profile. |
| `alarms` | Checks for new course data every 12 hours, and starts the evening reminder if you turned it on. |
| `notifications` (optional) | Shows the evening reminder. Asked for only when you turn it on. |
| `contextMenus` | Adds **Decode course code** to the right-click menu for selected text. |
| `tabs` and `activeTab` | Identifies the current site, finds or opens the UCAM or exam site page when you press a save button in the extension, and provides access when you choose to decode the active tab. |
| `scripting` | Runs the decoder on sites you enable, and reads the UIU page you asked to save. |
| UIU domains and `docs.google.com` | Supports UCAM, eLMS, UIU’s exam site, routines displayed in Google Sheets or embedded in UCAM, and the check for new exam slots. |
| `raw.githubusercontent.com` | Downloads shared course data. |
| Optional website access | Lets you grant access to additional sites through **Settings → Website settings**. Review or revoke that access in your browser’s extension settings. |

## Remove saved data

- Removing a course from **My courses** also removes its section, class times, rooms, and note. **Remove all courses** in My courses and **Clear plan** in Plan clear those lists.
- **Delete my results** under **More** on **Results** deletes your results, the name and student ID saved with them, and the courses you marked as completed.
- **Revert to catalog** in **Course data** removes the tentative exam slots you updated from UCAM.
- **Reset my changes** reverts local edits to shared courses and restores removed shared courses. Courses you added stay in your catalog.
- Uninstall the extension to remove its local data from that browser profile. Manage downloaded exports and submitted GitHub issues separately.

## Project website

The website saves your light or dark theme preference in your browser. **Compose in Gmail** and **Open a GitHub issue** open their respective services with report prompts for you to complete and submit there. **Copy email address** writes the maintainer’s address to your clipboard. [Project website](https://litch07.github.io/uiu-course-decoder/)

For privacy questions, contact the maintainer at [ssadidahmed01@gmail.com](mailto:ssadidahmed01@gmail.com).
