import assert from "node:assert/strict";
import test from "node:test";
import { createStack } from "../src/shared/page-stack.js";

const isTab = name => ["today", "tools"].includes(name);

const start = () => {
  const stack = createStack(isTab);
  stack.go("today");
  return stack;
};
const names = stack => stack.entries().map(({ name }) => name);

test("pages open on top of each other, and Back stops at the tab", () => {
  const stack = start();
  stack.go("week");
  stack.top().scroll = 40;
  stack.go("course", { code: "CSE 1111" });
  assert.deepEqual([stack.tab(), names(stack)], ["today", ["today", "week", "course"]]);
  assert.equal(stack.back(), true);
  assert.deepEqual(stack.top(), { name: "week", params: {}, scroll: 40 });
  assert.equal(stack.back(), true);
  assert.equal(stack.back(), false);
  assert.deepEqual(names(stack), ["today"]);
});

test("a tab always starts at its first page, also from a page below it", () => {
  const stack = start();
  stack.go("week");
  stack.go("tools");
  assert.deepEqual([stack.tab(), names(stack)], ["tools", ["tools"]]);
  stack.go("settings");
  stack.go("today", { query: "CSE" });
  assert.deepEqual(stack.entries(), [{ name: "today", params: { query: "CSE" } }]);
});

test("a page every header leads to is opened once", () => {
  const stack = start();
  assert.equal(stack.backTo("settings"), false);
  for (const name of ["settings", "program", "course"]) stack.go(name);
  assert.equal(stack.backTo("settings"), true);
  assert.deepEqual(names(stack), ["today", "settings"]);
  assert.equal(stack.backTo("settings"), false, "it is on top already");
});

test("a page can take the place of another", () => {
  const stack = start();
  stack.go("add");
  stack.go("course", {}, true);
  assert.deepEqual(names(stack), ["today", "course"]);
});

test("opened from outside, a page has the pages above it below", () => {
  const stack = createStack(isTab);
  assert.deepEqual([stack.tab(), stack.top(), stack.back()], ["", null, false]);
  stack.open([["tools"], ["plan", { half: "results" }], ["tick"]]);
  assert.deepEqual([stack.tab(), names(stack)], ["tools", ["tools", "plan", "tick"]]);
  stack.back();
  assert.deepEqual(stack.top().params, { half: "results" });
});

test("a page that becomes a tab, when a window gets as narrow as a phone, is the open tab", () => {
  const tabs = new Set(["home", "tools"]);
  const stack = createStack(name => tabs.has(name));
  stack.open([["tools"], ["plan"], ["course", { code: "CSE 1111" }]]);
  assert.equal(stack.tab(), "tools");
  tabs.add("plan");
  assert.equal(stack.tab(), "plan");
  stack.go("plan");
  assert.deepEqual(names(stack), ["plan"]);
  tabs.delete("plan");
  assert.equal(stack.tab(), "plan", "the first page, when none of them is a tab");
});
