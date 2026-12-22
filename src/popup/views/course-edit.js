// Section, class times, rooms, faculty and a note for one course in My courses.
import { MAX_TEXT, normalizeSection } from "../../shared/course-records.js";
import { MESSAGES } from "../../shared/storage.js";
import { WEEKDAYS } from "../../shared/time.js";
import { $, $$, h, icon } from "../dom.js";
import { back } from "../router.js";
import { courseName, send, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { requestRemove } from "../ui/my-courses.js";
import { showToast } from "../ui/toast.js";

/** Most courses meet on one of two fixed pairs of days, so a second class starts with the other day filled in. */
const PARTNER = { Sat: "Tue", Tue: "Sat", Sun: "Wed", Wed: "Sun" };

let code = "";
let snapshot = "";
let busy = false;

const pad = number => String(number).padStart(2, "0");
const toInput = minutes => minutes === null ? "" : pad(Math.floor(minutes / 60)) + ":" + pad(minutes % 60);
const fromInput = value => value ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5)) : null;

const rows = () => $$("#meetingRows .meeting-row");
const field = (row, name) => $(`[data-field="${name}"]`, row);
const readRow = row => ({
  day: field(row, "day").value,
  start: fromInput(field(row, "start").value),
  end: fromInput(field(row, "end").value),
  room: field(row, "room").value.trim()
});

function meetingRow({ day = "", start = null, end = null, room = "" } = {}) {
  const labelled = (label, control, value) => {
    control.value = value;
    return h("label", { class: "field" }, h("span", { class: "field-label", text: label }), control);
  };
  const row = h("div", { class: "meeting-row", role: "group", "aria-label": "Class time" },
    labelled("Day", h("select", { class: "input", "data-field": "day" }, h("option", { value: "", text: "Not set" }),
      WEEKDAYS.map(name => h("option", { value: name, text: name }))), day),
    labelled("Starts", h("input", { class: "input", type: "time", "data-field": "start" }), toInput(start)),
    labelled("Ends", h("input", { class: "input", type: "time", "data-field": "end" }), toInput(end)),
    labelled("Room", h("input", { class: "input", "data-field": "room", maxlength: MAX_TEXT, placeholder: "e.g. 328", autocomplete: "off" }), room),
    h("button", { type: "button", class: "icon-btn small", title: "Remove this class", "aria-label": "Remove this class",
      onclick: () => { row.remove(); renderRows(); $("#addMeetingBtn").focus(); } }, icon("x")));
  return row;
}

function renderRows() {
  $("#meetingEmpty").hidden = rows().length > 0;
}

function addMeeting() {
  const last = rows().at(-1);
  const copy = last ? readRow(last) : {};
  const row = meetingRow({ ...copy, day: PARTNER[copy.day] ?? "" });
  $("#meetingRows").append(row);
  renderRows();
  field(row, "day").focus();
}

const readForm = () => ({
  section: $("#classSection").value.trim(),
  faculty: $("#classFaculty").value.trim(),
  note: $("#classNote").value.trim(),
  meetings: rows().map(readRow)
});
const hasChanges = () => JSON.stringify(readForm()) !== snapshot;

function fail(text, element) {
  $("#classMsg").textContent = text;
  $("#classMsg").hidden = !text;
  for (const input of $$("#classForm [aria-invalid]")) input.removeAttribute("aria-invalid");
  element?.setAttribute("aria-invalid", "true");
  element?.focus();
}

/** The first problem in the form as [message, field], or null. */
function problem() {
  if (normalizeSection($("#classSection").value) === null) return ["Use a section like A, B2 or 12345.", $("#classSection")];
  for (const row of rows()) {
    const { day, start, end } = readRow(row);
    if (start === null && end === null) continue;
    if (!day) return ["Choose the day of this class.", field(row, "day")];
    if (start === null) return ["Enter when this class starts.", field(row, "start")];
    if (end === null || end <= start) return ["Enter an end time after the start.", field(row, "end")];
  }
  return null;
}

async function saveForm(event) {
  event.preventDefault();
  if (busy) return;
  const found = problem();
  if (found) return fail(...found);
  fail("");
  busy = true;
  try {
    // Empty classes are dropped when the record is cleaned. The rest of the record stays as it was.
    await send({ type: MESSAGES.saveRecord, code, record: { ...state.records.courses[code], ...readForm() } });
    snapshot = JSON.stringify(readForm());
    await back();
    showToast(`Saved ${code}`, "success");
  } catch (error) {
    fail(error.message);
  } finally { busy = false; }
}

export const courseEdit = {
  enter(params) {
    code = params.code;
    const record = state.records.courses[code];
    if (!record) { back(); return; }
    $("#classCode").textContent = code;
    $("#className").textContent = courseName(code) || "Not in the course catalog";
    $("#classSection").value = record.section;
    $("#classFaculty").value = record.faculty;
    $("#classNote").value = record.note;
    $("#classGroup").hidden = !record.group;
    $("#classGroup").textContent = "Project group " + record.group;
    $("#meetingRows").replaceChildren(...record.meetings.map(meetingRow));
    renderRows();
    fail("");
    snapshot = JSON.stringify(readForm());
  },
  async canLeave() {
    if (!state.records.courses[code] || !hasChanges()) return true;
    return confirm({ title: "Discard unsaved changes?", desc: "Your changes to this course are not saved yet.",
      confirmLabel: "Discard changes", cancelLabel: "Keep editing", tone: "danger" });
  },
  refresh() { if (!state.records.courses[code]) back(); }
};

export function setupCourseEdit() {
  $("#classForm").addEventListener("submit", saveForm);
  $("#addMeetingBtn").addEventListener("click", addMeeting);
  $("#classRemoveBtn").addEventListener("click", () => requestRemove(code));
}
