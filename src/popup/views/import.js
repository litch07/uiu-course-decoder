// Import a class routine: choose a source, then review what changes before it is saved.
import { normalizeCourse } from "../../shared/catalog.js";
import { meetingLines, recordRooms } from "../../shared/course-records.js";
import { pdfLines } from "../../shared/pdf-text.js";
import { parseRegistration } from "../../shared/registration-pdf.js";
import { mergeRoutine, parseRoutine } from "../../shared/routine-import.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { guessTerm, shiftTerm, termName } from "../../shared/term.js";
import { classClashes } from "../../shared/timetable.js";
import { isUcamHome, UCAM_HOME, UCAM_PATTERN } from "../../shared/ucam-page.js";
import { $, $$, arrowKeys, h, pickFile, plural } from "../dom.js";
import { back } from "../router.js";
import { save, send, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";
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

function notes({ courses, records, replaces, routine }) {
  const unknown = courses.filter(course => !state.catalog[course.code]).map(course => course.code);
  const noTime = courses.filter(({ record }) => !record.meetings.length && !record.group && record.section !== "X").map(course => course.code);
  const noRoom = courses.some(({ record }) => record.meetings.length && !recordRooms(record).length);
  return [
    replaces && [`This replaces your ${termName(replaces)} courses with ${termName(routine.term)}.`, "warn"],
    unknown.length && [`Not in the course catalog: ${unknown.join(", ")}. ${unknown.length === 1 ? "It is" : "They are"} saved without exam or prerequisite details.`, "warn"],
    ...classClashes(records.courses).map(clash => [clashText(clash), "warn"]),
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
    showToast(plural(count, "course") + " saved to My courses", "success", { label: "Undo", run: async () => {
      try {
        await send({ type: MESSAGES.restoreRecords, records: previous });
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

/** The tab to read: UCAM's home page when it is open, or else another UCAM tab. The one used last comes first. */
async function ucamTab() {
  const tabs = await chrome.tabs.query({ url: UCAM_PATTERN });
  return tabs.sort((a, b) => isUcamHome(b.url) - isUcamHome(a.url) || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0] ?? null;
}

/** Other UCAM tabs are left alone: the student may be in the middle of something there. */
async function openUcam() {
  const tab = await ucamTab();
  if (isUcamHome(tab?.url)) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else await chrome.tabs.create({ url: UCAM_HOME });
}

const UCAM_PROBLEMS = {
  "signed-out": "Sign in to UCAM first, then press Load again.",
  "other-page": "Your class routine is on UCAM's home page. Press Open UCAM, then Load again.",
  "not-found": "Could not find your class schedule on UCAM. Use the PDF or Paste instead."
};

async function loadFromUcam() {
  fail("");
  // Already granted in Chrome; Firefox lets people switch website access off.
  if (!(await chrome.permissions.request({ origins: [UCAM_PATTERN] }).catch(() => true))) {
    return fail("Allow access to UCAM to load your classes, or use the PDF or Paste.");
  }
  const tab = await ucamTab();
  if (!tab) return fail("UCAM is not open. Press Open UCAM, sign in, then press Load.");
  let page = null;
  try {
    [{ result: page }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => (await import(chrome.runtime.getURL("src/shared/ucam-page.js"))).readSchedule(document)
    });
  } catch (error) { console.warn("[CourseDecoder] Could not read the UCAM page:", error); }
  if (page?.status !== "ok") return fail(UCAM_PROBLEMS[page?.status] ?? "Could not read the UCAM page. Reload it and try again.");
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

export const importView = {
  enter(params, restored) {
    if (!restored) $("#routineText").value = "";
    const captured = state.capture;
    review = null;
    setSource(params.source || restored?.source || "ucam");
    renderReview();
    if (captured) showReview(parseRoutine(captured.text, captured), "ucam");
  },
  leave() { if (review) closeReview(); },
  save: () => ({ source }),
  async canLeave() {
    if (!review || saving) return true;
    return confirm({ title: "Leave without saving?", desc: "Your classes are not saved yet.", confirmLabel: "Leave", cancelLabel: "Keep reviewing" });
  },
  refresh(keys) {
    if (keys.has(KEYS.pendingImport) && state.capture) showReview(parseRoutine(state.capture.text, state.capture), "ucam");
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

  $("#openUcamBtn").addEventListener("click", openUcam);
  $("#loadUcamBtn").addEventListener("click", loadFromUcam);

  const input = $("#routineFile");
  $("#routineFileBtn").addEventListener("click", () => pickFile(input, "import"));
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
