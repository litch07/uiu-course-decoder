// My week, the class routine, My exams and the academic calendar as pages to print or download. The first two as a visual grid or as a table. They share one page of the popup, like the advising sheet.
import { sheetLines } from "../../shared/advising-sheet.js";
import { calendarVersion, DAY_NAMES, fullDate, isFullCalendar } from "../../shared/academic-calendar.js";
import { placeText } from "../../shared/day.js";
import { exportName } from "../../shared/export-page.js";
import { calendarPage, examGrid, examSets, examSheetTitle, gridPage, routineGrid, routinePage, weekNotes, weekPage, weekRange } from "../../shared/print-pages.js";
import { guessTerm, isTerm, termName } from "../../shared/term.js";
import { addDays, clockRange, dateStamp, formatDate, formatTimeRange, shortDate, weekdayOf } from "../../shared/time.js";
import { hasClassTimes } from "../../shared/timetable.js";
import { $, $$, h, plural } from "../dom.js";
import { go, setParams } from "../router.js";
import { courseName, dayData, state } from "../store.js";
import { codeOf, examWord, nameOf } from "../ui/class-rows.js";
import { closePaper, exportOptions, openPaper, paperFoot, paperHead, usePaper } from "../ui/paper.js";

const NO_CLASSES = ["No class times saved yet", "Save your classes first. They then show here as a page to print."];

const table = (label, ...parts) => h("table", { class: "paper-table", "aria-label": label }, parts);

/** What stands below the grid or the table, or null */
const note = texts => texts.length > 0 && h("p", { class: "paper-note", text: texts.join(" ") });

/** The days with their classes and exams, or null while nothing is saved. */
function weekDays(date) {
  const data = dayData();
  return hasClassTimes(data.courses) || data.exams.exams.length ? weekPage(data, date) : null;
}

const marks = (notes, isPlain) => notes.map(text => h("p", { class: isPlain ? "paper-muted" : "paper-mark", text }));

/** A class or an exam on the grid. place: its room */
function card(item, name, place) {
  const element = h("div", { class: "paper-card" + (item.exam ? " is-exam" : "") }, h("div", {}, h("strong", { text: name }),
    h("p", { class: "paper-code" }, item.exam && h("b", { text: examWord(item) }), h("span", { text: codeOf(item) })),
    h("p", { class: "paper-where" }, place && h("b", { text: place }), h("span", { text: clockRange(item.start, item.end) }))));
  for (const side of ["top", "height", "left", "width"]) element.style.setProperty("--" + side, item[side] + "%");
  return element;
}

/** The grid of gridPage. A day without classes is tinted, and what it is, such as a holiday, stands below its date. columns: [{ title, head, items }] */
function grid({ minutes, hours, columns }, cardOf) {
  const lines = h("div", { class: "paper-hours", "aria-hidden": "true" }, hours.map(({ label, top }, index) => {
    const line = h("div", {}, index < hours.length - 1 && h("span", { text: label }));
    line.style.top = top + "%";
    return line;
  }));
  const days = columns.map(({ title, head, items }, index) => {
    const day = h("section", { class: "paper-column" }, h("div", { class: "paper-column-head" }, h("h3", { text: title }), head && h("p", { class: items.length ? "paper-mark" : "paper-muted", text: head })),
      h("div", { class: "paper-track" + (items.length ? "" : " is-off") }, items.map(cardOf)));
    day.style.gridColumn = index + 2; // the first column has the hours
    return day;
  });
  const element = h("div", { class: "paper-wide" }, h("div", { class: "paper-grid" }, lines, days));
  element.style.setProperty("--minutes", minutes);
  element.style.setProperty("--columns", columns.length);
  return element;
}

function weekGrid(date) {
  const days = weekDays(date);
  return days && [grid(gridPage(days.map(({ date: day, head, items }) => ({ title: formatDate(day), head, items }))), item => card(item, nameOf(item) || item.code, placeText(item))),
    note(weekNotes(days))];
}

function weekParts(date) {
  return weekDays(date)?.map(({ date: day, notes, isPlain, more, items }) => h("section", { class: "paper-day" },
    h("div", { class: "paper-day-head" }, h("h3", { text: formatDate(day) }),
      h("div", {}, marks(notes, isPlain), marks(more))),
    items.length ? table(formatDate(day), h("tbody", {}, items.map(item => h("tr", {},
      h("td", { class: "paper-time", text: formatTimeRange(item.start, item.end) }),
      h("td", {}, h("strong", { text: nameOf(item) || item.code }), h("span", { class: "paper-muted", text: [item.exam && examWord(item), codeOf(item)].filter(Boolean).join(" · ") })),
      h("td", { class: "paper-place", text: placeText(item) }))))) : null)) ?? null;
}

/** The clashes and the courses without a class time, below the routine. */
const routineNote = ({ notes, without }) => note([...notes, ...(without.length ? ["Without a class time: " + without.map(code => [courseName(code), code].filter(Boolean).join(", ")).join("; ") + "."] : [])]);

function routineWeek() {
  const page = routineGrid(state.records.courses);
  return page && [grid({ ...page, columns: page.columns.map(({ day, items }) => ({ title: DAY_NAMES[day], items })) }, item => card(item, courseName(item.code) || item.code, item.place)),
    routineNote(page)];
}

function routineParts() {
  const page = routinePage(state.records.courses);
  if (!page) return null;
  return [...page.days.filter(({ rows }) => rows.length).map(({ day, rows }) => h("section", { class: "paper-day" },
    h("div", { class: "paper-day-head" }, h("h3", { text: DAY_NAMES[day] })),
    table(DAY_NAMES[day], h("tbody", {}, rows.map(item => h("tr", {},
      h("td", { class: "paper-time", text: item.time }),
      h("td", {}, h("strong", { text: courseName(item.code) || item.code }), h("span", { class: "paper-muted", text: codeOf(item) })),
      h("td", { class: "paper-place", text: item.place }))))))),
    routineNote(page)];
}

/**
 * The exams as one table, with a part for each day. head: the names of the four columns
 * groups: [{ day, below, clashes, rows: [{ item, when, end, rooms }] }]  below: the weekday; end: the last cell; rooms: with their student IDs, while the student's own room is not known
 */
const examTable = (head, groups) => h("table", { class: "paper-table paper-exams" },
  h("thead", {}, h("tr", {}, head.map(text => h("th", { scope: "col", text })))),
  groups.map(({ day, below, clashes, rows }) => h("tbody", {}, rows.map(({ item, when, end, rooms = [] }, index) => h("tr", {},
    index === 0 && h("th", { scope: "rowgroup", rowspan: rows.length }, h("strong", { text: day }), below && h("span", { class: "paper-muted", text: below })),
    h("td", { class: "paper-exam-when", text: when || "–" }),
    h("td", {}, h("strong", { text: nameOf(item) || item.code }), end !== item.code && h("span", { class: "paper-muted", text: codeOf(item) }),
      rooms.length > 0 && h("span", { class: "paper-muted", text: "Find your room by your student ID: " + rooms.join(", ") }),
      index === 0 && clashes.map(text => h("span", { class: "paper-mark", text }))),
    h("td", { class: "paper-place", text: end || "–" }))))));

const savedExams = ({ days, missing }) => [
  examTable(["Date", "Time", "Course", "Room"], days.map(({ date, clashes, items }) => ({ day: shortDate(date), below: DAY_NAMES[weekdayOf(date)], clashes,
    rows: items.map(item => ({ item, when: formatTimeRange(item.start, item.end), end: item.room || !item.rooms.length ? placeText(item) : "By student ID", rooms: item.room ? [] : item.rooms })) }))),
  note([missing].filter(Boolean))
];

function examDaysGrid(set) {
  const page = examGrid(set);
  return [grid(page, item => card(item, nameOf(item) || item.code, placeText(item))), note([...page.notes, set.missing].filter(Boolean))];
}

const tentativeExams = ({ about, groups }) => [
  examTable(["Day", "Slot", "Course", "Code"], groups.map(({ title, clashes, items }) => ({ day: title, clashes, rows: items.map(item => ({ item, when: item.slot.replace(/^Slot /, ""), end: item.code })) }))),
  note([about])
];

const NO_EXAMS = {
  midterm: ["No midterm exams saved", "They show here after you save your exam routine while UIU shows the midterm exams."],
  final: ["No final exams saved", "They show here after you save your exam routine once UIU has published the final exams."],
  exam: ["No exams saved", "They show here after you save your exam routine."],
  tentative: ["No tentative exams", "Save your classes first. Their tentative exam days then show here as a page to print."]
};

/** The exams of the kind that is picked. Until one is picked, those on top in My exams. */
function examsSheet() {
  const { sets, active } = examSets({ saved: state.exams, codes: state.mine, catalog: state.catalog, term: state.records.term || guessTerm() });
  const kind = open.exams || active;
  const set = sets[kind];
  $("#printExamOther").hidden = !sets.exam;
  $(`input[name="printExams"][value="${kind}"]`).checked = true;
  return {
    heading: "Export my exams", title: examSheetTitle(kind), kind, paper: "portrait", empty: NO_EXAMS[kind], needsClasses: kind === "tentative",
    // Tentative exams have a slot and no time, so they are only a list.
    grid: set && kind !== "tentative" ? () => examDaysGrid(set) : null,
    parts: () => set && (kind === "tentative" ? tentativeExams : savedExams)(set), term: () => termName(set?.term),
    about: () => [termName(set.term), plural(set.count, kind === "tentative" ? "course" : "exam"), set.dates].filter(Boolean).join(" · "),
    footer: kind === "tentative" ? "UIU can change these days and slots."
      : [set?.savedAt && `Saved from UIU’s exam site on ${fullDate(dateStamp(new Date(set.savedAt)))}.`, "UIU can change dates and rooms."].filter(Boolean).join(" ")
  };
}

const calendarRow = ({ dates, weekdays, title, tag, tone, note }) => h("tr", {}, h("td", { class: "paper-dates", text: dates }), h("td", { class: "paper-weekdays", text: weekdays }),
  h("td", {}, h("strong", { text: title }), note && h("span", { class: "paper-muted", text: note })), h("td", { class: "paper-kind" }, tag && h("span", { class: "tag" + (tone && " is-" + tone), text: tag })));

/** The one that was open on Academic calendar, or the current one */
const shownCalendar = () => state.calendars[open.term] ?? state.calendar;

function calendarParts() {
  const months = calendarPage(shownCalendar());
  return months.length ? months.map(({ month, events }) => h("section", { class: "paper-month" }, h("h3", { text: month }),
    table(month, h("tbody", {}, events.map(calendarRow))))) : null;
}

/** "Fall 2026 · Undergraduate · Revised 24 Oct 2026" */
function calendarAbout() {
  const calendar = shownCalendar();
  if (!isFullCalendar(calendar)) return calendarVersion(calendar, state.profile.program);
  return [termName(calendar.term), calendar.audience === "grad" ? "Graduate" : "Undergraduate", calendar.revised && "Revised " + fullDate(calendar.revised)].filter(Boolean).join(" · ");
}

const weekTerm = () => termName(state.records.term || state.exams.term || guessTerm());

/** A page, or a function that gives it. heading: the title of the page in the extension. about: the line below the title of the paper. empty: what to say when there is nothing to print. grid: the visual grid, on a sideways page with narrow margins; paper and parts are for the table */
const PAGES = {
  "print-week": { heading: "Export my week", title: "My week", paper: "portrait", parts: weekParts, grid: weekGrid, empty: NO_CLASSES, needsClasses: true,
    term: weekTerm, about: date => [weekTerm(), weekRange(date)].filter(Boolean).join(" · ") },
  "print-routine": { heading: "Print class routine", title: "Class routine", paper: "portrait", parts: routineParts, grid: routineWeek, empty: NO_CLASSES, needsClasses: true,
    term: () => termName(state.records.term), about: () => termName(state.records.term) },
  "print-exams": examsSheet,
  "print-calendar": { heading: "Export calendar", title: "Academic calendar", paper: "portrait", narrowMargins: true, parts: calendarParts,
    empty: ["No dates yet", "The dates of a trimester show here once UIU has published its calendar."],
    term: () => termName(shownCalendar()?.term), about: calendarAbout, footer: "UIU can change dates. Check its official website for the latest ones." }
};

const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") && !Number.isNaN(Date.parse(value));

/** date: the first of the seven days; term: of the calendar; exams: the kind of exams that was picked, or "" */
let open = { name: "", date: "", term: "", exams: "" };

function render() {
  const page = PAGES[open.name];
  const isExams = page === examsSheet;
  const { heading, title, paper, parts, grid: gridParts, empty, needsClasses, term, about, footer, narrowMargins, kind } = isExams ? examsSheet() : page;
  const layout = gridParts ? $(`input[name="${isExams ? "printExamLayout" : "printLayout"}"]:checked`).value : "";
  const isGrid = layout === "grid";
  const content = (isGrid ? gridParts : parts)(open.date);
  const details = sheetLines(state.sheet);
  $("#printHeading").textContent = heading;
  $("#printButtons").hidden = $("#printPaper").hidden = !content;
  $("#printExams").hidden = !isExams; // stays without exams, to pick others
  $("#printEmpty").hidden = !!content;
  $("#printEmptyTitle").textContent = empty[0];
  $("#printEmptyText").textContent = empty[1];
  $("#printSaveClasses").hidden = !needsClasses;
  $("#printOpenExams").hidden = !isExams || needsClasses;
  $("#printLayout").hidden = isExams || !gridParts || !content;
  $("#printExamLayout").hidden = !isExams || !gridParts || !content;
  $("#printWeek").hidden = open.name !== "print-week" || !content;
  $("#printWeekTitle").textContent = `${shortDate(open.date)} to ${shortDate(addDays(open.date, 6))}`;
  const routine = open.name === "print-routine";
  $("#printPngLabel").textContent = routine ? "Image options" : "Download PNG";
  $("#printPngLabel").closest("button").title = routine ? "Choose a size and download a PNG" : "Download PNG";
  $("#printDetailsRow").hidden = !details.length || !content;
  $("#printTools").hidden = !content && !isExams;
  if (!content) return closePaper(routine ? "" : heading);
  // The direction of the paper and the file name belong to this page alone, see leave.
  openPaper({ size: "A4 " + (isGrid ? "landscape" : paper), margins: isGrid || narrowMargins ? "10mm" : "",
    title: routine ? [title, term()].filter(Boolean).join(", ") : heading,
    name: exportName(open.name, { date: open.date, term: term(), kind }) });
  $("#printPaper").className = `paper export-preview is-${isGrid ? "landscape" : paper} ${layout && "is-" + layout}`.trim();
  $("#printPaper").replaceChildren(
    paperHead(title, about(open.date), $("#printDetails").checked ? details : []),
    ...content.filter(Boolean),
    paperFoot(footer));
}

function runPaper(action) {
  if (action === "png" && open.name === "print-routine") return go("timetable-image");
  usePaper($("#printPaper"), action);
}

/** params.code is the first of the seven days to preview, as it stands in the address, or the trimester of the calendar. Without a day, it is today. */
export const printPage = name => ({
  enter({ code } = {}) {
    open = { name, date: isDate(code) ? code : dateStamp(), term: isTerm(code) ? code : "", exams: "" };
    render();
  },
  leave: closePaper,
  refresh: render
});

export function setupPrintPages() {
  exportOptions("#printButtons", runPaper, { pngLabelId: "printPngLabel" });
  $("#printDetails").addEventListener("change", render);
  for (const input of $$('input[name="printExams"]')) {
    input.addEventListener("change", () => { open.exams = input.value; render(); });
  }
  const move = days => {
    open.date = addDays(open.date, days);
    setParams(open.name, { code: open.date });
    render();
  };
  $("#printWeekBack").addEventListener("click", () => move(-7));
  $("#printWeekNext").addEventListener("click", () => move(7));
  const examLayouts = $$('input[name="printExamLayout"]');
  for (const input of examLayouts) {
    input.checked = input.value === (localStorage.getItem("printExamLayout") === "grid" ? "grid" : "list");
    input.addEventListener("change", () => { localStorage.setItem("printExamLayout", input.value); render(); });
  }
  // The layout is kept for both pages, on this device alone.
  const layouts = $$('input[name="printLayout"]');
  for (const input of layouts) {
    input.checked = input.value === (localStorage.getItem("printLayout") === "table" ? "table" : "grid");
    input.addEventListener("change", () => { localStorage.setItem("printLayout", input.value); render(); });
  }
}
