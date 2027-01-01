// Course catalog: every course from A to Z, with a subject or a program as a filter. It starts the same for every student.
// Selecting a course opens its own page. The catalog saves its search, filters and folds.
import { normalizeCourse } from "../../shared/catalog.js";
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
import { removeButton } from "../ui/my-courses.js";
import { groupFold } from "./program-list.js";

/** The student's own lists, which take the place of every course. The values of data-list and keys of state. */
const LISTS = { mine: "My courses", draft: "My plan" };

let view = { list: "", program: "", subject: "", major: "", offeredOnly: false };
let finder;

/* ---------- Browse ---------- */

const open = params => goFrom("catalog", "course", params);

function row(code) {
  const { examDay, examSlot } = normalizeCourse(state.catalog[code]);
  return h("button", { type: "button", class: "row", dataset: { code }, onclick: () => open({ code }) },
    courseText(code, { missing: "Name not listed" }),
    examDay !== "In-Class" && h("span", { class: "side", text: examLabel(examDay, examSlot) }));
}

const ownRow = code => h("div", { class: "row-pair" }, row(code), removeButton(code));

/** A named list of rows. The name stays in sight while its courses go by. */
const listCard = (title, codes, draw = row) => h("section", { class: "subject", "aria-label": title },
  h("h2", { class: "list-head" }, h("span", { text: title }), h("span", { class: "count", text: plural(codes.length, "course") })),
  h("div", { class: "rows" }, codes.map(code => draw(code))));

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
  $("#catalogGroups").replaceChildren(listCard(LISTS[view.list], codes, view.list === "mine" ? ownRow : row));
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
  // Different curriculum years of the same degree count as one program.
  const programs = new Set(Object.keys(state.programs).map(key => key.split("-")[0]));
  const codes = Object.keys(state.catalog);
  const summary = catalogText(codes, added.length + edited.length);
  const coverage = programs.size ? listTitle(codes.length) + " · " + plural(programs.size, "UIU program") : summary;
  $("#catalogText").textContent = coverage;
  $("#catalogText").title = summary;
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
    renderBrowse(saved?.open ?? []);
    finder.set(saved?.query ?? "");
  },
  save: () => ({ open: openFolds($("#catalogGroups")), query: finder.query() }),
  refresh() {
    renderBrowse();
    finder.render();
  },
  escape: () => finder.escape(),
  /** On a touch screen the keyboard would cover the list. */
  focus: () => matchMedia("(pointer: fine)").matches && $("#catalogSearch")
};

export function setupCatalog() {
  finder = courseFinder("catalog", { open: code => open({ code }) });
  $("#catalogProgram").addEventListener("change", ({ target }) => change({ program: target.value, subject: "", major: target.value === state.profile.program ? state.major : "", offeredOnly: false }, []));
  $("#catalogSubject").addEventListener("change", ({ target }) => change({ subject: target.value }));
  $("#catalogMajor").addEventListener("change", ({ target }) => change({ major: target.value }));
  $("#offeredOnly").addEventListener("change", ({ target }) => change({ offeredOnly: target.checked }));
  for (const button of $$("#catalogLists > button")) {
    button.addEventListener("click", () => change({ list: button.dataset.list, program: "", subject: "", major: "", offeredOnly: false }, []));
  }
}
