// My program and major, and every other list on the pages that chooses the program.
import { programFacts, programParts } from "../../shared/beside.js";
import { $, $$, h } from "../dom.js";
import { state } from "../store.js";
import { fillList } from "../ui/beside.js";
import { renderMajor, setupMajors } from "../ui/major.js";
import { choose, drawProgramCards } from "../ui/program-cards.js";

function render() {
  $("#programSelect").value = state.profile.program;
  renderMajor($("#programMajor"));
  const { program: name } = state.profile;
  const chosen = state.programs[name];
  drawProgramCards($("#programCards"), "h2", { keep: true });
  $("#programFacts").hidden = $("#programParts").hidden = !chosen;
  if (!chosen) return;
  $("#programFactsList").replaceChildren(...programFacts(chosen, state.offerings[name]).map(([fact, value]) =>
    h("div", {}, h("dt", { text: fact }), h("dd", { text: value }))));
  $("#programSource").href = chosen.source;
  fillList($("#programParts"), "Degree requirements", "", programParts(chosen).map(({ name: title, text }) => ({ title, meta: text })));
}

export const program = { enter: render, refresh: render };

export function setupProgram() {
  for (const select of $$("[data-program-select]")) {
    select.addEventListener("change", () => choose(select.value, select.id === "programSelect"));
  }
  setupMajors();
}
