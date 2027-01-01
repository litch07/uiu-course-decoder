// Edit a class: section, faculty, class times, rooms and a note for one course in My courses.
import { MAX_TEXT, normalizeSection } from "../../shared/course-records.js";
import { MESSAGES } from "../../shared/storage.js";
import { WEEKDAYS } from "../../shared/time.js";
import { $, $$, h } from "../dom.js";
import { back } from "../router.js";
import { courseName, send, state } from "../store.js";
import { confirmLeave } from "../ui/dialogs.js";
import { clearErrors, fieldError } from "../ui/field-error.js";
import { requestRemove } from "../ui/my-courses.js";
import { showToast } from "../ui/toast.js";

/** Most courses meet on one of two fixed pairs of days, so a second class starts with the other day filled in. */
const PARTNER = { Sat: "Tue", Tue: "Sat", Sun: "Wed", Wed: "Sun" };

let code = "";
let snapshot = "";
let shown = ""; // the class the form was filled from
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
    return h("label", { class: "field" }, h("span", { class: "label", text: label }), control);
  };
  const row = h("div", { class: "card meeting-row", "data-error-place": true, role: "group", "aria-label": "Class time" },
    labelled("Day", h("select", { class: "input", "data-field": "day" }, h("option", { value: "", text: "Not set" }),
      WEEKDAYS.map(name => h("option", { value: name, text: name }))), day),
    labelled("Starts", h("input", { class: "input", type: "time", "data-field": "start" }), toInput(start)),
    labelled("Ends", h("input", { class: "input", type: "time", "data-field": "end" }), toInput(end)),
    labelled("Room", h("input", { class: "input", "data-field": "room", maxlength: MAX_TEXT, placeholder: "For example 328", autocomplete: "off" }), room),
    h("button", { type: "button", class: "btn btn-secondary btn-small is-danger", "aria-label": "Remove this class time", text: "Remove",
      onclick: () => { row.remove(); $("#addMeetingBtn").focus(); } }));
  return row;
}

function addMeeting() {
  const last = rows().at(-1);
  const copy = last ? readRow(last) : {};
  const row = meetingRow({ ...copy, day: PARTNER[copy.day] ?? "" });
  $("#meetingRows").append(row);
  field(row, "day").focus();
}

const readForm = () => ({
  section: $("#classSection").value.trim(),
  faculty: $("#classFaculty").value.trim(),
  note: $("#classNote").value.trim(),
  meetings: rows().map(readRow)
});
const hasChanges = () => JSON.stringify(readForm()) !== snapshot;

/** Shows what could not be saved, under its field when it belongs to one. */
function fail(text, element) {
  clearErrors($("#classForm"));
  $("#classMsg").textContent = text;
  $("#classMsg").hidden = !text || !!element;
  if (element) fieldError(element, text);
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
    showToast(`Saved ${code}.`, "success");
  } catch (error) {
    fail(error.message);
  } finally { busy = false; }
}

function fillForm(record) {
  shown = JSON.stringify(record);
  $("#classTitle").textContent = courseName(code) || "Not in the course catalog";
  $("#classLine").textContent = code + " · Edit class";
  $("#classSection").value = record.section;
  $("#classFaculty").value = record.faculty;
  $("#classNote").value = record.note;
  $("#classGroup").hidden = !record.group;
  $("#classGroup").textContent = "Project group " + record.group;
  $("#meetingRows").replaceChildren(...record.meetings.map(meetingRow));
  fail("");
  snapshot = JSON.stringify(readForm());
}

/** params: { code, room?, time? }  room: which class time to fill in the room of; time: start with a new class time */
export const classEdit = {
  enter(params) {
    code = params.code;
    const record = state.records.courses[code];
    if (!record) { back(); return; }
    fillForm(record);
    if (params.time) addMeeting();
    snapshot = JSON.stringify(readForm());
  },
  /** The field the student came for. */
  focus: ({ room, time }) => time ? field(rows().at(-1), "day") : room >= 0 ? field(rows()[room], "room") : null,
  canLeave: () => !state.records.courses[code] || !hasChanges() || confirmLeave(),
  refresh() {
    const record = state.records.courses[code];
    if (!record) return back();
    // Changed in another tab. What the student typed here stays.
    if (!busy && !hasChanges() && JSON.stringify(record) !== shown) fillForm(record);
  }
};

export function setupClassEdit() {
  $("#classForm").addEventListener("submit", saveForm);
  $("#addMeetingBtn").addEventListener("click", addMeeting);
  $("#classRemoveBtn").addEventListener("click", () => requestRemove(code));
}
