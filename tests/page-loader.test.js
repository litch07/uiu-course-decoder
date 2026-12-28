import assert from "node:assert/strict";
import test from "node:test";
import { createPageLoader } from "../src/background/page-loader.js";
import { loadProblem, loadText, saveLabel, waitText } from "../src/shared/page-load.js";
import { lookAt, UIU_PAGES } from "../src/shared/uiu-pages.js";
import { fakePage, fixture } from "./helpers.js";

const U = "https://ucam.uiu.ac.bd/";
const HOME = U + "Student/StudentHome.aspx?mmi=a";
const RESULTS = U + "Student/StudentCourseHistory.aspx?mmi=b";
const EXAMS = "https://examcon.uiu.ac.bd/";
const link = address => ({ status: "link", link: address });

/**
 * A browser with a clock that jumps. open: the student's tabs, { url, shows, ... }; site: what an address shows, as a result of lookAt,
 * a function of the seconds since it was opened, or { to } for a page that leads on.
 */
function world({ open = [], site = {}, slow = 0, onTick = () => {} } = {}) {
  let time = 0;
  const tabs = open.map((tab, index) => ({ id: index + 1, status: "complete", active: index === 0, lastAccessed: index, ...tab }));
  const log = [];
  const find = id => tabs.find(tab => tab.id === id);
  const visit = (tab, url) => Object.assign(tab, { url, since: time, own: true });
  const browser = {
    tabs: {
      query: async ({ url }) => tabs.filter(tab => tab.url.startsWith(url.replace("*://", "https://").replace("/*", "/"))).map(tab => ({ ...tab })),
      create: async ({ url, active }) => { const tab = visit({ id: 100 + log.length, active }, url); tabs.push(tab); log.push("open " + url); return { ...tab }; },
      update: async (id, { url }) => { log.push("go " + url); visit(find(id), url); },
      get: async id => { const tab = find(id); if (!tab) throw new Error("No tab"); return { ...tab, status: tab.own && time - tab.since < slow ? "loading" : "complete" }; },
      remove: async id => { log.push("close"); tabs.splice(tabs.indexOf(find(id)), 1); }
    },
    scripting: { executeScript: async ({ target: { tabId } }) => {
      const tab = find(tabId);
      if (tab.own && time - tab.since < slow) return new Promise(() => {});
      const shown = tab.shows ?? site[tab.url];
      const result = typeof shown === "function" ? shown(time - tab.since) : shown;
      if (!result) throw new Error("Error page");
      return [{ result }];
    } }
  };
  const saves = [];
  const wait = ms => new Promise(resolve => setImmediate(() => { if (ms < 3000) { time += ms; onTick({ time, tabs, find }); } resolve(); }));
  const loader = createPageLoader({ browser, wait, now: () => time, log: {}, save: async capture => { saves.push(capture); return { ok: true, saved: true, undo: "u", strip: { kind: "done" } }; } });
  return { tabs, log, saves, load: loader.load };
}

const classes = { status: "ok", term: "263", text: "x", titles: {} };
const results = { status: "ok", kind: "results", attempts: [] };

test("a page that is open already is read where it is", async () => {
  const { load, log, saves } = world({ open: [{ url: U + "Student/Other.aspx", shows: link(HOME) }, { url: HOME, shows: classes }] });
  assert.deepEqual(await load("classes"), { ok: true, saved: true, undo: "u", strip: { kind: "done" }, status: "ok", capture: { term: "263", text: "x", titles: {} } });
  assert.deepEqual([log, saves.length], [[], 1]);
});

test("signed in on another page: UCAM's own menu link is opened in a new tab, read and closed", async () => {
  const { load, log, tabs } = world({ open: [{ url: HOME, shows: link(RESULTS) }], site: { [RESULTS]: results }, slow: 900 });
  assert.equal((await load("results")).status, "ok");
  assert.deepEqual(log, ["open " + RESULTS, "close"]);
  assert.deepEqual([tabs.length, tabs[0].url], [1, HOME], "the student's tab stays where it was");
});

test("no UCAM tab: its first page is opened, and the menu there leads on", async () => {
  const { load, log } = world({ site: { [U]: link(RESULTS), [RESULTS]: results } });
  assert.equal((await load("results")).status, "ok");
  assert.deepEqual(log, ["open " + U, "go " + RESULTS, "close"]);
  const direct = world({ site: { [U]: classes } });
  assert.deepEqual([(await direct.load("classes")).status, direct.log], ["ok", ["open " + U, "close"]]);
});

test("not signed in: the sign-in page stays open, nothing is saved, and a second press does not open another one", async () => {
  const { load, log, saves, tabs } = world({ site: { [U]: { status: "signed-out" } } });
  const first = await load("results");
  assert.deepEqual(first, { ok: true, status: "signed-out", tabId: tabs[0].id });
  tabs[0].shows = { status: "signed-out" };
  assert.deepEqual(await load("results"), first);
  assert.deepEqual([log, saves], [["open " + U], []]);
});

test("a sign-in that ran out: the link leads to the sign-in page", async () => {
  const { load, log, tabs } = world({ open: [{ url: HOME, shows: link(RESULTS) }], site: { [RESULTS]: { status: "signed-out" } } });
  assert.deepEqual(await load("results"), { ok: true, status: "signed-out", tabId: tabs[1]?.id ?? 100 });
  assert.deepEqual(log, ["open " + RESULTS]);
});

test("an old sign-in page in one tab does not hide that another tab is signed in", async () => {
  const { load } = world({ open: [{ url: HOME, shows: link(RESULTS) }, { url: U, shows: { status: "signed-out" } }], site: { [RESULTS]: results } });
  assert.equal((await load("results")).status, "ok");
});

test("an open page without the table is opened again before the student hears that nothing is there", async () => {
  const empty = { status: "empty", link: RESULTS };
  const fresh = world({ open: [{ url: RESULTS, shows: empty }], site: { [RESULTS]: results } });
  assert.deepEqual([(await fresh.load("results")).status, fresh.log], ["ok", ["open " + RESULTS, "close"]]);
  const still = world({ open: [{ url: RESULTS, shows: empty }], site: { [RESULTS]: empty } });
  assert.deepEqual([await still.load("results"), still.log.at(-1)], [{ ok: true, status: "empty", tabId: undefined }, "close"]);
});

test("a table that comes after the page is waited for", async () => {
  const exam = { status: "ok", kind: "exams", records: {}, skipped: 0 };
  const { load } = world({ site: { [EXAMS]: ms => ms < 2000 ? { status: "empty" } : exam } });
  assert.equal((await load("exams")).status, "ok");
});

test("no answer, no connection, no such page and a page the student closed", async () => {
  const slow = world({ site: { [U]: classes }, slow: 60_000 });
  const late = await slow.load("classes");
  assert.deepEqual([late.status, typeof late.tabId, slow.log], ["slow", "number", ["open " + U]]);
  const offline = world();
  assert.deepEqual([(await offline.load("classes")).status, offline.log.at(-1)], ["failed", "close"]);
  const loops = world({ site: { [U]: link(RESULTS), [RESULTS]: link(RESULTS) } });
  assert.deepEqual([(await loops.load("results")).status, loops.log], ["other-page", ["open " + U, "go " + RESULTS, "close"]]);
  const closed = world({ site: { [U]: { status: "other-page" } }, onTick: ({ time, tabs }) => { if (time >= 600) tabs.length = 0; } });
  assert.equal((await closed.load("classes")).status, "closed");
});

test("a tab the student moved to is not closed, and a sleeping tab is not asked", async () => {
  const { load, log } = world({ site: { [U]: { status: "other-page" } }, onTick: ({ tabs }) => { tabs[0].active = true; } });
  await load("results");
  assert.deepEqual(log, ["open " + U]);
  const asleep = world({ open: [{ url: HOME, shows: classes, discarded: true }], site: { [U]: classes } });
  await asleep.load("classes");
  assert.deepEqual(asleep.log, ["open " + U, "close"]);
});

test("only the four pages, and an empty table saves nothing", async () => {
  assert.deepEqual(await world().load("constructor"), { ok: false });
  const loader = createPageLoader({ save: async () => ({ ok: false, empty: true }), wait: async () => {}, log: {},
    browser: { tabs: { query: async () => [{ id: 1, url: HOME }] }, scripting: { executeScript: async () => [{ result: classes }] } } });
  assert.deepEqual(await loader.load("classes"), { ok: true, status: "empty" });
});

/* ---------- What is looked at ---------- */

const page = (name, href, links = [], signIn = false) => {
  const { doc, read } = fakePage(name ? fixture(name) : "", href);
  const all = doc.querySelectorAll;
  return { read, doc: { ...doc, querySelector: selector => signIn && selector.includes("password") ? {} : null,
    querySelectorAll: selector => selector === "a[href]" ? links.map(address => ({ href: address })) : all(selector) } };
};

test("on any other page of UCAM only the address of the menu link is taken, and no text is read", () => {
  const home = page("ucam-home.html", HOME, ["https://example.com/StudentCourseHistory.aspx", RESULTS]);
  assert.deepEqual([lookAt(home.doc, "results"), home.read], [link(RESULTS), []]);
  assert.deepEqual(lookAt(page("", U, [], true).doc, "results"), { status: "signed-out" });
  assert.deepEqual(lookAt(page("", U + "x.aspx").doc, "plan"), { status: "other-page" });
});

test("the wanted page is read, also UCAM's home page at the bare address", () => {
  assert.equal(lookAt(page("ucam-home.html", HOME).doc, "classes").status, "ok");
  assert.equal(lookAt(page("ucam-home.html", U).doc, "classes").status, "ok");
  assert.deepEqual(lookAt(page("", RESULTS).doc, "results"), { status: "empty", link: RESULTS });
  const exam = lookAt(page("examcon.html", EXAMS).doc, "exams", {});
  assert.deepEqual([exam.status, exam.kind, exam.records.exams.length], ["ok", "exams", 3]);
  assert.equal(lookAt(page("", EXAMS, [], true).doc, "exams", {}).status, "signed-out");
});

/* ---------- Words ---------- */

test("signed out: where to sign in, and where to press then", () => {
  const steps = (...more) => loadProblem(...more).steps[1];
  assert.equal(steps("classes", "signed-out"), "Then press “Save my classes” above your class routine on that page.");
  assert.equal(steps("exams", "signed-out", { stays: false }), "Then press “Save my exams” above your exam routine on that page.");
  assert.equal(steps("results", "signed-out"), "Come back to this page and press “Save my results” again.");
  assert.equal(steps("classes", "signed-out", { stays: false, strips: false }), "Come back to the extension and press “Save my classes” again.");
  assert.deepEqual(loadProblem("plan", "signed-out").button, { label: "Sign in to UCAM", act: "tab" });
});

test("every page has a text for every outcome", () => {
  for (const name of Object.keys(UIU_PAGES)) {
    assert.ok(saveLabel(name) && waitText(name) && loadText(name));
    for (const status of ["signed-out", "slow", "closed", "no-access", "other-page", "empty", "not-found", "failed"]) {
      const { text, steps, button } = loadProblem(name, status);
      assert.ok(text && !/undefined/.test([text, ...steps, button?.label].join()), name + " " + status);
    }
  }
});
