// My exams: the dates and rooms saved from UIU's exam site, and the usual exam days of the other courses.
import { searchCatalog } from "../../shared/catalog.js";
import { examPage, usualExamText } from "../../shared/exam-page.js";
import { EXAMCON } from "../../shared/examcon.js";
import { loadText } from "../../shared/page-load.js";
import { guessTerm } from "../../shared/term.js";
import { dateStamp, formatTime, shortDate } from "../../shared/time.js";
import { $, $$, announce, h, plural } from "../dom.js";
import { current, go, hasTop } from "../router.js";
import { dayData, state } from "../store.js";
import { courseText } from "../ui/course-copy.js";
import { hasChanges, renderExamCheck, resetExamCheck, setupExamCheck } from "../ui/exam-check.js";
import { pageLoader, showSaved } from "../ui/page-load.js";
import { removeAllExams, removeExam } from "../ui/saved-exams.js";
import { datesCard } from "./wide-cards.js";

const loader = pageLoader({
  box: () => $("#examsMsg"), isOpen: () => current()?.name === "exams", done: (_name, response) => showSaved(response), changed: drawButtons
});

function drawButtons() {
  for (const button of $$("[data-save-exams]")) {
    button.disabled = loader.busy();
    // Signing in, or the changes on UCAM, come first then. Their buttons stand with the message.
    if (button.matches(".btn:not(.btn-small)")) button.className = "btn " + (loader.waits() || hasChanges() ? "btn-secondary" : "btn-primary");
  }
}

/** A row that opens the course page at its exam. A course outside the catalog has no page. kind: another class for the row */
const row = ({ code, known, kind = "" }, ...children) => known
  ? h("button", { type: "button", class: "row " + kind, onclick: () => go("course", { code, at: "#courseExam" }) }, children)
  : h("div", { class: "row " + kind }, children);

function examItem(item) {
  const { code, section, name, start, end, place, rooms, known, stray } = item;
  const more = rooms.length > 0 || stray || !known;
  return h("div", {},
    row({ ...item, kind: "class-row" }, h("span", { class: "class-row-time" }, h("strong", { text: formatTime(start) }), h("span", { class: "until", text: formatTime(end) })),
      courseText(code, { name, status: [section] }), place ? h("span", { class: "class-row-room", text: place }) : null),
    more ? h("div", { class: "exam-more" },
      ...(rooms.length ? ["Find your room by your student ID:", ...rooms] : []).map(text => h("p", { class: "line", text })),
      stray ? h("p", { class: "line is-warning", text: "Not in your courses. Remove it if you dropped it." }) : null,
      stray || !known ? h("button", { type: "button", class: "btn btn-secondary btn-small is-danger", "aria-label": "Remove the saved exam of " + code, text: "Remove", onclick: () => removeExam(code) }) : null) : null);
}

const dayCard = ({ title, when, tag, clashes, items }) => h("section", { class: "day", "aria-label": title },
  h("div", { class: "section-toolbar" }, h("h2", { text: title }), h("span", { class: "meta" + (tag ? " is-warning" : ""), text: tag || when })),
  h("div", { class: "rows" }, [...clashes.map(text => h("p", { class: "list-note is-danger", text })), ...items.map(examItem)]));

const FOUND_SHOWN = 6;

/** The usual exam day of any course: only the popup of a computer has no room for the search. */
function renderFound() {
  const query = $("#examSearch").value.trim();
  const codes = query ? searchCatalog(state.catalog, query, [], state.aliases).map(([code]) => code) : [];
  const more = codes.length - FOUND_SHOWN;
  const text = !query ? "" : codes.length ? plural(codes.length, "course") : `No course has “${query}” in its code or name.`;
  $("#examFound").replaceChildren(...codes.slice(0, FOUND_SHOWN).map(code =>
    row({ code, known: true }, courseText(code), h("span", { class: "side", text: usualExamText(state.catalog[code]) }))));
  $("#examFoundText").textContent = !query ? "Its tentative day and slot. UIU can change them." : more > 0 ? `${plural(more, "more course")}. Type more to find yours.` : codes.length ? "" : text;
  return text;
}

function render() {
  const { exams: saved, catalog, mine: codes } = state;
  const { subtitle, ahead, days, usual, past } = examPage({ saved, codes, catalog, term: state.records.term || guessTerm() });
  $("#examsSubtitle").textContent = subtitle;
  $("#examDays").replaceChildren(...days.map(dayCard));
  $("#usualExams").hidden = !usual;
  if (usual) {
    $("#usualTitle").textContent = usual.title;
    $("#usualNote").textContent = usual.note;
    $("#usualCard").hidden = !usual.rows.length;
    $("#usualCard").replaceChildren(...usual.warnings.map(({ kind, text }) => h("p", { class: "list-note is-" + kind, text })),
      ...usual.rows.map(item => row({ ...item, known: !!catalog[item.code] }, courseText(item.code, { name: item.name }), h("span", { class: "side", text: item.text }))));
  }
  $("#examSite").hidden = ahead;
  $("#examUpdate").hidden = !ahead;
  $("#examUpdateText").textContent = ahead && saved.savedAt ? `Saved on ${shortDate(dateStamp(new Date(saved.savedAt)))}.` : "";
  $("#examUpdateText").hidden = !$("#examUpdateText").textContent;
  $("#examsOver").hidden = !past;
  if (past) {
    $("#examsOverTitle").textContent = past.title;
    $("#examsOverCount").textContent = past.count;
    $("#examsOverRows").replaceChildren(...past.items.map(item => row(item, courseText(item.code, { name: item.name, status: [item.when] }), h("span", { class: "side", text: item.place }))));
  }
  $("#removeExamsBtn").hidden = !saved.exams.length;
  const empty = !saved.exams.length && !codes.length;
  $("#examsEmpty").hidden = !empty;
  if (empty) $("#examSite").hidden = true;
  const top = hasTop();
  const data = dayData();
  $("#examsDates").replaceChildren(...(top ? [datesCard(data.calendar, ["midterm", "final", "next-term"])] : []));
  renderFound();
  renderExamCheck();
}

export const exams = {
  enter(params, restored) {
    $("#examsOver").open = !!restored?.over;
    $("#examSearch").value = restored?.query ?? "";
    loader.reset("exams");
    resetExamCheck();
    render();
  },
  save: () => ({ over: $("#examsOver").open, query: $("#examSearch").value }),
  refresh: render
};

export function setupExams() {
  setupExamCheck(drawButtons);
  $("#examSearch").addEventListener("input", () => announce(renderFound()));
  $("#examsLoadText").textContent = loadText("exams");
  $("#examSiteBtn").addEventListener("click", () => chrome.tabs.create({ url: EXAMCON }));
  for (const button of $$("[data-save-exams]")) button.addEventListener("click", () => loader.press("exams"));
  $("#removeExamsBtn").addEventListener("click", removeAllExams);
}
