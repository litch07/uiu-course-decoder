// The review page: what was read from UCAM, the PDF or pasted text, and what saving it changes. Nothing is saved before Save.
import { mergeTaken } from "../../shared/course-plan.js";
import { PROGRAM_LABELS, programFromUcam } from "../../shared/programs.js";
import { cleanAcademicRecord, courseStates } from "../../shared/record.js";
import { mergeRoutine, missedRows, parseRoutine } from "../../shared/routine-import.js";
import { classesReview, planReview, resultsReview } from "../../shared/save-review.js";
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
  review: () => planReview({ result: mergedPlan(), saved: state.plan, catalog: state.catalog, removeMissing: ticked }),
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

const results = {
  title: "Review results",
  prepare() {
    const profile = foundProfile();
    // Another program than the chosen one is never set without the student's tick.
    ticked = !!profile && (!state.profile.program || state.profile.program === profile.program);
  },
  review() {
    const profile = foundProfile();
    return resultsReview({ states: courseStates(cleanAcademicRecord(found), state.catalog, state.aliases), saved: state.states, catalog: state.catalog,
      profile: profile && { text: profileText(profile), on: ticked } });
  },
  async save() {
    // The program is not in a pasted table, so what UCAM said before stays.
    const { program, batch, degreeCredits } = source === "paste" ? state.record : found;
    const profile = ticked && foundProfile();
    const { undo } = await send({ type: MESSAGES.saveResults, source, results: { ...found, program, batch, degreeCredits }, ...(profile ? { profile } : {}) });
    return ["Your results are saved on this device.", undo];
  },
  after: () => finish("results")
};

const KINDS = { classes, plan, results };

/* ---------- Page ---------- */

function courseRow({ code, detail, name, lines, state: word }) {
  return h("div", { class: "row" },
    courseText(code, { name, credits: /credit/i.test(detail) ? false : undefined, status: [detail], lines }),
    word ? h("span", { class: "meta", text: word }) : null);
}

function group({ title, closed, rows }) {
  const count = String(rows.length);
  return closed
    ? h("details", { class: "fold", dataset: { group: title } }, h("summary", {}, h("span", { text: title }), h("span", { class: "count", text: count }), icon("expand")), h("div", { class: "rows" }, rows.map(courseRow)))
    : h("section", {}, h("h2", { class: "group-label" }, h("span", { text: title }), h("span", { text: count })), h("div", { class: "card rows" }, rows.map(courseRow)));
}

function render() {
  const { summary, notes, groups, choice, older = false } = kind.review();
  // Replacing a newer trimester is not the highlighted button.
  $("#checkCancelBtn").textContent = older ? "Keep saved" : "Cancel";
  $("#checkCancelBtn").className = "btn " + (older ? "btn-primary" : "btn-secondary");
  $("#checkSaveBtn").textContent = older ? "Replace" : "Save";
  $("#checkSaveBtn").className = "btn " + (older ? "btn-secondary is-danger" : "btn-primary");
  const open = $("#checkGroups details")?.open;
  $("#checkTitle").textContent = kind.title;
  $("#checkSummary").textContent = summary;
  $("#checkTermRow").hidden = kind !== classes;
  $("#checkNotes").replaceChildren(...notes.map(({ text, warning }) => h("p", { class: "note" + (warning ? " is-warning" : ""), text })));
  $("#checkGroups").replaceChildren(...groups.map(group));
  if (open) for (const fold of $("#checkGroups").querySelectorAll("details")) fold.open = true;
  $("#checkChoiceRow").hidden = !choice;
  $("#checkChoiceText").textContent = choice?.text ?? "";
  $("#checkChoice").checked = !!choice?.on;
}

/** What was read on UCAM and still waits for this review, or null. */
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
  render();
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

export const [reviewClasses, reviewPlan, reviewResults] = ["classes", "plan", "results"].map(page);

export function setupReview() {
  $("#checkTerm").addEventListener("change", event => { term = event.target.value; termKnown = true; ticked = false; render(); });
  $("#checkChoice").addEventListener("change", event => { ticked = event.target.checked; render(); });
  $("#checkSaveBtn").addEventListener("click", saveReview);
}
