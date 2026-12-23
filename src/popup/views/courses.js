// My courses: this trimester's classes, their exam slots, and a plan for the next trimester.
import { normalizeCourse, searchCatalog } from "../../shared/catalog.js";
import { meetingLines, roomLabel } from "../../shared/course-records.js";
import { offeringStatus } from "../../shared/curriculum.js";
import { daysLeft, examDays, examLabel, examOf, examProgress, examsTitle, withoutExams } from "../../shared/exam-records.js";
import { suggestedCourses } from "../../shared/eligibility.js";
import { EXAMCON } from "../../shared/examcon.js";
import { hasRecord } from "../../shared/record.js";
import { creditSummary, examClashes, routineGroups, sameDayExams, slotText } from "../../shared/plan.js";
import { KEYS } from "../../shared/storage.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { dateStamp, formatDate, formatTimeRange } from "../../shared/time.js";
import { classClashes } from "../../shared/timetable.js";
import { $, $$, announce, arrowKeys, creditText, h, highlight, icon, plural } from "../dom.js";
import { go, setParams } from "../router.js";
import { comingUp, courseName, planProgress, save, state, statusOf } from "../store.js";
import { LISTS, requestAdd, requestRemove } from "../ui/my-courses.js";
import { showToast } from "../ui/toast.js";
import { recordBadge } from "../ui/record-badge.js";
import { renderElectives } from "./electives.js";
import { clashText, todayCard } from "./timetable.js";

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
        h("div", { class: "suggestion-name", title: data.name }, highlight(data.name, query)),
        target === "draft" ? recordBadge(code) : null),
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
  text: creditText(normalizeCourse(state.catalog[code]).credits ?? state.records.courses[code]?.credits ?? state.plan.courses[code]?.credits, "Credits not listed") });

/** The course name, which opens the details page when the course is in the catalog. */
const nameLine = code => state.catalog[code]
  ? h("button", { type: "button", class: "class-card-name", title: "View course details", text: courseName(code), onclick: () => go("details", { code }) })
  : h("p", { class: "class-card-name", text: courseName(code) || "Not in the course catalog" });

function classCard(code, clashes) {
  const record = state.records.courses[code];
  const lines = meetingLines(record);
  const exam = examOf(state.exams, code);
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
    exam && exam.date >= dateStamp() ? h("p", { class: "class-card-line class-card-exam", text: examLabel(exam) }) : null,
    record.faculty ? h("p", { class: "class-card-line", text: "Faculty: " + record.faculty }) : null,
    record.note ? h("p", { class: "class-card-note", text: record.note }) : null);
}

/** The student's department has a list for the planned trimester, and the course is not in it. */
function notOffered(code) {
  const term = plannedTerm(state.plan.term);
  const offering = state.offerings[state.profile.program];
  return offering?.term === term && offeringStatus(offering, code, term)?.listed === false
    ? `Not in the department's ${termName(term)} list. Ask your department before you count on it.` : "";
}

function examCard({ code, examDay, examSlot }, clashing) {
  return h("article", { class: "card routine-card" + (clashing.has(code) ? " is-clash" : "") },
    h("div", { class: "routine-card-top" },
      h("span", {}, h("strong", { text: code }), creditChip(code),
        tab === "draft" && state.plan.courses[code].taken ? h("span", { class: "origin-badge", title: "Taken on UCAM's Pre Advising page", text: "In UCAM" }) : null,
        state.catalog[code] ? null : h("span", { class: "origin-badge", text: "Not in the catalog" })),
      tab === "draft" ? h("button", { type: "button", class: "btn-chip danger", "aria-label": "Remove " + code + " from your plan",
        onclick: () => requestRemove(code, "draft") }, icon("x"), "Remove") : null),
    nameLine(code),
    examDay !== "In-Class" && (examDay || examSlot) ? h("div", { class: "routine-time-row" },
      h("span", { text: slotText(examSlot) }),
      clashing.has(code) ? h("span", { class: "routine-overlap", text: "Same slot" }) : null) : null,
    tab === "draft" && notOffered(code) ? h("p", { class: "routine-warning", text: notOffered(code) }) : null,
    tab === "draft" ? planStatus(code) : null);
}

/** What stands in the way of a planned course, or which running course it waits for. */
function planStatus(code) {
  const status = state.catalog[code] && statusOf(code);
  if (!["locked", "after", "done", "running"].includes(status?.kind)) return null;
  const text = status.kind === "done" || status.kind === "running" ? `My record says: ${status.text}.` : status.text;
  return h("p", { class: status.kind === "locked" ? "routine-warning" : "class-card-line", text });
}

/** A course to add to the plan. */
const nextRow = (code, mark = null) => h("div", { class: "suggestion" },
  h("div", { class: "suggestion-info" },
    h("button", { type: "button", class: "class-card-name", title: "View course details", text: code, onclick: () => go("details", { code }) }),
    h("div", { class: "suggestion-name", title: courseName(code), text: courseName(code) }), h("div", { class: "suggestion-marks" }, recordBadge(code), mark)),
  h("div", { class: "suggestion-side" }, creditChip(code),
    h("button", { type: "button", class: "btn-chip accent", "aria-label": `Add ${code} to your plan`, text: "Add", onclick: () => requestAdd(code, "draft") })));

/** Whether the plan has electives by the next trimester. Until then the courses of the plan matter more. */
function electivesDue() {
  const progress = planProgress();
  if (!progress) return true;
  const program = state.programs[state.profile.program];
  const names = program.categories.filter(category => category.groups?.some(group => group.major)).map(category => "@" + category.name);
  return program.plan.slice(0, progress.count + 1).flat().some(item => names.includes(item));
}

/** Courses of the plan the student can take next. */
function suggestions() {
  const program = state.programs[state.profile.program];
  if (!program?.plan || !hasRecord(state.record)) return [];
  const term = plannedTerm(state.plan.term);
  const offering = state.offerings[state.profile.program];
  const offered = offering?.complete && offering.term === term ? offering.courses : null;
  const codes = suggestedCourses(program, state.states, { planned: state.draft, offered, statusOf, major: state.major });
  if (!codes.length) return [];
  return [h("h2", { class: "list-title", text: "You can take next" }),
    h("p", { class: "hint", text: `In the order of your program's plan${offered ? `, only what the ${termName(term)} list offers` : ""}.` }),
    h("div", { class: "card next-list" }, codes.map(code => nextRow(code)))];
}

/** The usual exam slots grouped by day, with same-day exams and clashes marked. */
function examGroups(codes) {
  const days = new Map(sameDayExams(codes, state.catalog).map(day => [day.day, day.count]));
  const clashes = examClashes(codes, state.catalog);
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

/* ---------- Exams saved from UIU's exam site ---------- */

/** Removes one saved exam, or all of them without a code. */
async function removeExams(code = "") {
  const { exams } = state;
  const left = withoutExams(exams, [code]);
  await save({ [KEYS.examRecords]: code && left.exams.length ? left : null });
  showToast(code ? `Removed the saved exam of ${code}` : "Removed your saved exams", "info", { label: "Undo", run: () => save({ [KEYS.examRecords]: exams }) });
}

/** The exam is saved, but the student has no such course this trimester, for example after dropping it. */
const strayExam = exam => exam.date >= dateStamp() && state.mine.length > 0 && !state.mine.some(code => code === exam.code || exam.aliases.includes(code));

function savedExamCard(exam) {
  const { code, section, title, start, end, room, rooms } = exam;
  return h("article", { class: "card routine-card" },
    h("div", { class: "routine-card-top" }, h("span", {}, h("strong", { text: code }), section ? h("span", { class: "chip", text: "Section " + section }) : null),
      h("button", { type: "button", class: "btn-chip danger", "aria-label": "Remove the saved exam of " + code, onclick: () => removeExams(code) }, icon("x"), "Remove")),
    state.catalog[code] ? nameLine(code) : h("p", { class: "class-card-name", text: courseName(code) || title }),
    h("div", { class: "routine-time-row" }, h("span", { text: formatTimeRange(start, end) }),
      room ? h("strong", { class: "exam-room", text: roomLabel(room) }) : null),
    rooms.length ? h("p", { class: "routine-warning", text: "Find your room by your student ID:" }) : null,
    rooms.map(line => h("p", { class: "class-card-line", text: line })),
    strayExam(exam) ? h("p", { class: "routine-warning", text: "This course is not in This trimester. Remove the exam if you dropped it." }) : null);
}

/** Days ahead come first, days that are over last. */
function savedExams() {
  if (!state.exams.exams.length) return [];
  const { over, text } = examProgress(state.exams);
  const days = examDays(state.exams);
  const today = dateStamp();
  return [h("div", { class: "card exams-head" + (over ? " is-over" : "") },
    h("div", {}, h("h2", { text: [examsTitle(state.exams), termName(state.exams.term)].filter(Boolean).join(", ") }),
      h("span", { class: "origin-badge " + (over ? "" : "state-running"), text })),
    over ? h("p", { class: "hint", text: state.exams.kind === "final" ? "Save the next routine when UIU publishes it. It takes the place of this one."
      : "Save your final exams here when UIU publishes them. They take the place of these." }) : null,
    h("button", { type: "button", class: "link-btn", "aria-label": "Remove all saved exams", text: "Remove all", onclick: () => removeExams() })),
  ...[...days.filter(({ date }) => date >= today), ...days.filter(({ date }) => date < today)].map(({ date, exams }) => {
    const past = date < today;
    return h("section", { class: "routine-group" + (past ? " is-over" : ""), "aria-label": formatDate(date) },
      h("div", { class: "routine-group-head" + (exams.length > 1 && !past ? " is-warning" : "") }, h("h3", { text: formatDate(date) }),
        h("span", { text: [exams.length > 1 && exams.length + " exams", daysLeft(date)].filter(Boolean).join(" · ") })),
      exams.map(savedExamCard));
  })];
}

/** Courses without a saved exam. */
const withoutExam = codes => codes.filter(code => !state.exams.exams.some(exam => exam.code === code || exam.aliases.includes(code)));

function render() {
  for (const button of $$("#coursesTabs [data-tab]")) {
    const selected = button.dataset.tab === tab;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  $("#coursesPanel").setAttribute("aria-labelledby", "coursesTab-" + tab);

  const saved = tab === "exams" && state.exams.exams.length > 0;
  // Once the saved exams are over, the usual days and slots tell about the next ones.
  const ahead = saved && !examProgress(state.exams).over;
  const codes = ahead ? withoutExam(state.mine) : LISTS[list()].codes();
  const clashes = classClashes(state.records.courses);
  $("#coursesSubtitle").textContent = saved ? "Saved from UIU's exam site, kept on this device" : !codes.length ? "Kept on this device" : [
    termName(tab === "draft" ? state.plan.term : state.records.term), plural(codes.length, "course"),
    creditSummary(codes, state.catalog, tab === "draft" ? state.plan.courses : state.records.courses).label
  ].filter(Boolean).join(" · ");
  $("#coursesImport").hidden = tab !== "mine";
  $("#planImportCard").hidden = tab !== "draft";
  $("#recordCard").hidden = tab === "exams";
  $("#sheetCard").hidden = tab !== "draft" || !state.draft.length;
  $("#recordCardText").textContent = hasRecord(state.record) ? `${state.completed} credits done` : "What you have done, what is missing, and what you can take";
  $("#nextList").replaceChildren(...(tab === "draft" ? suggestions() : []));
  renderElectives(tab === "draft", nextRow);
  $("#planNext").classList.toggle("is-early", tab === "draft" && !electivesDue());
  $("#todaySlot").replaceChildren(...[tab === "mine" && todayCard(comingUp())].filter(Boolean));
  $("#coursesImportText").textContent = state.records.sources.length ? "Load your classes again after a change" : "Sections, class times and rooms from UCAM";
  $("#coursesSearchCard").hidden = tab === "exams";
  $("#coursesSearchTitle").textContent = tab === "draft" ? "Plan your next trimester" : "Add a course";
  $("#savedExams").replaceChildren(...(tab === "exams" ? savedExams() : []));
  $("#examsCalendar").hidden = !ahead;
  $("#examconCard").hidden = $("#examconHint").hidden = tab !== "exams";
  $("#examconText").textContent = saved ? "Save your exams again after UIU changes something"
    : "Your real dates and rooms from UIU's exam site. Press “Save my exams” there to keep them here.";
  $("#usualExamsTitle").hidden = tab !== "exams" || !codes.length;
  $("#usualExamsTitle").textContent = ahead ? "Not in your saved exams" : "Usual exam days and slots";
  $("#coursesList").className = tab === "mine" ? "class-list" : "routine";
  $("#coursesList").replaceChildren(...(tab === "mine" ? codes.map(code => classCard(code, clashes)) : examGroups(codes)));
  $("#coursesEmpty").hidden = saved || codes.length > 0;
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
