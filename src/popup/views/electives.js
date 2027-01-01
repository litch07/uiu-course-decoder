// Electives, a tab of Plan: the lists of the student's program on one side, and the courses of one list on the other. It always opens in a browser tab.
import { majorWord } from "../../shared/curriculum.js";
import { choiceCount, electiveChoices, electiveFigures, electiveParts, isListed, offeredNote, startChoice } from "../../shared/electives-page.js";
import { isStarted } from "../../shared/eligibility.js";
import { usualExamText } from "../../shared/exam-page.js";
import { hasRecord } from "../../shared/record.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, h, icon, plural } from "../dom.js";
import { refresh } from "../router.js";
import { state, statusOf } from "../store.js";
import { saveMajor } from "../ui/major.js";
import { requestAdd, requestRemove } from "../ui/my-courses.js";
import { checksOf, choiceRow, lineNode } from "../ui/plan-rows.js";
import { drawProgramCards } from "../ui/program-cards.js";
import { planSubtitle, showPlanHeader } from "./plan.js";
import { figureParts, noResultsCard } from "./wide-cards.js";

let view = { list: "", offeredOnly: false };

function choose(list) {
  view.list = list;
  clearMajorStatus();
  refresh(new Set());
  $("#electivesBody").scrollTop = 0;
}

const choiceButton = choice => h("button", { type: "button", "aria-pressed": String(choice.key === view.list), onclick: () => choose(choice.key) },
  h("span", { class: "row-copy" }, choice.title, choice.mine ? h("span", { text: "Your " + majorWord(state.programs[state.profile.program]) }) : null),
  h("span", { class: "count", text: String(choiceCount(choice)) }));

/** A course of the list. offering: the list of offered courses; checks: there is something to say about the student */
function electiveRow(code, { offering, term, checks }) {
  const planned = state.draft.includes(code);
  const course = state.catalog[code];
  const change = planned ? { text: "Remove", label: `Remove ${code} from My plan`, onclick: () => requestRemove(code, "draft") }
    : { text: "Add to plan", label: `Add to plan: ${code}`, onclick: () => requestAdd(code, "draft") };
  return choiceRow(code, {
    status: [course && usualExamText(course), offeredNote(offering, code, term)],
    tags: planned ? [h("span", { class: "tag", text: "In my plan" })] : [],
    // Without results and a plan, only the list of offered courses has something to say.
    checks: (checks ? checksOf(code) : checksOf(code).filter(({ why }) => why === "list")).map(lineNode),
    // The two buttons share an id, so the focus stays on the row after a press.
    button: isStarted(state.states, code) && !planned ? null
      : h("button", { type: "button", id: "elective-" + code.replace(" ", "-"), class: "btn btn-secondary btn-small", "aria-label": change.label, text: change.text, onclick: change.onclick })
  });
}

/** One part of the list. A part of a major has its name in a line above its courses. */
const partBody = ({ title, courses }, facts) => h("div", { class: "plan-part" },
  title ? h("h3", { text: title }) : null,
  h("ul", { class: "plan-rows", role: "list" }, courses.map(code => electiveRow(code, facts))));

/** The checkbox and the button beside the title. */
function showActions(full = false, chosen = null) {
  $("#electivesOffered").hidden = !full || !chosen;
  const button = $("#electivesMajorBtn");
  button.hidden = !chosen?.isMajor;
  if (button.hidden) return;
  const word = majorWord(state.programs[state.profile.program]);
  button.textContent = chosen.mine ? `Not my ${word}` : `This is my ${word}`;
}

function showFigures(figures) {
  const list = $("#electivesFigures");
  list.hidden = !figures.length;
  // A figure with a title counts courses to choose from; its text is a line of its own unless it is one word.
  list.replaceChildren(...figures.map(({ title, value, unit, text, running, planned, details = [] }) => {
    const isWord = title && !text.includes(" ");
    return h("li", { class: "figure-card" + (title ? " is-open" : "") },
      figureParts({ title: title || text, value, unit: isWord ? text : unit, running, planned, lines: [title && !isWord && text, ...details].filter(Boolean) }));
  }));
}

function clearMajorStatus() {
  $("#electivesMajorStatus").hidden = true;
  $("#electivesMajorMessage").textContent = "";
}

function showMajorStatus(message) {
  $("#electivesMajorStatus").hidden = false;
  $("#electivesMajorMessage").replaceChildren(icon("check"), message);
}

function render() {
  showPlanHeader();
  const program = state.programs[state.profile.program];
  drawProgramCards($("#electivesProgram"), "h2");
  $("#electivesPanes").hidden = !program;
  $("#electivesTitle").textContent = program ? "Plan for " + termName(plannedTerm(state.plan.term)) : "Choose your program";
  $("#electivesSubtitle").textContent = program ? planSubtitle() : "Shows its majors and elective courses.";
  if (!program) {
    showFigures([]);
    return showActions();
  }

  const term = plannedTerm(state.plan.term);
  const offering = state.offerings[state.profile.program] ?? null;
  const full = !!offering?.complete && offering.term === term; // only a full list for this trimester can leave courses out
  const choices = electiveChoices(program, state.catalog, state.major);
  if (!choices.some(({ key }) => key === view.list)) view.list = startChoice(choices);
  const chosen = choices.find(({ key }) => key === view.list);

  $("#electivesLists").replaceChildren(...choices.map(choiceButton));
  $("#electivesSelect").replaceChildren(...choices.map(choice => h("option", { value: choice.key, text: `${choice.title}${choice.mine ? ` (your ${majorWord(program)})` : ""}, ${choiceCount(choice)}` })));
  $("#electivesSelect").value = view.list;
  const known = hasRecord(state.record);
  const facts = { states: state.states, draft: state.draft, statusOf, listed: code => isListed(offering, code, term) };
  const viewedMajor = chosen?.isMajor ? chosen.key : state.major;
  showFigures(electiveFigures(program, choices, facts, { known, major: viewedMajor, offeredIn: full ? term : "" }));
  $("#electivesResults").replaceChildren(...(known || !chosen ? [] : [noResultsCard("Check prerequisites", "Save your results to see which prerequisites you meet.")]));
  $("#electivesHint").textContent = [
    program.majors && !state.major && `“This is my ${majorWord(program)}” pins the list here without declaring a ${majorWord(program)}.`,
    full && `The ${termName(term)} list can still change, so check UCAM too.`
  ].filter(Boolean).join(" ");

  $("#electivesHelp").hidden = !$("#electivesResults").childElementCount && !$("#electivesHint").textContent;
  $("#electivesNone").hidden = !!chosen;
  $("#electivesCard").hidden = !chosen;
  showActions(full, chosen);
  if (!chosen) return;
  $("#electivesOfferedText").textContent = `Only offered in ${termName(term)}`;
  $("#electivesOfferedOnly").checked = view.offeredOnly;

  const parts = electiveParts(chosen, facts, full && view.offeredOnly);
  const [shown, total] = [choiceCount({ parts }), choiceCount(chosen)];
  $("#electivesListTitle").textContent = chosen.title;
  $("#electivesListCount").textContent = shown < total ? `${shown} of ${plural(total, "course")}` : plural(total, "course");
  $("#electivesEmpty").hidden = !!shown;
  $("#electivesEmpty").textContent = `No course of this list is offered in ${termName(term)}.`;
  const checks = known || state.draft.length > 0;
  $("#electivesRows").replaceChildren(...parts.map(part => partBody(part, { offering, term, checks })));
}

/** params: { category? }  the part of the program to show */
export const electives = {
  enter({ category }, saved) {
    clearMajorStatus();
    const program = state.programs[state.profile.program];
    view = saved ?? { list: program ? startChoice(electiveChoices(program, state.catalog, state.major), category) : "", offeredOnly: false };
    render();
  },
  save: () => ({ ...view }),
  refresh: render,
  /** Opened with its tab: the focus stays on the tab. */
  focus: ({ tab }) => tab ? $('[data-view="electives"] [data-plan-tab="electives"]') : null
};

export function setupElectives() {
  $("#electivesSelect").addEventListener("change", ({ target }) => choose(target.value));
  $("#electivesOfferedOnly").addEventListener("change", ({ target }) => { view.offeredOnly = target.checked; render(); });
  $("#electivesMajorBtn").addEventListener("click", () => saveMajor(view.list === state.major ? "" : view.list, showMajorStatus));
  $("#electivesMajorDismiss").addEventListener("click", () => {
    clearMajorStatus();
    $("#electivesMajorBtn").focus();
  });
}
