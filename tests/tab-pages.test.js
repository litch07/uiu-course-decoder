import assert from "node:assert/strict";
import test from "node:test";
import { isTabPage, openInTab } from "../src/shared/tab-pages.js";

const ROOT = "chrome-extension://id/src/popup/popup.html";

function browser(open = []) {
  const calls = [];
  return { calls, runtime: { getURL: path => "chrome-extension://id/" + path }, windows: { update: async (id, change) => calls.push(["window", id, change]) },
    tabs: { query: async () => open, create: async tab => calls.push(["create", tab]), update: async (id, change) => calls.push(["update", id, change]) } };
}

test("the big jobs need a tab, the daily pages do not", () => {
  assert.deepEqual(["plan", "electives", "results", "catalog", "review-plan", "print-week", "print-exams", "today", "week", "exams", "course"].map(isTabPage), [true, true, true, true, true, true, true, false, false, false, false]);
});

test("a page opens in a new tab when the extension has none", async () => {
  const chrome = browser([{ id: 1, url: "https://ucam.uiu.ac.bd/" }, { id: 2 }, { id: 3, url: ROOT }]);
  await openInTab("course/CSE 1111", chrome);
  assert.deepEqual(chrome.calls, [["create", { url: ROOT + "#course/CSE%201111" }]]);
});

test("the tab used last is taken again, and is not loaded twice", async () => {
  const chrome = browser([{ id: 1, windowId: 9, url: ROOT + "#week", lastAccessed: 5 }, { id: 2, windowId: 8, url: ROOT + "#plan", lastAccessed: 7 }]);
  await openInTab("results", chrome);
  await openInTab("plan", chrome);
  assert.deepEqual(chrome.calls, [["update", 2, { active: true, url: ROOT + "#results" }], ["window", 8, { focused: true }], ["update", 2, { active: true }], ["window", 8, { focused: true }]]);
});
