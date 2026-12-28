// The programs of UIU, grouped by field, to choose one. A press makes it My program.
import { changeProfile, PROGRAM_LABELS, programFields } from "../../shared/programs.js";
import { KEYS } from "../../shared/storage.js";
import { h, plural } from "../dom.js";
import { save, state } from "../store.js";
import { showToast } from "./toast.js";

const setProgram = program => save({ [KEYS.studentProfile]: changeProfile(state.profile, { program }) });
const sayChosen = program => program ? "Your program is " + PROGRAM_LABELS[program] : "The program is guessed from each course";

async function choose(program) {
  const before = state.profile.program;
  if (program === before) return;
  await setProgram(program);
  showToast(sayChosen(program), "success", { label: "Undo", run: () => setProgram(before) });
}

/**
 * Fills the box as long as no program is chosen, and hides it afterwards. heading: "h2" or "h3"
 * keep: the box stays with the chosen program marked, and ends with the choice of no program
 */
export function drawProgramCards(box, heading, { keep = false } = {}) {
  box.hidden = !keep && !!state.programs[state.profile.program];
  if (box.hidden) return box.replaceChildren();
  const choice = ({ key, label, credits }) => h("button", { type: "button", class: "program-choice", id: `${box.id}-${key || "none"}`,
    "aria-pressed": keep ? String(key === (state.profile.program || "")) : null, dataset: { program: key }, onclick: () => choose(key) },
    h("span", { class: "choice-mark", "aria-hidden": "true" }), h("span", { class: "row-copy" }, h("strong", { text: label })),
    credits ? h("span", { class: "meta", text: plural(credits, "credit") }) : null);
  const group = (title, programs) => h("section", { class: "program-group", "aria-label": title || "No program" },
    title ? h(heading, { text: title }) : null, programs.map(choice));
  box.replaceChildren(...programFields(state.programs).map(({ title, programs }) => group(title, programs)),
    ...keep ? [group("", [{ key: "", label: "Not chosen (guess from the course)" }])] : []);
}
