// Finding a table on UIU's pages must not read what is in it: that happens only after the student's click.
import assert from "node:assert/strict";
import test from "node:test";
import { findExams, readExams } from "../src/shared/examcon.js";
import { findOffered, findResults, findSchedule, findTaken, readResults, readSchedule, readTaken } from "../src/shared/ucam-page.js";
import { fakePage, fixture } from "./helpers.js";

const renamed = html => html.replace(/id="(?:ctl00_MainContainer_(?:gv|Class)|datatable)\w*(?:-\w+)?"/g, 'id="other"');
const withoutTitles = html => html.replace(/<(\/?)th\b/g, "<$1td");
const titles = html => new Set([...html.matchAll(/<th\b[^>]*>(.*?)<\/th>/g)].map(match => match[1]));

const PAGES = [
  ["class routine", "ucam-home.html", findSchedule, doc => readSchedule(doc).status === "ok"],
  ["taken courses", "ucam-preadvising.html", findTaken, doc => readTaken(doc).courses?.length === 3],
  ["offered courses", "ucam-preadvising.html", findOffered, null],
  ["results", "ucam-history.html", findResults, doc => readResults(doc).attempts?.length === 13],
  ["exam routine", "examcon.html", findExams, doc => readExams(doc).records.exams.length === 3]
];

for (const [name, file, find, reads] of PAGES) {
  test(`${name}: finding the table reads only column titles`, () => {
    const html = fixture(file);
    for (const version of [html, renamed(html), withoutTitles(html), withoutTitles(renamed(html))]) {
      const { doc, read } = fakePage(version);
      const table = find(doc);
      if (version === html) assert.ok(table, "found by its id");
      assert.deepEqual(read.filter(text => !titles(html).has(text)), [], "no row was read");
    }
    if (find !== findSchedule) assert.ok(find(fakePage(renamed(html)).doc), "found by its titles when it is renamed");
  });

  if (reads) test(`${name}: after the click the table is read, also when UIU renames it or changes its titles to normal cells`, () => {
    const html = fixture(file);
    for (const version of [html, renamed(html), withoutTitles(renamed(html))]) assert.ok(reads(fakePage(version).doc));
  });
}

test("results: of the personal details only the name and ID are read, and only after the click", () => {
  const { doc, read } = fakePage(fixture("ucam-history.html"));
  findResults(doc);
  assert.ok(!read.includes("Test Student") && !read.includes("0000000000"));
  assert.deepEqual(readResults(doc).student, { name: "Test Student", id: "0000000000" });
  assert.ok(!read.includes("Not read"), "probation and account status are left alone");
});

test("a page without the table gives nothing", () => {
  const { doc } = fakePage("<table><tr><th>Name</th></tr><tr><td>Not read</td></tr></table>");
  for (const [, , find] of PAGES) assert.equal(find(doc), null);
});
