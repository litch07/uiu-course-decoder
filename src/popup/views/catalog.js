// Course catalog: every course from A to Z, with a subject or a program as a filter. It starts the same for every student.
// It always opens in a browser tab. A wide one shows the chosen course beside the list, see BESIDE in router.js.
import { courseCode, normalizeCourse } from "../../shared/catalog.js";
import { catalogText, listTitle, myChanges, programGroups, programNotes, subjectGroups } from "../../shared/catalog-page.js";
import { examLabel } from "../../shared/plan.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, $$, h, icon, plural } from "../dom.js";
import { goFrom, setParams } from "../router.js";
import { state } from "../store.js";
import { courseText } from "../ui/course-copy.js";
import { courseFinder } from "../ui/find-courses.js";
import { drawFolds, openFolds } from "../ui/folds.js";
import { fillMajors } from "../ui/major.js";
import { groupFold } from "./program-list.js";

/** The student's own lists, which take the place of every course. The values of data-list and keys of state. */
const LISTS = { mine: "My courses", draft: "My plan" };

let view = { list: "", program: "", subject: "", major: "", offeredOnly: false };
let finder;
let chosen = ""; // the course beside the list

/* ---------- Browse ---------- */

const open = params => goFrom("catalog", "course", params);

function row(code) {
  const { examDay, examSlot } = normalizeCourse(state.catalog[code]);
  return h("button", { type: "button", class: "row", dataset: { code }, "aria-current": code === chosen && "true", onclick: () => open({ code }) },
    courseText(code, { missing: "Name not listed" }),
    examDay !== "In-Class" && h("span", { class: "side", text: examLabel(examDay, examSlot) }));
}

function markChosen() {
  for (const item of $$('[data-view="catalog"] .row[data-code]')) {
    if (item.dataset.code === chosen) item.setAttribute("aria-current", "true");
    else item.removeAttribute("aria-current");
  }
}

/** A named list of rows. The name stays in sight while its courses go by. */
const listCard = (title, codes) => h("section", { class: "subject", "aria-label": title },
  h("h2", { class: "list-head" }, h("span", { text: title }), h("span", { class: "count", text: plural(codes.length, "course") })),
  h("div", { class: "rows" }, codes.map(row)));

const listed = list => state[list].filter(code => state.catalog[code]);

function renderLists() {
  if (view.list && !listed(view.list).length) view.list = "";
  for (const button of $$("#catalogLists > button")) {
    const { list } = button.dataset;
    button.hidden = !!list && !listed(list).length;
    if (list === view.list) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
  $("#catalogLists").hidden = !Object.keys(LISTS).some(list => listed(list).length);
}

function renderOwn() {
  const codes = listed(view.list);
  $("#catalogCount").textContent = listTitle(codes.length);
  $("#catalogGroups").replaceChildren(listCard(LISTS[view.list], codes));
  $("#catalogEmpty").hidden = true;
}

function renderSubjects(groups) {
  $("#catalogSubject").replaceChildren(h("option", { value: "", text: "Every subject" }),
    ...groups.map(({ subject, codes }) => h("option", { value: subject, text: `${subject} (${codes.length})` })));
  // The last course of a subject can be gone.
  if (!groups.some(({ subject }) => subject === view.subject)) view.subject = "";
  $("#catalogSubject").value = view.subject;
  const shown = groups.filter(({ subject }) => !view.subject || subject === view.subject);
  $("#catalogCount").textContent = listTitle(shown.reduce((sum, { codes }) => sum + codes.length, 0), view);
  $("#catalogGroups").replaceChildren(...shown.map(({ subject, codes }) => listCard(subject, codes)));
  $("#catalogEmpty").hidden = true;
}

function renderProgram(program, folds) {
  const offering = state.offerings[view.program];
  $("#offeredRow").hidden = !offering;
  $("#offeredOnly").checked = view.offeredOnly;
  if (offering) $("#offeredText").textContent = `Only courses offered in ${termName(offering.term)}`;
  const groups = programGroups(program, state.catalog, { major: view.major, offering, offeredOnly: view.offeredOnly });
  const codes = new Set(groups.flatMap(({ parts }) => parts.flatMap(part => part.codes)));
  $("#catalogCount").textContent = listTitle(codes.size, { program: PROGRAM_LABELS[view.program] });
  drawFolds($("#catalogGroups"), groups.map(group => groupFold(group, row)), folds);
  $("#catalogEmpty").hidden = !!groups.length;
  $("#catalogNotes").replaceChildren(...programNotes(program, offering, plannedTerm(state.plan.term)).map(text => h("p", { text })),
    h("p", { class: "buttons" }, [[program.source, "Curriculum"], offering && [offering.source, termName(offering.term) + " list"]].filter(Boolean).map(([href, text]) =>
      h("a", { class: "text-btn", href, target: "_blank", rel: "noopener noreferrer" }, text, icon("external")))));
}

function renderBrowse(folds = null) {
  renderLists();
  const program = view.list ? undefined : state.programs[view.program];
  const { added, edited } = myChanges(state.layers);
  $("#catalogText").textContent = catalogText(Object.keys(state.catalog), added.length + edited.length);
  // The top or the head of the list says the number already.
  $("#catalogCount").classList.toggle("sr-only", !!view.list || (!program && !view.subject));
  const select = $("#catalogProgram");
  for (const option of $$("option", select)) {
    if (option.value) option.textContent = PROGRAM_LABELS[option.value] + (option.value === state.profile.program ? " (my program)" : "");
  }
  select.value = program ? view.program : "";
  select.hidden = !!view.list;
  fillMajors($("#catalogMajor"), program, view.major);
  $("#catalogSubject").hidden = !!program || !!view.list;
  $("#catalogNotes").hidden = !program;
  $("#offeredRow").hidden = !program;
  if (view.list) renderOwn();
  else if (program) renderProgram(program, folds);
  else renderSubjects(subjectGroups(Object.keys(state.catalog)));
  markChosen();
}

/* ---------- Page ---------- */

function change(values, folds = null) {
  Object.assign(view, values);
  setParams("catalog", values);
  renderBrowse(folds);
}

/** params: { list?, program?, subject?, major?, offeredOnly? } */
export const catalog = {
  enter(params, saved) {
    view = { list: "", program: "", subject: "", major: "", offeredOnly: false, ...params };
    chosen = "";
    renderBrowse(saved?.open ?? []);
    finder.set(saved?.query ?? "");
  },
  save: () => ({ open: openFolds($("#catalogGroups")), query: finder.query() }),
  refresh() {
    renderBrowse();
    finder.render();
  },
  beside({ code }) {
    const isNew = !chosen;
    chosen = courseCode(code);
    markChosen();
    // After a reload, the course can be far down the list.
    const item = isNew && $('#catalogGroups [aria-current]');
    if (item && item.getBoundingClientRect().top > innerHeight) item.scrollIntoView({ block: "center" });
  },
  escape: () => finder.escape(),
  /** On a touch screen the keyboard would cover the list. */
  focus: () => matchMedia("(pointer: fine)").matches && $("#catalogSearch")
};

export function setupCatalog() {
  finder = courseFinder("catalog", { open: code => open({ code }), onFound: markChosen });
  $("#catalogProgram").addEventListener("change", ({ target }) => change({ program: target.value, subject: "", major: target.value === state.profile.program ? state.major : "", offeredOnly: false }, []));
  $("#catalogSubject").addEventListener("change", ({ target }) => change({ subject: target.value }));
  $("#catalogMajor").addEventListener("change", ({ target }) => change({ major: target.value }));
  $("#offeredOnly").addEventListener("change", ({ target }) => change({ offeredOnly: target.checked }));
  for (const button of $$("#catalogLists > button")) {
    button.addEventListener("click", () => change({ list: button.dataset.list, program: "", subject: "", major: "", offeredOnly: false }, []));
  }
}
