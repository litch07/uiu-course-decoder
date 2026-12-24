// Import a class routine: choose a source, then review what changes before it is saved.
import { normalizeCourse } from "../../shared/catalog.js";
import { meetingLines, recordRooms } from "../../shared/course-records.js";
import { examLabel, examOf } from "../../shared/exam-records.js";
import { pdfLines } from "../../shared/pdf-text.js";
import { parseRegistration } from "../../shared/registration-pdf.js";
import { mergeRoutine, parseRoutine } from "../../shared/routine-import.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { guessTerm, shiftTerm, termName } from "../../shared/term.js";
import { dateStamp } from "../../shared/time.js";
import { classClashes } from "../../shared/timetable.js";
import { isUcamHome } from "../../shared/ucam-page.js";
import { $, $$, arrowKeys, h, pickFile, plural } from "../dom.js";
import { back } from "../router.js";
import { save, send, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";
import { openUcam, readUcam } from "../ui/ucam.js";
import { clashText } from "./timetable.js";

const MAX_PDF_BYTES = 10_000_000;
const STATUS = { new: ["New", "add"], changed: ["Changed", "update"], same: ["No change", ""] };

let source = "ucam";
let review = null; // { routine, source } while the review is open
let saving = false;

function setSource(name, focus = false) {
  source = name;
  for (const tab of $$("#routineTabs [data-source]")) {
    const selected = tab.dataset.source === name;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $("#" + tab.getAttribute("aria-controls")).hidden = !selected;
    if (selected && focus) tab.focus();
  }
  fail("");
}

function fail(text) {
  $("#routineMsg").textContent = text;
  $("#routineMsg").hidden = !text;
}

/* ---------- Review ---------- */

function showReview(routine, from) {
  review = { routine, source: from };
  const now = guessTerm();
  const terms = [...new Set([routine.term, now, shiftTerm(now, 1), state.records.term].filter(Boolean))].sort();
  $("#importTerm").replaceChildren(...terms.map(term => h("option", { value: term, text: termName(term) })));
  $("#importTerm").value = routine.term || now;
  // Courses from an earlier import that are gone from UCAM were dropped or changed; typed ones may be missing on purpose.
  $("#importRemove").checked = state.records.sources.length > 0;
  renderReview();
}

function merged() {
  const routine = { ...review.routine, term: $("#importTerm").value };
  return { routine, ...mergeRoutine(state.records, routine, { source: review.source, removeMissing: $("#importRemove").checked }) };
}

function notes({ courses, records, missing, replaces, routine }) {
  const unknown = courses.filter(course => !state.catalog[course.code]).map(course => course.code);
  const noTime = courses.filter(({ record }) => !record.meetings.length && !record.group && record.section !== "X").map(course => course.code);
  // Exams of an earlier trimester are no surprise, so only the ones still ahead are named.
  const leaving = missing.filter(code => !records.courses[code]).map(code => examOf(state.exams, code)).filter(exam => exam && exam.date >= dateStamp());
  const noRoom = courses.some(({ record }) => record.meetings.length && !recordRooms(record).length);
  return [
    replaces && [`This replaces your ${termName(replaces)} courses with ${termName(routine.term)}.`, "warn"],
    unknown.length && [`Not in the course catalog: ${unknown.join(", ")}. ${unknown.length === 1 ? "It is" : "They are"} saved without exam or prerequisite details.`, "warn"],
    ...classClashes(records.courses).map(clash => [clashText(clash), "warn"]),
    ...leaving.map(exam => [`${exam.code} leaves My courses, but its exam is saved: ${examLabel(exam)}. If you dropped it, remove the exam on the Exams tab too.`, "warn"]),
    ...courses.filter(course => course.lostRooms.length).map(({ code, lostRooms }) =>
      [`${code}: its section or class time changed, so the old room is not kept: ${lostRooms.join(", ")}. Add the new one after saving.`, "warn"]),
    noTime.length && [`No class time found for ${noTime.join(", ")}.`, "warn"],
    noRoom && ["UCAM's class routine has no rooms. Your registration PDF adds them, or you can type them later.", ""]
  ].filter(Boolean);
}

function courseCard({ code, record, status, changes }) {
  const [label, tone] = STATUS[status];
  const name = normalizeCourse(state.catalog[code]).name || record.title;
  return h("article", { class: "card import-card" },
    h("div", { class: "import-card-top" }, h("strong", { text: code }), record.section ? h("span", { class: "chip", text: "Section " + record.section }) : null,
      h("span", { class: "import-status " + tone, text: label })),
    name ? h("p", { class: "import-name", text: name }) : null,
    meetingLines(record).map(line => h("p", { class: "import-time", text: line })),
    changes.length ? h("p", { class: "import-changes", text: "Changed: " + changes.join(", ") }) : null);
}

function renderReview() {
  $("#importStart").hidden = !!review;
  $("#importReview").hidden = $("#importActionsBar").hidden = !review;
  if (!review) return;
  const result = merged();
  const { courses, missing, replaces } = result;
  $("#importSubtitle").textContent = plural(courses.length, "course") + " found";
  $("#importNotes").replaceChildren(...notes(result).map(([text, tone]) => h("p", { class: "import-note " + tone, text })));
  $("#importList").replaceChildren(...courses.map(courseCard));
  $("#importRemoveRow").hidden = !missing.length || !!replaces;
  $("#importRemoveText").textContent = `Remove ${missing.join(", ")}, not in this routine`;
}

function closeReview() {
  review = null;
  if (state.capture) save({ [KEYS.pendingImport]: null });
  $("#importSubtitle").textContent = "Everything is read on this device";
  renderReview();
}

/** Offers to clear the plan once its trimester has begun. Returns the plan that was cleared, for Undo. */
async function clearPlan({ term, courses }) {
  const { plan } = state;
  if (!plan.order.length || plan.term !== term) return null;
  const left = plan.order.filter(code => !courses.some(course => course.code === code));
  if (!(await confirm({ title: `Clear your ${termName(term)} plan?`,
    desc: "Your registered courses are now in This trimester, so Plan next can start empty.",
    warning: left.length ? `Planned but not in this routine: ${left.join(", ")}.` : "", confirmLabel: "Clear plan", cancelLabel: "Keep it" }))) return null;
  await save({ [KEYS.draftCourses]: null });
  return plan;
}

async function saveReview() {
  if (saving) return;
  const { routine, replaces } = merged();
  if (replaces && !(await confirm({ title: `Replace your ${termName(replaces)} courses?`,
    desc: `My courses keeps one trimester. It will show ${termName(routine.term)} from now on.`, confirmLabel: "Replace", focusConfirm: true }))) return;
  saving = true;
  $("#importSaveBtn").disabled = true;
  try {
    const { previous } = await send({ type: MESSAGES.importRoutine, routine, source: review.source, removeMissing: $("#importRemove").checked });
    const count = routine.courses.length;
    closeReview();
    $("#routineText").value = "";
    await back();
    const plan = await clearPlan(routine);
    showToast(plural(count, "course") + " saved to My courses", "success", { label: "Undo", run: async () => {
      try {
        await send({ type: MESSAGES.restoreRecords, records: previous });
        if (plan) await save({ [KEYS.draftCourses]: plan });
        showToast("Your earlier courses are back", "success");
      } catch { showToast("Could not undo. Try again.", "error"); }
    } });
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    saving = false;
    $("#importSaveBtn").disabled = false;
  }
}

/* ---------- Sources ---------- */

const UCAM_PROBLEMS = {
  "no-access": "Allow access to UCAM to load your classes, or use the PDF or Paste.",
  "not-open": "UCAM is not open. Press Open UCAM, sign in, then press Load.",
  "signed-out": "Sign in to UCAM first, then press Load again.",
  "other-page": "Your class routine is on UCAM's home page. Press Open UCAM, then Load again.",
  "not-found": "Could not find your class schedule on UCAM. Use the PDF or Paste instead.",
  failed: "Could not read the UCAM page. Reload it and try again."
};

async function loadFromUcam() {
  fail("");
  const page = await readUcam("readSchedule", isUcamHome);
  if (page.status !== "ok") return fail(UCAM_PROBLEMS[page.status] ?? UCAM_PROBLEMS.failed);
  const routine = parseRoutine(page.text, page);
  if (routine) showReview(routine, "ucam");
  else fail("UCAM shows no classes for this trimester yet.");
}

async function readPdf(file) {
  fail("");
  if (!file) return;
  if (file.size > MAX_PDF_BYTES) return fail("This PDF is larger than 10 MB. Choose the registration PDF from UCAM.");
  $("#routineFileHint").textContent = "Reading " + file.name + "…";
  let routine = null;
  try { routine = parseRegistration(await pdfLines(new Uint8Array(await file.arrayBuffer()))); } catch (error) {
    console.warn("[CourseDecoder] Could not read the PDF:", error);
  }
  $("#routineFileHint").textContent = "The file stays on this device.";
  if (routine) return showReview(routine, "pdf");
  setSource("paste");
  fail("Could not find a class table in this PDF. Open it, select and copy all the text, then paste it here.");
}

function readText() {
  fail("");
  const text = $("#routineText").value;
  if (!text.trim()) return fail("Paste your class routine first.");
  const routine = parseRoutine(text);
  if (routine) showReview(routine, "paste");
  else fail("No courses found. Copy the whole table, with course codes, days and times.");
}

const captured = () => state.capture?.kind ? null : state.capture;

export const importView = {
  enter(params, restored) {
    if (!restored) $("#routineText").value = "";
    review = null;
    setSource(restored?.source ?? params.tab ?? "ucam");
    renderReview();
    if (captured()) showReview(parseRoutine(captured().text, captured()), "ucam");
  },
  leave() { if (review) closeReview(); },
  save: () => ({ source }),
  async canLeave() {
    if (!review || saving) return true;
    return confirm({ title: "Leave without saving?", desc: "Your classes are not saved yet.", confirmLabel: "Leave", cancelLabel: "Keep reviewing" });
  },
  refresh(keys) {
    if (keys.has(KEYS.pendingImport) && captured()) showReview(parseRoutine(captured().text, captured()), "ucam");
    else if (review) renderReview();
  },
  escape() {
    if (!review) return false;
    closeReview();
    return true;
  }
};

export function setupImport() {
  for (const tab of $$("#routineTabs [data-source]")) tab.addEventListener("click", () => setSource(tab.dataset.source));
  arrowKeys($("#routineTabs"), "[data-source]", tab => setSource(tab.dataset.source, true));

  $("#openUcamBtn").addEventListener("click", () => openUcam(isUcamHome));
  $("#loadUcamBtn").addEventListener("click", loadFromUcam);

  const input = $("#routineFile");
  $("#routineFileBtn").addEventListener("click", () => pickFile(input, "import/pdf"));
  input.addEventListener("change", () => { readPdf(input.files[0]); input.value = ""; });
  const drop = $("#routineDrop");
  for (const type of ["dragenter", "dragover"]) drop.addEventListener(type, event => { event.preventDefault(); drop.classList.add("is-over"); });
  for (const type of ["dragleave", "drop"]) drop.addEventListener(type, () => drop.classList.remove("is-over"));
  drop.addEventListener("drop", event => { event.preventDefault(); readPdf(event.dataTransfer.files[0]); });

  $("#routineReadBtn").addEventListener("click", readText);
  $("#importTerm").addEventListener("change", renderReview);
  $("#importRemove").addEventListener("change", renderReview);
  $("#importBackBtn").addEventListener("click", closeReview);
  $("#importSaveBtn").addEventListener("click", saveReview);
}
