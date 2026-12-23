// Add courses: one course by form, or many from JSON (pasted or uploaded).
import { courseCode, isCourseCode, normalizeCourse, parseJson } from "../../shared/catalog.js";
import { buildCourseReport, reportUrl } from "../../shared/report.js";
import { importDiff } from "../../shared/review.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, $$, arrowKeys, creditText, h, icon, pickFile, plural } from "../dom.js";
import { back, entries, go } from "../router.js";
import { origin, send, state } from "../store.js";
import { review } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
let lastAdded = "";
let uploaded = { name: "", size: 0, text: "" };

function message(element, type, text) {
  element.className = "form-msg " + type;
  element.textContent = text;
  element.hidden = !text;
}

/* Tabs */

function selectTab(tab, focus = false) {
  for (const button of $$('[data-view="add"] [role="tab"]')) {
    const selected = button === tab;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    $("#" + button.getAttribute("aria-controls")).hidden = !selected;
  }
  if (focus) tab.focus();
}

/* Single course */

function setMore(open) {
  $("#newMoreToggle").setAttribute("aria-expanded", String(open));
  $("#newMore").hidden = !open;
}

function syncExamMode() {
  const inClass = $('input[name="newExamMode"]:checked').value === "inclass";
  $("#newRoutineFields").hidden = inClass;
}

function resetSingle() {
  $("#singleForm").reset();
  $("#newPrereqs").disabled = false;
  for (const input of $$("#singleForm .input")) input.removeAttribute("aria-invalid");
  syncExamMode();
  setMore(false);
  message($("#singleMsg"), "", "");
}

function invalid(input, text) {
  input.setAttribute("aria-invalid", "true");
  input.focus();
  message($("#singleMsg"), "error", text);
}

/** A course that is already there is opened, not replaced. Returns false when the code in the form is new. */
function showExisting() {
  const code = courseCode($("#newCode").value);
  const trashed = state.layers.trash.includes(code);
  if (!trashed && !Object.hasOwn(state.catalog, code)) return false;
  message($("#singleMsg"), "", trashed ? code + " is in Trash. " : code + " is already in your catalog. ");
  $("#singleMsg").append(h("button", { type: "button", class: "link-btn", text: trashed ? "Open Trash" : "Open it to edit",
    onclick: () => trashed ? go("catalog", { trash: true, query: code }) : go("details", { code }) }));
  return true;
}

async function addSingle(event) {
  event.preventDefault();
  for (const input of $$("#singleForm .input")) input.removeAttribute("aria-invalid");
  if (showExisting()) return $("#newCode").focus();
  const rawCode = $("#newCode").value.trim();
  const name = $("#newName").value.trim();
  const rawCredits = $("#newCredits").value.trim();
  const credits = rawCredits ? Number(rawCredits) : null;
  if (!$("#newCredits").checkValidity() || credits === 0) return invalid($("#newCredits"), "Credits must be between 0.5 and 15, in steps of 0.5.");
  if (!rawCode && !name) return invalid($("#newCode"), "Course code and course title are required.");
  if (!rawCode || !isCourseCode(rawCode)) return invalid($("#newCode"), "Enter the course code, for example CSE 1111.");
  if (!name) return invalid($("#newName"), "Enter the full course name, for example Structured Programming Language.");

  const code = courseCode(rawCode);
  const inClass = $('input[name="newExamMode"]:checked').value === "inclass";
  const none = $("#newNoPrereqs").checked;
  const prerequisites = none ? ["None"]
    : $("#newPrereqs").value.split(",").map(item => item.trim()).filter(Boolean).map(courseCode);
  const incoming = {
    name,
    examDay: inClass ? "In-Class" : $("#newDay").value.trim(),
    examSlot: inClass ? "" : $("#newSlot").value,
    prerequisites,
    prerequisiteNote: $("#newNote").value.trim(),
    ...(credits ? { credits } : {})
  };
  try {
    await send({ type: MESSAGES.addCourses, entries: [{ code, incoming }] });
  } catch (error) {
    return message($("#singleMsg"), "error", error.message);
  }
  showToast(`${code} added to your catalog`, "success");
  lastAdded = code;
  showSuccess(code, incoming, { inClass, none });
}

function showSuccess(code, course, { inClass, none }) {
  const data = normalizeCourse(course);
  $("#addedCode").textContent = code;
  $("#addedCredits").textContent = creditText(data.credits, "Credits not listed");
  $("#addedName").textContent = data.name;
  $("#addedExam").textContent = inClass ? "In-Class Assessment / Lab Viva"
    : [data.examDay, data.examSlot].filter(Boolean).join(" · ") || "Routine Pending / TBA";
  $("#addedPrereqs").textContent = "Prerequisites: " + (none ? "No prerequisites" : data.prerequisites.join(", ") || "Prerequisites not listed");
  const addition = origin(code) === "custom";
  const prompt = $("#addedContribute");
  prompt.hidden = false;
  $("strong", prompt).textContent = addition ? "Suggest this course for everyone" : "Suggest this update for everyone";
  $(".contribute-head > div > span", prompt).textContent = addition
    ? "Saved on this device. You can also suggest it for the shared catalog."
    : "Review your saved changes against the shared catalog in a GitHub draft.";
  $("#addedContributeBtn").lastChild.textContent = addition ? "Open GitHub draft ↗" : "Suggest this update ↗";
  $("#singleForm").hidden = true;
  $("#singleSuccess").hidden = false;
  $("#addAnotherBtn").focus();
}

/* JSON import */

function source() {
  return $('input[name="importSource"]:checked').value;
}

function setSource(value) {
  $(`input[name="importSource"][value="${value}"]`).checked = true;
  $("#uploadSource").hidden = value !== "file";
  $("#pasteSource").hidden = value !== "paste";
  $("#editorWrap").hidden = value === "file" && !uploaded.text;
  $("#jsonInput").value = value === "file" ? uploaded.text : $("#jsonInput").dataset.pasted || "";
  $("#jsonInput").setAttribute("aria-label", value === "file" ? "Uploaded course JSON" : "Course JSON");
  updateBadge();
  message($("#importMsg"), "", "");
}

function updateBadge() {
  const badge = $("#jsonBadge");
  const text = $("#jsonInput").value.trim();
  if (!text) { badge.textContent = "Ready"; badge.className = "editor-badge"; return; }
  try {
    const parsed = parseJson(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      badge.textContent = plural(Object.keys(parsed).length, "course") + " detected";
      badge.className = "editor-badge is-ok";
    } else {
      badge.textContent = "Expected { ... }";
      badge.className = "editor-badge is-error";
    }
  } catch {
    badge.textContent = "Invalid JSON";
    badge.className = "editor-badge is-error";
  }
}

function renderFileCard(status) {
  const card = $("#fileCard");
  if (!uploaded.name) {
    card.hidden = true;
    $("#dropIdle").hidden = false;
    return;
  }
  const kb = (uploaded.size / 1024).toFixed(1);
  card.replaceChildren(
    h("span", { class: "tile-icon" }, icon("file")),
    h("span", { class: "file-card-copy" },
      h("strong", { text: uploaded.name, title: uploaded.name }),
      h("span", { class: "file-card-meta" }, kb + " KB", "•", h("span", { class: "status-pill " + (status.tone || ""), text: status.text }))),
    h("button", { type: "button", class: "icon-btn small", title: "Remove loaded file", "aria-label": "Remove loaded file", onclick: removeFile }, icon("x")));
  card.hidden = false;
  $("#dropIdle").hidden = true;
}

function removeFile() {
  uploaded = { name: "", size: 0, text: "" };
  $("#fileInput").value = "";
  renderFileCard();
  setSource("file");
  $("#chooseFileBtn").focus();
  message($("#importMsg"), "", "File removed.");
}

async function loadFile(file) {
  if (!file) return;
  if (!/\.json$/i.test(file.name) && file.type !== "application/json") {
    return message($("#importMsg"), "error", `Invalid file "${file.name}". Only .json files are supported.`);
  }
  if (file.size > MAX_IMPORT_BYTES) return message($("#importMsg"), "error", "File exceeds 2 MB limit. Please select a smaller file.");
  let text;
  try { text = await file.text(); } catch { return message($("#importMsg"), "error", `Could not read "${file.name}".`); }
  uploaded = { name: file.name, size: file.size, text };
  let status;
  try {
    const parsed = parseJson(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    const diff = importDiff(parsed, state.catalog);
    const changes = diff.toAdd.length + diff.toUpdate.length;
    const count = Object.keys(parsed).length;
    status = changes ? { tone: "is-ok", text: changes + " to review" }
      : { text: count ? plural(count, "entry", "entries") + " loaded" : "Empty file" };
    message($("#importMsg"), "", "");
  } catch {
    status = { tone: "is-error", text: "Invalid JSON" };
    message($("#importMsg"), "error", "Check the file’s JSON format and try again.");
  }
  renderFileCard(status);
  setSource("file");
}

async function reviewImport() {
  const raw = $("#jsonInput").value.trim();
  const msg = $("#importMsg");
  if (!raw) {
    message(msg, "error", source() === "file" ? "Choose a JSON file to import." : "Please paste or enter JSON course data before importing.");
    if (source() === "paste") $("#jsonInput").focus();
    return;
  }
  if (new Blob([raw]).size > MAX_IMPORT_BYTES) {
    return message(msg, "error", "This import is larger than 2 MB. Choose a smaller file or split it into smaller imports.");
  }
  let parsed;
  try { parsed = parseJson(raw); } catch {
    return message(msg, "error", "Could not read this JSON. Check commas, quotation marks, and brackets against the sample.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return message(msg, "error", "List course codes with their details inside { }. Use the sample to check the format.");
  }
  message(msg, "", "");
  const diff = importDiff(parsed, state.catalog);
  let result;
  const applied = await review(diff, "import", async () => {
    const entries = [...diff.toAdd, ...diff.toUpdate].map(({ code, incoming, isNameOnly }) => ({ code, incoming, isNameOnly }));
    result = await send({ type: MESSAGES.addCourses, entries, importBatch: true });
  });
  if (!applied) return;
  if (source() === "file") { uploaded = { name: "", size: 0, text: "" }; renderFileCard(); setSource("file"); }
  else { $("#jsonInput").value = ""; $("#jsonInput").dataset.pasted = ""; updateBadge(); }
  const counts = [result.addedCount && result.addedCount + " added", result.updatedCount && result.updatedCount + " updated",
    diff.errors.length && diff.errors.length + " skipped"].filter(Boolean);
  showToast("Import complete. " + counts.join(" · "), "success");
}

export const add = {
  enter(params, restored) {
    if (restored) return;
    resetSingle();
    $("#singleForm").hidden = false;
    $("#singleSuccess").hidden = true;
    selectTab($(params.tab === "import" ? "#tabImport" : "#tabSingle"));
    setSource(params.tab === "import" ? "file" : source());
  },
  save: () => ({ kept: true })
};

export function setupAdd() {
  const tabs = $('[data-view="add"] .tabs');
  tabs.addEventListener("click", event => { const tab = event.target.closest('[role="tab"]'); if (tab) selectTab(tab); });
  arrowKeys(tabs, '[role="tab"]', tab => selectTab(tab));

  $("#singleForm").addEventListener("submit", addSingle);
  $("#newCode").addEventListener("input", event => {
    const input = event.target;
    const at = input.selectionStart;
    input.value = input.value.toUpperCase();
    input.setSelectionRange(at, at);
    message($("#singleMsg"), "", "");
  });
  $("#newCode").addEventListener("change", showExisting);
  $("#singleClearBtn").addEventListener("click", () => { resetSingle(); $("#newCode").focus(); });
  $("#newMoreToggle").addEventListener("click", () => setMore($("#newMore").hidden));
  for (const radio of $$('input[name="newExamMode"]')) radio.addEventListener("change", syncExamMode);
  $("#newNoPrereqs").addEventListener("change", event => { $("#newPrereqs").disabled = event.target.checked; });

  $("#addAnotherBtn").addEventListener("click", () => {
    resetSingle();
    $("#singleSuccess").hidden = true;
    $("#singleForm").hidden = false;
    $("#newCode").focus();
  });
  $("#viewAddedBtn").addEventListener("click", () => {
    const params = { filter: origin(lastAdded) === "custom" ? "custom" : "all", query: lastAdded };
    return entries().at(-2)?.name === "catalog" ? back(params) : go("catalog", params, { replace: true });
  });
  $("#addedContributeDismiss").addEventListener("click", () => { $("#addedContribute").hidden = true; });
  $("#addedContributeBtn").addEventListener("click", () => {
    const kind = origin(lastAdded) === "custom" ? "addition" : "update";
    const baseline = kind === "update" ? state.layers.shared[lastAdded] : null;
    chrome.tabs.create({ url: reportUrl(buildCourseReport(kind, lastAdded, state.catalog[lastAdded], baseline)) });
  });

  for (const radio of $$('input[name="importSource"]')) radio.addEventListener("change", () => setSource(radio.value));
  $("#jsonInput").addEventListener("input", event => {
    if (source() === "paste") event.target.dataset.pasted = event.target.value;
    else uploaded.text = event.target.value;
    updateBadge();
  });
  $("#copyExampleBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#jsonExample").textContent);
      showToast("Example copied", "success");
    } catch { showToast("Could not copy. Select the example and copy it instead.", "error"); }
  });
  $("#reviewImportBtn").addEventListener("click", reviewImport);
  $("#clearImportBtn").addEventListener("click", () => {
    if (source() === "file") return removeFile();
    $("#jsonInput").value = "";
    $("#jsonInput").dataset.pasted = "";
    updateBadge();
    message($("#importMsg"), "", "");
    $("#jsonInput").focus();
  });

  const zone = $("#dropZone");
  $("#chooseFileBtn").addEventListener("click", () => pickFile($("#fileInput"), "add/import"));
  $("#fileInput").addEventListener("change", event => loadFile(event.target.files[0]));
  zone.addEventListener("dragover", event => { event.preventDefault(); zone.classList.add("is-over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("is-over"));
  zone.addEventListener("drop", event => {
    event.preventDefault();
    zone.classList.remove("is-over");
    loadFile(event.dataTransfer.files[0]);
  });
}
