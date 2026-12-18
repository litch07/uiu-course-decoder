<p align="center">
  <img src="icons/icon.svg" width="80" height="80" alt="UIU Course Code Decoder icon" />
</p>

<h1 align="center">UIU Course Code Decoder</h1>

UIU Course Code Decoder is an independent browser extension built for United International University students. It shows course names on UCAM and eLMS, helps you look up prerequisites, and flags exam overlaps in your personal course plan. The built-in catalog covers all 18 UIU programs, undergraduate and graduate.

## Install

- [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/uiu-course-code-decoder/dnahpleadipkgknggmeeljcnmhcodpgk?hl=en-US)
- [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/uiu-course-code-decoder/)
- [Manual installation for desktop Chrome, Brave, and Opera](#manual-installation)

### Manual installation

1. Open the [latest GitHub release](https://github.com/litch07/uiu-course-decoder/releases/latest). Under **Assets**, download the Chromium ZIP and extract it.
2. Open your browser’s extensions page in a current desktop browser.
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

1. Open a UCAM routine, then select **UIU Course Code Decoder** from your browser’s extensions menu. You can pin it to your toolbar for quick access.
2. On first launch, choose your program so roadmaps follow your curriculum, then select **Go to Home**. Turn on the switch beside the website if it’s disabled, and grant site access if your browser asks.
3. Under **Website display**, choose **Highlight**, **Tooltip**, or **Inline**. If codes still look unchanged, reload the page and check that the course is in the catalog.

## What you can do

### Read routines and attendance

On enabled sites such as UCAM and eLMS, **Highlight** adds a tinted background to recognized codes, and **Tooltip** underlines them. In either mode, hover or tap a marked code to see its details. **Inline** shows course names directly in the routine.

| Highlight | Tooltip | Inline |
| :---: | :---: | :---: |
| <img src="assets/img/extension/ucam/class-routine/highlight.png" width="260" alt="UCAM class routine with recognized course codes highlighted" /> | <img src="assets/img/extension/ucam/class-routine/tooltip-course-card.png" width="260" alt="Software Engineering course card open in the UCAM class routine" /> | <img src="assets/img/extension/ucam/class-routine/inline.png" width="260" alt="UCAM class routine with course names displayed inline" /> |

On UCAM’s attendance chart, hover over a course bar to see its course details and attendance counts. Click the bar to keep the card open.

<p>
  <img src="assets/img/extension/ucam/attendance/attendance-bar-details.png" width="400" alt="UCAM attendance chart with present, absent, and remaining counts for Software Engineering" />
</p>

### Look up prerequisites and plan exams

- Search the **Course catalog** by code or name for credits, prerequisites, and available exam information. Open **Course roadmap** to see what a course requires and what it unlocks.
- Choose your program under **Settings → My program**. When programs list different prerequisites for the same course, the roadmap and course cards use the rule for your program.
- Add courses to **My courses & exams** to track credits and save sections and rooms. The planner flags days with multiple exams and identifies exams whose times overlap.
- Under **Settings → Exam slot times**, match the start and end times to your UCAM routine. The planner uses these times for overlap checks and Markdown exports.

| Course catalog | Prerequisite roadmap | My courses & exams |
| :---: | :---: | :---: |
| <img src="assets/img/extension/light/catalog.png" width="240" alt="Course catalog search with course names, codes, and credits" /> | <img src="assets/img/extension/light/prerequisite-roadmap.png" width="240" alt="Prerequisite roadmap showing which courses to complete first" /> | <img src="assets/img/extension/light/exam-clash.png" width="240" alt="My courses and exams showing an exam time overlap" /> |

Use UCAM for official registration and to verify exam dates and times.

### Manage the catalog and settings

- Add or edit courses locally, review changes before importing a JSON catalog, and export course records. Courses moved to **Trash** can be restored from there.
- Check for shared catalog updates in **Settings**. From the course screens, you can open a GitHub draft to report a course error or suggest a catalog change.
- Choose **Light**, **Dark**, or **System** appearance and manage which sites can use the decoder.

## Guides and support

- [Project website](https://litch07.github.io/uiu-course-decoder/) for installation options and display previews.
- [User manual](MANUAL.md) for decoding, planning, and managing the catalog.
- [Contribution guide](CONTRIBUTING.md) for suggesting catalog changes or opening a pull request.
- [Release notes](CHANGELOG.md) for changes in each version.
- [GitHub issues](https://github.com/litch07/uiu-course-decoder/issues) for bugs and requests. Include your browser and the extension version from **Settings → About**.
- [Security policy](SECURITY.md) for reporting a vulnerability.

For website changes, see the [website source and publishing guide](website/README.md).

## Privacy

Decoding happens in your browser. Your settings, personal course plan, and local catalog edits are saved in your browser profile. Catalog update checks download the public catalog from GitHub. Opening a contribution draft passes the report details to GitHub for you to review and submit.

[Read the privacy policy.](PRIVACY.md)

## License and credits

Developed and maintained by [Sadid Ahmed](https://github.com/litch07). Released under the [MIT License](LICENSE).
