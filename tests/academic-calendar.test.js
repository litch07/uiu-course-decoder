import assert from "node:assert/strict";
import test from "node:test";
import { readCalendarText, revisionDate } from "../scripts/calendar-text.js";
import {
  calendarChanges, calendarNews, calendarVersion, checkCalendar, cleanCalendars, listedDates, calendarChoices, dayInfo, dayNote, eventDates, eventRow, isFullCalendar, mergeNews, newsText, pickCalendar, upcomingEvents
} from "../src/shared/academic-calendar.js";
import { cleanRecord } from "../src/shared/course-records.js";
import { pageClass } from "../src/shared/page-class.js";
import { classClashes, classesOn, nextClass, nextClassTime, placeLabel, weekOf, withLanes } from "../src/shared/timetable.js";
import { fallCalendar, fixture, testService } from "./helpers.js";

const fall = fallCalendar();
const note = date => dayNote(dayInfo(fall, date));
const courses = {
  "CSE 3711": cleanRecord({ section: "E", meetings: [{ day: "Sat", start: 831, end: 910, room: "328" }, { day: "Tue", start: 831, end: 910, room: "330" }] }),
  "CSE 3421": cleanRecord({ section: "B", meetings: [{ day: "Sun", start: 510, end: 590, room: "501" }, { day: "Wed", start: 510, end: 590, room: "501" }] })
};
const codes = date => classesOn(courses, date, fall).map(item => item.code);
const read = text => readCalendarText(text, { term: "263", audience: "ug", source: "x" });

test("importer: reads UIU's Fall 2026 calendar", () => {
  const { calendar, problems, notes } = read(fixture("calendar-263-ug.txt"));
  assert.deepEqual(problems, []);
  assert.deepEqual(notes, ['Unknown kind of event, shown as it is: "Open Day Orientation" (2026-10-26)', "Dec 25, 2027 is not a Fri. Read as 2026."]);
  const event = title => calendar.events.find(item => item.title.includes(title));
  assert.equal(event("Christmas").from, "2026-12-25");
  assert.deepEqual([event("Midterm").from, event("Midterm").to], ["2026-12-05", "2026-12-12"]);
  assert.deepEqual([event("Final exam").from, event("Final exam").to], ["2027-01-25", "2027-02-01"]);
  assert.match(event("1st Installment").note, /40%.*this date\. For 252 and onwards/);
  assert.equal(event("Spring 2027").from, "2027-02-09");
  assert.equal(calendar.events.filter(item => item.from === "2026-11-09").length, 3);
});

test("importer: date styles, moon footnote and lines it cannot use", () => {
  const rows = extra => `Aug 8, 2026\tSat\t\nClasses Begin\n\nDec 19, 2026 - Jan 5, 2027\tSat - Tue\t\nFinal Exam & Oral Assessment\n\n${extra}`;
  const { calendar, notes } = read(rows("Aug 26, 2026\tWed\t\nHoliday: Eid-e-Miladunnabi**\n\n** Subject to the appearance of the moon.\nSomething new"));
  assert.deepEqual(calendar.events.map(({ from, to }) => [from, to]), [["2026-08-08", undefined], ["2026-08-26", undefined], ["2026-12-19", "2027-01-05"]]);
  assert.equal(calendar.events[1].tentative, true);
  assert.deepEqual(notes, ['Not used: "Something new"']);
  assert.match(read(rows("Aug 27, 2026\tMon\t\nHoliday: Test")).problems[0], /is not a Mon\. Check it/);
  assert.throws(() => read("Aug 8, 2026\tSat\t\nClasses Begin"), /no "final" event/);
});

test("importer: what could move a class day is a problem, not a note", () => {
  const rows = extra => `Aug 8, 2026\tSat\t\nClasses Begin\n\n${extra}\n\nDec 19- 27 2026\tSat - Sun\t\nFinal Exam`;
  const { calendar, problems } = read(rows("Oct 5, 2026\tMon\t\nClasses end at noon\n\nOct 6, 2026\tTue\t\nMake-up class (Saturday)\n\nOct 7, 2026\tWed\t\nMake-up class: Regular Tuesday Classes\n\nOct 8 - 9, 2026\tThu - Fri\t\nTrimester break (University will remain closed)"));
  assert.deepEqual(problems, ['Unknown kind of event, shown as it is: "Classes end at noon" (2026-10-05)']);
  assert.deepEqual(calendar.events.slice(2, 5).map(({ kind, runs }) => [kind, runs]), [["makeup", "Sat"], ["makeup", "Tue"], ["suspended", undefined]]);
  assert.equal(calendar.events.at(-1).to, "2026-12-27");
});

test("importer: reads the revision line of scanned PDFs", () => {
  assert.deepEqual(["Revised 0l - 24.10.26", "Revised (l) - May 12,2026", "Revised 0l -6.10.2026", "Revised Academic Calendar", "Revised 01-24.13.26"].map(revisionDate),
    ["2026-10-24", "2026-05-12", "2026-10-06", "", ""]);
});

test("calendar: Fall 2026 has no classes on Victory Day and Saturday's classes online on 31 December", () => {
  assert.deepEqual(codes("2026-12-16"), []);
  assert.equal(note("2026-12-16"), "No classes: Victory Day");
  assert.deepEqual(classesOn(courses, "2026-12-31", fall), [{ code: "CSE 3711", section: "E", start: 831, end: 910, room: "", online: true }]);
  assert.equal(note("2026-12-31"), "Saturday's classes, all online. No classes on campus");
  assert.deepEqual(codes("2026-12-17"), ["CSE 3421"]);
});

test("calendar: exam weeks, suspended days and days outside the trimester have no classes", () => {
  assert.deepEqual([codes("2026-10-25"), note("2026-10-25")], [[], "Classes begin on Tue, 27 Oct"]);
  assert.deepEqual([codes("2026-10-27"), note("2026-10-27")], [["CSE 3711"], ""]);
  assert.deepEqual([codes("2026-12-08"), note("2026-12-08")], [[], "No classes: Midterm exam"]);
  assert.equal(note("2027-01-23"), "No classes: suspended by UIU");
  assert.equal(note("2027-01-24"), "No classes: Shab-e-Barat");
  assert.equal(note("2027-01-30"), "No classes: Final exam");
  assert.deepEqual([codes("2027-02-02"), note("2027-02-02")], [[], "Fall 2026 is over"]);
  assert.deepEqual(classesOn(courses, "2026-12-16").map(item => item.code), ["CSE 3421"], "without a calendar it is a normal Wednesday");
});

test("timetable: the next class skips holidays and exams, and says when it is online", () => {
  const label = (month, day, hour) => {
    const next = nextClass(courses, new Date(2026, month - 1, day, hour), fall);
    return [nextClassTime(next), placeLabel(next)].filter(Boolean).join(" · ");
  };
  assert.equal(label(12, 15, 20), "Thu, 8:30 AM · Online");
  assert.equal(label(12, 30, 20), "Tomorrow, 1:51 PM · Online");
  assert.equal(label(12, 4, 9), "Sun, 13 Dec, 8:30 AM · Room 501", "the first class after the mid-terms");
  assert.equal(nextClass(courses, new Date(2027, 1, 3), fall), null);
  const page = pageClass(courses["CSE 3711"], "", new Date(2026, 11, 30, 20), fall);
  assert.deepEqual(page.next, { when: "Tomorrow, 1:51 PM", room: "", online: true });
});

test("timetable: weeks, overlapping classes and their columns", () => {
  assert.deepEqual(weekOf("2026-12-22"), ["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]);
  assert.deepEqual(weekOf("2026-12-19")[0], "2026-12-19");
  const meeting = (day, start, end) => ({ day, start, end });
  const list = {
    "A 1": cleanRecord({ meetings: [meeting("Sat", 500, 600), meeting("Tue", 500, 600)] }),
    "B 1": cleanRecord({ meetings: [meeting("Sat", 590, 700), meeting("Tue", 550, 650)] }),
    "C 1": cleanRecord({ meetings: [meeting("Sat", 700, 800), { room: "5" }] })
  };
  assert.deepEqual(classClashes(list), [{ codes: ["A 1", "B 1"], days: ["Sat", "Tue"] }]);
  const three = [[0, 60], [0, 30], [30, 90], [60, 90], [70, 100], [100, 120]].map(([start, end]) => ({ start, end }));
  assert.deepEqual(withLanes(three).map(({ lane, lanes }) => [lane, lanes]), [[0, 3], [1, 3], [1, 3], [0, 3], [2, 3], [0, 1]]);
  const lanes = withLanes(classesOn(list, "2026-12-19"));
  assert.deepEqual(lanes.map(({ code, lane, lanes }) => [code, lane, lanes]), [["A 1", 0, 2], ["B 1", 1, 2], ["C 1", 0, 1]]);
});

test("calendar: picks the student's trimester, lists what is ahead and finds changes", () => {
  const spring = { ...fall, term: "271", events: [{ from: "2027-02-09", kind: "classes-begin", title: "Classes Begin" },
    { from: "2027-05-01", to: "2027-05-08", kind: "final", title: "Final Exam" }] };
  const both = { 263: fall, 271: spring };
  assert.equal(pickCalendar(both, "271").term, "271");
  assert.equal(pickCalendar(both, "", "", "2026-12-22").term, "263");
  assert.equal(pickCalendar(both, "", "", "2027-02-02").term, "271");
  assert.equal(pickCalendar(both, "", "", "2028-01-01").term, "271");
  assert.equal(pickCalendar({}, ""), null);
  assert.equal(pickCalendar({ 263: fall }, "", "", "2027-02-05"), fall, "over until the next trimester begins");
  assert.equal(pickCalendar({ 263: fall }, "", "", "2027-02-09"), null);
  assert.deepEqual(upcomingEvents(fall, "2027-01-31").map(event => event.kind), ["final", "grades", "next-term"]);
  assert.equal(eventRow(fall.events.find(event => event.kind === "grades")).tag, "Grades");
  assert.equal(eventDates(fall.events.find(event => event.kind === "midterm")), "Sat, 5 Dec – Sat, 12 Dec");

  const moved = { ...fall, events: fall.events.map(event => event.kind === "final" ? { ...event, to: "2027-02-02" } : event) };
  assert.deepEqual(calendarChanges(fall, moved, "2026-12-22"), ["Final exam"]);
  assert.deepEqual(calendarChanges(fall, moved, "2027-03-01"), [], "past events are not news");
  assert.deepEqual(calendarChanges(fall, fall, "2026-12-22"), []);
});

test("calendar: a row of dates has the day, the kind of event and how long it runs", () => {
  assert.deepEqual(eventRow({ from: "2026-12-05", to: "2026-12-12", kind: "midterm", title: "Mid-Term Exam" }),
    { day: "5 Dec", weekday: "Sat", title: "Mid-Term Exam", tag: "Exam", tone: "warning", detail: "Until Sat, 12 Dec" });
  const holiday = eventRow({ from: "2026-12-16", kind: "holiday", title: "Holiday: Victory Day" });
  assert.deepEqual([holiday.title, holiday.tag, holiday.detail], ["Victory Day", "Holiday", ""], "the tag says Holiday already");
  const deadline = eventRow({ from: "2027-01-13", kind: "deadline", title: "Last date", note: "A fine follows." });
  assert.deepEqual([deadline.tag, deadline.detail], ["Deadline", "A fine follows."]);
  assert.equal(eventRow({ from: "2026-10-26", kind: "other", title: "Open Day" }).tag, "");
});

test("calendar: no classes before a trimester whose calendar is not published yet", () => {
  const noteOf = (calendar, date) => dayNote(dayInfo(calendar, date));
  const spring = pickCalendar({ 263: fall }, "271", "BSCSE-current");
  assert.equal(isFullCalendar(spring), false);
  assert.deepEqual(classesOn(courses, "2026-12-22", spring), []);
  assert.equal(noteOf(spring, "2026-12-22"), "Classes begin on Tue, 9 Feb");
  assert.deepEqual(upcomingEvents(spring, "2026-12-22").map(event => event.title), ["Spring 2027 classes begin"]);
  assert.equal(nextClass(courses, new Date(2026, 11, 22), spring), null);
  assert.equal(nextClass(courses, new Date(2027, 1, 8, 20), spring).date, "2027-02-09");
  assert.equal(noteOf(spring, "2027-03-02"), "");
  assert.equal(noteOf(spring, "2027-07-01"), "Spring 2027 is over");

  const unknown = pickCalendar({}, "271");
  assert.equal(noteOf(unknown, "2027-01-31"), "Spring 2027 has not started yet");
  assert.equal(classesOn(courses, "2027-02-02", unknown).length, 1);
  const summer = pickCalendar({ 263: fall }, "262");
  assert.deepEqual(["2026-05-31", "2026-06-01", "2026-10-26", "2026-10-27"].map(date => dayInfo(summer, date).kind), ["before", "", "", "after"]);
  assert.deepEqual(["2027-01-23", "2027-08-01"].map(date => dayInfo(pickCalendar({}, "271", "BPHARM"), date).kind), ["", "after"]);
  assert.deepEqual(classesOn(courses, "2026-12-22", null).length, 1, "without a trimester nothing can be said");
});

test("calendar: says which version is in use, and tells about new and revised ones", () => {
  const plain = { ...fall, revised: undefined };
  const spring = { ...fall, term: "271", revised: undefined };
  assert.equal(calendarVersion(fall), "Fall 2026, undergraduate. Revised by UIU on 24 Oct 2026.");
  assert.equal(calendarVersion({ ...plain, audience: "grad" }, "MBA-211"), "Fall 2026, graduate. UIU's main version, not revised.");
  assert.equal(calendarVersion(pickCalendar({}, "271")), "UIU's calendar for Spring 2027 is not here yet.");
  assert.equal(calendarVersion(pickCalendar({}, "263"), "", "2027-03-05"), "Fall 2026 is over, so its calendar is no longer here.");
  assert.match(calendarVersion(null, "BPHARM"), /B\.Pharm/);
  assert.throws(() => checkCalendar({ ...fall, revised: "24.10.26" }), /revision date/);

  const today = "2026-12-22";
  const news = (before, after) => calendarNews(before, after, today);
  assert.deepEqual(news({}, { 263: fall }), [], "the first download is not news");
  assert.deepEqual(news({ 263: { ...fall, audience: "grad" } }, { 263: fall }), [], "nor is another audience");
  assert.deepEqual(news({ 271: spring }, { 263: fall, 271: spring }), [], "nor an earlier trimester");
  assert.deepEqual(news({ 263: fall }, { 263: fall }), []);
  assert.equal(newsText(news({ 263: fall }, { 263: fall, 271: spring })), "UIU's academic calendar for Spring 2027 is here, with holidays, exam weeks and deadlines.");
  assert.equal(newsText(news({ 263: plain }, { 263: fall })), "UIU revised the Fall 2026 academic calendar on 24 Oct 2026. The dates ahead stay the same.");
  assert.deepEqual(calendarNews({ 263: plain }, { 263: fall }, "2027-06-01"), [], "a trimester that is over is not news");

  const moved = { ...fall, revised: "2027-01-05", events: fall.events.map(event => event.kind === "final" ? { ...event, to: "2027-02-02" } : event) };
  const revision = news({ 263: fall }, { 263: moved });
  assert.equal(newsText(revision), "UIU revised the Fall 2026 academic calendar on 5 Jan 2027: Final exam.");
  const merged = mergeNews(revision, [{ term: "263", isNew: false, revised: "", titles: ["Final exam", "Victory Day"] }, { term: "271", isNew: true, revised: "", titles: [] }]);
  assert.equal(newsText(merged), "UIU revised the Fall 2026 academic calendar on 5 Jan 2027: Final exam, Victory Day. " +
    "UIU's academic calendar for Spring 2027 is here, with holidays, exam weeks and deadlines.");
  assert.equal(newsText([{ ...revision[0], revised: "", titles: ["A", "B", "C"] }]), "The Fall 2026 academic calendar changed: A, B and 1 more.");
});

test("importer: reads the revision line of UIU's PDF", () => {
  assert.equal(fall.revised, "2026-10-24");
  const rows = "Aug 8, 2026\tSat\t\nClasses Begin\n\nDec 19, 2026\tSat\t\nFinal Exam\n\n";
  assert.equal(read(rows).calendar.revised, undefined);
  assert.equal(read(rows + "Revised 02-05.01.27").calendar.revised, "2027-01-05");
  assert.match(read(rows + "Revised 02-05.13.27").problems[0], /Could not read the date/);
});

test("calendar: broken stored calendars are left out", () => {
  assert.deepEqual(cleanCalendars(null), {});
  assert.deepEqual(cleanCalendars({ 263: fall, 271: fall, 281: { term: "281" }, x: null }), { 263: fall });
  assert.throws(() => checkCalendar({ ...fall, events: [{ from: "2026-13-01", kind: "holiday", title: "x" }] }), /not valid/);
});

test("updates: downloads the calendars of the student's audience and tells them about changes", async () => {
  const catalog = { "CSE 9100": { name: "First course", credits: 3 } };
  const { updates, send, remote, state } = testService({}, { bundled: catalog });
  const publish = events => remote.publish(catalog, { calendars: {
    "data/calendar/263-ug.json": { ...fall, events }, "data/calendar/263-grad.json": { ...fall, audience: "grad" }
  } });
  await publish(fall.events);
  assert.deepEqual(await updates.check(), { ok: true, changed: 0 });
  assert.equal(state.academicCalendars["263"].audience, "ug");
  assert.equal(state.updateNotice.update, null, "the first download is not a change");
  assert.ok(!remote.requests.includes("data/calendar/263-grad.json"));

  remote.requests.length = 0;
  await updates.check();
  assert.deepEqual(remote.requests, ["data/meta.json"], "unchanged files are not downloaded again");

  await publish(fall.events.map(event => ({ ...event, comment: "left out" })));
  await updates.check();
  remote.requests.length = 0;
  await updates.check();
  assert.deepEqual(remote.requests, ["data/meta.json"], "nor are files whose change does not matter here");

  await publish(fall.events.map(event => event.kind === "next-term" ? { ...event, from: "2999-02-10" } : event));
  assert.deepEqual(await updates.check(), { ok: true, changed: 0, calendar: true });
  assert.deepEqual(state.updateNotice.update, { changed: 0, mine: [], calendar: [{ term: "263", isNew: false, revised: "", titles: ["Spring 2027 classes begin"] }], seen: false });
  await send({ type: "UNDO_UPDATE" });
  assert.deepEqual(state.updateNotice.update.calendar[0].titles, ["Spring 2027 classes begin"]);

  state.studentProfile = { program: "MBA-211" };
  await updates.check();
  assert.equal(state.academicCalendars["263"].audience, "grad");
  assert.deepEqual(Object.keys(state.dataFeed.files).filter(path => path.includes("calendar")), ["data/calendar/263-grad.json"]);
  state.studentProfile = { program: "BPHARM" };
  await updates.check();
  assert.deepEqual(state.academicCalendars, {});
});

test("academic calendar: the trimesters to choose from, and what one that is over lists", () => {
  const spring = { ...fall, term: "271" };
  assert.deepEqual(calendarChoices({ 271: spring, 263: fall }, fall), [{ term: "263", text: "Fall 2026 (now)" }, { term: "271", text: "Spring 2027" }]);
  assert.deepEqual(calendarChoices({ 263: fall }, { term: "271", outline: true, events: [] }).map(({ text }) => text), ["Fall 2026", "Spring 2027 (now)"]);
  assert.deepEqual([calendarChoices({}, null), listedDates(null)], [[], { title: "Upcoming dates", events: [] }]);
  assert.equal(listedDates(fall, "2026-12-22").title, "Upcoming dates");
  assert.ok(listedDates(fall, "2026-12-22").events.length < fall.events.length);
  assert.deepEqual(listedDates(fall, "2028-01-01"), { title: "All dates", events: fall.events });
});
