import assert from "node:assert/strict";
import test from "node:test";
import { addUpdate, answerBanner, banner, changesForYou, cleanFeed, cleanNotice, parseMeta } from "../src/shared/data-feed.js";

const hash = "a".repeat(64);
const meta = { schema: 1, updated: "2027-01-10", term: "271", files: { "courses.json": { sha256: hash, bytes: 5 } }, announcement: null };
const parse = change => parseMeta(JSON.stringify({ ...meta, ...change }));

test("reads a valid data list and refuses anything else", () => {
  assert.deepEqual(parse({ extra: 1 }), meta);
  assert.throws(() => parseMeta("<html>"), /not valid JSON/);
  assert.throws(() => parseMeta("null"), /expected format/);
  assert.throws(() => parse({ schema: 2 }), /newer version/);
  assert.throws(() => parse({ term: "Spring" }), /expected format/);
  for (const files of [{ "../secret.json": meta.files["courses.json"] }, { "https://example.com/a.json": meta.files["courses.json"] },
    { "courses.json": { sha256: "abc", bytes: 5 } }, { "courses.json": { sha256: hash, bytes: 3e6 } }, { "courses.json": null }]) {
    assert.throws(() => parse({ files }), /file entry/);
  }
  for (const announcement of [{ id: "a", text: "Hi" }, { id: "a", text: "x".repeat(241), until: "2027-01-01" }, "Hi"]) {
    assert.throws(() => parse({ announcement }), /announcement/);
  }
});

test("lists only changes that affect the student's courses and program", () => {
  const before = {
    "CSE 1": { name: "A", credits: 3, prerequisites: ["CSE 9"], prerequisiteVariants: { "BSDS-233": { prerequisites: ["CSE 8"] } } },
    "CSE 2": { name: "B", examDay: "Day 1", examSlot: "T1" },
    "CSE 3": { name: "C" },
    "CSE 4": { name: "D" }
  };
  const after = {
    "CSE 1": { ...before["CSE 1"], name: "A2", prerequisites: ["CSE 7"] },
    "CSE 2": { name: "B", credits: 3, examDay: "Day 2", examSlot: "T1" },
    "CSE 4": { name: "D", credits: 1 }
  };
  assert.deepEqual(changesForYou(["CSE 1", "CSE 2", "CSE 3", "CSE 404"], before, after, "BSDS-233"), [
    { code: "CSE 2", fields: ["credits", "exam day or slot"] },
    { code: "CSE 3", fields: ["removed"] }
  ]);
  assert.deepEqual(changesForYou(["CSE 1"], before, after, "BBA-231"), [{ code: "CSE 1", fields: ["prerequisites"] }]);
  assert.deepEqual(changesForYou(["CSE 1"], before, after), [{ code: "CSE 1", fields: ["prerequisites"] }]);
});

test("shows the calendar first, then the student's courses, then the announcement, one at a time", () => {
  const announcement = { id: "a", text: "Hello", until: "2027-02-01", seen: false, dismissed: false };
  const day = "2027-02-01";
  const calendar = [{ term: "263", isNew: false, revised: "", titles: ["Final Exam", "Victory Day", "Classes Begin"] }];
  let notice = addUpdate({ update: null, announcement }, { changed: 12, mine: [{ code: "CSE 1", fields: ["prerequisites", "credits"] }], calendar });
  assert.deepEqual(banner(notice, day), { kind: "calendar", unseen: true,
    text: "The Fall 2026 academic calendar changed: Final Exam, Victory Day and 1 more." });
  notice = answerBanner(answerBanner(notice, "seen", day), "dismiss", day);
  assert.deepEqual(banner(notice, day), { kind: "mine", text: "CSE 1: prerequisites and credits changed.", unseen: false });
  notice = answerBanner(notice, "dismiss", day);
  assert.deepEqual(banner(notice, day), { kind: "announcement", text: "Hello", unseen: true });
  assert.equal(banner(notice, "2027-02-02"), null, "announcements expire");
  assert.equal(banner(answerBanner(notice, "dismiss", day), day), null);
});

test("an update that changes nothing of the student's gives no message", () => {
  const notice = addUpdate(cleanNotice(), { changed: 12 });
  assert.equal(banner(notice), null);
  assert.equal(answerBanner(notice, "dismiss"), notice);
});

test("keeps unread changes to the student's courses when another update arrives", () => {
  const mine = codes => codes.map(code => ({ code, fields: ["credits"] }));
  let notice = addUpdate(cleanNotice(), { changed: 2, mine: mine(["CSE 1", "CSE 2"]) });
  notice = addUpdate(notice, { changed: 3, mine: [{ code: "CSE 2", fields: ["removed"] }, ...mine(["CSE 3", "CSE 4", "CSE 5"])] });
  assert.deepEqual(notice.update.mine[1], { code: "CSE 2", fields: ["credits", "removed"] });
  assert.equal(banner(notice).text, "5 of your courses changed: CSE 1, CSE 2, CSE 3 and 2 more.");
});

test("cleans broken stored status", () => {
  for (const broken of [null, "x", 5, [], { files: "x", checkedAt: "now", update: 3, announcement: { id: 1 } }]) {
    assert.deepEqual(cleanFeed(broken), { updated: "", checkedAt: 0, error: "", files: {}, previous: {}, undone: {} });
    assert.deepEqual(cleanNotice(broken), { update: null, announcement: null });
  }
  assert.deepEqual(cleanNotice({ update: { changed: 1, mine: [null, { code: "CSE 1", fields: ["credits", 4] }], calendar: ["x", null, { term: "9" }] } }).update,
    { changed: 1, mine: [{ code: "CSE 1", fields: ["credits"] }], calendar: [], seen: false });
});
