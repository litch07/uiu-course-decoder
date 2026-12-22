import assert from "node:assert/strict";
import test from "node:test";
import { testService } from "./helpers.js";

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
  assert.equal(state.updateNotice, undefined);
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

test("refuses an update that would create a cycle with a saved prerequisite", async () => {
  const { send, remote, state } = testService({ userCourses: { [first]: reversed } }, { bundled });
  await remote.publish(linked);
  const result = await send(manual);
  assert.equal(result.ok, false);
  assert.match(result.error, /prerequisite cycle/i);
  assert.equal(state.remoteCourses, undefined);
  assert.deepEqual(state.userCourses[first], reversed);
});

test("refuses an Undo that would create a cycle with a later edit", async () => {
  const { send, updates, remote } = testService({}, { bundled: linked });
  await remote.publish(bundled);
  await updates.check();
  const edited = await send({ type: "EDIT_COURSE", code: first, previous: { ...bundled[first] }, incoming: reversed });
  // The bundled rule for the second course still applies until the shared catalog lists its own.
  assert.equal(edited.ok, false);
  const clear = { ...bundled, [second]: { name: "Second course", prerequisites: ["None"] } };
  await remote.publish(clear);
  await updates.check();
  assert.equal((await send({ type: "EDIT_COURSE", code: first, previous: { ...bundled[first] }, incoming: reversed })).ok, true);
  const result = await send(undo);
  assert.equal(result.ok, false);
  assert.match(result.validationError, /cycle/);
});

test("applies an update when a prerequisite is already in Trash", async () => {
  const { updates, remote, state } = testService({ softDeletedCourses: [first] }, { bundled: linked });
  await remote.publish({ ...linked, [second]: { ...linked[second], credits: 3 } });
  assert.equal((await updates.check()).changed, 1);
  assert.equal(state.courses[second].credits, 3);
  assert.equal(state.courses[first], undefined);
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

test("ignores data files it does not know", async () => {
  const { updates, remote } = testService({}, { bundled });
  await remote.publish(linked);
  const meta = JSON.parse(remote.files["data/meta.json"]);
  meta.files["data/programs.json"] = { sha256: "0".repeat(64), bytes: 10 };
  remote.files["data/meta.json"] = JSON.stringify(meta);
  assert.equal((await updates.check()).ok, true);
  assert.deepEqual(remote.requests, ["data/meta.json", "courses.json"]);
});
