// Course details: overview, editor, My courses status, class details, roadmap link and reports.
import { courseCode, normalizeCourse, ORIGIN_LABELS, prerequisiteGraph, sameCourse } from "../../shared/catalog.js";
import { normalizeSection, recordLabel, recordRooms } from "../../shared/course-records.js";
import { examNotice, slotLabel } from "../../shared/plan.js";
import { guessProgram } from "../../shared/programs.js";
import { buildCourseReport, reportUrl, sharedBaseline } from "../../shared/report.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, plural, setIcon } from "../dom.js";
import { back, go } from "../router.js";
import { isPlanned, origin, send, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";
import { requestAdd, requestRemove } from "./plan.js";

let code = "";
let guessFrom = "";
let saved = null;      // course as it was when the editor opened (for the stale check)
let snapshot = "";     // editor contents as last saved
let saving = false;

const form = () => $("#detailEditor");

/** Curriculum used for this course's roadmap: My program, or a guess from where the roadmap started. */
export const curriculumFor = start => state.profile.program || guessProgram(start);

function readForm() {
  const value = id => $(id).value.trim();
  const inClass = $("#editInClass").checked;
  const credits = Number(value("#editCredits"));
  return {
    name: value("#editName"),
    examDay: inClass ? "In-Class" : value("#editDay"),
    examSlot: inClass ? "" : value("#editSlot"),
    prerequisites: $("#editNoPrereqs").checked ? ["None"]
      : [...new Set(value("#editPrereqs").split(",").map(item => item.trim()).filter(Boolean).map(courseCode))].sort(),
    prerequisiteNote: value("#editNote"),
    credits: value("#editCredits") && Number.isFinite(credits) && credits > 0 ? credits : null
  };
}

const formSnapshot = () => JSON.stringify([readForm(), $("#editCredits").value.trim()]);
const hasChanges = () => !form().hidden && formSnapshot() !== snapshot;

function fillForm(course) {
  const data = normalizeCourse(course);
  $("#editName").value = data.name;
  $("#editNoPrereqs").checked = data.prerequisites[0] === "None";
  $("#editPrereqs").value = data.prerequisites[0] === "None" ? "" : data.prerequisites.join(", ");
  $("#editPrereqs").disabled = data.prerequisites[0] === "None";
  $("#editNote").value = data.prerequisiteNote;
  $("#editInClass").checked = data.examDay === "In-Class";
  $("#editDay").value = data.examDay === "In-Class" ? "" : data.examDay;
  $("#editSlot").value = data.examSlot;
  $("#editDay").disabled = $("#editSlot").disabled = data.examDay === "In-Class";
  $("#editCredits").value = data.credits ?? "";
  $("#editName").removeAttribute("aria-invalid");
  $("#editMsg").hidden = true;
  snapshot = formSnapshot();
}

function setEditor(open, focus = false) {
  $("#detailOverview").hidden = open;
  form().hidden = !open;
  $("#detailEditBtn").setAttribute("aria-expanded", String(open));
  if (open) fillForm(state.catalog[code]);
  updateSaveState();
  if (focus) (open ? $("#editName") : $("#detailEditBtn")).focus();
}

function updateSaveState() {
  const changed = hasChanges();
  const button = $("#editSaveBtn");
  button.disabled = saving || !changed;
  button.title = saving ? "Saving changes…" : changed ? "Save your changes on this device" : "No changes to save";
  renderReport();
}

function renderOverview(data) {
  const exam = data.examDay === "In-Class" ? "In-class evaluation"
    : [data.examDay, data.examSlot && slotLabel(data.examSlot, state.slotTimes)].filter(Boolean).join(" · ");
  $("#detailExam").textContent = exam || "Schedule pending";
  $("#detailCredits").textContent = data.credits ?? "Not listed";
  $("#detailPrereqs").textContent = data.prerequisites[0] === "None" ? "None" : data.prerequisites.join(", ") || "Not listed";
  $("#detailNote").hidden = !data.prerequisiteNote;
  $("#detailNoteText").textContent = data.prerequisiteNote;
}

function renderPlanStatus() {
  const planned = isPlanned(code);
  const card = $("#enrollCard");
  card.classList.toggle("is-enrolled", planned);
  $("#enrollStatus").textContent = planned ? "In My Courses" : "Not in My Courses";
  const button = $("#enrollBtn");
  button.querySelector("span").textContent = planned ? "Remove" : "Add";
  setIcon(button.querySelector("svg"), planned ? "enroll-remove" : "enroll-add");
  button.title = (planned ? "Remove " + code + " from" : "Add " + code + " to") + " My Courses";
  $("#classroom").hidden = !planned;
  const label = recordLabel(state.records.courses[code]);
  $("#classroomSummary").textContent = label;
  $("#classroomSummary").hidden = !label;
  const editing = !$("#classroomForm").hidden;
  $("#classroomEditBtn").textContent = editing ? "Cancel" : label ? "Edit" : "Add section or room";
  if (!planned) setClassroomEditor(false);

  const notice = planned ? examNotice(code, state.plan, state.catalog, state.slotTimes) : null;
  $("#examNotice").hidden = !notice;
  $("#examNotice").classList.toggle("is-warning", notice?.kind === "warning");
  $("#examNoticeText").textContent = notice?.text || "";
}

function setClassroomEditor(open) {
  const formElement = $("#classroomForm");
  formElement.hidden = !open;
  $("#classroomEditBtn").setAttribute("aria-expanded", String(open));
  const record = state.records.courses[code];
  $("#classroomEditBtn").textContent = open ? "Cancel" : recordLabel(record) ? "Edit" : "Add section or room";
  if (open) {
    $("#classroomSection").value = record?.section || "";
    $("#classroomRoom").value = recordRooms(record)[0] || "";
    $("#classroomHint").hidden = !recordLabel(record);
    $("#classroomMsg").hidden = true;
    $("#classroomSection").focus();
  }
}

function renderRoadmapLink() {
  const graph = prerequisiteGraph(state.catalog, curriculumFor(guessFrom));
  const count = graph.chain(code).levels.reduce((sum, level) => sum + level.codes.length, 0);
  const unlocks = graph.unlocks(code).length;
  const summary = plural(count, "prerequisite") + " · Required by " + plural(unlocks, "course");
  $("#roadmapCounts").textContent = summary;
  $("#openRoadmapBtn").setAttribute("aria-label", "View course roadmap: " + summary);
  $("#openRoadmapBtn").title = "View prerequisites and courses that require this course";
}

const reportKind = () => ({ custom: "addition", edited: "update", catalog: "correction" })[origin(code)];

function renderReport() {
  const kind = reportKind();
  const title = { addition: "Suggest this course", update: "Suggest this update", correction: "Report a course error" }[kind];
  const button = $("#reportBtn");
  $("#reportTitle").textContent = title;
  const pending = saving || hasChanges();
  button.disabled = pending;
  $("#reportSubtitle").textContent = saving ? "Your changes are being saved"
    : pending ? "Save your changes before opening a GitHub draft"
    : { addition: "Propose adding this course to the shared catalog on GitHub",
        update: "Compare catalog details and your changes on GitHub",
        correction: "Suggest corrections to course or exam details on GitHub" }[kind];
  button.title = kind === "update" ? "Open a GitHub draft comparing current catalog details with your saved changes"
    : title + " — opens a GitHub draft for you to review and submit";
}

function render() {
  const course = state.catalog[code];
  const data = normalizeCourse(course);
  const kind = origin(code);
  $("#detailsCode").textContent = code;
  const badge = $("#detailsOrigin");
  badge.className = "origin-badge " + kind;
  badge.textContent = ORIGIN_LABELS[kind];
  badge.setAttribute("aria-label", "Course type: " + ORIGIN_LABELS[kind]);
  $("#detailsName").textContent = data.name || "Course Details & Routine";
  renderOverview(data);
  renderPlanStatus();
  renderRoadmapLink();
  renderReport();
}

async function saveEdits(event) {
  event.preventDefault();
  if (saving || !hasChanges()) return;
  const incoming = readForm();
  const message = $("#editMsg");
  const fail = text => { message.textContent = text; message.className = "form-msg error"; message.hidden = false; };
  if (!incoming.name) {
    $("#editName").setAttribute("aria-invalid", "true");
    $("#editName").focus();
    return fail("Enter a course name before saving.");
  }
  $("#editName").removeAttribute("aria-invalid");
  if (!$("#editCredits").checkValidity()) return fail("Credits must be between 0.5 and 15, in steps of 0.5.");
  if (sameCourse(incoming, state.catalog[code])) { snapshot = formSnapshot(); setEditor(false, true); return; }

  saving = true;
  updateSaveState();
  try {
    await send({ type: MESSAGES.editCourse, code, incoming, previous: saved });
    saved = structuredClone(state.catalog[code] ?? incoming);
    snapshot = formSnapshot();
    setEditor(false, true);
    showToast("Changes saved on this device", "success");
  } catch (error) {
    fail(error.message || "Could not save changes. Your edits are still here. Try again.");
  } finally {
    saving = false;
    updateSaveState();
  }
}

async function guard() {
  if (saving) { showToast("Saving changes. Please wait.", "info"); return false; }
  if (!hasChanges()) return true;
  return confirm({ title: "Discard unsaved changes?", desc: "You’ll lose the edits you made since the last save.",
    confirmLabel: "Discard changes", cancelLabel: "Keep editing", tone: "danger" });
}

async function moveToTrash() {
  if (saving) return showToast("Saving changes. Please wait.", "info");
  const name = normalizeCourse(state.catalog[code]).name;
  const target = code;
  const ok = await confirm({ title: `Move ${target} to Trash?`,
    desc: `This removes ${name || "the course"} from your catalog. You can restore it from Trash.`,
    warning: hasChanges() ? "Moving this course to Trash also discards your unsaved edits." : "",
    confirmLabel: "Move to Trash", tone: "danger" });
  if (!ok) return;
  try {
    const result = await send({ type: MESSAGES.updateTrash, action: "move", code: target });
    snapshot = formSnapshot();
    form().hidden = true;
    await back();
    if (result.count) {
      showToast(target + " moved to Trash", "info", { label: "Undo", run: async () => {
        await send({ type: MESSAGES.updateTrash, action: "restore", code: target });
        showToast(target + " restored to the catalog", "success");
      } });
    }
  } catch (error) { showToast(error.message, "error"); }
}

export const details = {
  enter(params, restored) {
    code = courseCode(params.code);
    guessFrom = params.guessFrom || code;
    saved = structuredClone(state.catalog[code] ?? null);
    $("#classroomForm").hidden = true;
    setEditor(false);
    $("#detailNote").open = restored?.noteOpen ?? false;
    if (!state.catalog[code]) { back(); return; }
    render();
    if (params.classroom && !restored && isPlanned(code)) setClassroomEditor(true);
  },
  save: () => ({ noteOpen: $("#detailNote").open }),
  canLeave: guard,
  refresh() {
    if (!state.catalog[code]) return;
    if (form().hidden) saved = structuredClone(state.catalog[code]);
    render();
  },
  escape() {
    if (!$("#classroomForm").hidden) { setClassroomEditor(false); $("#classroomEditBtn").focus(); return true; }
    if (!form().hidden && !hasChanges()) { setEditor(false, true); return true; }
    return false;
  }
};

export function setupDetails() {
  $("#detailEditBtn").addEventListener("click", () => setEditor(true, true));
  $("#editCancelBtn").addEventListener("click", async () => {
    if (hasChanges() && !(await guard())) return;
    setEditor(false, true);
  });
  form().addEventListener("input", updateSaveState);
  form().addEventListener("change", updateSaveState);
  form().addEventListener("submit", saveEdits);
  $("#editNoPrereqs").addEventListener("change", event => { $("#editPrereqs").disabled = event.target.checked; });
  $("#editInClass").addEventListener("change", event => { $("#editDay").disabled = $("#editSlot").disabled = event.target.checked; });

  $("#enrollBtn").addEventListener("click", () => (isPlanned(code) ? requestRemove(code) : requestAdd(code)));
  $("#classroomEditBtn").addEventListener("click", () => setClassroomEditor($("#classroomForm").hidden));
  $("#classroomForm").addEventListener("submit", async event => {
    event.preventDefault();
    const section = $("#classroomSection").value.trim();
    const room = $("#classroomRoom").value.trim();
    const message = $("#classroomMsg");
    if (normalizeSection(section) === null) {
      message.textContent = "Use a section like A, B2 or 12345.";
      message.className = "form-msg error";
      message.hidden = false;
      return;
    }
    const record = state.records.courses[code];
    const meetings = record?.meetings.length ? record.meetings : [{}];
    try {
      await send({ type: MESSAGES.saveRecord, code, record: { ...record, section, meetings: meetings.map(meeting => ({ ...meeting, room })) } });
      setClassroomEditor(false);
      $("#classroomEditBtn").focus();
      showToast(section || room ? "Class details saved" : "Class details cleared", "success");
    } catch {
      showToast("Could not save the section and room. Try again.", "error");
    }
  });

  $("#openRoadmapBtn").addEventListener("click", () => go("roadmap", { code, guessFrom }));
  $("#reportBtn").addEventListener("click", () => {
    const kind = reportKind();
    const baseline = kind === "update" ? sharedBaseline(code, state.layers.bundled, state.layers.remote) : null;
    chrome.tabs.create({ url: reportUrl(buildCourseReport(kind, code, state.catalog[code], baseline)) });
  });
  $("#trashCourseBtn").addEventListener("click", moveToTrash);
}
