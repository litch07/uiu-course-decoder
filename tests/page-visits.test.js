import assert from "node:assert/strict";
import test from "node:test";
import { createVisits } from "../src/shared/page-visits.js";

const page = (name, code) => ({ name, params: code ? { code } : {} });
const home = page("home"), plan = page("plan"), course = page("course", "CSE 1111"), settings = page("settings");

test("each page is a visit, also from one tab to another", () => {
  const visits = createVisits();
  assert.equal(visits.add([home]), false, "the first page is there already");
  assert.equal(visits.add([plan]), true);
  assert.equal(visits.add([plan, course]), true);
  assert.deepEqual([visits.at(), visits.entries(0), visits.entries(1)], [2, [home], [plan]]);
  assert.equal(visits.entries(3), null);
});

test("the same page again is no new visit", () => {
  const visits = createVisits();
  visits.add([plan]);
  assert.equal(visits.add([page("plan")]), false);
  visits.add([plan, course]);
  assert.equal(visits.add([plan, page("course", "CSE 1112")]), true, "another course is another page");
  assert.equal(visits.at(), 2);
});

test("a page can take the place of another", () => {
  const visits = createVisits();
  visits.add([home]);
  visits.add([home, page("add")]);
  assert.equal(visits.add([home, course], true), false);
  assert.deepEqual([visits.at(), visits.entries(1)], [1, [home, course]]);
});

test("the arrow leads to the visit of the page below", () => {
  const visits = createVisits();
  visits.add([home]);
  visits.add([home, settings]);
  visits.add([home, settings, course]);
  visits.back([home, settings]);
  assert.equal(visits.at(), 1);
  visits.add([home, settings, plan]);
  visits.back([home]);
  assert.equal(visits.at(), 0, "over several pages");
});

test("without a visit, the page below takes the place of the open one", () => {
  const visits = createVisits();
  visits.add([home, settings]);
  visits.back([home]);
  assert.deepEqual([visits.at(), visits.entries(0)], [0, [home]]);
  visits.add([plan]);
  visits.add([plan, course]);
  visits.back([page("plan")]);
  assert.equal(visits.at(), 2, "a page with the same name is not the same visit");
});

test("a new page after Back forgets what came later", () => {
  const visits = createVisits();
  for (const entries of [[home], [home, settings], [home, settings, course]]) visits.add(entries);
  visits.move(0);
  visits.add([plan]);
  assert.deepEqual([visits.at(), visits.entries(1), visits.entries(2)], [1, [plan], null]);
});

test("a finished job leaves no way back into its steps", () => {
  const isStep = name => ["add-classes", "review-classes"].includes(name);
  const week = page("week"), add = page("add-classes"), review = page("review-classes"), result = page("week");
  const visits = createVisits();
  for (const entries of [[week], [week, add], [week, add, review]]) visits.add(entries);
  visits.finish([result], isStep);
  assert.deepEqual([visits.at(), visits.entries(0)], [0, [result]], "back at the page it began on");

  const other = createVisits();
  for (const entries of [[home], [home, add], [home, add, review]]) other.add(entries);
  other.finish([week], isStep);
  assert.deepEqual([other.at(), other.entries(0), other.entries(1)], [1, [home], [week]]);

  const outside = createVisits();
  outside.add([add]);
  outside.finish([week], isStep);
  assert.deepEqual([outside.at(), outside.entries(0)], [0, [week]]);
  assert.equal(outside.finish([plan], isStep), true, "without steps it is a page like others");
});

test("after a reload the numbers go on, and what was before is not known", () => {
  const visits = createVisits(3);
  assert.equal(visits.add([plan]), false);
  assert.deepEqual([visits.at(), visits.entries(2)], [3, null]);
  visits.move(2);
  assert.equal(visits.add([home]), false, "the page of the address takes the place");
  assert.deepEqual([visits.at(), visits.entries(2), visits.entries(3)], [2, [home], [plan]]);
});
