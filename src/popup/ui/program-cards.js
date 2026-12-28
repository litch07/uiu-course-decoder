// The programs of UIU as cards, one for each field. A press on one makes it My program.
import { changeProfile, PROGRAM_LABELS, programFields } from "../../shared/programs.js";
import { KEYS } from "../../shared/storage.js";
import { h, icon, plural } from "../dom.js";
import { save, state } from "../store.js";
import { showToast } from "./toast.js";

const setProgram = program => save({ [KEYS.studentProfile]: changeProfile(state.profile, { program }) });

async function choose(program) {
  await setProgram(program);
  showToast("Your program is " + PROGRAM_LABELS[program], "success", { label: "Undo", run: () => setProgram("") });
}

/** Fills the box as long as no program is chosen, and hides it afterwards. heading: "h2" or "h3" */
export function drawProgramCards(box, heading) {
  box.hidden = !!state.programs[state.profile.program];
  box.replaceChildren(...box.hidden ? [] : programFields(state.programs).map(({ title, programs }) => h("section", { class: "card", "aria-label": title },
    h("div", { class: "card-part" }, h(heading, { text: title })),
    h("div", { class: "rows" }, programs.map(({ key, label, credits }) => h("button", { type: "button", class: "row", dataset: { program: key }, onclick: () => choose(key) },
      h("span", { class: "row-copy" }, h("strong", { text: label })), credits && h("span", { class: "meta", text: plural(credits, "credit") }), icon("chevron-line", "chevron")))))));
}
