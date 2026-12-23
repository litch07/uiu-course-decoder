// My progress: the student's program by trimester, with what is done, what is missing and what can be taken.
import { normalizeCourse } from "../../shared/catalog.js";
import { majorWord, pickText } from "../../shared/curriculum.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { hasRecord } from "../../shared/record.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, $$, h } from "../dom.js";
import { setParams } from "../router.js";
import { planProgress, send, state } from "../store.js";
import { electiveCounts, renderMajor } from "../ui/major.js";
import { recordBadge } from "../ui/record-badge.js";
import { showToast } from "../ui/toast.js";
import { courseRow } from "./catalog.js";
import { badges, missingRow, pickButton, programList } from "./program-list.js";
import { progressText } from "./record.js";

let ticking = false;

async function markDone(code, done) {
  try { await send({ type: MESSAGES.markDone, code, done }); }
  catch { showToast("Could not save. Try again.", "error"); render(); }
}

/** A course to tick as done. Results loaded from UCAM decide for the courses they have. */
function tickRow(code) {
  const own = state.states[code];
  return h("label", { class: "course-row tick-row" },
    h("input", { type: "checkbox", checked: own?.state === "done", disabled: !!own && !own.marked, dataset: { tick: code },
      onchange: event => markDone(code, event.target.checked) }),
    h("span", {}, h("span", { class: "course-row-meta" }, h("span", { class: "course-row-code", text: code }), own && !own.marked ? recordBadge(code) : null),
      h("span", { class: "course-row-name", text: normalizeCourse(state.catalog[code]).name })));
}

function row(code) {
  if (ticking) return tickRow(code);
  const all = badges(state.profile.program, code, recordBadge(code));
  // Whether the department offers a course does not matter once it is done or running.
  const taken = ["done", "running"].includes(state.states[code]?.state);
  return courseRow(code, state.catalog[code], "", taken ? all.slice(0, 2) : all);
}

/** "Trimesters 1 to 6: 2 courses not done yet", with those courses. */
function missingSection() {
  const progress = planProgress();
  if (!progress || ticking) return null;
  const program = state.programs[state.profile.program];
  const degree = state.record.degreeCredits;
  const note = [
    degree && program.credits && degree !== program.credits
      && `UCAM lists ${degree} credits for your degree and this plan has ${program.credits}, so your batch may follow another plan. Check with your department.`,
    progress.courses.some(code => state.states[code]) && "Failed, withdrawn and dropped courses, and grades such as I, count as not done."
  ].filter(Boolean).join(" ");
  return h("section", { class: "plan-section missing-section", "aria-label": "Missing courses" },
    h("h3", { class: "plan-head", text: progressText(progress) }), note ? h("p", { class: "plan-note", text: note }) : null,
    progress.courses.map(code => state.catalog[code] ? row(code) : missingRow(code)),
    progress.picks.map(({ category, count }) => pickButton({ category, text: pickText(category, program, count) })));
}

function render() {
  const { program } = state.profile;
  const known = !!state.programs[program];
  $("#progressSubtitle").textContent = known ? PROGRAM_LABELS[program] : "Your program by trimester";
  $("#progressStart").hidden = known;
  $("#progressMain").hidden = !known;
  $("#progressProgram").value = program;
  if (!known) return;
  renderMajor($("#progressMajor"));
  $("#progressCounts").replaceChildren(...electiveCounts());
  const filled = hasRecord(state.record);
  const undecided = !!state.programs[program].majors && !state.major;
  $("#progressHint").hidden = ticking || (filled && !undecided);
  $("#progressHint").textContent = !filled ? "Load your results in My record, or tick your courses here, to see what is missing."
    : undecided ? `Choose your ${majorWord(state.programs[program])} to count its courses too.` : "";
  $("#tickDone").checked = ticking;

  const list = $("#progressList");
  const { nodes } = programList({ program, major: state.major }, row);
  const open = new Set($$("details[open]", list).map(item => item.dataset.category));
  const ticked = document.activeElement?.dataset?.tick;
  const missing = missingSection();
  list.replaceChildren(...[missing, ...nodes].filter(Boolean));
  for (const item of $$("details", list)) item.open ||= open.has(item.dataset.category);
  if (ticked) $(`[data-tick="${ticked}"]`, list)?.focus({ preventScroll: true });
}

export const progress = {
  enter(params) {
    ticking = params.ticking === true;
    $("#progressList").replaceChildren();
    render();
  },
  refresh: render
};

export function setupProgress() {
  $("#tickDone").addEventListener("change", event => {
    ticking = event.target.checked;
    setParams({ ticking });
    render();
    $("#progressList").scrollTop = 0;
  });
}
