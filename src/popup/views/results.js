// Results: the credits, a bar with a part for each trimester, and the courses of one trimester. It always opens in a browser tab.
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { cgpaLabel, gradeAverages, GRADING_POLICY, termGpaLabel } from "../../shared/grading.js";
import { cardFigure, cardProgress, cardShares, creditCard, currentCard, degreeCards, degreeTimeline, resultFigures } from "../../shared/progress-page.js";
import { hasRecord, runningElsewhere } from "../../shared/record.js";
import { KEYS } from "../../shared/storage.js";
import { isTerm, plannedTerm, shiftTerm } from "../../shared/term.js";
import { dateStamp, shortDate } from "../../shared/time.js";
import { joined } from "../../shared/words.js";
import { $, $$, h, plural } from "../dom.js";
import { go, isPhone } from "../router.js";
import { courseCredits, reached, save, state } from "../store.js";
import { confirm, openDialog } from "../ui/dialogs.js";
import { courseText } from "../ui/course-copy.js";
import { renderMajor, renderMajorNote } from "../ui/major.js";
import { drawProgramCards } from "../ui/program-cards.js";
import { showToast } from "../ui/toast.js";
import { startSaving } from "./from-ucam.js";
import { gradingRows } from "./grading-export.js";
import { forgetDetails, showResultsExports } from "./results-export.js";
import { drawTickLists, keepTicked, tickItem } from "./tick.js";
import { showFigures } from "./wide-cards.js";

let ticking = false; // the circles are boxes to tick
let chosen = ""; // the title of the trimester or list that is open

const dot = kind => h("i", { class: "dot is-" + kind, "aria-hidden": "true" });

/** One course or one place to fill from a list: its name on top, below it the code, the credits and how it stands, the grade at the end. */
function itemNode({ code, state: kind, label, grade, point, detail, category, text }) {
  if (!code) {
    return h("li", {}, h("button", { type: "button", class: "degree-row", onclick: () => go("electives", { category }) },
      dot("open"), h("span", { class: "row-copy" }, h("strong", { text }), h("span", { text: "Not chosen yet" }))));
  }
  const known = !!state.catalog[code];
  if (ticking && known) return h("li", {}, tickItem(code));
  return h("li", {}, h(known ? "button" : "div", { class: "degree-row", title: detail || null, ...(known ? { type: "button", onclick: () => go("course", { code }) } : {}) },
    dot(kind), courseText(code, { status: [label] }), grade ? h("span", { class: "result-grade" },
      h("strong", { text: grade }), point != null && h("span", { title: "Grade point", "aria-label": `Grade point ${point.toFixed(2)}`, text: `${point.toFixed(2)} pts` })) : null));
}

/** A list outside the plan: its name, how far it is, and what that counts. */
function chipLines(card, known, running, planned) {
  const { value, unit } = cardFigure(card, known);
  const caption = [unit, running && `${running} running`].filter(Boolean).join(" · ");
  return [h("span", { class: "figure-label", text: card.title }),
    h("span", { class: "figure-value" }, h("strong", { text: value }), planned ? h("span", { class: "figure-planned", text: `${planned} planned` }) : null),
    caption && h("span", { class: "meta", text: caption })];
}

/** The tab of a trimester is one part of the bar. A list outside the plan has a tab with its name. */
function degreeTab(card, index, known) {
  const running = known && card.list?.running;
  const planned = card.items.filter(item => item.state === "planned").length;
  const text = [cardProgress(card, known).text, running && `${running} running`, planned && `${planned} planned`].filter(Boolean).join(" · ");
  const label = [card.title, text].filter(Boolean).join(", ");
  const selected = card.title === chosen;
  const share = cardShares(card);
  return h("button", { type: "button", role: "tab", id: "degree-tab-" + index, class: card.term ? "term-tab" : "term-chip",
    "aria-selected": String(selected), "aria-controls": "degreeCards", tabindex: selected ? "0" : "-1", "aria-label": label,
    title: [label, ...(card.majorDetails ?? [])].join("\n"), onclick: ({ detail }) => choose(card.title, detail > 0) },
    card.term ? [h("span", { class: "term-meter", "aria-hidden": "true" }, Object.entries(share).map(([kind, part]) => h("i", { class: "is-" + kind, style: `width: ${part * 100}%` }))),
      h("span", { text: card.term })]
      : chipLines(card, known, running, planned));
}

/** The bar of the degree and, below the summary, the courses of the trimester or list that is chosen. */
function renderDegree(program, known, timeline, count, averages) {
  const cards = degreeCards(program, state.states, state.catalog, { major: state.major, planned: state.draft, timeline });
  if (!cards.some(({ title }) => title === chosen)) chosen = cards[currentCard(cards, count, timeline.current)]?.title ?? "";
  const tabs = cards.map((card, index) => degreeTab(card, index, known));
  const terms = tabs.filter((tab, index) => cards[index].term);
  $("#degreeTabs").hidden = cards.length < 2;
  $("#degreeTerms").hidden = !terms.length;
  $("#degreeTerms").replaceChildren(...terms);
  $("#degreeMore").replaceChildren(...tabs.filter((tab, index) => !cards[index].term));

  const at = cards.findIndex(({ title }) => title === chosen);
  const card = cards[at];
  drawTickSteps(cards, at);
  const panel = $("#degreeCards");
  panel.hidden = !card;
  if (!card) {
    panel.before($("#tickBtn"));
    return panel.replaceChildren();
  }
  if (cards.length < 2) panel.removeAttribute("aria-labelledby");
  else panel.setAttribute("aria-labelledby", "degree-tab-" + at);
  // The chip of a list already says how far it is.
  const term = card.term && isTerm(timeline.batch) ? shiftTerm(timeline.batch, card.term - 1) : "";
  const gpa = averages.terms.get(term);
  const facts = [card.credits, known && (card.term || cards.length < 2) && cardProgress(card, known).text,
    gpa && `${termGpaLabel(gpa)} ${gpa.gpa.toFixed(2)}`].filter(Boolean).join(" · ");
  const mark = $("#tickBtn"); // it moves with the heading, and keeps the focus
  const focused = document.activeElement === mark;
  panel.replaceChildren(h("div", { class: "term-head" }, h("h2", { text: card.title }), mark, facts ? h("span", { class: "meta", text: facts }) : null),
    ...(card.majorDetails ?? []).map(text => h("p", { class: "hint", text })),
    ...(card.note ? [h("p", { class: "hint", text: card.note })] : []),
    h("ul", { class: "degree-list" }, card.items.map(itemNode)));
  if (focused) mark.focus({ preventScroll: true });
}

/** The trimesters that Previous and Next walk along. A list outside the plan stands after the last one. */
let steps = [];

function drawTickSteps(cards, at) {
  steps = cards.filter(card => card.term).map(card => card.title);
  const here = steps.indexOf(chosen);
  const step = here < 0 ? steps.length : here;
  $("#tickTerm").textContent = cards[at]?.title ?? "";
  $("#tickPrev").disabled = step <= 0;
  $("#tickNext").disabled = step >= steps.length - 1;
}

/** by: -1 or 1. The courses of the new trimester come into view, the bar stays where it is. */
function stepTerm(by) {
  const here = steps.indexOf(chosen);
  chosen = steps[(here < 0 ? steps.length : here) + by] ?? chosen;
  render();
  $("#degreeCards").scrollIntoView();
  const pressed = $(by < 0 ? "#tickPrev" : "#tickNext");
  (pressed.disabled ? $(by < 0 ? "#tickNext" : "#tickPrev") : pressed).focus({ preventScroll: true });
}

/** The tabs are drawn again, so the focus is put back on the one that is chosen. pressed: with a finger or the mouse, not with the arrow keys */
function choose(title, pressed) {
  const inTabs = $("#degreeTabs").contains(document.activeElement);
  chosen = title;
  render();
  if (inTabs) $('#degreeTabs [aria-selected="true"]').focus({ preventScroll: pressed });
  // On a phone the courses stand below the screen.
  if (pressed && isPhone()) $("#degreeCards").scrollIntoView();
}

/** The arrow keys walk along the tabs, as in every row of tabs. */
function moveTab(event) {
  const tabs = $$("[role=tab]", $("#degreeTabs"));
  const at = tabs.indexOf(event.target);
  const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[event.key];
  if (at < 0 || next === undefined) return;
  event.preventDefault();
  tabs[(next + tabs.length) % tabs.length].click();
}

/** The summary: the credits and what is still open, or without results what the program asks for. */
function renderSummary(program, known, count, averages) {
  const { record, states } = state;
  const { title, percent, more, text, note } = creditCard({ record, states, completed: state.completed, program, planned: state.draft, creditsOf: courseCredits });
  $("#resultsSummary").hidden = !known && !program;
  showFigures($("#resultsFigures"), program ? resultFigures(program, { states, known, count, major: state.major }) : []);
  $("#creditTitle").textContent = known ? title : "Your degree";
  $("#creditPercent").textContent = known && percent ? `(${percent})` : "";
  $("#creditMore").textContent = known ? more : "";
  const { cgpa } = averages;
  $("#resultsCgpa").hidden = cgpa == null;
  $("#resultsCgpa").replaceChildren(...cgpa == null ? [] : [h("span", { text: cgpaLabel(averages) }), " ", h("strong", { text: cgpa.toFixed(2) })]);
  $("#creditText").textContent = known ? text : "";
  $("#creditText").hidden = !known || !text;
  const elsewhere = runningElsewhere(record, states, state.records);
  const notes = [note, elsewhere.length && `UCAM lists ${joined(elsewhere)} as running, but My courses does not have ${elsewhere.length === 1 ? "it" : "them"}.`].filter(Boolean);
  $("#creditNotes").hidden = !known || !notes.length;
  $("#creditNotes").replaceChildren(...notes.map(line => h("p", { text: line })));
}

function render() {
  const phone = isPhone();
  const { record, profile } = state;
  const program = state.programs[profile.program];
  const filled = hasRecord(record);
  if (!program) ticking = false;
  const batch = record.batch || profile.batch;
  const choosing = !program && !filled;
  $("#resultsTitle").textContent = choosing ? "Choose your program" : "Results";
  $("#resultsSubtitle").textContent = choosing ? "Sets your curriculum and electives." : [!program ? batch && "Batch " + batch : [PROGRAM_LABELS[profile.program], batch && "batch " + batch].filter(Boolean).join(", "),
    record.attempts.length && record.loadedAt ? "Last updated " + shortDate(dateStamp(new Date(record.loadedAt))) : ""].filter(Boolean).join(". ");
  drawProgramCards($("#resultsProgram"), "h2");
  $("#resultsStart").hidden = $("#resultsSavePhone").hidden = filled || ticking;
  $("#resultsStart").textContent = choosing ? "Or import your UCAM results, which set your program too." : "Import your results from UCAM or mark completed courses manually.";
  $("#resultsDelete").hidden = !filled;
  const canExport = filled || state.draft.length > 0;
  showResultsExports(canExport);
  $("#resultsMajorRow").hidden = !program?.majors;
  if (program) renderMajor($("#resultsMajor"));
  renderMajorNote("results", !ticking);
  // On a phone the courses come before the major that is suggested.
  const note = $('[data-view="results"] [data-major-note]');
  const before = $(phone ? "#degreeCards" : "#resultsSummary");
  if (note.previousElementSibling !== before) before.after(note);
  $("#tickBtn").hidden = !program || ticking; // the bar at the bottom ends it
  $("#tickHint").hidden = !ticking;
  $("#tickBar").hidden = !ticking;
  $("#tickCount").textContent = ticking ? plural(record.marked.length, "course") + " marked" : "";
  $("#degreeKey").hidden = ticking || !program;
  const timeline = degreeTimeline(program, record, profile.batch, plannedTerm(state.plan.term));
  const count = timeline.reached || reached();
  const averages = gradeAverages(state.states, record, courseCredits);
  renderSummary(program, filled, count, averages);
  keepTicked(() => {
    renderDegree(program, filled, timeline, count, averages);
    $("#tickLists").hidden = !ticking;
    if (ticking) drawTickLists($("#tickFolds"), program);
    else $("#tickFolds").replaceChildren();
  });
}

async function deleteResults() {
  if (!(await confirm({ title: "Delete my results?", desc: "This deletes your results, the name and ID saved with them, and the courses you marked as completed from this device. UCAM is not changed.",
    confirmLabel: "Delete my results", tone: "danger" }))) return;
  await save({ [KEYS.academicRecord]: null, [KEYS.studentDetails]: null });
  forgetDetails();
  showToast("Your results are deleted from this device.", "success");
}

function setTicking(value) {
  ticking = value;
  render();
  // The button that was pressed is gone, so the focus goes to the one that took its place.
  $(value ? "#tickDone" : "#tickBtn").focus({ preventScroll: true });
}

export const results = {
  enter(params, saved) {
    ticking = saved?.ticking ?? false;
    chosen = saved?.chosen ?? "";
    render();
  },
  save: () => ({ ticking, chosen }),
  refresh: () => render(),
  escape() {
    if (!ticking) return false;
    setTicking(false);
    return true;
  }
};

export function setupResults() {
  const grading = $("#gradingDialog");
  $("#gradingRows").replaceChildren(...gradingRows());
  $("#gradingSource").href = GRADING_POLICY;
  $("#resultsGradingBtn").addEventListener("click", () => openDialog(grading, $("#gradingTitle")));
  $("#openGradingExport").addEventListener("click", () => {
    grading.close();
    go("print-grading");
  });
  let backdropPressed = false;
  grading.addEventListener("pointerdown", event => { backdropPressed = event.target === grading; });
  grading.addEventListener("click", event => { if (backdropPressed && event.target === grading) grading.close(); });
  for (const button of $$("#resultsSavePhone")) button.addEventListener("click", () => startSaving("results"));
  $("#resultsDelete").addEventListener("click", deleteResults);
  $("#degreeTabs").addEventListener("keydown", moveTab);
  $("#tickDone").addEventListener("click", () => setTicking(false));
  $("#tickPrev").addEventListener("click", () => stepTerm(-1));
  $("#tickNext").addEventListener("click", () => stepTerm(1));
  $("#tickBtn").addEventListener("click", () => setTicking(true));
}
