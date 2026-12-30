import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSheet, planCsv, sheetHead, storedSheet } from "../src/shared/advising-sheet.js";

test("an advising sheet without typed details has the planned trimester and no lines", () => {
  for (const nothing of [undefined, null, {}, { name: "   ", studentId: 12, term: "" }]) {
    assert.deepEqual(sheetHead(nothing, "271", "Spring 2027"), { title: "Course plan", term: "Spring 2027", lines: [] });
    assert.equal(storedSheet(nothing), null, "nothing is kept");
  }
});

test("only the filled details are on the sheet", () => {
  assert.deepEqual(sheetHead({ name: "  Test   Student " }, "271", "Spring 2027").lines, [["Name", "Test Student"]]);
  assert.deepEqual(sheetHead({ name: "Test Student", studentId: "000 000 000" }, "271", "Spring 2027").lines,
    [["Name", "Test Student"], ["Student ID", "000 000 000"]]);
});

test("a typed trimester counts until the planned one changes", () => {
  const typed = storedSheet({ term: "Summer 2027", forTerm: "271" });
  assert.equal(sheetHead(typed, "271", "Spring 2027").term, "Summer 2027");
  assert.equal(sheetHead(typed, "272", "Summer 2027 planned").term, "Summer 2027 planned");
});

test("long or odd values are cut down", () => {
  const sheet = cleanSheet({ name: "a".repeat(200), studentId: "1".repeat(50), term: ["x"], forTerm: "271" });
  assert.equal(sheet.name.length, 80);
  assert.equal(sheet.studentId.length, 20);
  assert.equal(sheet.term, "");
  assert.equal(sheet.forTerm, "");
});
test("plan CSV includes the visible course information and safely quotes spreadsheet text", () => {
  const csv = planCsv("Spring 2027", [
    { code: "CSE 4889", name: 'Machine Learning, "Lab"', credits: 3, exam: "Day 3 · T2" },
    { code: "CSE 4891", name: "=Formula" }
  ]);
  assert.equal(csv, [
    "Trimester,Course Code,Course Name,Credits,Tentative exam",
    'Spring 2027,CSE 4889,"Machine Learning, ""Lab""",3,Day 3 · T2',
    "Spring 2027,CSE 4891,'=Formula,,Not listed",
    ""
  ].join("\r\n"));
});
