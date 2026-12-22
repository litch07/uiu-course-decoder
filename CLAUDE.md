# UIU Course Code Decoder

Browser extension (Chrome, Edge, Firefox; Manifest V3) that decodes UIU course codes on UCAM, eLMS and Google Sheets, plus a GitHub Pages website in `website/`. Plain ES modules: no build step and no npm dependencies.

## Layout

- `src/background/`: service worker. `index.js` wires browser events, `catalog-service.js` handles every write to the catalog and My courses, `data-updates.js` downloads new public data and undoes the last update, `content-scripts.js` registers the page script, `migrate.js` converts v2.2.0 storage.
- `src/content/`: page script. `loader.js` imports `main.js`; `decorate.js` marks codes, `tooltip.js` shows the card, `state.js` holds settings and lookups.
- `src/content/ucam-capture.js`: the "Load into UIU Course Decoder" button on the UCAM home page.
- `src/popup/`: popup UI. One file per view in `views/`, storage state in `store.js`, navigation in `router.js`, all markup in `popup.html`.
- `src/shared/`: pure modules used by every part and tested in Node. `storage.js` lists every storage key and message, `course-records.js` holds My courses, `routine-import.js` and `registration-pdf.js` read class routines, `timetable.js` and `academic-calendar.js` work out which classes run on a date.
- `courses.json`: the course catalog. It stays at the root because installed versions download it from GitHub.
- `data/`: other public data: `calendar/` (made from `sources/` by a script) and `aliases.json` (old course codes, shipped in the package). `meta.json` lists every data file with its checksum; extensions download only changed files that match it.
- `tests/`: `node --test` files; `helpers.js` has in-memory storage, `fixtures/` has synthetic pages and data.

## Commands

| Task | Command |
|---|---|
| Tests | `node --test` |
| Catalog check | `node scripts/validate-catalog.js` |
| Data list check | `node scripts/validate-data.js` |
| Update the data list | `node scripts/build-meta.js` (after any change to `courses.json` or `data/`) |
| Convert a calendar | `node scripts/import-calendar.js data/sources/271-ug.txt`, then update the data list |
| Store zips | `python scripts/build.py` |
| Website build | `python scripts/build_website.py` |

## Rules

- Put logic in `src/shared/` as pure functions with tests. Keep UI code thin.
- No legacy code: delete what only serves old versions. The one exception is `src/background/migrate.js`, which is deleted in v3.1.0.
- This repository is public. Never add real student data (UCAM or examcon pages, registration PDFs, names, IDs, grades, fees), not even in tests. Fixtures are made up by hand.
- Student data is read only after the student clicks, is handled on the device, and is never sent anywhere. Never read or fill login forms.
- On UCAM pages, read only the elements a feature needs, by id. Those pages also hold personal details.
- Permissions: only add ones that show no install warning, or make them optional.
- Text goes into pages with `textContent`, never `innerHTML`.
- Chromium and Firefox must both work. `scripts/build.py` writes the Firefox manifest.
- The popup is 360 x 500 (compact 320 x 420). Larger views open in a browser tab.

## Conventions

- Times are minutes after midnight. Weekdays are `Sat` to `Fri`. Term codes are the two-digit year plus 1 Spring, 2 Summer, 3 Fall (263 = Fall 2026).
- Course codes are stored as `CSE 1111`; pass outside input through `courseCode()`.
- Read stored student data through its clean-up function (`cleanRecords`, `cleanProfile`), so broken data never reaches the UI.
- Source files use LF line endings. `MANUAL.md` and some other documents use CRLF in Windows checkouts; keep whichever a file already has.
