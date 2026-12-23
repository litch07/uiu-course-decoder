import assert from "node:assert/strict";
import test from "node:test";
import { calendarEnd, calendarProblems, isExpired, readCalendarPage, readTitle } from "../scripts/calendar-page.js";
import { readCalendarText } from "../scripts/calendar-text.js";
import { commitMessage, planUpdate, problemReport } from "../scripts/calendar-update.js";
import { fallCalendar, fixture } from "./helpers.js";

const REVISED = "Revised 01-24.10.26";
const text = fixture("calendar-263-ug.txt").replace(/\r/g, "").replace(REVISED, "").trim();
const TITLE = "[Revised] Fall 2026 Trimester Undergraduate Programs";
const today = "2026-12-24";

/** One calendar the way UIU's page writes it. */
function item(title, source) {
  const at = source.search(/^\* /m);
  const rows = source.slice(0, at).trim().split(/\n+(?=[^\n]*\t)/).map(row => {
    const [head, ...events] = row.split(/\n+/);
    const [dates, days] = head.split("\t");
    return `<tr>\n<td>${dates}</td><td>${days}</td><td class="calender-details-table-content"><p>${events.join("</p>\n<p>")}</p></td></tr>`;
  });
  return `<div class="calender-item"><details><summary>${title}</summary><div class="description"><div class="calender-table"><table><tbody>${rows.join("\n")}
    </tbody></table></div><div class="calender-extra-details">${source.slice(at).split("\n").filter(Boolean).map(line => `<!-- wp:paragraph --><p><strong>${line.replaceAll("&", "&amp;")}</strong></p>`).join("")}</div>
    <div class="calender-links"><a href="https://www.uiu.ac.bd/a.pdf">Download PDF</a></div></div></details></div>`;
}

const page = (...items) => `<h2>Academic Calendar</h2>${items.join("")}<p>Exams and classes in the footer</p>`;
const inUse = { "263-ug": { text: `${text}\n${REVISED}\n`, calendar: fallCalendar() } };
const plan = (html, options) => planUpdate({ html, files: inUse, today, revisionLine: async () => "Revised 02 - 20.12.26", ...options });

test("calendar page: titles", () => {
  assert.deepEqual(readTitle(TITLE), { term: "263", audience: "ug", revised: true });
  assert.deepEqual(readTitle("Spring 2027 Trimester Graduate Programs"), { term: "271", audience: "grad", revised: false });
  assert.equal(readTitle("Spring 2026 Semester Bachelor of Pharmacy (B. Pharm)").audience, "");
  assert.equal(readTitle("Holiday list 2027"), null);
});

test("calendar page: gives the same calendar as the copied text", () => {
  const { calendars: [calendar], problems } = readCalendarPage(page(item(TITLE, text), item("Fall 2026 Semester Bachelor of Pharmacy", text)));
  assert.deepEqual([problems, calendar.pdf], [[], "https://www.uiu.ac.bd/a.pdf"]);
  assert.deepEqual(readCalendarText(`${calendar.text}${REVISED}`, { ...calendar, source: "x" }).calendar, fallCalendar());
});

test("calendar update: an unchanged page changes nothing", async () => {
  const { write, remove, problems } = await plan(page(item(TITLE, text)));
  assert.deepEqual([write, remove, problems], [{}, [], []]);
});

test("calendar update: a revision and a new trimester are published", async () => {
  const moved = text.replace("Dec 16, 2026\tWed", "Dec 17, 2026\tThu");
  const revision = await plan(page(item(TITLE, moved)));
  assert.deepEqual([Object.keys(revision.write), revision.problems], [["263-ug"], []]);
  const { calendar } = revision.write["263-ug"];
  assert.deepEqual([calendar.revised, calendar.events.find(event => /Victory/.test(event.title)).from], ["2026-12-20", "2026-12-17"]);
  assert.equal(commitMessage(revision, inUse), "Update academic calendars: update 263-ug");
  const again = await plan(page(item(TITLE, moved)), { files: revision.write });
  assert.deepEqual(again.write, {}, "the next day there is nothing left to do");
  assert.equal(commitMessage(await plan(page(item(TITLE, text)), { files: {} }), {}), "Update academic calendars: add 263-ug");
});

test("calendar update: anything unclear keeps the calendar in use and is reported", async () => {
  const cases = [
    [text.replace("Dec 16, 2026\tWed", "Dec 16, 2026\tMon"), /not a Mon/],
    [text.replace("Mid-Term Exam", "Mid-Term Assessment"), /0 events for the mid-term exam/],
    [text.replace("Final Exam", "Finals"), /no "final" event/],
    [text.replace("Holiday: Victory Day", "Campus closed for Victory Day"), /Unknown kind of event/]
  ];
  for (const [source, reason] of cases) {
    const { write, problems } = await plan(page(item(TITLE, source)));
    assert.deepEqual([write, problems.length], [{}, 1], String(reason));
    assert.match(problemReport(problems), reason);
  }
  const forced = await plan(page(item(TITLE, cases[3][0])), { force: true });
  assert.deepEqual([Object.keys(forced.write), forced.problems], [["263-ug"], []]);
  const broken = await plan(page(item(TITLE, cases[2][0])), { force: true });
  assert.deepEqual([broken.write, broken.problems.length], [{}, 1], "a calendar without final exams is never published");
});

test("calendar update: a new page layout or a missing calendar is reported", async () => {
  assert.match(problemReport((await plan("<p>Welcome</p>")).problems), /changed its layout/);
  assert.match(problemReport((await plan(page(item("Calendar of 2027", text)))).problems), /title that was not understood/);
  assert.match(problemReport((await plan(page(item("Fall 2026 Semester B. Pharm", text), item("Spring 2027 Trimester Graduate Programs", text)))).problems), /no longer lists/);
  assert.equal(problemReport([]), "");
});

test("calendar update: a calendar is deleted one month after its last day", async () => {
  const fall = fallCalendar();
  assert.equal(calendarEnd(fall), "2027-02-04");
  assert.deepEqual([isExpired(fall, "2027-03-04"), isExpired(fall, "2027-03-05")], [false, true]);
  const { write, remove, problems } = await plan(page(item(TITLE, text)), { today: "2027-03-05" });
  assert.deepEqual([write, remove, problems], [{}, ["263-ug"], []], "and it is not added again while the page still has it");
  assert.equal(commitMessage({ write, remove }, inUse), "Update academic calendars: delete 263-ug");
});

test("calendar checks: a trimester has to look like one", () => {
  const change = (kind, from, to) => ({ ...fallCalendar(), events: fallCalendar().events.map(event => event.kind === kind ? { ...event, from, to } : event) });
  assert.deepEqual(calendarProblems(fallCalendar(), fallCalendar()), []);
  assert.match(calendarProblems(change("final", "2026-12-26", "2026-12-30"), null)[0], /9 weeks/);
  assert.match(calendarProblems(change("midterm", "2027-01-26", "2027-02-02"), null)[0], /not between/);
  assert.match(calendarProblems(change("classes-begin", "2026-11-14"), fallCalendar())[0], /moved from 2026-10-27/);
  assert.match(calendarProblems({ ...fallCalendar(), events: fallCalendar().events.map(event => ({ ...event, title: event.title + "!" })) }, fallCalendar())[0], /Only 0 of/);
});
