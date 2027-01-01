// My exams: the dates and rooms saved from UIU's exam site, the tentative exams, and closed below them the finished ones.
import { searchCatalog } from "../../shared/catalog.js";
import { examPage, usualExamText } from "../../shared/exam-page.js";
import { guessTerm } from "../../shared/term.js";
import { dateStamp, formatTime, shortDate } from "../../shared/time.js";
import { $, $$, announce, h, plural } from "../dom.js";
import { go, hasTop } from "../router.js";
import { dayData, state } from "../store.js";
import { courseText } from "../ui/course-copy.js";
import { hasChanges, renderExamCheck, resetExamCheck, reviewFromPage, setupExamCheck } from "../ui/exam-check.js";
import { drawFolds, fold, openFolds, showOpened } from "../ui/folds.js";
import { exportButton } from "../ui/paper.js";
import { removeAllExams, removeExam } from "../ui/saved-exams.js";
import { datesCard } from "./wide-cards.js";

/** The changes on UCAM come first then. Their button stands with the message. */
function drawButtons() {
  for (const button of $$('#examSite > .btn, #examsEmpty [data-open="import-exams"]')) button.className = "btn " + (hasChanges() ? "btn-secondary" : "btn-primary");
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
  h("div", { class: "section-toolbar" }, h("h3", { text: title }), h("span", { class: "meta" + (tag ? " is-warning" : ""), text: tag || when })),
  h("div", { class: "rows" }, [...clashes.map(text => h("p", { class: "list-note is-danger", text })), ...items.map(examItem)]));

const FOUND_SHOWN = 6;

/** The usual exam day of any course. */
function renderFound() {
  const query = $("#examSearch").value.trim();
  const codes = query ? searchCatalog(state.catalog, query, [], state.aliases).map(([code]) => code) : [];
  const more = codes.length - FOUND_SHOWN;
  const text = !query ? "" : codes.length ? plural(codes.length, "course") : `No course has “${query}” in its code or name.`;
  $("#examFound").replaceChildren(...codes.slice(0, FOUND_SHOWN).map(code =>
    row({ code, known: true }, courseText(code), h("span", { class: "side", text: usualExamText(state.catalog[code]) }))));
  $("#examFoundText").textContent = !query ? "" : more > 0 ? `${plural(more, "more course")}. Type more to find yours.` : codes.length ? "" : text;
  $("#examFoundText").hidden = !$("#examFoundText").textContent;
  return text;
}

/** An open section, or a closed group below the saved exams. The same part of the page moves, so a check that runs in it goes on. */
function placeTentative(tentative) {
  const [part, group] = [$("#tentativeExams"), $("#tentativeFold")];
  const inGroup = !!tentative && !tentative.isMain;
  if (inGroup !== group.contains(part)) {
    if (inGroup) group.append(part);
    else group.after(part);
  }
  part.hidden = !tentative;
  group.hidden = !inGroup;
  if (!tentative) return;
  $("#tentativeTitle").hidden = inGroup; // the group has the title
  $("#tentativeCount").textContent = tentative.rows.length;
  $("#usualNote").textContent = tentative.rows.length ? tentative.about : tentative.note;
  $("#examSite").hidden = inGroup;
  $("#usualCard").hidden = !tentative.rows.length;
  $("#usualCard").replaceChildren(...tentative.warnings.map(({ kind, text }) => h("p", { class: "list-note is-" + kind, text })),
    ...tentative.rows.map(item => row({ ...item, known: !!state.catalog[item.code] }, courseText(item.code, { name: item.name }), h("span", { class: "side", text: item.text }))));
}

/** open: the closed groups to open, when the student comes back to the page */
function render(open = null) {
  const { exams: saved, catalog, mine: codes } = state;
  const { subtitle, main, tentative, closed } = examPage({ saved, codes, catalog, term: state.records.term || guessTerm() });
  $("#examsSubtitle").textContent = subtitle;
  $("#savedExams").hidden = !main;
  $("#savedExamsTitle").textContent = main?.title ?? "";
  $("#savedExamsDate").textContent = saved.savedAt ? `Last updated ${shortDate(dateStamp(new Date(saved.savedAt)))}` : "";
  $("#savedExamsMissing").textContent = main?.missing ?? "";
  $("#savedExamsMissing").hidden = !main?.missing;
  $("#examDays").replaceChildren(...(main?.days ?? []).map(dayCard));
  $("#examUpdate").hidden = !tentative; // with nothing to show, the page has the button
  $("#examsPaper").hidden = $("#examsExportCompact").hidden = !tentative;
  placeTentative(tentative);
  drawFolds($("#examsClosed"), closed.map(({ key, title, items }) => fold(key, title, items.length,
    items.map(item => row(item, courseText(item.code, { name: item.name, status: [item.when] }), h("span", { class: "side", text: item.place }))))), open);
  $("#examHistory").hidden = $("#removeExamsBtn").hidden = !saved.exams.length;
  $("#examsEmpty").hidden = !!tentative;
  const top = hasTop();
  const data = dayData();
  $("#examsDates").replaceChildren(...(top ? [datesCard(data.calendar, ["midterm", "final", "next-term"])] : []));
  renderFound();
  renderExamCheck();
}

export const exams = {
  enter(params, restored) {
    $("#tentativeFold").open = !!restored?.tentative;
    $("#examSearch").value = restored?.query ?? "";
    resetExamCheck();
    render(restored?.open ?? []);
    if (params?.action === "review") reviewFromPage(); // its dialog stays open, so the page does not wait for it
  },
  save: () => ({ tentative: $("#tentativeFold").open, open: openFolds($("#examsClosed")), query: $("#examSearch").value }),
  refresh: () => render()
};

export function setupExams() {
  setupExamCheck(drawButtons);
  for (const box of ["#examsClosed", "#tentativeFold"]) showOpened($(box));
  exportButton("#examsPaper", "my exams", "print-exams", { compact: "#examsExportCompact" });
  $("#examSearch").addEventListener("input", () => announce(renderFound()));
  $("#removeExamsBtn").addEventListener("click", removeAllExams);
}
