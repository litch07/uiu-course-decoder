// Previews classes, plans, results and exams before the student applies the import.
import { mergeTaken } from "../../shared/course-plan.js";
import { mergeExams } from "../../shared/exam-records.js";
import { PROGRAM_LABELS, programFromUcam } from "../../shared/programs.js";
import { cleanAcademicRecord, completedCredits, courseStates, openMarks } from "../../shared/record.js";
import { mergeRoutine, missedRows, parseRoutine } from "../../shared/routine-import.js";
import { classesReview, examsReview, marksChoice, planReview, resultsByTrimester, resultsReview, studentChoice } from "../../shared/save-review.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { guessTerm, plannedTerm, shiftTerm, termName } from "../../shared/term.js";
import { $, h, icon, plural } from "../dom.js";
import { back, finish } from "../router.js";
import { save, send, state } from "../store.js";
import { courseText } from "../ui/course-copy.js";
import { confirm } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";
import { undoAction } from "../ui/undo.js";

let kind = null;     // one of KINDS
let found = null;    // what was read
let source = "ucam";
let term = "";       // chosen on this page, for classes
let termKnown = true; // read, or chosen by the student
let ticked = false;  // the box under the list
let saving = false;

/* ---------- Classes ---------- */

const routine = () => ({ ...found, term });
const mergedClasses = () => mergeRoutine(state.records, routine(), { source, removeMissing: ticked });

const classes = {
  title: "Review classes",
  list: "classes",
  replaces: () => mergedClasses().replaces,
  prepare() {
    const now = guessTerm();
    const terms = [...new Set([found.term, now, shiftTerm(now, 1), state.records.term].filter(Boolean))].sort();
    $("#checkTerm").replaceChildren(...terms.map(value => h("option", { value, text: termName(value) })));
    term = $("#checkTerm").value = found.term || now;
    termKnown = !!found.term;
  },
  review: () => classesReview({ result: mergedClasses(), saved: state.records, catalog: state.catalog, exams: state.exams, termKnown, missed: found.missed, removeMissing: ticked }),
  async save() {
    const { undo } = await send({ type: MESSAGES.importRoutine, routine: routine(), source, removeMissing: ticked });
    return [plural(found.courses.length, "course") + " saved.", undo];
  },
  after: () => finish("week")
};

/* ---------- Plan ---------- */

const mergedPlan = () => mergeTaken(state.plan, found, { removeMissing: ticked });

const plan = {
  title: "Review plan",
  list: "plan",
  replaces: () => mergedPlan().replaces,
  // Without a term on the page, pre-advising is for the trimester after this one.
  prepare() { found = { ...found, term: found.term || plannedTerm() }; },
  review: () => planReview({ result: mergedPlan(), saved: state.plan, catalog: state.catalog, missed: found.missed, removeMissing: ticked }),
  async save() {
    const count = mergedPlan().plan.order.length;
    const { undo } = await send({ type: MESSAGES.savePlan, taken: found, removeMissing: ticked });
    return [plural(count, "course") + " in My plan.", undo];
  },
  after: () => finish("plan")
};

/* ---------- Results ---------- */

/** The program and batch UCAM names, when they are not saved yet. */
function foundProfile() {
  const program = programFromUcam(found.program, found.batch);
  const batch = found.batch || state.profile.batch;
  return program && (program !== state.profile.program || batch !== state.profile.batch) ? { program, batch } : null;
}

const profileText = ({ program, batch }) => `Set my program to ${PROGRAM_LABELS[program]}${batch ? ", batch " + termName(batch) : ""}`;

let grouping = "status";
let dropMarks = false; // the student chose UCAM only
let withStudent = true; // the name and ID are saved too

const results = {
  title: "Review results",
  prepare() {
    const profile = foundProfile();
    dropMarks = false;
    withStudent = !state.studentLeftOut;
    // Another program than the chosen one is never set without the student's tick.
    ticked = !!profile && (!state.profile.program || state.profile.program === profile.program);
  },
  review() {
    const profile = foundProfile();
    const record = cleanAcademicRecord(found);
    const states = courseStates(record, state.catalog, state.aliases);
    const review = resultsReview({ states, saved: state.states, catalog: state.catalog,
      completed: completedCredits(states, record), profile: profile && { text: profileText(profile), on: ticked }, missed: found.missed, byStatus: true });
    const marks = marksChoice(openMarks(state.record, record.attempts, state.catalog, state.aliases), state.record.markedGrades);
    const student = studentChoice(found.student);
    return grouping === "trimester" ? { ...review, marks, student, groups: resultsByTrimester(record.attempts, state.catalog) } : { ...review, marks, student };
  },
  async save() {
    // The program is not in a pasted table, so what UCAM said before stays.
    const { program, batch, degreeCredits } = source === "paste" ? state.record : found;
    const profile = ticked && foundProfile();
    const { undo } = await send({ type: MESSAGES.saveResults, source, results: { ...found, program, batch, degreeCredits }, student: found.student && (withStudent ? found.student : false), dropMarks, ...(profile ? { profile } : {}) });
    return ["Results imported to this device.", undo];
  },
  after: () => finish("results")
};

/* ---------- Exams ---------- */

const mergedExams = () => mergeExams(state.exams, found.records, { removeMissing: ticked });

const exams = {
  title: "Review exams",
  prepare() {},
  review: () => examsReview({ result: mergedExams(), found, saved: state.exams, catalog: state.catalog, removeMissing: ticked }),
  async save() {
    const { undo } = await send({ type: MESSAGES.saveExams, records: found.records, removeMissing: ticked });
    return [plural(found.records.exams.length, "exam") + " saved.", undo];
  },
  after: () => finish("exams")
};

const KINDS = { classes, plan, results, exams };
const SAVE = { classes: "Import classes", plan: "Import plan", results: "Import results", exams: "Import exams" };

/* ---------- Page ---------- */

function courseRow({ code, detail, name, lines, state: word }) {
  return h("div", { class: "row" },
    courseText(code, { name, credits: /credit/i.test(detail) ? false : undefined, status: [detail], lines }),
    word ? h("span", { class: "meta", text: word }) : null);
}

function attemptRow({ code, name, credits, grade, point, state: status }) {
  const fact = (label, value) => h("div", {}, h("dt", { text: label }), h("dd", { text: String(value ?? "—") }));
  return h("div", { class: "row result-attempt" },
    h("div", { class: "row-copy" }, h("strong", { text: name || code }), name && h("span", { text: code })),
    h("dl", { class: "attempt-facts" }, fact("Credits", credits), fact("Grade", grade || null), fact("Point", point), fact("Status", status)));
}

function group({ title, closed, rows, attempts }) {
  const count = String(rows.length);
  const content = rows.map(attempts ? attemptRow : courseRow);
  return closed
    ? h("details", { class: "fold", dataset: { group: title } }, h("summary", {}, h("span", { text: title }), h("span", { class: "count", text: count }), icon("expand")), h("div", { class: "rows" }, content))
    : h("section", {}, h("h2", { class: "group-label" }, h("span", { text: title }), h("span", { text: count })), h("div", { class: "card rows" }, content));
}

function render({ firstPreview = false } = {}) {
  const { summary, notes, groups, choice, marks = null, student = null, older = false } = kind.review();
  // Replacing a newer trimester is not the highlighted button.
  $("#checkCancelBtn").textContent = older ? "Keep saved" : "Cancel";
  $("#checkCancelBtn").className = "btn " + (older ? "btn-primary" : "btn-secondary");
  $("#checkSaveBtn").textContent = older ? "Replace" : SAVE[Object.keys(KINDS).find(name => KINDS[name] === kind)];
  $("#checkSaveBtn").className = "btn " + (older ? "btn-secondary is-danger" : "btn-primary");
  const open = new Set([...$("#checkGroups").querySelectorAll("details[open]")].map(fold => fold.dataset.group));
  $("#checkTitle").textContent = kind.title;
  $("#checkSummary").textContent = summary;
  $("#checkTermRow").hidden = kind !== classes;
  $("#checkGrouping").hidden = kind !== results;
  $("#checkNotes").replaceChildren(...notes.map(({ text, warning }) => h("p", { class: "note" + (warning ? " is-warning" : ""), text })));
  $("#checkGroups").replaceChildren(...groups.map(group));
  for (const fold of $("#checkGroups").querySelectorAll("details")) {
    fold.open = open.has(fold.dataset.group) || (firstPreview && kind === results && (fold.dataset.group === "Completed" || groups.length === 1));
  }
  $("#checkMarks").hidden = !marks;
  if (marks) {
    $("#checkMarksText").textContent = marks.text;
    $("#checkMarksKeep").textContent = marks.keep;
    $("#checkMarksReplace").textContent = marks.replace;
    $(`input[name="resultMarks"][value="${dropMarks ? "replace" : "keep"}"]`).checked = true;
  }
  $("#checkStudent").hidden = !student;
  if (student) {
    $("#checkStudentText").textContent = student.text;
    $("#checkStudentLabel").textContent = student.label;
    $("#checkStudentSave").checked = withStudent;
  }
  $("#checkChoiceRow").hidden = !choice;
  $("#checkChoiceText").textContent = choice?.text ?? "";
  $("#checkChoice").checked = !!choice?.on;
}

/** What was read on UCAM or the exam site and still waits for this review, or null. */
function captured() {
  const { capture } = state;
  if (!capture || KINDS[capture.kind ?? "classes"] !== kind) return null;
  return kind === classes ? readRoutine(capture) : capture;
}

/** The routine in a capture of UCAM's table, with the number of rows that were not understood, or null. */
export function readRoutine(capture) {
  const routine = parseRoutine(capture.text, capture);
  return routine && { ...routine, missed: missedRows(capture.text, routine) };
}

function start(value, from) {
  found = value;
  source = from;
  ticked = false;
  kind.prepare();
  $("#checkGroups").replaceChildren();
  render({ firstPreview: true });
}

/** What waited is over once it is saved or cancelled. */
const clearCapture = () => state.capture ? save({ [KEYS.pendingImport]: null }) : null;

async function saveReview() {
  if (saving || $("dialog[open]")) return;
  const old = kind.replaces?.();
  const older = old && kind.review().older;
  if (old && !(await confirm({ title: `Replace your ${termName(old)} ${kind.list}?`, confirmLabel: "Replace", cancelLabel: older ? "Keep saved" : "Cancel", safe: older,
    desc: (older ? "An older trimester takes its place, and everything listed for the saved one is removed." : "The new trimester takes its place.") +
      " You can undo it right after saving." }))) return;
  if (!found) return;
  saving = true;
  try {
    const [text, undo] = await kind.save();
    await clearCapture();
    found = null;
    await kind.after();
    showToast(text, "success", undoAction(undo));
  } catch {
    showToast("Could not save. Nothing was changed.", "error");
  } finally { saving = false; }
}

/** params: { found, source }, or nothing when it waits in the storage */
const page = name => ({
  enter(params) {
    kind = KINDS[name];
    const waiting = params.found ? null : captured();
    if (!params.found && !waiting) { back(); return; }
    grouping = $('input[name="resultGroup"]:checked').value;
    start(params.found ?? waiting, waiting ? "ucam" : params.source);
  },
  leave() {
    if (found) clearCapture();
    found = null;
  },
  canLeave: () => !saving || !found,
  refresh(keys) {
    if (!found || saving) return;
    const waiting = keys.has(KEYS.pendingImport) && captured();
    if (waiting) start(waiting, "ucam");
    else render();
  }
});

export const [reviewClasses, reviewPlan, reviewResults, reviewExams] = ["classes", "plan", "results", "exams"].map(page);

export function setupReview() {
  $("#checkGrouping").addEventListener("change", event => {
    grouping = event.target.value;
    render({ firstPreview: true });
  });
  $("#checkTerm").addEventListener("change", event => { term = event.target.value; termKnown = true; ticked = false; render(); });
  $("#checkMarks").addEventListener("change", event => { dropMarks = event.target.value === "replace"; });
  $("#checkStudentSave").addEventListener("change", event => { withStudent = event.target.checked; });
  $("#checkChoice").addEventListener("change", event => { ticked = event.target.checked; render(); });
  $("#checkSaveBtn").addEventListener("click", saveReview);
}
