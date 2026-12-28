// Results and progress: the credits, and the whole degree on one page. It always opens in a browser tab.
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { cardProgress, creditCard, currentCard, degreeCards, resultFigures } from "../../shared/progress-page.js";
import { hasRecord, runningElsewhere } from "../../shared/record.js";
import { KEYS } from "../../shared/storage.js";
import { dateStamp, shortDate } from "../../shared/time.js";
import { joined } from "../../shared/words.js";
import { $, $$, h } from "../dom.js";
import { go, isPhone } from "../router.js";
import { courseName, reached, save, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { renderMajor } from "../ui/major.js";
import { drawFolds, fold, openFolds } from "../ui/folds.js";
import { drawProgramCards } from "../ui/program-cards.js";
import { showToast } from "../ui/toast.js";
import { startSaving } from "./from-ucam.js";
import { drawTickLists, keepTicked, tickItem } from "./tick.js";
import { showFigures } from "./wide-cards.js";

let ticking = false; // the circles are boxes to tick
let shown = ""; // what the closed trimesters of a phone were drawn for

const dot = kind => h("i", { class: "dot is-" + kind, "aria-hidden": "true" });

function itemNode({ code, state: kind, label, grade, detail, category, text }) {
  if (!code) {
    return h("li", {}, h("button", { type: "button", class: "degree-row", onclick: () => go("electives", { category }) }, dot("open"), h("span", { class: "cut", text, title: text })));
  }
  const known = !!state.catalog[code];
  if (ticking && known) return h("li", {}, tickItem(code));
  const name = courseName(code);
  return h("li", {}, h(known ? "button" : "div", { class: "degree-row", title: [name, detail || label].filter(Boolean).join("\n"), ...(known ? { type: "button", onclick: () => go("course", { code }) } : {}) },
    dot(kind), h("strong", { text: code }), h("span", { class: "cut", text: name }), h("span", { class: "sr-only", text: `, ${label}` }), grade ? h("span", { class: "meta", text: grade }) : null));
}

const cardNode = ({ title, credits, note, items }) => h("section", { class: "card degree-card", "aria-label": title },
  h("div", { class: "section-toolbar" }, h("h2", { text: title }), credits ? h("span", { class: "meta", text: credits }) : null),
  note ? h("p", { class: "hint", text: note }) : null, h("ul", {}, items.map(itemNode)));

/** The degree on a phone: a closed line for each trimester, and only the current one open. saved: the open ones of an earlier visit, or null */
function drawTrimesters(cards, known, saved) {
  const box = $("#degreeCards");
  const about = [state.profile.program, known].join();
  if (shown !== about) box.replaceChildren(); // other results: the current trimester is another one
  shown = about;
  const current = currentCard(cards, reached());
  drawFolds(box, cards.map((card, index) => {
    const { kind, text } = cardProgress(card, known);
    const line = fold(card.title, card.title, text, card.note && h("p", { class: "list-note", text: card.note }), h("ul", {}, card.items.map(itemNode)));
    $("summary", line).prepend(dot(kind));
    line.open = index === current;
    return line;
  }), saved);
}

/** The coloured top: the credits and what is still open, or without results what the program asks for. */
function renderSummary(program, known) {
  const { record, states } = state;
  const { title, done, running, more, text, note } = creditCard({ record, states, completed: state.completed, program });
  $("#resultsSummary").hidden = !known && !program;
  $("#resultsCredits").hidden = !known;
  showFigures($("#resultsFigures"), program ? resultFigures(program, { states, known, count: reached(), major: state.major }) : []);
  $("#creditTitle").textContent = title;
  $("#creditMore").textContent = more;
  $("#creditBar").hidden = done === null;
  $("#creditDone").style.width = `${(done ?? 0) * 100}%`;
  $("#creditRunning").style.width = `${(running ?? 0) * 100}%`;
  $("#creditText").textContent = text;
  const elsewhere = runningElsewhere(record, states, state.records);
  const notes = [note, elsewhere.length && `UCAM lists ${joined(elsewhere)} as running, but My courses does not have ${elsewhere.length === 1 ? "it" : "them"}.`].filter(Boolean);
  $("#creditNotes").hidden = !known || !notes.length;
  $("#creditNotes").replaceChildren(...notes.map(line => h("p", { text: line })));
}

/** saved: the open trimesters of an earlier visit */
function render(saved = null) {
  const phone = isPhone();
  const { record, profile } = state;
  const program = state.programs[profile.program];
  const filled = hasRecord(record);
  if (!program) ticking = false;
  const batch = record.batch || profile.batch;
  const choosing = !program && !filled;
  $("#resultsTitle").textContent = choosing ? "Which program are you in?" : "Results and progress";
  $("#resultsSubtitle").textContent = choosing ? "You then see its trimesters here, its electives, and what is offered next. UCAM can fill this in for you." : [!program ? batch && "Batch " + batch : [PROGRAM_LABELS[profile.program], batch && "batch " + batch].filter(Boolean).join(", "),
    record.attempts.length && record.loadedAt ? "Saved on " + shortDate(dateStamp(new Date(record.loadedAt))) : ""].filter(Boolean).join(". ");
  drawProgramCards($("#resultsProgram"), "h2");
  $("#resultsStart").hidden = filled || !program || ticking || phone;
  $("#resultsUpdate").hidden = $("#resultsUpdateRow").hidden = !filled;
  $("#resultsSave").hidden = $("#resultsSavePhone").hidden = filled;
  $("#resultsDelete").hidden = !filled;
  $("#resultsMajorRow").hidden = !program?.majors;
  if (program) renderMajor($("#resultsMajor"));
  for (const button of $$("[data-tick-courses]")) {
    button.hidden = !program;
    button.setAttribute("aria-pressed", String(ticking));
    button.textContent = ticking ? "Done ticking" : "Tick courses";
  }
  // On a phone, ticking is a rare action once there are results. While ticking, its button is in sight.
  $("#tickPhone").hidden ||= filled && !ticking;
  $("#tickRow").hidden ||= !filled || ticking;
  $("#tickHint").hidden = !ticking;
  $("#degreeKey").hidden = ticking || !program;
  renderSummary(program, filled);
  keepTicked(() => {
    const cards = degreeCards(program, state.states, state.catalog, { major: state.major, planned: state.draft });
    if (phone) drawTrimesters(cards, filled, saved);
    else $("#degreeCards").replaceChildren(...cards.map(cardNode));
    $("#tickLists").hidden = !ticking;
    if (ticking) drawTickLists($("#tickFolds"), program);
    else $("#tickFolds").replaceChildren();
  });
}

async function deleteResults() {
  if (!(await confirm({ title: "Delete my results?", desc: "This deletes your results and the courses you ticked from this device. UCAM is not changed.",
    confirmLabel: "Delete my results", tone: "danger" }))) return;
  await save({ [KEYS.academicRecord]: null });
  showToast("Your results are deleted from this device.", "success");
}

function setTicking(value) {
  ticking = value;
  render();
}

export const results = {
  enter(params, saved) {
    ticking = saved?.ticking ?? false;
    render(saved?.open ?? null);
  },
  save: () => ({ ticking, open: isPhone() ? openFolds($("#degreeCards")) : null }),
  refresh: () => render(),
  escape() {
    if (!ticking) return false;
    setTicking(false);
    return true;
  }
};

export function setupResults() {
  for (const button of $$("#resultsSave, #resultsSavePhone")) button.addEventListener("click", () => startSaving("results"));
  $("#resultsDelete").addEventListener("click", deleteResults);
  for (const button of $$("[data-tick-courses]")) button.addEventListener("click", () => setTicking(!ticking));
}
