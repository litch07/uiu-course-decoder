// Builds courses.json, data/programs.json, data/offerings.json and the pages in catalog/ from the files in catalog/.
//   node scripts/build-catalog.js           write the files, then run build-meta.js
//   node scripts/build-catalog.js --check   only report files that are out of date (used by CI)
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { buildAll, readSource } from "./catalog-files.js";
import { readText, ROOT } from "./data-files.js";

const PAGES = "catalog/pages/";
const source = readSource();
const { files, checks, leftovers } = buildAll(source);
const old = existsSync(ROOT + PAGES) ? readdirSync(ROOT + PAGES).map(name => PAGES + name).filter(path => !files[path]) : [];
const stale = [...Object.keys(files).filter(path => !existsSync(ROOT + path) || readText(path) !== files[path]), ...old];

for (const [key, list] of Object.entries(checks)) {
  for (const { type, text } of list) if (["unknown", "unlisted", "unplaced"].includes(type)) console.warn(`REVIEW: ${key}: ${text}`);
}
for (const code of leftovers) if (!source.leftovers[code]) console.warn(`REVIEW: ${code} is in no program. Add it to one, or give the reason in catalog/leftovers.json.`);
for (const code of Object.keys(source.leftovers)) if (!leftovers.includes(code)) console.warn(`REVIEW: ${code} can leave catalog/leftovers.json; a program lists it now.`);

if (process.argv.includes("--check")) {
  if (stale.length) {
    console.error(`Out of date: ${stale.join(", ")}\nRun "node scripts/build-catalog.js" and commit the result.`);
    process.exit(1);
  }
  console.log("The built catalog files match catalog/.");
} else {
  mkdirSync(ROOT + PAGES, { recursive: true });
  for (const path of stale) if (files[path]) writeFileSync(ROOT + path, files[path]); else rmSync(ROOT + path);
  console.log(stale.length ? `Wrote ${stale.length} file(s): ${stale.join(", ")}` : "Everything is already up to date.");
  if (stale.some(path => !path.startsWith("catalog/"))) console.log('Now run "node scripts/build-meta.js".');
}
