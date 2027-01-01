// My courses: this trimester's courses with their days, saving them again from UCAM, and adding one by hand.
import { recordLabel } from "../../shared/course-records.js";
import { creditSummary } from "../../shared/plan.js";
import { termName } from "../../shared/term.js";
import { dateStamp, shortDate } from "../../shared/time.js";
import { meetingDays, withoutClassTime } from "../../shared/timetable.js";
import { $, h } from "../dom.js";
import { go } from "../router.js";
import { state } from "../store.js";
import { courseText } from "../ui/course-copy.js";
import { courseSearch } from "../ui/course-search.js";
import { showSaved } from "../ui/beside.js";
import { removeButton, requestRemove } from "../ui/my-courses.js";

/** "Sat, Tue", or what there is in place of days. */
function daysText(code, noTime) {
  const record = state.records.courses[code];
  const { group } = record;
  return meetingDays(record) || (group ? "Group " + group : noTime.has(code) ? "Class time not set" : "");
}

function courseRow(code, noTime) {
  const record = state.records.courses[code];
  const known = !!state.catalog[code];
  return h("div", { class: "row-pair" }, h("button", { type: "button", class: "row", title: recordLabel(record), onclick: () => known ? go("course", { code }) : go("class-edit", { code }) },
    courseText(code, { status: [record.section && "Section " + record.section] }),
    h("span", { class: "meta" + (noTime.has(code) ? " is-warning" : ""), text: daysText(code, noTime) })),
    removeButton(code));
}

function render() {
  const { term, order, courses, sources, importedAt } = state.records;
  const noTime = new Set(withoutClassTime(courses));
  $("#myCoursesSubtitle").textContent = [termName(term), order.length && creditSummary(order, state.catalog, courses).label].filter(Boolean).join(" · ") || "This trimester";
  $("#myCoursesSaved").hidden = !(order.length && sources.length && importedAt);
  $("#myCoursesSaved").textContent = "Last updated " + shortDate(dateStamp(new Date(importedAt)));
  $("#myCoursesList").replaceChildren(...order.map(code => courseRow(code, noTime)));
  $("#myCoursesEmpty").hidden = order.length > 0;
  // With no courses, the buttons below the text do this.
  $("#myCoursesButtons").hidden = !order.length;
  $("#myCoursesActions").hidden = !order.length;
}

export const myCourses = { enter: render, refresh: render };

/* ---------- Add a course by hand ---------- */

let search;

export const addCourse = {
  enter(params, saved) {
    search.set(saved?.query ?? "");
    showSaved($("#mineSaved"), "classes");
  },
  focus: () => $("#mineSearch"),
  save: () => ({ query: search.query() }),
  refresh() {
    search.render();
    showSaved($("#mineSaved"), "classes");
  },
  escape: () => search.escape()
};

export function setupMyCourses() {
  search = courseSearch("mine");
  $("#removeCoursesBtn").addEventListener("click", () => requestRemove());
}
