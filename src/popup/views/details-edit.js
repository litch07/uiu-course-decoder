// The details of a course in the catalog: name, credits, prerequisites and usual exam. The form is shared with add.js.
import { courseCode, normalizeCourse } from "../../shared/catalog.js";
import { MESSAGES } from "../../shared/storage.js";
import { $ } from "../dom.js";
import { back } from "../router.js";
import { send, state } from "../store.js";
import { confirmLeave } from "../ui/dialogs.js";
import { clearErrors, fieldError } from "../ui/field-error.js";
import { showToast } from "../ui/toast.js";

let page = null;   // the page that has the form open, see openForm
let snapshot = ""; // the form as last filled
let saving = false;

const value = id => $(id).value.trim();

export function readForm() {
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

const formText = () => JSON.stringify([value("#newCode"), readForm(), value("#editCredits"), $("#editCredits").validity.badInput]);
const hasChanges = () => formText() !== snapshot;

/** Fields that another choice makes meaningless are switched off. */
function updateFields() {
  $("#editPrereqs").disabled = $("#editNoPrereqs").checked;
  $("#editDay").disabled = $("#editSlot").disabled = $("#editInClass").checked;
}

/**
 * Shows the form. code: the course, "" for a new one. course: its details so far. line: what stands below the title
 * save(incoming, saved): stores the course; it calls saved() before it leaves the page. check(): marks what else is wrong and returns true then
 */
export function openForm({ title, line = "", hint, code = "", newCode = "", course, save, check = () => false }) {
  page = { save, check, isNew: !code };
  $("#detailsTitle").textContent = title;
  $("#detailsLine").textContent = line;
  $("#detailsHint").textContent = hint;
  $("#newCodeField").hidden = !!code;
  $("#newCode").value = newCode;
  const data = normalizeCourse(course);
  const none = data.prerequisites[0] === "None";
  const inClass = data.examDay === "In-Class";
  $("#editName").value = data.name;
  $("#editNoPrereqs").checked = none;
  $("#editPrereqs").value = none ? "" : data.prerequisites.join(", ");
  $("#editNote").value = data.prerequisiteNote;
  $("#editInClass").checked = inClass;
  $("#editDay").value = inClass ? "" : data.examDay;
  $("#editSlot").value = data.examSlot;
  $("#editCredits").value = data.credits ?? "";
  updateFields();
  clearErrors($("#detailsForm"));
  $("#editMsg").hidden = true;
  snapshot = formText();
}

async function submit(event) {
  event.preventDefault();
  if (saving) return;
  clearErrors($("#detailsForm"));
  $("#editMsg").hidden = true;
  if (page.check()) return;
  const incoming = readForm();
  if (!incoming.name) return fieldError($("#editName"), "Enter the course name.");
  if (!$("#editCredits").checkValidity()) return fieldError($("#editCredits"), "Credits are between 0.5 and 15, in steps of 0.5.");
  if (!page.isNew && !hasChanges()) { back(); return; }
  saving = true;
  try {
    await page.save(incoming, () => { snapshot = formText(); });
  } catch (error) {
    $("#editMsg").textContent = error.message || "Could not save. Your changes are still here. Try again.";
    $("#editMsg").hidden = false;
    $("#editMsg").scrollIntoView({ block: "nearest" });
  } finally { saving = false; }
}

export const canLeaveForm = () => !hasChanges() || confirmLeave();

let code = "";

export const detailsEdit = {
  enter(params) {
    code = courseCode(params.code);
    const course = state.catalog[code];
    if (!course) { snapshot = formText(); back(); return; }
    const previous = structuredClone(course); // so a newer change is not overwritten
    openForm({
      title: normalizeCourse(course).name || code, line: code + " · Edit course details", hint: "For mistakes in the course catalog. The change stays on this device.", code, course,
      async save(incoming, saved) {
        await send({ type: MESSAGES.editCourse, code, incoming, previous });
        saved();
        await back();
        showToast(`Saved ${code}.`, "success");
      }
    });
  },
  canLeave: () => !state.catalog[code] || canLeaveForm()
};

export function setupDetailsEdit() {
  $("#detailsForm").addEventListener("submit", submit);
  $("#editNoPrereqs").addEventListener("change", updateFields);
  $("#editInClass").addEventListener("change", updateFields);
}
