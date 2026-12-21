// Checks that data/meta.json is valid and matches every data file. Installed copies refuse files that do not match.
import { META_FILE, parseMeta } from "../src/shared/data-feed.js";
import { describeFiles, readText } from "./data-files.js";

const { files: listed } = parseMeta(readText(META_FILE));
const actual = await describeFiles();
const wrong = [...new Set([...Object.keys(listed), ...Object.keys(actual)])]
  .filter(path => JSON.stringify(listed[path]) !== JSON.stringify(actual[path]));
if (wrong.length) {
  console.error(`${META_FILE} does not match: ${wrong.join(", ")}\nRun "node scripts/build-meta.js" and commit ${META_FILE} with your change.`);
  process.exit(1);
}
console.log(`Data list validated: ${Object.keys(listed).length} file(s) match ${META_FILE}.`);
