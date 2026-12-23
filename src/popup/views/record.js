// My record: the results a student loaded, grouped by what they mean, and the way to the missing courses.
import { attemptText, hasRecord, runningElsewhere, STATE_LABELS, stateLabel } from "../../shared/record.js";
import { sumCredits } from "../../shared/curriculum.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { termName } from "../../shared/term.js";
import { $, h, icon, plural } from "../dom.js";
import { go } from "../router.js";
import { courseName, planProgress, state } from "../store.js";
import { relativeTime } from "../ui/update.js";

const ORDER = ["running", "failed", "withdrawn", "dropped", "other", "done"];
const NOTES = {
  withdrawn: "A withdrawn course counts as not taken yet.",
  dropped: "A dropped course counts as not taken yet.",
  other: "These grades are shown as UCAM prints them. They do not count as done here."
};

const markedText = "Marked as done by you";

function row(code) {
  const item = state.states[code];
  const known = !!state.catalog[code];
  const text = item.marked ? markedText : item.attempts.map(attemptText).join(" · ");
  return h(known ? "button" : "div", { class: "record-row", ...(known ? { type: "button", onclick: () => go("details", { code }) } : {}) },
    h("span", { class: "record-row-copy" },
      h("span", { class: "record-row-top" }, h("strong", { text: code }), item.retaking ? h("span", { class: "origin-badge state-running", text: stateLabel(item) }) : null),
      h("span", { text: courseName(code) || item.title }), h("small", { text })),
    known ? icon("chevron-line", "chevron") : null);
}

function group(name) {
  const codes = Object.keys(state.states).filter(code => state.states[code].state === name);
  if (!codes.length) return null;
  const summary = h("summary", {}, h("span", { text: STATE_LABELS[name] }), h("span", { class: "fold-count", text: String(codes.length) }), icon("expand"));
  return h("details", { class: "fold", open: name !== "done", dataset: { state: name } }, summary,
    h("div", { class: "record-rows" }, NOTES[name] ? h("p", { class: "plan-note", text: NOTES[name] }) : null, codes.map(row)));
}

/** "Trimesters 1 to 6: 2 courses not done yet" */
export function progressText({ count, word, courses, picks }) {
  const missing = courses.length + picks.reduce((sum, pick) => sum + pick.count, 0);
  return `${count === 1 ? word + " 1" : `${word}s 1 to ${count}`}: ` + (missing ? plural(missing, "course") + " not done yet" : "nothing missing");
}

function render() {
  const { record } = state;
  const filled = hasRecord(record);
  $("#recordEmpty").hidden = filled;
  $("#recordMain").hidden = !filled;
  $("#recordSubtitle").textContent = filled && record.loadedAt ? "Results loaded " + relativeTime(record.loadedAt).toLowerCase() : "Kept on this device only";
  if (!filled) return;

  const total = record.degreeCredits ?? state.programs[state.profile.program]?.credits;
  $("#recordCredits").textContent = String(state.completed);
  $("#recordCreditsText").textContent = total ? `of ${total} credits done, ${sumCredits([Math.max(0, total - state.completed)])} left` : "credits done";
  $("#recordProgram").textContent = [PROGRAM_LABELS[state.profile.program] ?? record.program, record.batch && "batch " + termName(record.batch)].filter(Boolean).join(" · ");
  $("#recordLoadText").textContent = record.attempts.length ? "Load again when new results are out" : "Your results from UCAM's Result History page";

  const progress = planProgress();
  $("#recordMissingText").textContent = progress ? progressText(progress)
    : state.profile.program ? "See which courses you have done in each category" : "Choose your program to compare its plan with your record";

  const elsewhere = runningElsewhere(record, state.states, state.records);
  $("#recordNote").hidden = !elsewhere.length;
  $("#recordNote").textContent = `UCAM lists ${elsewhere.join(", ")} as running, but My courses does not have ${elsewhere.length === 1 ? "it" : "them"}.`;

  const open = new Map([...$("#recordGroups").querySelectorAll("details")].map(item => [item.dataset.state, item.open]));
  $("#recordGroups").replaceChildren(...ORDER.map(group).filter(Boolean));
  for (const item of $("#recordGroups").querySelectorAll("details")) item.open = open.get(item.dataset.state) ?? item.open;
}

export const record = {
  enter(params, restored) {
    $("#recordGroups").replaceChildren();
    render();
    for (const item of $("#recordGroups").querySelectorAll("details")) item.open = restored?.open.includes(item.dataset.state) ?? item.open;
  },
  save: () => ({ open: [...$("#recordGroups").querySelectorAll("details[open]")].map(item => item.dataset.state) }),
  refresh: render
};

export function setupRecord() {
  $("#recordMissing").addEventListener("click", () => go("progress"));
  $("#recordTick").addEventListener("click", () => go("progress", { ticking: true }));
}
