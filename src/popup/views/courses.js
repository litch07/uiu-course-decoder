// My courses: this trimester's classes, their exam slots, and a plan for the next trimester.
import { normalizeCourse, searchCatalog } from "../../shared/catalog.js";
import { meetingLines } from "../../shared/course-records.js";
import { creditSummary, examClashes, routineGroups, sameDayExams, slotTime } from "../../shared/plan.js";
import { termName } from "../../shared/term.js";
import { classClashes } from "../../shared/timetable.js";
import { $, $$, announce, arrowKeys, creditText, h, highlight, icon, plural } from "../dom.js";
import { go, setParams } from "../router.js";
import { comingClass, courseName, state } from "../store.js";
import { LISTS, requestAdd, requestRemove } from "../ui/my-courses.js";
import { clashText, todayCard } from "./timetable.js";

const EXAMCON = "https://examcon.uiu.ac.bd/";
const EMPTY = {
  mine: ["No courses yet", "Import your classes, or search for a course above to add it."],
  exams: ["No courses yet", "Add this trimester's courses to see their usual exam days."],
  draft: ["Nothing planned yet", "Add the courses you want to take next to see their credits and exam clashes."]
};
let tab = "mine";

/** The list this tab shows and the search box adds to. */
const list = () => tab === "draft" ? "draft" : "mine";

/* ---------- Search ---------- */

function renderSuggestions() {
  const query = $("#coursesSearch").value.trim();
  const box = $("#coursesSuggestions");
  $("#coursesSearchClear").hidden = !query;
  if (!query) { box.hidden = true; box.replaceChildren(); return; }
  const target = list();
  const matches = searchCatalog(state.catalog, query, LISTS[target].codes(), state.aliases);
  const summary = !matches.length ? "No courses available to add"
    : plural(matches.length, "course") + " available to add" + (matches.length > 5 ? " · Showing first 5" : "");
  box.replaceChildren(h("p", { class: "suggestions-summary", text: summary }), ...matches.slice(0, 5).map(([code, course]) => {
    const data = normalizeCourse(course);
    const exam = [data.examDay, data.examSlot].filter(Boolean).join(" ");
    return h("div", { class: "suggestion" },
      h("div", { class: "suggestion-info" },
        h("div", { class: "suggestion-code" }, h("span", {}, highlight(code, query, { compact: true })), exam ? h("small", { text: exam }) : null),
        h("div", { class: "suggestion-name", title: data.name }, highlight(data.name, query))),
      h("div", { class: "suggestion-side" },
        h("span", { class: "credit-chip", text: creditText(data.credits, "Credits not listed") }),
        h("button", { type: "button", class: "btn-chip accent", "aria-label": `Add ${code} to ${LISTS[target].title}`, text: "Add",
          onclick: () => requestAdd(code, target) })));
  }));
  box.hidden = false;
  clearTimeout(renderSuggestions.timer);
  renderSuggestions.timer = setTimeout(() => announce(summary), 400);
}

function clearSearch() {
  $("#coursesSearch").value = "";
  renderSuggestions();
}

/* ---------- Lists ---------- */

const creditChip = code => h("span", { class: "credit-chip",
  text: creditText(normalizeCourse(state.catalog[code]).credits ?? state.records.courses[code]?.credits, "Credits not listed") });

/** The course name, which opens the details page when the course is in the catalog. */
const nameLine = code => state.catalog[code]
  ? h("button", { type: "button", class: "class-card-name", title: "View course details", text: courseName(code), onclick: () => go("details", { code }) })
  : h("p", { class: "class-card-name", text: courseName(code) || "Not in the course catalog" });

function classCard(code, clashes) {
  const record = state.records.courses[code];
  const lines = meetingLines(record);
  const edit = () => go("course-edit", { code });
  return h("article", { class: "card class-card" },
    h("div", { class: "class-card-top" },
      h("strong", { text: code }),
      record.section ? h("span", { class: "chip", text: "Section " + record.section }) : null,
      creditChip(code),
      h("button", { type: "button", class: "btn-chip", "aria-label": "Edit class details of " + code, text: "Edit", onclick: edit })),
    nameLine(code),
    record.group ? h("p", { class: "class-card-line", text: "Group " + record.group }) : null,
    lines.map(line => h("p", { class: "class-card-line", text: line })),
    clashes.filter(({ codes }) => codes.includes(code)).map(clash => h("p", { class: "class-card-clash", text: clashText(clash) })),
    !lines.length && !record.group
      ? h("button", { type: "button", class: "link-btn", "aria-label": "Add class times of " + code, text: "Add class times", onclick: edit }) : null,
    record.faculty ? h("p", { class: "class-card-line", text: "Faculty: " + record.faculty }) : null,
    record.note ? h("p", { class: "class-card-note", text: record.note }) : null);
}

function examCard({ code, examDay, examSlot }, clashing) {
  return h("article", { class: "card routine-card" + (clashing.has(code) ? " is-clash" : "") },
    h("div", { class: "routine-card-top" },
      h("span", {}, h("strong", { text: code }), creditChip(code)),
      tab === "draft" ? h("button", { type: "button", class: "btn-chip danger", "aria-label": "Remove " + code + " from your plan",
        onclick: () => requestRemove(code, "draft") }, icon("x"), "Remove") : null),
    nameLine(code),
    examDay !== "In-Class" && (examDay || examSlot) ? h("div", { class: "routine-time-row" },
      examSlot ? h("span", { class: "chip", text: examSlot }) : null,
      h("span", { text: slotTime(examSlot, state.slotTimes) || "Exam time pending" }),
      clashing.has(code) ? h("span", { class: "routine-overlap", text: "Time overlap" }) : null) : null);
}

/** The usual exam slots grouped by day, with same-day exams and clashes marked. */
function examGroups(codes) {
  const days = new Map(sameDayExams(codes, state.catalog).map(day => [day.day, day.count]));
  const clashes = examClashes(codes, state.catalog, state.slotTimes);
  const clashDays = new Set(clashes.map(clash => clash.day));
  const clashing = new Set(clashes.flatMap(clash => clash.courses));
  return routineGroups(codes, state.catalog).map(group => {
    const heading = group.day === "In-Class" ? "In-class assessments" : group.day || "Exam day not listed";
    const exams = days.get(group.day);
    const tone = exams ? (clashDays.has(group.day) ? " is-clash" : " is-warning") : "";
    return h("section", { class: "routine-group", "aria-label": heading },
      h("div", { class: "routine-group-head" + tone }, h("h3", { text: heading }),
        exams ? h("span", { text: exams + " exams" + (clashDays.has(group.day) ? " · Exam clash" : "") }) : null),
      group.courses.map(row => examCard(row, clashing)));
  });
}

function render() {
  for (const button of $$("#coursesTabs [data-tab]")) {
    const selected = button.dataset.tab === tab;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  $("#coursesPanel").setAttribute("aria-labelledby", "coursesTab-" + tab);

  const codes = LISTS[list()].codes();
  const clashes = classClashes(state.records.courses);
  $("#coursesSubtitle").textContent = !codes.length ? "Kept on this device" : [
    tab !== "draft" && termName(state.records.term), plural(codes.length, "course"),
    creditSummary(codes, state.catalog, state.records.courses).label
  ].filter(Boolean).join(" · ");
  $("#coursesImport").hidden = tab !== "mine";
  $("#todaySlot").replaceChildren(...[tab === "mine" && todayCard(comingClass())].filter(Boolean));
  $("#coursesImportText").textContent = state.records.sources.length ? "Load your classes again after a change" : "Sections, class times and rooms from UCAM";
  $("#coursesSearchCard").hidden = tab === "exams";
  $("#coursesSearchTitle").textContent = tab === "draft" ? "Plan your next trimester" : "Add a course";
  $("#examconCard").hidden = tab !== "exams";
  $("#coursesList").className = tab === "mine" ? "class-list" : "routine";
  $("#coursesList").replaceChildren(...(tab === "mine" ? codes.map(code => classCard(code, clashes)) : examGroups(codes)));
  $("#coursesEmpty").hidden = codes.length > 0;
  $("#coursesEmptyTitle").textContent = EMPTY[tab][0];
  $("#coursesEmptyText").textContent = EMPTY[tab][1];
  $("#coursesRemoveAll").hidden = tab === "exams" || codes.length < 2;
  if ($("#coursesSearch").value.trim()) renderSuggestions();
}

function openTab(name, focus = false) {
  if (tab === name) return;
  tab = name;
  clearSearch();
  setParams({ tab });
  render();
  $('[data-view="courses"] .body').scrollTop = 0;
  if (focus) $("#coursesTab-" + name).focus();
}

export const courses = {
  enter(params, restored) {
    tab = Object.hasOwn(EMPTY, params.tab) ? params.tab : "mine";
    $("#coursesSearch").value = restored?.query ?? "";
    render();
    renderSuggestions();
  },
  save: () => ({ query: $("#coursesSearch").value }),
  refresh() { render(); },
  escape() {
    if (!$("#coursesSearch").value) return false;
    clearSearch();
    return true;
  }
};

export function setupCourses() {
  for (const button of $$("#coursesTabs [data-tab]")) button.addEventListener("click", () => openTab(button.dataset.tab));
  arrowKeys($("#coursesTabs"), "[data-tab]", button => openTab(button.dataset.tab, true));
  $("#coursesSearch").addEventListener("input", renderSuggestions);
  $("#coursesSearch").addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    const first = $("#coursesSuggestions .btn-chip");
    if (first) { event.preventDefault(); first.click(); }
  });
  $("#coursesSearchClear").addEventListener("click", () => { clearSearch(); $("#coursesSearch").focus(); });
  $("#coursesRemoveAll").addEventListener("click", () => requestRemove("", list()));
  $("#examconCard").addEventListener("click", () => chrome.tabs.create({ url: EXAMCON }));
}
