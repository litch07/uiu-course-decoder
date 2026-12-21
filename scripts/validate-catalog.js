// Checks courses.json: valid records, known prerequisites and no cycles. Warnings are printed for review.
import { readFileSync } from "node:fs";
import { auditCatalog, courseCode, parseJson, validateCatalog } from "../src/shared/catalog.js";

const path = new URL("../courses.json", import.meta.url);
const catalog = validateCatalog(parseJson(readFileSync(path, "utf8")));
for (const [code, course] of Object.entries(catalog)) {
  if (code !== courseCode(code)) throw new Error(code + ": course code is not in the standard form");
  for (const dep of course.prerequisites || []) {
    if (!/^none$/i.test(dep) && !Object.hasOwn(catalog, courseCode(dep))) throw new Error(code + ": missing prerequisite " + dep);
  }
}
console.log(`Catalog validated: ${Object.keys(catalog).length} courses; no cycles or missing references.`);
for (const issue of auditCatalog(catalog)) if (issue.severity === "warning") console.warn("REVIEW: " + issue.message);
