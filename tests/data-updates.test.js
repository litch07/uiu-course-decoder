import assert from "node:assert/strict";
import test from "node:test";
import { banner } from "../src/shared/data-feed.js";
import { fallCalendar, testService } from "./helpers.js";

const first = "CSE 9100";
const second = "CSE 9200";
const bundled = { [first]: { name: "First course", credits: 3 }, [second]: { name: "Second course" } };
const linked = { ...bundled, [second]: { name: "Second course", prerequisites: [first] } };
const reversed = { ...bundled[first], prerequisites: [second] };
const manual = { type: "CHECK_FOR_UPDATES" };
const undo = { type: "UNDO_UPDATE" };
const myCourses = { courseRecords: { order: [second], courses: {} } };

test("installs a new catalog, tells the student about their courses, and skips the download next time", async () => {
  const { updates, remote, state } = testService(myCourses, { bundled });
  await remote.publish(linked);
  assert.deepEqual(await updates.check(), { ok: true, changed: 1 });
  assert.deepEqual(state.courses[second].prerequisites, [first]);
  assert.deepEqual(state.updateNotice.update, { changed: 1, mine: [{ code: second, fields: ["prerequisites"] }], calendar: [], seen: false });
  assert.equal(state.dataFeed.checkedAt, 1000);
  assert.equal(state.catalogBackup.updated, 1);
  assert.deepEqual(await updates.check(), { ok: true, changed: 0 });
  assert.deepEqual(remote.requests, ["data/meta.json", "courses.json", "data/meta.json"]);
});

test("refuses a file that does not match its checksum and keeps the current catalog", async () => {
  const { send, remote, state } = testService({}, { bundled });
  await remote.publish(linked);
  remote.files["courses.json"] = remote.files["courses.json"].replace("Second", "Broken");
  const result = await send(manual);
  assert.equal(result.ok, false);
  assert.match(result.error, /checksum/);
  assert.match(state.dataFeed.error, /checksum/);
  assert.equal(state.dataFeed.checkedAt, 0);
  assert.equal(state.remoteCourses, undefined);
  assert.equal(state.updateNotice.update, null);
  await remote.publish(linked);
  assert.equal((await send(manual)).ok, true);
  assert.equal(state.dataFeed.error, "", "a later check that works clears the error");
});

test("refuses a catalog with the right checksum but broken records", async () => {
  const { updates, remote, state } = testService({}, { bundled });
  await remote.publish({ [first]: { name: "", credits: -1 } });
  assert.equal((await updates.check()).ok, false);
  assert.equal(state.remoteCourses, undefined);
});

test("Undo restores the earlier catalog, and only a newer version or Check now replaces it", async () => {
  const { send, updates, remote, state } = testService(myCourses, { bundled });
  await remote.publish(linked);
  await updates.check();
  assert.equal((await send(undo)).ok, true);
  assert.equal(state.courses[second].prerequisites, undefined);
  assert.equal(state.updateNotice.update, null);
  assert.equal((await send(undo)).ok, false, "there is one step of Undo");
  assert.equal((await updates.check()).changed, 0, "the automatic check leaves an undone version alone");
  assert.equal(state.courses[second].prerequisites, undefined);
  assert.equal((await send(manual)).changed, 1, "Check now installs it again");
  await send(undo);
  await remote.publish({ ...linked, "CSE 9300": { name: "Third course" } });
  assert.equal((await updates.check()).changed, 2, "a newer version installs automatically");
  assert.deepEqual(state.dataFeed.undone, {});
});

test("Undo goes back one version, not to the bundled catalog", async () => {
  const { send, updates, remote, state } = testService({}, { bundled });
  await remote.publish(linked);
  await updates.check();
  const earlier = state.dataFeed.files["courses.json"];
  await remote.publish({ ...linked, [first]: { ...bundled[first], credits: 4 } });
  await updates.check();
  await send(undo);
  assert.equal(state.courses[first].credits, 3);
  assert.deepEqual(state.courses[second].prerequisites, [first]);
  assert.equal(state.dataFeed.files["courses.json"], earlier);
});

test("keeps the student's edits on top, and Undo brings back an edit the update made unnecessary", async () => {
  const userCourses = { [first]: { name: "My title", credits: 3 }, [second]: { name: "Second course", prerequisites: [first] } };
  const { send, updates, remote, state } = testService({ userCourses }, { bundled });
  await remote.publish({ ...linked, [first]: { name: "New title", credits: 3 } });
  await updates.check();
  assert.equal(state.courses[first].name, "My title");
  assert.deepEqual(Object.keys(state.userCourses), [first]);
  await send(undo);
  assert.deepEqual(Object.keys(state.userCourses).sort(), [first, second]);
  assert.deepEqual(state.courses[second].prerequisites, [first]);
});

test("a saved prerequisite that goes in a circle with an update gives way, and Undo brings it back", async () => {
  const edit = { ...reversed, name: "My title" };
  const { send, remote, state } = testService({ userCourses: { [first]: edit } }, { bundled });
  await remote.publish(linked);
  assert.deepEqual(await send(manual), { ok: true, changed: 1 });
  assert.deepEqual([state.courses[first].name, state.courses[first].prerequisites], ["My title", []]);
  assert.deepEqual(state.courses[second].prerequisites, [first]);
  assert.match(banner(state.updateNotice).text, /^CSE 9100: your own prerequisites would now lead back/);
  assert.equal((await send(undo)).ok, true);
  assert.deepEqual(state.userCourses[first], edit);
  assert.equal(state.courses[second].prerequisites, undefined);
});

test("refuses an Undo that does not fit a later edit", async () => {
  const { send, updates, remote, state } = testService({}, { bundled: linked });
  await remote.publish(bundled);
  await updates.check();
  assert.equal((await send({ type: "EDIT_COURSE", code: first, previous: bundled[first], incoming: reversed })).ok, true);
  const result = await send(undo);
  assert.equal(result.ok, false);
  assert.match(result.validationError, /Undo does not fit your own courses.*Circular prerequisites/);
  assert.deepEqual(state.courses[first].prerequisites, [second]);
});

test("applies an update that needs a course in Trash or a deleted one", async () => {
  for (const key of ["softDeletedCourses", "hardDeletedCourses"]) {
    const { updates, remote, state } = testService({ [key]: [first] }, { bundled });
    await remote.publish({ ...linked, "CSE 9300": { name: "Third course", prerequisites: [first] } });
    assert.deepEqual(await updates.check(), { ok: true, changed: 2 });
    assert.deepEqual(state.courses[second].prerequisites, [first]);
    assert.equal(state.courses[first], undefined);
  }
});

test("applies an update that removes a course the student's own course needs", async () => {
  const { updates, remote, state } = testService({ userCourses: { "OWN 1000": { name: "Mine", prerequisites: [first] } } }, { bundled });
  await remote.publish({ [second]: bundled[second] });
  assert.equal((await updates.check()).ok, true);
  assert.deepEqual(Object.keys(state.courses).sort(), [second, "OWN 1000"]);
});

test("courses and details that were removed online are removed here", async () => {
  const { updates, remote, state } = testService(myCourses, { bundled: { ...linked, "CSE 9300": { name: "Third course" } } });
  await remote.publish(bundled);
  assert.equal((await updates.check()).changed, 2);
  assert.equal(state.courses["CSE 9300"], undefined);
  assert.equal(state.courses[second].prerequisites, undefined);
  assert.deepEqual(state.updateNotice.update.mine, [{ code: second, fields: ["prerequisites"] }]);
});

/** The data files of a package with this catalog. */
async function packageWith(catalog, updated, calendars = {}) {
  const { remote } = testService();
  await remote.publish(catalog, { updated, calendars: { "data/programs.json": {}, "data/offerings.json": {}, ...calendars } });
  return remote.files;
}

test("a newer package replaces older downloads, and an older one does not", async () => {
  const old = { remoteCourses: { [first]: { name: "Version 2 title" } }, programData: { programs: { x: 1 } }, catalogBackup: { remote: {} } };
  const { updates, service, remote, state } = testService(old, { bundled: linked, packaged: await packageWith(linked, "2027-01-05") });
  await updates.usePackaged();
  await service.rebuild();
  assert.deepEqual([state.remoteCourses, state.programData, state.catalogBackup], [{}, {}, null]);
  assert.equal(state.courses[first].name, "First course");
  await remote.publish(linked);
  assert.deepEqual(await updates.check(), { ok: true, changed: 0 });
  assert.deepEqual(remote.requests, ["data/meta.json"], "the packaged catalog is not downloaded again");
  await remote.publish(bundled);
  await updates.check();
  assert.deepEqual([state.dataFeed.updated, state.updateNotice.update.changed], ["2027-01-10", 1]);
  await updates.usePackaged();
  assert.equal(state.courses[second].prerequisites, undefined);
  assert.notDeepEqual(state.remoteCourses, {});
  await remote.publish(linked, { updated: "2027-01-01" });
  assert.deepEqual(await updates.check(), { ok: true, changed: 0 }, "an older list from a cache is left alone");
});

test("the calendars in the package are there without a download, until newer ones are published", async () => {
  const fall = fallCalendar();
  const path = "data/calendar/263-ug.json";
  const calendars = { [path]: fall, "data/calendar/263-grad.json": { ...fall, audience: "grad" } };
  const packaged = await packageWith(linked, "2027-01-05", calendars);
  const { updates, remote, state } = testService({}, { bundled: linked, packaged });
  await updates.usePackaged();
  assert.deepEqual(state.academicCalendars, { 263: fall });
  assert.equal(state.updateNotice, undefined, "the first calendar is not news");

  // What happened before the release: the list on GitHub was older and had no calendars.
  await remote.publish(linked, { updated: "2027-01-02" });
  assert.equal((await updates.check()).ok, true);
  assert.deepEqual(state.academicCalendars, { 263: fall });

  // Installed by an earlier build of the same day, which had no calendars.
  Object.assign(state, { academicCalendars: {}, dataFeed: { ...state.dataFeed, files: {} } });
  delete remote.files["data/meta.json"];
  assert.equal((await updates.check()).ok, false);
  assert.deepEqual(state.academicCalendars, { 263: fall }, "also while GitHub cannot be reached");
  state.studentProfile = { program: "MBA-211" };
  await updates.check();
  assert.equal(state.academicCalendars["263"].audience, "grad");
  state.studentProfile = {};

  const revised = { ...fall, revised: "2026-12-30" };
  await remote.publish(linked, { calendars: { [path]: revised } });
  await updates.check();
  await updates.usePackaged();
  assert.deepEqual(state.academicCalendars, { 263: revised }, "a newer download stays");
  await remote.publish(linked, { updated: "2027-03-05" });
  await updates.check();
  await updates.usePackaged();
  assert.deepEqual(state.academicCalendars, {}, "a calendar deleted after its trimester does not come back");
});

test("a version the student undid does not come back with the package", async () => {
  const later = { ...bundled, [first]: { ...bundled[first], credits: 4 } };
  const setup = testService({}, { bundled: linked, packaged: await packageWith(linked, "2027-02-01") });
  await setup.remote.publish(later);
  await setup.updates.check();
  await setup.remote.publish(linked, { updated: "2027-01-20" });
  await setup.updates.check();
  await setup.send(undo);
  await setup.updates.usePackaged();
  await setup.service.rebuild();
  assert.equal(setup.state.courses[first].credits, 4);
  assert.equal((await setup.updates.check()).changed, 0);
});

test("says nothing about general changes right after installing, and does later", async () => {
  const { updates, remote, state } = testService({}, { bundled });
  await remote.publish(linked);
  await updates.check();
  assert.equal(state.updateNotice.update, null);
  await remote.publish({ ...linked, "CSE 9300": { name: "Third course" } });
  await updates.check();
  assert.deepEqual(state.updateNotice.update, { changed: 1, mine: [], calendar: [], seen: false });
});

test("shows an announcement once, until the student closes it", async () => {
  const announcement = { id: "a1", text: "Spring calendar is out.", until: "2999-01-01" };
  const { send, updates, remote, state } = testService({}, { bundled });
  await remote.publish(bundled, { announcement });
  await updates.check();
  assert.equal(state.updateNotice.announcement.text, announcement.text);
  await send({ type: "ANSWER_BANNER", action: "dismiss" });
  await updates.check();
  assert.equal(state.updateNotice.announcement.dismissed, true);
  await remote.publish(bundled, { announcement: { ...announcement, id: "a2" } });
  await updates.check();
  assert.equal(state.updateNotice.announcement.dismissed, false);
  await remote.publish(bundled);
  await updates.check();
  assert.equal(state.updateNotice.announcement, null);
});

test("shares one running check and reports a failed one", async () => {
  const { updates, remote, state } = testService({}, { bundled });
  const [a, b] = await Promise.all([updates.check(), updates.check({ manual: true })]);
  assert.equal(a, b);
  assert.equal(a.ok, false);
  assert.deepEqual(remote.requests, ["data/meta.json"]);
  assert.equal(state.dataFeed.error, "HTTP 404");
});

test("downloads the programs and offerings when they changed", async () => {
  const programs = { "BSCSE-current": { categories: [{ name: "Core", courses: [first] }], plan: [[first]] }, "NEW-1": { categories: [] } };
  const offerings = { "BSCSE-current": { term: "271", complete: true, courses: [first] } };
  const { updates, remote, state } = testService({}, { bundled });
  const publish = () => remote.publish(linked, { calendars: { "data/programs.json": programs, "data/offerings.json": offerings } });
  await publish();
  assert.equal((await updates.check()).ok, true);
  assert.deepEqual(Object.keys(state.programData.programs), ["BSCSE-current"], "a program this version does not know is left out");
  assert.deepEqual(state.programData.offerings, offerings);
  remote.requests.length = 0;
  await updates.check();
  assert.deepEqual(remote.requests, ["data/meta.json"]);
  offerings["BSCSE-current"].courses = [first, second];
  await publish();
  await updates.check();
  assert.deepEqual(remote.requests, ["data/meta.json", "data/meta.json", "data/offerings.json"]);
  assert.deepEqual(state.programData.offerings["BSCSE-current"].courses, [first, second]);
  remote.files["data/offerings.json"] = "{}";
  offerings["BSCSE-current"].term = "272";
  await publish();
  remote.files["data/offerings.json"] += " ";
  assert.equal((await updates.check()).ok, false, "a file that does not match its checksum is refused");
  assert.equal(state.programData.offerings["BSCSE-current"].term, "271");
});

test("one bad file does not hold back the others", async () => {
  const offerings = { "BSCSE-current": { term: "271", complete: true, courses: [first] } };
  const { updates, remote, state } = testService({}, { bundled });
  await remote.publish({ [first]: { name: "" } }, { calendars: { "data/offerings.json": offerings },
    announcement: { id: "a1", text: "Hello", until: "2999-01-01" } });
  assert.equal((await updates.check()).ok, false);
  assert.match(state.dataFeed.error, /Course name is required/);
  assert.deepEqual([state.dataFeed.checkedAt, state.dataFeed.updated], [0, ""]);
  assert.deepEqual(state.programData.offerings, offerings);
  assert.equal(state.updateNotice.announcement.text, "Hello");
});

test("checks again when something changed during a check", async () => {
  const { updates, remote } = testService({}, { bundled });
  await remote.publish(bundled);
  await Promise.all([updates.check(), updates.check({ again: true }), updates.check()]);
  assert.equal(remote.requests.filter(path => path === "data/meta.json").length, 2);
});

test("ignores data files it does not know", async () => {
  const { updates, remote } = testService({}, { bundled });
  await remote.publish(linked);
  const meta = JSON.parse(remote.files["data/meta.json"]);
  meta.files["data/later.json"] = { sha256: "0".repeat(64), bytes: 10 };
  remote.files["data/meta.json"] = JSON.stringify(meta);
  assert.equal((await updates.check()).ok, true);
  assert.deepEqual(remote.requests, ["data/meta.json", "courses.json"]);
});
