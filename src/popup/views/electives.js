// Electives, a tab of Plan: the lists of the student's program on one side, and the courses of one list as a table on the other. It always opens in a browser tab.
import { majorWord } from "../../shared/curriculum.js";
import { choiceCount, electiveChoices, electiveFigures, electiveParts, offered, startChoice } from "../../shared/electives-page.js";
import { isStarted } from "../../shared/eligibility.js";
import { hasRecord } from "../../shared/record.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, h, plural } from "../dom.js";
import { refresh } from "../router.js";
import { state, statusOf } from "../store.js";
import { saveMajor } from "../ui/major.js";
import { requestAdd, requestRemove } from "../ui/my-courses.js";
import { cell, checkLines, courseCells } from "../ui/plan-rows.js";
import { drawProgramCards } from "../ui/program-cards.js";
import { noResultsCard, showFigures } from "./wide-cards.js";

let view = { list: "", offeredOnly: false };

function choose(list) {
  view.list = list;
  refresh(new Set());
  $("#electivesBody").scrollTop = 0;
}

const choiceButton = choice => h("button", { type: "button", "aria-pressed": String(choice.key === view.list), onclick: () => choose(choice.key) },
  h("span", { class: "row-copy" }, choice.title, choice.mine ? h("span", { text: "Your " + majorWord(state.programs[state.profile.program]) }) : null),
  h("span", { class: "count", text: String(choiceCount(choice)) }));

/** The columns that would be empty are left out. offering: the list of offered courses; checks: there is something to say about the student */
function courseTableRow(code, { offering, term, checks }) {
  const planned = state.draft.includes(code);
  const run = offered(offering, code, term);
  const change = planned ? { text: "Remove", label: `Remove ${code} from My plan`, onclick: () => requestRemove(code, "draft") }
    : { text: "Add to plan", label: `Add to plan: ${code}`, onclick: () => requestAdd(code, "draft") };
  return h("tr", { role: "row" }, courseCells(code, planned ? h("span", { class: "tag", text: "In my plan" }) : null),
    offering ? cell("Offered", h("span", { class: run.listed ? "" : "hint", text: run.text })) : null,
    checks ? cell("For you", h("div", {}, checkLines(code, { unlisted: false }))) : null,
    // The two buttons share an id, so the focus stays on the row after a press.
    cell("", isStarted(state.states, code) && !planned ? null
      : h("button", { type: "button", id: "elective-" + code.replace(" ", "-"), class: "btn btn-secondary btn-small", "aria-label": change.label, text: change.text, onclick: change.onclick })));
}

/** One part of the list. A part of a major has its name in a line above its courses. */
const partBody = ({ title, courses }, columns) => h("tbody", { role: "rowgroup" },
  title ? h("tr", { role: "row", class: "part-row" }, h("th", { role: "columnheader", colSpan: 4 + !!columns.offering + columns.checks, text: title })) : null,
  courses.map(code => courseTableRow(code, columns)));

/** The checkbox and the button beside the title. */
function showActions(full = false, chosen = null) {
  $("#electivesOffered").hidden = !full || !chosen;
  const button = $("#electivesMajorBtn");
  button.hidden = !chosen?.isMajor;
  if (button.hidden) return;
  const word = majorWord(state.programs[state.profile.program]);
  button.className = "btn " + (chosen.mine ? "btn-secondary" : "btn-primary");
  button.textContent = chosen.mine ? `Not my ${word}` : `This is my ${word}`;
}

function render() {
  const program = state.programs[state.profile.program];
  drawProgramCards($("#electivesProgram"), "h2");
  $("#electivesPanes").hidden = !program;
  $("#electivesTitle").textContent = program ? "Plan for " + termName(plannedTerm(state.plan.term)) : "Which program are you in?";
  $("#electivesSubtitle").textContent = program ? "" : "You then see its majors and every list of electives.";
  if (!program) {
    showFigures($("#electivesFigures"), []);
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
  const facts = { states: state.states, statusOf, listed: code => offered(offering, code, term).listed };
  showFigures($("#electivesFigures"), electiveFigures(program, choices, facts, { known, major: state.major, offeredIn: full ? term : "" }));
  $("#electivesResults").replaceChildren(...(known || !chosen ? [] : [noResultsCard("See what you can take", "Save your results once. Each course then says if you can take it, or what is missing.")]));
  $("#electivesHint").textContent = [
    program.majors && !state.major && `Open a ${majorWord(program)} and press “This is my ${majorWord(program)}” to see it first next time. It is only a filter here and does not declare one.`,
    full && `The ${termName(term)} list can still change, so check UCAM too.`
  ].filter(Boolean).join(" ");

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
  $("#electivesTable").hidden = !shown;
  $("#electivesEmpty").hidden = !!shown;
  $("#electivesEmpty").textContent = `No course of this list is offered in ${termName(term)}.`;
  $("#electivesOfferedHead").hidden = !offering;
  const checks = known || state.draft.length > 0;
  $("#electivesChecksHead").hidden = !checks;
  $("#electivesTable").replaceChildren($("#electivesTable").tHead, ...parts.map(part => partBody(part, { offering, term, checks })));
}

/** params: { category? }  the part of the program to show */
export const electives = {
  enter({ category }, saved) {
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
  $("#electivesMajorBtn").addEventListener("click", () => saveMajor(view.list === state.major ? "" : view.list));
}
