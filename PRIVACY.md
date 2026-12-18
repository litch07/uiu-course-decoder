# Privacy policy

UIU Course Code Decoder processes course codes, prerequisite roadmaps, and your exam plan in your browser. The extension has no analytics or advertising trackers and keeps your settings and course plan in local extension storage.

## What the extension reads

On an enabled website, the decoder matches page text against course codes in your catalog. It skips form fields and editable text. On UCAM’s attendance chart, it reads chart labels and counts to display them alongside course details. These tasks run in the browser.

If you enable **Section & classroom**, the extension can display the section and room you saved for a course. Disable this option before sharing your screen if you want those details hidden.

## What is saved in your browser

| Data | How it is used |
| --- | --- |
| Display mode, appearance, enabled websites, and your program | Restores your display and site preferences and picks the prerequisite rules for your program. |
| Course plan, saved sections and rooms, and exam slot times | Shows your selections and calculates exam overlaps. |
| Catalog, local additions and edits, and courses in Trash | Makes course lookup available offline and remembers changes you made. |
| Downloaded catalog updates and update status | Keeps the latest shared catalog you applied and records when it was applied. |

The extension uses your browser profile’s local storage for this data.

## GitHub requests

| Action | Information involved |
| --- | --- |
| **Check for updates** | Downloads the public `courses.json` file from `raw.githubusercontent.com`. The request carries no course plan, local edits, or attendance records. |
| Open a **GitHub issue draft** | Opens GitHub with the course code, title, and relevant catalog details or proposed changes in the URL. GitHub receives those draft details when the page opens. You decide whether to submit the issue. |

Before sharing an issue, export, or screenshot, remove any student information you do not want to disclose.

## Browser permissions

| Permission | Why the extension uses it |
| --- | --- |
| `storage` | Saves the course catalog, planner, and preferences in the browser profile. |
| `tabs` and `activeTab` | Identifies the current site and provides access when you choose to decode the active tab. |
| `scripting` | Runs the decoder on sites you enable. |
| UIU domains and `docs.google.com` | Supports UCAM, eLMS, and routines displayed in Google Sheets or embedded in UCAM. |
| `raw.githubusercontent.com` | Downloads shared catalog updates when requested. |
| Optional website access | Lets you grant access to additional sites through **Settings → Enabled websites**. Review or revoke that access in your browser’s extension settings. |

## Remove saved data

- Removing a course from **My courses & exams** also removes any section and room saved for that course.
- **Reset catalog changes** reverts local edits to shared courses and restores removed shared courses. It uses the bundled catalog and any shared updates you’ve applied. Courses you added stay in your catalog.
- Uninstall the extension to remove its local data from that browser profile. Manage downloaded exports and submitted GitHub issues separately.

## Project website

The website saves your light or dark theme preference in your browser. **Compose in Gmail** and **Open a GitHub issue** open their respective services with report prompts for you to complete and submit there. **Copy email address** writes the maintainer’s address to your clipboard. [Project website](https://litch07.github.io/uiu-course-decoder/)

For privacy questions, contact the maintainer at [ssadidahmed01@gmail.com](mailto:ssadidahmed01@gmail.com).
