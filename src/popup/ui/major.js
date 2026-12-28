// The list to choose a major in, and My major, which is saved with My program.
import { majorOf, majorWord } from "../../shared/curriculum.js";
import { changeProfile } from "../../shared/programs.js";
import { KEYS } from "../../shared/storage.js";
import { $$, h } from "../dom.js";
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

/** Saves My major, or "" for none. */
export async function saveMajor(major) {
  const program = state.programs[state.profile.program];
  await save({ [KEYS.studentProfile]: changeProfile(state.profile, { major }) });
  showToast(major ? `My ${majorWord(program)} is now ${program.majors.items[major]}` : `No ${majorWord(program)} is chosen now`, "success");
}

export function setupMajors() {
  for (const select of $$("[data-my-major]")) {
    select.addEventListener("change", () => saveMajor(select.value));
  }
}
