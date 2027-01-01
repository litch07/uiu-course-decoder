// Results: the credits beside the trimesters to choose from, and below them the courses of the one that is chosen. Two views share that layout:
// what the student has recorded, and the degree plan.
// It always opens in a browser tab.
import { programLine } from "../../shared/programs.js";
import { cgpaLabel, gradeAverages, GRADING_POLICY, termGpaLabel, termTotals } from "../../shared/grading.js";
import { cardFigure, cardProgress, cardShares, creditCard, currentCard, degreeCards, degreeTimeline, resultFigures, resultHistory, resultSign, termTiles, tileColumns } from "../../shared/progress-page.js";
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
import { showOpened } from "../ui/folds.js";
import { renderMajor, renderMajorNote } from "../ui/major.js";
import { drawProgramCards } from "../ui/program-cards.js";
import { drawGroups } from "../ui/result-groups.js";
import { showToast } from "../ui/toast.js";
import { gradingRows } from "./grading-export.js";
import { forgetDetails, showResultsExports } from "./results-export.js";
import { drawTickLists, keepTicked, tickItem } from "./tick.js";
import { figureParts, showFigures } from "./wide-cards.js";

let ticking = false; // the circles are boxes to tick
let chosen = ""; // the title of the trimester or list that is open
let byTerm = true; // the recorded trimesters, or else the degree plan; it stays until the tab closes
const ALL = "All";
let chosenTerm = ""; // the title of the recorded trimester that is open, or ALL

const dot = kind => h("i", { class: "dot is-" + kind, "aria-hidden": "true" });

/** A course in the list of a trimester. known: it has a course page, of the course `open`. copy: see courseCopy */
const courseNode = ({ code, open = code, known, sign, detail, copy, grade, point }) =>
  h("li", {}, h(known ? "button" : "div", { class: "degree-row", title: detail || null, ...(known ? { type: "button", onclick: () => go("course", { code: open }) } : {}) },
    dot(sign), courseText(code, copy), grade ? h("span", { class: "result-grade" },
      h("strong", { text: grade }), point != null && h("span", { title: "Grade point", "aria-label": `Grade point ${point.toFixed(2)}`, text: `${point.toFixed(2)} pts` })) : null));

/** One course or one place to fill from a list: its name on top, below it the code, the credits and how it stands, the grade at the end. */
function itemNode({ code, state: kind, label, grade, point, detail, category, text }) {
  if (!code) {
    return h("li", {}, h("button", { type: "button", class: "degree-row", onclick: () => go("electives", { category }) },
      dot("open"), h("span", { class: "row-copy" }, h("strong", { text }), h("span", { text: "Not chosen yet" }))));
  }
  const known = !!state.catalog[code];
  if (ticking && known) return h("li", {}, tickItem(code));
  return courseNode({ code, known, sign: kind, detail, copy: { status: [label] }, grade, point });
}

/** The tab of a trimester is one part of the bar. A list outside the plan has a tab with its name. */
function degreeTab(card, index, known) {
  const running = known && card.list?.running;
  const planned = card.items.filter(item => item.state === "planned").length;
  const text = [cardProgress(card, known).text, running && `${running} running`, planned && `${planned} planned`].filter(Boolean).join(" · ");
  const label = [card.title, text].filter(Boolean).join(", ");
  const selected = card.title === chosen;
  const share = cardShares(card);
  return h("button", { type: "button", role: "tab", id: "degree-tab-" + index, class: card.term ? "term-tab" : "term-chip figure-card",
    "aria-selected": String(selected), "aria-controls": "degreeCards", tabindex: selected ? "0" : "-1", "aria-label": label,
    title: [label, ...(card.majorDetails ?? [])].join("\n"), onclick: ({ detail }) => choose(card.title, detail > 0) },
    card.term ? [h("span", { class: "term-meter", "aria-hidden": "true" }, Object.entries(share).map(([kind, part]) => h("i", { class: "is-" + kind, style: `width: ${part * 100}%` }))),
      h("span", { text: card.term })]
      : figureParts({ title: card.title, ...cardFigure(card, known), running: running || 0, planned }));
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
  drawTermBar(cards, at);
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

/** The bar at the bottom: on a narrow screen it changes the trimester once the row of them is out of sight, and it is there while courses are marked. */
function drawTermBar(cards, at) {
  steps = cards.filter(card => card.term).map(card => card.title);
  const here = steps.indexOf(chosen);
  const step = here < 0 ? steps.length : here;
  $("#tickBar").hidden = !ticking && steps.length < 2;
  $("#tickBar").classList.toggle("is-ticking", ticking);
  $("#tickTerm").replaceChildren(...cards.map(({ title }) => h("option", { value: title, text: title })));
  $("#tickTerm").value = cards[at]?.title ?? "";
  $("#tickPrev").disabled = step <= 0;
  $("#tickNext").disabled = step >= steps.length - 1;
}

/** From the bar: the courses of the new trimester come into view, the bar stays where it is. */
function show(title) {
  chosen = title;
  render();
  $("#degreeCards").scrollIntoView();
}

/** by: -1 or 1 */
function stepTerm(by) {
  const here = steps.indexOf(chosen);
  show(steps[(here < 0 ? steps.length : here) + by] ?? chosen);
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
  const tabs = $$("[role=tab]", event.currentTarget);
  const at = tabs.indexOf(event.target);
  const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[event.key];
  if (at < 0 || next === undefined) return;
  event.preventDefault();
  tabs[(next + tabs.length) % tabs.length].click();
}

/** The summary: the credits and what is still open, or without results what the program asks for. */
function renderSummary(program, known, count, averages) {
  const { record, states } = state;
  const { title, percent, more, text, note, ...shares } = creditCard({ record, states, completed: state.completed, program, planned: state.draft, creditsOf: courseCredits });
  $("#resultsSummary").hidden = !known && !program;
  showFigures($("#resultsFigures"), program ? resultFigures(program, { states, known, count, major: state.major }) : []);
  $("#creditTitle").textContent = known ? title : "Your degree";
  $("#creditPercent").textContent = known && percent ? `(${percent})` : "";
  $("#creditMore").textContent = known ? more : "";
  const parts = known ? ["done", "running", "planned"].filter(kind => shares[kind]) : [];
  $("#creditBar").hidden = !known || shares.done == null;
  $("#creditBar").replaceChildren(...parts.map(kind => h("i", { class: "is-" + kind, style: `width: ${shares[kind] * 100}%` })));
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

/** The recorded trimesters to choose from, and the courses of one, or of all of them as groups that open and close. */
function renderHistory() {
  const { record, states, catalog } = state;
  const groups = resultHistory({ record, states, catalog, totals: termTotals(states, record, courseCredits) });
  const tiles = termTiles(groups);
  if (chosenTerm !== ALL && !tiles.some(({ title }) => title === chosenTerm)) chosenTerm = tiles.at(-1)?.title ?? ""; // the current trimester
  const count = plural(groups.reduce((sum, { rows }) => sum + rows.length, 0), "course");
  const all = { title: ALL, label: ALL, note: count, running: false, about: `All trimesters, ${count}` };
  $("#termTabs").replaceChildren(...[all, ...tiles].map(({ title, label, note, running, about }, index) => h("button", { type: "button", role: "tab", id: "term-tab-" + index, class: "term-tab",
    "aria-selected": String(title === chosenTerm), "aria-controls": "resultsHistory", tabindex: title === chosenTerm ? "0" : "-1", "aria-label": about, title: about,
    onclick: ({ detail }) => chooseTerm(title, detail > 0) }, h("strong", { text: label }), h("span", { class: running ? "is-now" : "", text: note }))));
  fitTermTabs();
  const signs = new Set(record.attempts.length ? groups.filter(({ term }) => term !== undefined).flatMap(({ rows }) => rows.map(row => resultSign(row.state))) : []);
  for (const entry of $$("#resultsKey > span")) entry.hidden = !signs.has(entry.dataset.sign);
  $("#resultsHistory").setAttribute("aria-labelledby", $('#termTabs [aria-selected="true"]').id);

  const group = groups.find(({ title }) => title === chosenTerm);
  $("#resultsKey").hidden = !group; // the list of all has no signs
  $("#termCard").hidden = !group;
  $("#termAll").hidden = !!group;
  if (group) {
    const at = tiles.findIndex(({ title }) => title === chosenTerm);
    $("#termTitle").textContent = group.title;
    $("#termFacts").textContent = [plural(group.rows.length, "course"), ...(group.running ? ["Running"] : []), ...group.totals.map(({ label, value }) => `${label} ${value}`)].join(" · ");
    $("#termPrev").disabled = at === 0;
    $("#termNext").disabled = at === tiles.length - 1;
    for (const [button, step] of [[$("#termPrev"), -1], [$("#termNext"), 1]]) button.onclick = () => stepRecorded(button, tiles[at + step].title);
    $("#termRows").replaceChildren(...group.rows.map(({ code, open, name, credits, grade, point, state: word }) =>
      courseNode({ code, open, known: !!catalog[open], sign: resultSign(word), copy: { name, credits, status: [word] }, grade, point })));
  }
  drawGroups($("#resultsGroups"), groups.map(({ rows, ...rest }) =>
    ({ ...rest, rows: rows.map(({ open, ...row }) => ({ ...row, ...(catalog[open] && { onclick: () => go("course", { code: open }) }) })) })));
  nameFolds();
}

/** The tiles of All and the trimesters are all alike (see tileColumns). On a phone they are one strip. The chosen one is brought into sight. */
function fitTermTabs() {
  const box = $("#termTabs");
  box.style.setProperty("--columns", tileColumns(box.children.length));
  const tab = $('[aria-selected="true"]', box);
  const all = box.firstElementChild;
  const covered = getComputedStyle(all).position === "sticky" && tab !== all ? all.offsetWidth : 0; // on a phone
  if (tab.offsetLeft < box.scrollLeft + covered || tab.offsetLeft + tab.offsetWidth > box.scrollLeft + box.clientWidth)
    box.scrollLeft = tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2;
  if (tab.offsetTop < box.scrollTop || tab.offsetTop + tab.offsetHeight > box.scrollTop + box.clientHeight)
    box.scrollTop = tab.offsetTop - (box.clientHeight - tab.offsetHeight) / 2;
}

/** As choose, for the recorded trimesters. */
function chooseTerm(title, pressed) {
  chosenTerm = title;
  render();
  $('#termTabs [aria-selected="true"]').focus({ preventScroll: pressed });
  if (pressed && isPhone()) $("#resultsHistory").scrollIntoView();
}

/** The name stays at the top while the courses pass, so another trimester begins there. */
function stepRecorded(button, title) {
  chosenTerm = title;
  render();
  const card = $("#termCard");
  if (card.getBoundingClientRect().top < card.closest(".body").getBoundingClientRect().top) card.scrollIntoView();
  (button.disabled ? $(button.id === "termPrev" ? "#termNext" : "#termPrev") : button).focus({ preventScroll: true });
}

const foldsOpen = () => $$("#resultsGroups details").every(fold => fold.open);
const nameFolds = () => { $("#resultsFolds").textContent = foldsOpen() ? "Collapse all" : "Expand all"; };

function render() {
  const phone = isPhone();
  const { record, profile } = state;
  const program = state.programs[profile.program];
  const filled = hasRecord(record);
  if (!program) ticking = false;
  const history = byTerm && record.attempts.length > 0;
  if (history) ticking = false;
  $('[data-view="results"]').classList.toggle("is-history", history);
  $("#resultsView").hidden = !record.attempts.length;
  $(`#resultsView [value="${history ? "terms" : "plan"}"]`).checked = true;
  $("#resultsHistory").hidden = $("#termTabs").hidden = !history;
  const batch = record.batch || profile.batch;
  const choosing = !program && !filled;
  $("#resultsTitle").textContent = choosing ? "Choose your program" : "Results";
  $("#resultsSubtitle").textContent = choosing ? "Sets your curriculum and electives." : [programLine(program && profile.program, batch),
    record.attempts.length && record.loadedAt ? "Last updated " + shortDate(dateStamp(new Date(record.loadedAt))) : ""].filter(Boolean).join(". ");
  drawProgramCards($("#resultsProgram"), "h2");
  $("#resultsStart").hidden = filled || ticking;
  $("#resultsStartMark").hidden = !program;
  $("#resultsSave").hidden = !filled; // the card has the button then
  $("#resultsStartText").textContent = program ? "Import them from UCAM, or mark the courses you completed." : "Import them from UCAM. That sets your program too.";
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
  $("#tickBtn").hidden = !program || !filled || ticking; // the bar at the bottom ends it
  $("#tickHint").hidden = !ticking;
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
  if (history) {
    $("#tickBar").hidden = true;
    renderHistory();
  } else $("#resultsGroups").replaceChildren();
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
  if (ticking) byTerm = false; // the boxes are in the degree plan
  render();
  // The button that was pressed is gone, so the focus goes to the one that took its place.
  $(value ? "#tickDone" : $("#tickBtn").hidden ? "#resultsStartMark" : "#tickBtn").focus({ preventScroll: true });
}

export const results = {
  enter(params, saved) {
    ticking = saved?.ticking ?? false;
    if (ticking) byTerm = false;
    chosenTerm = saved?.chosenTerm ?? "";
    $("#resultsGroups").replaceChildren();
    chosen = saved?.chosen ?? "";
    render();
    for (const fold of $$("#resultsGroups details")) fold.open = saved?.folds?.[fold.dataset.group] ?? fold.open;
    nameFolds();
  },
  save: () => ({ ticking, chosen, chosenTerm, folds: Object.fromEntries($$("#resultsGroups details").map(fold => [fold.dataset.group, fold.open])) }),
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
  $("#resultsDelete").addEventListener("click", deleteResults);
  for (const tabs of [$("#degreeTabs"), $("#termTabs")]) tabs.addEventListener("keydown", moveTab);
  $("#resultsView").addEventListener("change", ({ target }) => {
    byTerm = target.value === "terms";
    render();
  });
  $("#resultsFolds").addEventListener("click", () => {
    const open = !foldsOpen();
    for (const fold of $$("#resultsGroups details")) fold.open = open;
    nameFolds();
  });
  showOpened($("#resultsGroups"));
  $("#resultsGroups").addEventListener("toggle", nameFolds, true); // it does not bubble
  $("#tickDone").addEventListener("click", () => setTicking(false));
  $("#tickPrev").addEventListener("click", () => stepTerm(-1));
  $("#tickNext").addEventListener("click", () => stepTerm(1));
  $("#tickTerm").addEventListener("change", ({ target }) => show(target.value));
  $("#resultsStartMark").addEventListener("click", () => {
    setTicking(true);
    $("#degreeCards").scrollIntoView();
  });
  // The bar would repeat the row of trimesters while that is on screen.
  new IntersectionObserver(([{ isIntersecting }]) => $("#tickBar").classList.toggle("is-idle", isIntersecting)).observe($("#degreeTerms"));
  $("#tickBtn").addEventListener("click", () => setTicking(true));
}
