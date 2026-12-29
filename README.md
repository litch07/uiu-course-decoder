<p align="center">
  <img src="icons/icon.svg" width="80" height="80" alt="UIU Course Code Decoder icon" />
</p>

<h1 align="center">UIU Course Code Decoder</h1>

UIU Course Code Decoder is an independent browser extension built for United International University students. It keeps your classes, exams, and next courses in one place, and shows the name behind every course code on UCAM and eLMS. The built-in catalog covers all 18 UIU programs, undergraduate and graduate.

## Install

- [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/uiu-course-code-decoder/dnahpleadipkgknggmeeljcnmhcodpgk?hl=en-US)
- [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/uiu-course-code-decoder/)
- [Manual installation for desktop Chrome, Brave, and Opera](#manual-installation)

### Manual installation

1. Open the [latest GitHub release](https://github.com/litch07/uiu-course-decoder/releases/latest). Under **Assets**, download the Chromium ZIP and extract it.
2. Open your browser’s extensions page in a current desktop browser (Chromium 123 or newer).
   - Chrome — `chrome://extensions/`
   - Brave — `brave://extensions/`
   - Opera — `opera://extensions/`
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select the extracted folder that contains `manifest.json`.
6. Confirm by clicking **Select Folder** on Windows.

If you already have a local checkout, start at step 2 and select the repository folder in step 5.

<details>
  <summary>Chrome installation screenshots</summary>
  <p>
    <img src="assets/img/installation/chrome-developer-mode-enable.png" width="800" alt="Chrome Extensions page with Developer mode and Load unpacked highlighted" />
  </p>
  <p>
    <img src="assets/img/installation/chrome-developer-mode-load-unpacked.png" width="800" alt="Windows folder picker with the extracted folder and Select Folder button highlighted" />
  </p>
</details>

To update an unpacked installation, replace the files in its existing folder, then select **Reload** on the browser’s extensions page.

### Get started

1. Open the extension from your browser’s extensions menu, or press `Alt` + `Shift` + `U`. You can pin it to the toolbar.
2. Choose your program on **Home** and press **Continue**. Then press **Save my classes** on **Today**.
3. If UCAM asks you to sign in, sign in there and press **Save my classes** above your class routine. Your week now shows in the extension.

The [guide](https://litch07.github.io/uiu-course-decoder/guide/index.html) has ten short pages with pictures. Each page of the extension also links to the one about it.

## What you can do

### Your classes and exams

- Save your courses, sections, and class times from UCAM with one press. Your registration PDF adds the rooms.
- See your next class with its room, any day of your week, and the holidays, make-up days, and exam weeks of UIU’s academic calendar.
- See the tentative exam days at once, and save your exam routine with dates, times, and rooms from UIU’s exam site.
- Add classes, exams, and deadlines to Google, Apple, Outlook, or Samsung calendar. Save your class routine as an image or a PDF, or turn on an evening reminder.

| Classes | Exams | Add to my calendar |
| :---: | :---: | :---: |
| <img src="assets/img/extension/light/classes.png" width="230" alt="The Classes tab with the next class, the week, and the classes of the day" /> | <img src="assets/img/extension/light/exams.png" width="230" alt="Saved final exams with their dates, times, and rooms" /> | <img src="assets/img/extension/light/calendar-export.png" width="230" alt="The parts of a calendar file to choose from" /> |

### Your next trimester

- Collect courses under **Plan** to see their credits and exam clashes before you register. You can also save the courses you chose in UCAM’s Pre Advising.
- Save your results from UCAM once. You then see your completed credits, your remaining courses, the electives of your major, and suggested courses.
- On UCAM’s Pre Advising page, see exam clashes and missing prerequisites under the course titles.
- Print an advising sheet with your planned courses, exam slots, and credits.

| Plan | Results | Course page |
| :---: | :---: | :---: |
| <img src="assets/img/extension/light/plan.png" width="230" alt="A plan with its credits and an exam clash" /> | <img src="assets/img/extension/light/results.png" width="230" alt="Completed credits and the remaining courses" /> | <img src="assets/img/extension/light/course.png" width="230" alt="A course with its prerequisites and the courses that require it" /> |

### Course codes on web pages

On UCAM, eLMS, and Google Sheets, choose a display mode. In every mode, point at a code or tap it to see the course name, your section and next class, the exam, and the prerequisites. On UCAM’s attendance chart the same card shows how many classes you attended, missed, and have left.

| Highlight | Tooltip | Inline |
| :---: | :---: | :---: |
| <img src="assets/img/extension/ucam/class-routine/highlight.png" width="230" alt="A UCAM class routine with highlighted course codes" /> | <img src="assets/img/extension/ucam/class-routine/tooltip.png" width="230" alt="A UCAM class routine with a dotted line under the course codes" /> | <img src="assets/img/extension/ucam/class-routine/inline.png" width="230" alt="A UCAM class routine with course names and rooms written in it" /> |

### Courses and data

- Search every course by code or name, also by its old three-digit code. Browse a program by trimester. The same lists are on GitHub in the [program pages](catalog/README.md).
- Correct a course for yourself, or suggest the change for everyone.
- Course data and academic calendars update by themselves. A backup file moves everything to another computer.

Use UCAM for registration, and check UIU’s own routine for exam dates.

## Guides and support

- [Guide](https://litch07.github.io/uiu-course-decoder/guide/index.html) with ten short pages about using the extension.
- [Project website](https://litch07.github.io/uiu-course-decoder/) with the installation options.
- [Contribution guide](CONTRIBUTING.md) for suggesting catalog changes or opening a pull request.
- [Release notes](CHANGELOG.md) for changes in each version.
- [GitHub issues](https://github.com/litch07/uiu-course-decoder/issues) for bugs and requests. Include your browser and the extension version from **Settings → About**.
- [Security policy](SECURITY.md) for reporting a vulnerability.

For website changes, see the [website source and publishing guide](website/README.md).

## Privacy

Everything happens in your browser. Your classes, results, settings, and local catalog edits are saved in your browser profile and are never sent anywhere. Update checks download public course data from GitHub. The extension never reads your UCAM password. Opening a contribution draft passes the report details to GitHub for you to review and submit.

[Read the privacy policy.](PRIVACY.md)

## License and credits

Developed and maintained by [Sadid Ahmed](https://github.com/litch07). Released under the [MIT License](LICENSE).
