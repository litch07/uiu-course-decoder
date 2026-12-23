// The list to choose a major in, and My major, which is saved with My program.
import { majorOf, majorWord } from "../../shared/curriculum.js";
import { changeProfile } from "../../shared/programs.js";
import { electiveProgress } from "../../shared/eligibility.js";
import { hasRecord } from "../../shared/record.js";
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

export function setupMajors() {
  for (const select of $$("[data-my-major]")) {
    select.addEventListener("change", async () => {
      const program = state.programs[state.profile.program];
      await save({ [KEYS.studentProfile]: changeProfile(state.profile, { major: select.value }) });
      showToast(select.value ? `My ${majorWord(program)} is now ${program.majors.items[select.value]}` : `Now showing all ${majorWord(program, false)}`, "success");
    });
  }
}

/** "Electives: 2 of 5 done or running", one line for each list and for the major's part of it. Nothing without results. */
export function electiveCounts() {
  const program = state.programs[state.profile.program];
  if (!program?.majors || !hasRecord(state.record)) return [];
  return electiveProgress(program, state.states, state.major).map(({ label, taken, needed, part }) =>
    h("p", { class: "elective-count" + (part ? " is-part" : "") }, h("span", { text: label }), h("strong", { text: needed ? `${taken} of ${needed}` : String(taken) }), " done or running"));
}
