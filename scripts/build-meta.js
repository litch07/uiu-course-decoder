// Writes data/meta.json. Run it after any change to courses.json or a file in data/.
//   node scripts/build-meta.js [--term 271] [--announce "Text" --until 2027-02-20] [--clear-announcement]
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { META_FILE, META_SCHEMA, parseMeta } from "../src/shared/data-feed.js";
import { dateStamp } from "../src/shared/time.js";
import { describeFiles, readText, ROOT } from "./data-files.js";

const { values: options } = parseArgs({ options: {
  term: { type: "string" }, announce: { type: "string" }, until: { type: "string" }, "clear-announcement": { type: "boolean" }
} });
if (!options.announce !== !options.until) throw new Error("Use --announce and --until together.");

const old = existsSync(ROOT + META_FILE) ? JSON.parse(readText(META_FILE)) : {};
const today = dateStamp();
const meta = {
  schema: META_SCHEMA,
  updated: old.updated,
  term: options.term ?? old.term,
  files: await describeFiles(),
  announcement: options.announce ? { id: today + "-" + Date.now().toString(36), text: options.announce, until: options.until }
    : options["clear-announcement"] ? null : old.announcement ?? null
};
if (JSON.stringify(meta) === JSON.stringify(old)) {
  console.log(META_FILE + " is already up to date.");
} else {
  meta.updated = today;
  const text = JSON.stringify(meta, null, 2) + "\n";
  parseMeta(text);
  mkdirSync(ROOT + "data", { recursive: true });
  writeFileSync(ROOT + META_FILE, text);
  console.log(`Wrote ${META_FILE}: ${Object.keys(meta.files).length} data file(s), term ${meta.term}.`);
}
