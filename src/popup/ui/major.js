// The list to choose a major in, the line that suggests one, and My major, which is saved with My program.
import { majorOf, majorWord } from "../../shared/curriculum.js";
import { likelyMajor } from "../../shared/eligibility.js";
import { changeProfile, dismissedMajors, dismissMajor } from "../../shared/programs.js";
import { KEYS } from "../../shared/storage.js";
import { $, $$, h } from "../dom.js";
import { save, state } from "../store.js";
import { showToast } from "./toast.js";

/** Fills a select with a program's majors, or hides it when the program has none. */
export function fillMajors(select, program, major) {
  select.hidden = !program?.majors;
  if (!program?.majors) return;
  const all = "All " + majorWord(program, false);
  select.setAttribute("aria-label", program.majors.word);
  // An open list keeps its options when something else changes the page.
  const key = JSON.stringify(program.majors);
  if (select.dataset.majors !== key) {
    select.dataset.majors = key;
    select.replaceChildren(h("option", { value: "", text: all }),
      ...Object.entries(program.majors.items).map(([value, name]) => h("option", { value, text: `${program.majors.word}: ${name}` })));
  }
  select.value = majorOf(program, major);
}

/** Shows My major in one of the selects with data-my-major. */
export const renderMajor = select => fillMajors(select, state.programs[state.profile.program], state.major);

const suggested = () => likelyMajor(state.programs[state.profile.program], state.states, { planned: state.draft, major: state.major, dismissed: dismissedMajors(state.profile) });

/** The line with data-major-note on a page, when the student's courses point to a major that is not saved. */
export function renderMajorNote(view, shown = true) {
  const program = state.programs[state.profile.program];
  const major = shown ? suggested() : "";
  const note = $(`[data-view="${view}"] [data-major-note]`);
  note.hidden = !major;
  if (!major) return;
  $("p", note).textContent = `It looks like your ${majorWord(program)} is ${program.majors.items[major]}. This does not declare it with UIU.`;
  $("[data-major-save]", note).textContent = "Save " + majorWord(program);
}

async function dismiss() {
  const [before, major] = [state.profile, suggested()];
  if (!major) return;
  const name = state.programs[before.program].majors.items[major];
  await save({ [KEYS.studentProfile]: dismissMajor(before, major) });
  showToast(`${name} is not suggested again.`, "info", { label: "Undo", run: () => save({ [KEYS.studentProfile]: before }) });
}

/** Saves My major, or "" for none. The one that is taken away is not suggested again. */
export async function saveMajor(major, notify = showToast) {
  const program = state.programs[state.profile.program];
  const before = !major && state.major ? dismissMajor(state.profile, state.major) : state.profile;
  await save({ [KEYS.studentProfile]: changeProfile(before, { major }) });
  notify(major ? `My ${majorWord(program)} is now ${program.majors.items[major]}` : `No ${majorWord(program)} is chosen now`, "success");
}

export function setupMajors() {
  for (const select of $$("[data-my-major]")) {
    select.addEventListener("change", () => saveMajor(select.value));
  }
  for (const button of $$("[data-major-save]")) button.addEventListener("click", () => { const major = suggested(); if (major) saveMajor(major); });
  for (const button of $$("[data-major-dismiss]")) button.addEventListener("click", dismiss);
}
