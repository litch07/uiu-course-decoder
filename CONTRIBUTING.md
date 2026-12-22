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

1. Fork the repository, create a branch, and edit [`courses.json`](courses.json). Limit changes to courses covered by your sources.
2. Run both commands below from the repository root. The first checks the catalog. The second updates `data/meta.json`, the list of checksums that installed copies use to find and verify new data, so commit that file too. Review any warnings, including cross-program prerequisites. A warning can describe a valid requirement. Check it against the applicable curriculum.
3. Open a pull request against `main`. List the course codes and fields that changed. Include the UIU source and your validation result. For curriculum changes, name the program and curriculum version.

```sh
node scripts/validate-catalog.js
node scripts/build-meta.js
```

The [GitHub Actions workflow](.github/workflows/validate-catalog.yml) runs the same validator on pull requests to `main`. It checks record formats, missing prerequisite references, and cycles, and that `data/meta.json` matches the catalog. A title such as `fix(catalog): correct prerequisites for CSE 1111` helps reviewers identify the change.

### Catalog fields

Use uppercase course codes with a space between the prefix and number. This record shows the format used by the current catalog.

```json
{
  "CSE 1111": {
    "name": "Structured Programming Language",
    "credits": 3,
    "examDay": "Day 4",
    "examSlot": "T2",
    "prerequisites": ["CSE 1110"]
  }
}
```

| Field | What to enter |
| --- | --- |
| Course code (record key) | A code such as `CSE 1111` or `CSE 4000A`. |
| `name` | The course title. |
| `credits` | A positive number, or `null` if the value is unknown. |
| `examDay` | A day such as `Day 4`, `In-class` for in-class evaluation, or `null` when unspecified. |
| `examSlot` | `T1`, `T2`, or `T3`. Leave it empty or omit it for in-class or unscheduled assessments. |
| `prerequisites` | An array of course codes in the shared catalog. Use `["None"]` only if the source confirms there are none. |
| `prerequisiteNote` | Other requirements, such as a minimum number of completed credits. |
| `prerequisiteVariants` | Optional map keyed by curriculum ID. Each entry contains `prerequisites` and a `source`. Use it when a curriculum has different requirements from the course’s default. The catalog currently uses `BSCSE-current` as the default CSE rule and variants such as `BSDS-233`, `AIS-231`, `BSECO-231`, `BSECO-263`, and `EMBA-211`. These IDs match the programs listed in **Settings → My program**. |

The validator rejects self-dependencies, duplicate prerequisites, and circular prerequisite chains.

## Add an academic calendar

1. Copy the calendar table from [UIU’s academic calendar page](https://www.uiu.ac.bd/academics/calendar/) into `data/sources/`, named by term code and audience. Term codes are the two-digit year plus 1 for Spring, 2 for Summer, or 3 for Fall, so `271-ug.txt` is undergraduate Spring 2027 and `271-grad.txt` is graduate.
2. Run the importer and read its warnings. They point out dates that do not match their weekday and lines it could not use. Fix the text file and run it again if something was misread.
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
| `courses.json` | The shared course catalog. Installed copies download it from `main` when its checksum changes. |
| `data/calendar/` | UIU’s academic calendars by trimester and audience, such as `263-ug.json`. Made by `scripts/import-calendar.js`. |
| `data/sources/` | The calendar text copied from UIU’s website that those files are made from. |
| `data/aliases.json` | Old three-digit course codes and their current codes, from UIU’s Fall 2026 mid-term exam schedules. |
| `data/meta.json` | The checksum of every data file and an optional announcement. Written by `scripts/build-meta.js`. |
| `src/background/` | The service worker that loads the catalog, checks for new data, and registers the page scripts for enabled sites. |
| `src/content/` | The scripts that mark course codes on UCAM, eLMS, and other enabled sites. |
| `src/popup/` | The popup page, with one module per screen in `views/` and its styles in `styles/`. |
| `src/shared/` | Logic shared by the popup, the page scripts, and the tests, such as the catalog, class import, timetable, and exam slots. |
| `tests/` | Tests for `node --test`. |
| `scripts/` | The catalog and data validators, the calendar importer, the data list builder, the release build, and the website build. |

## Test an extension change

Load the checkout using the [manual installation steps](README.md#manual-installation). Verify the affected workflow in the browser and note the browser and any sample data needed to reproduce it in your pull request.

```sh
node --test
node scripts/validate-catalog.js
node scripts/validate-data.js
```

`npm test` runs the first command and `npm run validate` runs the other two.

## Work on the project website

Use the [website guide](website/README.md) to preview the landing page and student manual. Check changes at phone and desktop widths in both themes. If a change affects student instructions, review both the [website manual](website/manual.html) and the [GitHub manual](MANUAL.md).

## Build release packages

Run this from the repository root with Python 3.8 or later.

```sh
python scripts/build.py
```

The version in `manifest.json` determines the two ZIP filenames in `dist/`. Use the Chromium ZIP for Edge, the Chrome Web Store, and other Chromium browsers. Use the Firefox ZIP for Firefox Add-ons or a temporary installation through `about:debugging`.
