// The other ways to get classes and results: the registration PDF, and text copied from UCAM.
import { pdfLines } from "../../shared/pdf-text.js";
import { parseResults } from "../../shared/record.js";
import { parseRegistration } from "../../shared/registration-pdf.js";
import { parseRoutine } from "../../shared/routine-import.js";
import { $, dropFile, pickFile } from "../dom.js";
import { go } from "../router.js";
import { showSaved } from "../ui/beside.js";
import { clearErrors, fieldError } from "../ui/field-error.js";
import { showAbout } from "../ui/info.js";

const MAX_PDF_BYTES = 10_000_000;

/* ---------- Registration PDF ---------- */

function fail(text) {
  $("#pdfMsg").textContent = text;
  $("#pdfMsg").hidden = !text;
}

async function readPdf(file) {
  fail("");
  if (!file) return;
  if (file.size > MAX_PDF_BYTES) return fail("This PDF is larger than 10 MB. Choose the registration PDF from UCAM.");
  $("#pdfHint").textContent = "Reading…";
  let routine = null;
  try { routine = parseRegistration(await pdfLines(new Uint8Array(await file.arrayBuffer()))); } catch (error) {
    console.warn("[CourseDecoder] Could not read the PDF:", error);
  }
  $("#pdfHint").textContent = "";
  if (routine) go("review-classes", { found: routine, source: "pdf" });
  else fail("No class table was found in this PDF. Open it, copy all its text, and paste it on the page “Paste class routine”.");
}

const showPdfSaved = () => showSaved($("#pdfSaved"), "classes");

export const classesPdf = {
  enter() {
    fail("");
    showPdfSaved();
  },
  refresh: showPdfSaved
};

/* ---------- Pasted text ---------- */

const PASTE = {
  classes: {
    title: "Paste class routine", info: "classes", read: parseRoutine,
    label: "The Class Routine table from your UCAM home page, or all the text of your registration PDF",
    example: "Saturday\nCSE 1111 (A)  08:30 AM-09:50 AM",
    none: "No courses were found. Copy the whole table, with course codes, days and times."
  },
  results: {
    title: "Paste my results", info: "import-results", read: parseResults,
    label: "The whole table from Result History in UCAM",
    example: "251\tCSE 1111\tStructured Programming Language\t3.00\tB+",
    none: "No results were found. Copy the whole table, with the trimester and course ID of each row."
  }
};

let kind = "classes";

function readText(event) {
  event.preventDefault();
  clearErrors($("#pasteForm"));
  const text = $("#pasteText").value;
  const found = text.trim() && PASTE[kind].read(text);
  if (found) go("review-" + kind, { found, source: "paste" });
  else fieldError($("#pasteText"), text.trim() ? PASTE[kind].none : "Paste the table first.");
}

const page = name => ({
  enter(params, saved) {
    kind = name;
    const { title, info, label, example } = PASTE[kind];
    $("#pasteTitle").textContent = title;
    $("#pasteLabel").textContent = label;
    $("#pasteText").placeholder = example;
    $("#pasteText").value = saved?.text ?? "";
    clearErrors($("#pasteForm"));
    showSaved($("#pasteSaved"), kind);
    $("#pasteInfoBtn").dataset.info = info;
    showAbout($("#pasteAbout"), info);
  },
  refresh: () => showSaved($("#pasteSaved"), kind),
  save: () => ({ text: $("#pasteText").value }),
  focus: () => $("#pasteText")
});

export const [classesPaste, resultsPaste] = ["classes", "results"].map(page);

export function setupOtherWays() {
  const input = $("#pdfFile");
  $("#pdfBtn").addEventListener("click", () => pickFile(input, "classes-pdf"));
  input.addEventListener("change", () => { readPdf(input.files[0]); input.value = ""; });
  dropFile($("#pdfDrop"), readPdf);
  $("#pasteForm").addEventListener("submit", readText);
}
