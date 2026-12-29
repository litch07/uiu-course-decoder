// My week, the class routine, My exams and the academic calendar as pages to print or download. The first two as a visual grid or as a table. They share one page of the popup, like the advising sheet.
import { sheetLines } from "../../shared/advising-sheet.js";
import { calendarVersion, DAY_NAMES, fullDate, isFullCalendar } from "../../shared/academic-calendar.js";
import { placeText } from "../../shared/day.js";
import { exportName } from "../../shared/export-page.js";
import { calendarPage, examSets, examSheetTitle, gridPage, routineGrid, routinePage, weekPage, weekRange } from "../../shared/print-pages.js";
import { guessTerm, termName } from "../../shared/term.js";
import { clockRange, dateStamp, formatDate, formatTimeRange, shortDate, weekdayOf } from "../../shared/time.js";
import { hasClassTimes } from "../../shared/timetable.js";
import { $, $$, h, plural } from "../dom.js";
import { courseName, dayData, state } from "../store.js";
import { codeOf, examWord, nameOf } from "../ui/class-rows.js";
import { downloadHtml, downloadPng } from "../ui/export-page.js";
import { showToast } from "../ui/toast.js";

const NAME = "UIU Course Code Decoder";
const NO_CLASSES = ["No class times saved yet", "Save your classes first. They then stand here as a page to print."];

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
    h("p", { class: "paper-code" }, item.exam && h("b", { text: examWord() }), h("span", { text: codeOf(item) })),
    h("p", { class: "paper-where" }, place && h("b", { text: place }), h("span", { text: clockRange(item.start, item.end) }))));
  for (const side of ["top", "height", "left", "width"]) element.style.setProperty("--" + side, item[side] + "%");
  return element;
}

/** The grid of gridPage. What a day without classes says, such as a holiday, stands in its column. columns: [{ title, notes, isPlain, items }] */
function grid({ minutes, hours, columns }, cardOf) {
  const lines = h("div", { class: "paper-hours", "aria-hidden": "true" }, hours.map(({ label, top }, index) => {
    const line = h("div", {}, index < hours.length - 1 && h("span", { text: label }));
    line.style.top = top + "%";
    return line;
  }));
  const days = columns.map(({ title, notes = [], isPlain, items }, index) => {
    const day = h("section", { class: "paper-column" }, h("div", { class: "paper-column-head" }, h("h3", { text: title }), items.length > 0 && marks(notes, isPlain)),
      h("div", { class: "paper-track" + (items.length ? "" : " is-off") }, items.length ? items.map(cardOf) : marks(notes, isPlain)));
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
  return days && [grid(gridPage(days.map(({ date: day, ...rest }) => ({ title: formatDate(day), ...rest }))), item => card(item, nameOf(item) || item.code, placeText(item))),
    note(days.filter(({ more }) => more.length).map(({ date: day, more }) => `${formatDate(day)}: ${more.map(text => text.replace(/\.$/, "")).join("; ")}.`))];
}

function weekParts(date) {
  return weekDays(date)?.map(({ date: day, notes, isPlain, more, items }) => h("section", { class: "paper-day" },
    h("div", { class: "paper-day-head" }, h("h3", { text: formatDate(day) }),
      h("div", {}, marks(notes, isPlain), marks(more))),
    items.length ? table(formatDate(day), h("tbody", {}, items.map(item => h("tr", {},
      h("td", { class: "paper-time", text: formatTimeRange(item.start, item.end) }),
      h("td", {}, h("strong", { text: nameOf(item) || item.code }), h("span", { class: "paper-muted", text: [item.exam && examWord(), codeOf(item)].filter(Boolean).join(" · ") })),
      h("td", { class: "paper-place", text: placeText(item) }))))) : null)) ?? null;
}

const routineClass = item => h("div", { class: "paper-class" }, h("strong", { text: courseName(item.code) || item.code }),
  h("span", { class: "paper-muted", text: codeOf(item) }), item.place && h("span", { class: "paper-room", text: item.place }));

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
  const { days, rows } = page;
  return [
    h("div", { class: "paper-wide" }, h("table", { class: "paper-table paper-routine" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col", text: "Time" }), days.map(day => h("th", { scope: "col", text: DAY_NAMES[day] })))),
      h("tbody", {}, rows.map(({ time, cells }) => h("tr", {}, h("th", { scope: "row", text: time }), cells.map(items => h("td", {}, items.map(routineClass)))))))),
    routineNote(page)
  ];
}

/** A day of the exams: its date at the left, a card for each exam beside it. */
const examDay = (title, below, cards, clashes = []) => h("section", { class: "paper-exam-day" },
  h("h3", {}, title, below && h("span", { text: below })), h("div", {}, clashes.map(text => h("p", { class: "paper-mark", text })), cards));

/** when: its time or its slot. rooms: the rooms with their student IDs, while the student's own room is not known */
const examCard = (item, when, place = "", rooms = []) => h("div", { class: "paper-exam" }, when && h("strong", { class: "paper-exam-when", text: when }),
  h("div", {}, h("strong", { text: nameOf(item) || item.code }), h("span", { class: "paper-muted", text: codeOf(item) })), place && h("strong", { class: "paper-place", text: place }),
  rooms.length > 0 && h("p", { class: "paper-exam-rooms", text: "Find your room by your student ID: " + rooms.join(", ") }));

const savedExams = ({ days, missing }) => [
  ...days.map(({ date, clashes, items }) => examDay(shortDate(date), DAY_NAMES[weekdayOf(date)],
    items.map(item => examCard(item, formatTimeRange(item.start, item.end), item.room || !item.rooms.length ? placeText(item) : "", item.room ? [] : item.rooms)), clashes)),
  note([missing].filter(Boolean))
];

const tentativeExams = ({ about, groups }) => [note([about]), ...groups.map(({ title, clashes, items }) => examDay(title, "", items.map(item => examCard(item, item.slot)), clashes))];

const NO_EXAMS = {
  midterm: ["No midterm exams saved", "They stand here after you save your exam routine while UIU shows the midterm exams."],
  final: ["No final exams saved", "They stand here after you save your exam routine once UIU has published the final exams."],
  exam: ["No exams saved", "They stand here after you save your exam routine."],
  tentative: ["No tentative exams", "Save your classes first. Their tentative exam days then stand here as a page to print."]
};

/** The exams of the kind that is picked. Until one is picked, those on top in My exams. */
function examsSheet() {
  const { sets, active } = examSets({ saved: state.exams, codes: state.mine, catalog: state.catalog, term: state.records.term || guessTerm() });
  const kind = open.exams || active;
  const set = sets[kind];
  $("#printExamOther").hidden = !sets.exam;
  $(`input[name="printExams"][value="${kind}"]`).checked = true;
  return {
    heading: "Print my exams", title: examSheetTitle(kind), kind, paper: "portrait", empty: NO_EXAMS[kind], needsClasses: kind === "tentative",
    parts: () => set && (kind === "tentative" ? tentativeExams : savedExams)(set), term: () => termName(set?.term),
    about: () => [termName(set.term), plural(set.count, kind === "tentative" ? "course" : "exam"), set.dates].filter(Boolean).join(" · "),
    footer: kind === "tentative" ? "UIU can change these days and slots."
      : [set?.savedAt && `Saved from UIU’s exam site on ${fullDate(dateStamp(new Date(set.savedAt)))}.`, "UIU can change dates and rooms."].filter(Boolean).join(" ")
  };
}

const calendarRow = ({ dates, weekdays, title, tag, tone, note }) => h("tr", {}, h("td", { class: "paper-dates", text: dates }), h("td", { class: "paper-weekdays", text: weekdays }),
  h("td", {}, h("strong", { text: title }), note && h("span", { class: "paper-muted", text: note })), h("td", { class: "paper-kind" }, tag && h("span", { class: "tag" + (tone && " is-" + tone), text: tag })));

function calendarParts() {
  const months = calendarPage(state.calendar);
  return months.length ? months.map(({ month, events }) => h("section", { class: "paper-month" }, h("h3", { text: month }),
    table(month, h("tbody", {}, events.map(calendarRow))))) : null;
}

/** "Fall 2026 · Undergraduate · Revised 24 Oct 2026" */
function calendarAbout() {
  const { calendar } = state;
  if (!isFullCalendar(calendar)) return calendarVersion(calendar, state.profile.program);
  return [termName(calendar.term), calendar.audience === "grad" ? "Graduate" : "Undergraduate", calendar.revised && "Revised " + fullDate(calendar.revised)].filter(Boolean).join(" · ");
}

const weekTerm = () => termName(state.records.term || state.exams.term || guessTerm());

/** A page, or a function that gives it. heading: the title of the page in the extension. about: the line below the title of the paper. empty: what to say when there is nothing to print. grid: the visual grid, on a sideways page with narrow margins; paper and parts are for the table */
const PAGES = {
  "print-week": { heading: "Print my week", title: "My week", paper: "portrait", parts: weekParts, grid: weekGrid, empty: NO_CLASSES, needsClasses: true,
    term: weekTerm, about: date => [weekTerm(), weekRange(date)].filter(Boolean).join(" · ") },
  "print-routine": { heading: "Routine as PDF", title: "Class routine", paper: "landscape", parts: routineParts, grid: routineWeek, empty: NO_CLASSES, needsClasses: true,
    term: () => termName(state.records.term), about: () => termName(state.records.term) },
  "print-exams": examsSheet,
  "print-calendar": { heading: "Print academic calendar", title: "Academic calendar", paper: "portrait", narrowMargins: true, parts: calendarParts,
    empty: ["No dates yet", "The dates of a trimester stand here once UIU has published its calendar."],
    term: () => termName(state.calendar?.term), about: calendarAbout, footer: "UIU can change dates. Check its official website for the latest ones." }
};

const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") && !Number.isNaN(Date.parse(value));

/** exams: the kind of exams that was picked, or "". file: the name of a download */
let open = { name: "", date: "", exams: "", file: "" };
let usualTitle = "";

function render() {
  const page = PAGES[open.name];
  const isExams = page === examsSheet;
  const { heading, title, paper, parts, grid: gridParts, empty, needsClasses, term, about, footer, narrowMargins, kind } = isExams ? examsSheet() : page;
  const layout = gridParts ? $('input[name="printLayout"]:checked').value : "";
  const isGrid = layout === "grid";
  const content = (isGrid ? gridParts : parts)(open.date);
  const details = sheetLines(state.sheet);
  $("#printHeading").textContent = heading;
  $("#printTools").hidden = !content && !isExams;
  $("#printActions").hidden = $("#printPaper").hidden = !content;
  $("#printExams").hidden = !isExams; // stays without exams, to pick others
  $("#printEmpty").hidden = !!content;
  $("#printEmptyTitle").textContent = empty[0];
  $("#printEmptyText").textContent = empty[1];
  $("#printSaveClasses").hidden = !needsClasses;
  $("#printOpenExams").hidden = !isExams || needsClasses;
  $("#printLayout").hidden = !gridParts || !content;
  $("#printDetailsRow").hidden = !details.length || !content;
  // The direction of the paper belongs to this page alone, see leave.
  $("#paperSize").textContent = `@page { size: A4 ${isGrid ? "landscape" : paper};${isGrid || narrowMargins ? " margin: 10mm;" : ""} }`;
  document.title = [title, term()].filter(Boolean).join(", "); // the name of the PDF file
  open.file = exportName(open.name, { date: open.date, term: term(), kind });
  if (!content) return;
  $("#printPaper").className = `paper is-${isGrid ? "landscape" : paper} ${layout && "is-" + layout}`.trim();
  $("#printPaper").replaceChildren(
    h("header", { class: "paper-head" },
      h("div", { class: "paper-title" }, h("h2", { text: title }), h("p", { text: about(open.date) })),
      details.length > 0 && $("#printDetails").checked && h("div", { class: "paper-details" }, details.map(([label, value]) => h("p", {}, label + ": ", h("strong", { text: value })))),
      h("div", { class: "paper-brand" }, h("img", { src: "../../icons/icon.svg", alt: "", width: "22", height: "22" }), h("span", { text: NAME }))),
    ...content.filter(Boolean),
    h("footer", { class: "paper-foot" }, h("p", { text: `Generated with ${NAME} · ${fullDate(dateStamp())}` }), footer && h("p", { text: footer })));
}

/** One of PAGES. params.code: a day of the week to print, as it stands in the address */
export const printPage = name => ({
  enter({ code } = {}) {
    usualTitle ||= document.title;
    open = { name, date: isDate(code) ? code : dateStamp(), exams: "", file: "" };
    render();
  },
  leave() {
    $("#paperSize").textContent = "";
    document.title = usualTitle;
  },
  refresh: render
});

async function download(button, save, problem) {
  button.disabled = true;
  try {
    showToast("Download started: " + await save($("#printPaper"), open.file));
  } catch { showToast(problem, "error"); }
  button.disabled = false;
}

export function setupPrintPages() {
  $("#printBtn").addEventListener("click", () => print());
  $("#printPng").addEventListener("click", event => download(event.currentTarget, downloadPng, "This browser cannot make the picture. Press Download HTML."));
  $("#printHtml").addEventListener("click", event => download(event.currentTarget, downloadHtml, "Could not make the file. Try again."));
  $("#printDetails").addEventListener("change", render);
  for (const input of $$('input[name="printExams"]')) {
    input.addEventListener("change", () => { open.exams = input.value; render(); });
  }
  // The layout is kept for both pages, on this device alone.
  const layouts = $$('input[name="printLayout"]');
  for (const input of layouts) {
    input.checked = input.value === (localStorage.getItem("printLayout") === "table" ? "table" : "grid");
    input.addEventListener("change", () => { localStorage.setItem("printLayout", input.value); render(); });
  }
}
