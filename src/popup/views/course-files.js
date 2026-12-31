// Files with courses: importing one after a review, and exporting all courses or one group of them.
import { parseJson } from "../../shared/catalog.js";
import { exportCourses } from "../../shared/catalog-page.js";
import { downloadFile } from "../../shared/download.js";
import { importDiff } from "../../shared/review.js";
import { MESSAGES } from "../../shared/storage.js";
import { termName } from "../../shared/term.js";
import { dateStamp } from "../../shared/time.js";
import { $, h, dropFile, pickFile, plural } from "../dom.js";
import { back, go, hasRoom } from "../router.js";
import { send, state } from "../store.js";
import { fillList } from "../ui/beside.js";
import { review } from "../ui/dialogs.js";
import { clearErrors, fieldError } from "../ui/field-error.js";
import { fillMajors } from "../ui/major.js";
import { showToast } from "../ui/toast.js";
import { undoAction } from "../ui/undo.js";

const MAX_BYTES = 2 * 1024 * 1024;
const TOO_LARGE = "This is larger than 2 MB. Split it into smaller files.";
const FORMAT = "The courses could not be read. Compare the text with the example below.";

/* ---------- Import ---------- */

function fail(text) {
  $("#importMsg").textContent = text;
  $("#importMsg").hidden = !text;
}

/** The box for the text of the courses. file: the name of the file it came from, "" when the student pastes it */
function showText(text, file = "") {
  $("#importText").value = text;
  $("#importPasteTitle").textContent = file ? `Text of ${file}` : "Paste the text instead";
  $("#importPaste").dataset.file = file;
  // A wide tab has room for both ways.
  $("#importPaste").open = !!text || hasRoom();
}

function editText(text, file) {
  showText(text, file);
  const input = $("#importText");
  input.setSelectionRange(0, 0);
  input.focus({ preventScroll: true });
  $("#importPaste").scrollIntoView();
}

const textError = text => fieldError($("#importText"), text);

/** Shows what the courses in `text` would change and saves them after a yes. onError(text) says what is wrong, onEdit() opens the text. */
async function reviewCourses(text, onError, onEdit) {
  if (new Blob([text]).size > MAX_BYTES) return onError(TOO_LARGE);
  let courses = null;
  try { courses = parseJson(text); } catch { /* said below */ }
  if (!courses || typeof courses !== "object" || Array.isArray(courses)) return onError(FORMAT);
  const diff = importDiff(courses, state.catalog);
  let result;
  const saved = await review(diff, "import", async () => {
    const entries = [...diff.toAdd, ...diff.toUpdate].map(({ code, incoming, isNameOnly }) => ({ code, incoming, isNameOnly }));
    result = await send({ type: MESSAGES.addCourses, entries, importBatch: true });
  }, onEdit);
  if (!saved) return;
  showText("");
  await back();
  const counts = [[result.addedCount, "added"], [result.updatedCount, "changed"], [diff.errors.length, "skipped"]].filter(([count]) => count);
  showToast(`Courses imported: ${counts.map(([count, word]) => count + " " + word).join(", ")}.`, "success", undoAction(result.undo));
}

async function readFile(file) {
  fail("");
  clearErrors($("#importForm"));
  if (!file) return;
  let text;
  try { text = await file.text(); } catch { return fail("The file could not be read. Try again."); }
  if (file.size > MAX_BYTES) return fail(TOO_LARGE);
  const edit = () => editText(text, file.name);
  // A mistake in the file can be corrected right here.
  await reviewCourses(text, message => { edit(); textError(message); }, edit);
}

function readText(event) {
  event.preventDefault();
  fail("");
  clearErrors($("#importForm"));
  const input = $("#importText");
  if (!input.value.trim()) return fieldError(input, "Paste the courses first.");
  reviewCourses(input.value, textError, () => input.focus());
}

export const importCourses = {
  enter(params, saved) {
    fail("");
    clearErrors($("#importForm"));
    showText(saved?.text ?? "", saved?.file);
  },
  save: () => ({ text: $("#importText").value, file: $("#importPaste").dataset.file })
};

/* ---------- Export ---------- */

/** How many courses of the file are listed beside the form. */
const LISTED = 10;

const chosen = () => exportCourses({ group: $("#exportGroup").value || "all", major: $("#exportMajor").value, offeredOnly: $("#exportOffered").checked,
  query: $("#exportQuery").value }, state, dateStamp());

function renderExport() {
  const program = state.programs[$("#exportGroup").value];
  fillMajors($("#exportMajor"), program, $("#exportMajor").value);
  if (!program?.majors) $("#exportMajor").value = "";
  const offering = program && state.offerings[$("#exportGroup").value];
  $("#exportOfferedRow").hidden = !offering;
  if (!offering) $("#exportOffered").checked = false;
  else $("#exportOfferedText").textContent = `Only courses offered in ${termName(offering.term)}${offering.complete ? "" : ". Only a part of that list is published."}`;
  const codes = Object.keys(chosen().courses);
  const count = codes.length;
  $("#exportCount").textContent = count ? plural(count, "course") : "No courses fit. Nothing to export.";
  $("#exportCoursesBtn").disabled = !count;
  fillList($("#exportPreview"), "In the file", count > LISTED ? `The first ${LISTED} of ${plural(count, "course")}` : count ? "" : "No courses", codes.slice(0, LISTED)
    .map(code => ({ code, copy: {}, onclick: () => go("course", { code }) })));
}

export const exportPage = {
  enter() {
    $("#exportGroup").value = $("#exportQuery").value = "";
    $("#exportOffered").checked = false;
    renderExport();
  },
  refresh: renderExport
};

export function setupCourseFiles() {
  const input = $("#importFile");
  $("#importFileBtn").addEventListener("click", () => pickFile(input, "import-courses"));
  input.addEventListener("change", () => { readFile(input.files[0]); input.value = ""; });
  dropFile($("#importDrop"), readFile);
  $("#importForm").addEventListener("submit", readText);

  $("#exportGroup").firstElementChild.after(...[["mine", "Courses I added or edited"], ["added", "Courses I added"], ["edited", "Courses I edited"]]
    .map(([value, text]) => h("option", { value, text })));
  for (const id of ["#exportGroup", "#exportMajor", "#exportOffered"]) $(id).addEventListener("change", renderExport);
  $("#exportQuery").addEventListener("input", renderExport);
  $("#exportCoursesForm").addEventListener("submit", event => {
    event.preventDefault();
    const { file, courses } = chosen();
    downloadFile(file, JSON.stringify(courses, null, 2), "application/json;charset=utf-8");
    showToast(`Saved ${file} in your downloads.`, "success");
  });
}
