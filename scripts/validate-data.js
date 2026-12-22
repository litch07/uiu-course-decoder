// Checks that data/meta.json is valid and matches every data file. Installed copies refuse files that do not match.
import { CALENDAR_FILE, checkCalendar } from "../src/shared/academic-calendar.js";
import { courseCode } from "../src/shared/catalog.js";
import { CATALOG_FILE, META_FILE, parseMeta } from "../src/shared/data-feed.js";
import { describeFiles, readText } from "./data-files.js";

const { files: listed } = parseMeta(readText(META_FILE));
const actual = await describeFiles();
const wrong = [...new Set([...Object.keys(listed), ...Object.keys(actual)])]
  .filter(path => JSON.stringify(listed[path]) !== JSON.stringify(actual[path]));
if (wrong.length) {
  console.error(`${META_FILE} does not match: ${wrong.join(", ")}\nRun "node scripts/build-meta.js" and commit ${META_FILE} with your change.`);
  process.exit(1);
}
for (const path of Object.keys(actual).filter(name => name.startsWith("data/calendar/"))) {
  const [, term, audience] = path.match(CALENDAR_FILE) ?? [];
  const calendar = checkCalendar(JSON.parse(readText(path)));
  if (calendar.term !== term || calendar.audience !== audience) throw new Error(`${path} is for ${calendar.term}-${calendar.audience}.`);
}
const catalog = JSON.parse(readText(CATALOG_FILE));
for (const [old, code] of Object.entries(JSON.parse(readText("data/aliases.json")).codes)) {
  if (courseCode(old) !== old || Object.hasOwn(catalog, old) || !Object.hasOwn(catalog, code)) {
    throw new Error(`data/aliases.json: "${old}": "${code}" must go from a code that is not in the catalog to one that is.`);
  }
}
console.log(`Data list validated: ${Object.keys(listed).length} file(s) match ${META_FILE}.`);
