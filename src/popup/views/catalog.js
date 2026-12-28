// All courses: every course from A to Z, with a subject or a program as a filter. It starts the same for every student.
// It always opens in a browser tab. A wide one shows the chosen course beside the list, see BESIDE in router.js.
import { courseCode, normalizeCourse } from "../../shared/catalog.js";
import { catalogText, listTitle, myChanges, programGroups, programNotes, programViews, subjectGroups } from "../../shared/catalog-page.js";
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
import { courseRow } from "./course.js";
import { groupFold } from "./program-list.js";

let view = { program: "", subject: "", major: "", offeredOnly: false };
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

/** One press on a filter beside the list. It also ends a search, which would hide the list. */
function pick(filter, { id }) {
  finder.set("");
  change({ program: "", subject: "", major: filter.program ? state.major : "", offeredOnly: false, ...filter }, []);
  $('[data-view="catalog"] > .body').scrollTop = 0;
  document.getElementById(id).focus(); // the buttons are new
}

/** What stands beside the list while no course is chosen: the student's program and courses, and every subject. */
function renderAside() {
  $("#catalogAside").hidden = !!chosen;
  if (chosen) return;
  const rows = codes => codes.filter(code => state.catalog[code]).map(code => courseRow(code, { start: "", open }));
  $("#asideMine").replaceChildren(...rows(state.mine));
  $("#asidePlan").replaceChildren(...rows(state.draft));
  const { program: key } = state.profile;
  const program = state.programs[key];
  $("#asideProgram").replaceChildren(...(program ? programViews(key, PROGRAM_LABELS[key], program, state.catalog, { major: state.major, offering: state.offerings[key] }) : []).map(({ title, text, filter }, index) =>
    h("button", { type: "button", class: "row", id: "programView" + index, "aria-pressed": String(view.program === key && view.offeredOnly === filter.offeredOnly), onclick: event => pick(filter, event.currentTarget) },
      h("span", { class: "row-copy" }, h("strong", { text: title }), h("span", { text })), icon("chevron-line", "chevron"))));
  $("#asideSubjects").replaceChildren(...subjectGroups(Object.keys(state.catalog)).map(({ subject, codes }) => {
    const pressed = !view.program && view.subject === subject;
    return h("button", { type: "button", id: "subject-" + subject, "aria-pressed": String(pressed), "aria-label": `${subject}, ${plural(codes.length, "course")}`, onclick: event => pick({ subject: pressed ? "" : subject }, event.currentTarget) },
      h("strong", { text: subject }), h("span", { text: String(codes.length) }));
  }));
  for (const box of ["#asideProgram", "#asideMine", "#asidePlan"]) $(box).parentElement.hidden = !$(box).children.length;
}

/** One subject with its rows. The name stays in sight while its courses go by. */
const subjectCard = ({ subject, codes }) => h("section", { class: "subject", "aria-label": subject },
  h("h3", { class: "list-head" }, h("span", { text: subject }), h("span", { class: "count", text: plural(codes.length, "course") })),
  h("div", { class: "rows" }, codes.map(row)));

function renderSubjects(groups) {
  $("#catalogSubject").replaceChildren(h("option", { value: "", text: "Every subject" }),
    ...groups.map(({ subject, codes }) => h("option", { value: subject, text: `${subject} (${codes.length})` })));
  // The last course of a subject can be gone.
  if (!groups.some(({ subject }) => subject === view.subject)) view.subject = "";
  $("#catalogSubject").value = view.subject;
  const shown = groups.filter(({ subject }) => !view.subject || subject === view.subject);
  $("#catalogCount").textContent = listTitle(shown.reduce((sum, { codes }) => sum + codes.length, 0), view);
  $("#catalogGroups").replaceChildren(...shown.map(subjectCard));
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
  const program = state.programs[view.program];
  const { added, edited } = myChanges(state.layers);
  $("#catalogText").textContent = catalogText(Object.keys(state.catalog), added.length + edited.length);
  // The top says the number of all courses already.
  $("#catalogCount").classList.toggle("sr-only", !program && !view.subject);
  const select = $("#catalogProgram");
  for (const option of $$("option", select)) {
    if (option.value) option.textContent = PROGRAM_LABELS[option.value] + (option.value === state.profile.program ? " (my program)" : "");
  }
  select.value = program ? view.program : "";
  fillMajors($("#catalogMajor"), program, view.major);
  $("#catalogSubject").hidden = !!program;
  $("#catalogNotes").hidden = !program;
  $("#offeredRow").hidden = !program;
  if (program) renderProgram(program, folds);
  else renderSubjects(subjectGroups(Object.keys(state.catalog)));
  renderAside();
  markChosen();
}

/* ---------- Page ---------- */

function change(values, folds = null) {
  Object.assign(view, values);
  setParams("catalog", values);
  renderBrowse(folds);
}

/** params: { program?, subject?, major?, offeredOnly? } */
export const catalog = {
  enter(params, saved) {
    view = { program: "", subject: "", major: "", offeredOnly: false, ...params };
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
    renderAside();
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
}
