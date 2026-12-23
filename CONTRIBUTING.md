# Contributing

Use the extension to report a missing or incorrect course. For larger changes, edit the shared catalog in a pull request. Report general extension bugs in [GitHub Issues](https://github.com/litch07/uiu-course-decoder/issues).

For security concerns, follow the [security policy](SECURITY.md).

## Suggest changes from the extension

Each action opens a prefilled GitHub issue. Sign in if prompted, review the details, and select **Create** when your report is ready. Name an official UIU source, such as a curriculum handbook, course offering, or UCAM notice. For exam changes, include the trimester and routine date. Remove names, student IDs, and grades from any screenshots you attach.

### Report a course error

1. Find the course in **Course catalog** and open its details.
2. Select **Report a course error**.
3. Describe what’s incorrect and enter the corrected details if you have them.

<details>
  <summary>Course error report screenshots</summary>
  <p><img src="assets/img/extension/light/course-details-actions.png" width="260" alt="Course details with Report a course error" /></p>
  <p><img src="assets/img/github/course-error-issue.png" width="800" alt="Prefilled correction issue with sections for the problem and proposed correction" /></p>
</details>

### Suggest a saved edit

1. Open the course details, choose **Edit details**, make the correction, and select **Save changes**.
2. Select **Suggest this update**.
3. Review the comparison of the current catalog and your proposed values. Use GitHub’s **Preview** tab to read it as a table. Explain the reason for the change.

<details>
  <summary>Course update screenshots</summary>
  <p>
    <img src="assets/img/extension/light/course-edit-saved.png" width="240" alt="Confirmation that course changes were saved locally" />
    <img src="assets/img/extension/light/course-suggest-update.png" width="240" alt="Course details with Suggest this update" />
  </p>
  <p><img src="assets/img/github/course-update-issue.png" width="800" alt="Prefilled update issue with current catalog and proposed values" /></p>
</details>

### Suggest a new course

1. Open **Course catalog → Add courses → Add a course**.
2. Enter the course details and select **Add course**. This saves the course in your browser.
3. On the confirmation screen, select **Open GitHub draft ↗**. Add the department or program and cite your source in the issue.

<details>
  <summary>New course screenshots</summary>
  <p>
    <img src="assets/img/extension/light/course-add.png" width="240" alt="Add a course form" />
    <img src="assets/img/extension/light/course-add-success.png" width="240" alt="Course added confirmation with Open GitHub draft" />
  </p>
  <p><img src="assets/img/github/course-addition-issue.png" width="800" alt="Prefilled course addition issue with sample data and a source section" /></p>
</details>

## Edit the shared catalog in a pull request

The catalog is kept in small files in [`catalog/`](catalog/README.md). Two scripts turn them into the files installed copies download. Do not edit `courses.json`, `data/programs.json`, `data/offerings.json`, or the pages in `catalog/pages/` by hand.

1. Fork the repository, create a branch, and edit the file that holds what you want to correct. Limit changes to courses covered by your sources.

   | To change | Edit |
   | --- | --- |
   | A course’s title, credits, or usual prerequisites | The department file with its code prefix, in `catalog/departments/` |
   | A prerequisite that is different in one program | `prerequisites` in that program’s file, in `catalog/programs/` |
   | A program’s courses, credits, or trimester plan | The program’s file, in `catalog/programs/` |
   | Which courses are offered in a trimester | A file in `catalog/offerings/` |
   | An exam day or slot | `catalog/exam-days.json` |

2. Run the three commands below from the repository root and commit every file they change. The first builds the catalog and its pages. The second checks it. The third updates `data/meta.json`, the list of checksums that installed copies use to find and verify new data.
3. Review the warnings, and read the “To check” list on the page of the program you changed. A warning can describe a valid requirement or a gap in UIU’s own documents. Check it against the curriculum.
4. Open a pull request against `main`. List the course codes and fields that changed. Include the UIU source and your validation result. For curriculum changes, name the program and curriculum version.

```sh
node scripts/build-catalog.js
node scripts/validate-catalog.js
node scripts/build-meta.js
```

The [GitHub Actions workflow](.github/workflows/validate-catalog.yml) runs the same checks on pull requests to `main`. They cover record formats, missing prerequisite references, cycles, and that the built files and `data/meta.json` match the files in `catalog/`. A title such as `fix(catalog): correct prerequisites for CSE 1111` helps reviewers identify the change.

### Department files

Use uppercase course codes with a space between the prefix and number. A course goes in the file that lists its prefix.

```json
"CSE 1111": { "name": "Structured Programming Language", "credits": 3, "prerequisites": ["CSE 1110"] }
```

| Field | What to enter |
| --- | --- |
| Course code (record key) | A code such as `CSE 1111` or `CSE 4000A`. |
| `name` | The course title. |
| `credits` | A positive number. Leave it out if the value is unknown. |
| `prerequisites` | A list of course codes from the catalog. Leave it out if none are published. Use `["None"]` only if the source confirms there are none. |
| `prerequisiteNote` | Other requirements, such as `At least 70 completed credits.` Students see this text. |
| `remark` | Why a value was chosen when UIU’s documents disagree or contain a mistake. It is shown on the program pages, not in the extension. |

### Exam days

`catalog/exam-days.json` has one line per course, such as `"CSE 1111": ["Day 4", "T2"]`. Write `["Day 4"]` when no slot is published and `["In-class"]` for in-class evaluation. Slots are `T1` to `T4`. Update the list of `sources` too.

### Program files

The file name is the program’s ID, the same one used in `src/shared/programs.js`.

| Field | What to enter |
| --- | --- |
| `curriculum`, `source`, `planSource`, `checked` | Which curriculum this is, the UIU page or PDF, a second link if the plan is on another page, and the date you compared them. |
| `gaps` | What UIU’s documents leave open or contradict, one sentence each. |
| `credits` | The credits the degree needs. Leave it out if UIU publishes no total. |
| `categories` | `name`, `credits`, and `courses`. Add `choose` when students pick some of them, `groups` for majors or areas, `withLab` when each choice is a course followed by its lab, `optional` for courses outside the required credits, `after` for a last requirement such as an internship, and `note` for a rule in words. |
| `majors` | Only if UIU publishes majors, concentrations, or tracks. `word` is what UIU calls them, and `items` gives each one an ID and a name. Students’ choices are saved by ID, so never change an ID. A group in `categories` belongs to a major with `"major": "software"` in place of a name. A group with only a `name` is for everyone. `majorNeeds` on the category, or `needs` on a group, says how many courses the major takes from it. |
| `plan` | One list of course codes per trimester. Write `"@Electives"` for one course from the category named Electives. Leave it out if UIU publishes none. |
| `planCredits` | The credits UIU prints for each trimester, if it does. |
| `termName` | `"semester"` if the plan is by semester. |
| `prerequisites` | Rules that differ from the department file, each with `prerequisites` and a `source`. |

### Offering files

Name the file by term code and program, such as `271-BSCSE-current.json`. Term codes are the two-digit year plus 1 for Spring, 2 for Summer, or 3 for Fall. The newest file of a program is used.

| Field | What to enter |
| --- | --- |
| `programs`, `term` | The program IDs the list is for, and its term code. |
| `complete` | `false` when UIU has published only a part, such as an exam routine. |
| `published`, `source` | The date and link of the notice. |
| `courses` | Every code on the list. |
| `plan`, `notes` | Optional: the trimester the list prints for a course, and a short note such as “Offered in alternate trimesters”. |

The validator rejects self-dependencies, duplicate prerequisites, and circular prerequisite chains.

## Academic calendars

[Update academic calendars](.github/workflows/update-calendars.yml) runs every morning on GitHub. It reads [UIU’s academic calendar page](https://www.uiu.ac.bd/academics/calendar/), and commits a calendar to `data/` when UIU publishes or changes one. Each date is compared with its weekday, and the calendar must look like a trimester: one mid-term and one final exam period in the right order, a usual length, and no big jump from the version in use. A calendar is deleted one month after its last day.

When something is unclear, that calendar stays as it is and one issue, **The academic calendar needs a look**, says what and why. It is updated while the problem lasts and closes by itself. If the check read UIU’s page correctly, run the workflow by hand from **Actions** and tick **Publish even if something needs a look**.

To see what it would do, or to run it on your computer:

```sh
node scripts/update-calendars.js --check
node scripts/update-calendars.js
```

To correct a mistake of UIU, edit the file in `data/calendar/` and update the data list. The workflow leaves it alone until UIU changes its page again.

GitHub pauses scheduled workflows in a public repository after 60 days without activity. Open the workflow under **Actions** and select **Enable workflow** to start it again.

### Convert a calendar by hand

Use this when UIU’s page looks different and the script cannot read it.

1. Copy the calendar table from the page into `data/sources/`, named by term code and audience. Term codes are the two-digit year plus 1 for Spring, 2 for Summer, or 3 for Fall, so `271-ug.txt` is undergraduate Spring 2027 and `271-grad.txt` is graduate.
   When UIU has revised the calendar, also copy the last line of its PDF to the end of the text file, such as `Revised 01-24.10.26`. The extension shows students that date.
2. Run the importer and read its remarks. They point out dates that do not match their weekday and lines it could not use. Fix the text file and run it again if something was misread.
3. Update the data list, and commit the text file, the calendar, and `data/meta.json`.

```sh
node scripts/import-calendar.js data/sources/271-ug.txt
node scripts/build-meta.js
```

Never add student data to this repository, not even in tests. That includes UCAM pages, registration PDFs, names, IDs, grades, and fees.

## Find your way around the code

The extension runs as ES modules straight from the repository root, with no build step. The tests and the validator run on Node.js 24, the version CI uses.

| Path | What it holds |
| --- | --- |
| `manifest.json` | The extension manifest. Its version names the release packages. |
| `catalog/` | The files the course catalog is made from, and a readable page per program. |
| `courses.json` | The course catalog, made by `scripts/build-catalog.js`. Installed copies download it from `main` when its checksum changes. |
| `data/programs.json`, `data/offerings.json` | Each program’s courses and trimester plan, and its newest list of offered courses. Made by the same script. |
| `data/calendar/` | UIU’s academic calendars by trimester and audience, such as `263-ug.json`. Kept up to date by `scripts/update-calendars.js`. |
| `data/sources/` | The text of UIU’s page that those files are made from. |
| `data/aliases.json` | Old three-digit course codes and their current codes, from UIU’s Fall 2026 mid-term exam schedules. |
| `data/meta.json` | The checksum of every data file and an optional announcement. Written by `scripts/build-meta.js`. |
| `src/background/` | The service worker that loads the catalog, checks for new data, and registers the page scripts for enabled sites. |
| `src/content/` | The scripts that mark course codes on UCAM, eLMS, and other enabled sites. |
| `src/popup/` | The popup page, with one module per screen in `views/` and its styles in `styles/`. |
| `src/shared/` | Logic shared by the popup, the page scripts, and the tests, such as the catalog, class import, and timetable. |
| `tests/` | Tests for `node --test`. |
| `scripts/` | The catalog builder, the catalog and data validators, the calendar updater and importer, the data list builder, the release build, and the website build. |

## Test an extension change

Load the checkout using the [manual installation steps](README.md#manual-installation). Verify the affected workflow in the browser and note the browser and any sample data needed to reproduce it in your pull request.

```sh
node --test
node scripts/build-catalog.js --check
node scripts/validate-catalog.js
node scripts/validate-data.js
```

`npm test` runs the first command and `npm run validate` runs the other three.

## Work on the project website

Use the [website guide](website/README.md) to preview the landing page and student manual. Check changes at phone and desktop widths in both themes. If a change affects student instructions, review both the [website manual](website/manual.html) and the [GitHub manual](MANUAL.md).

## Build release packages

Run this from the repository root with Python 3.8 or later.

```sh
python scripts/build.py
```

The version in `manifest.json` determines the two ZIP filenames in `dist/`. Use the Chromium ZIP for Edge, the Chrome Web Store, and other Chromium browsers. Use the Firefox ZIP for Firefox Add-ons or a temporary installation through `about:debugging`.
