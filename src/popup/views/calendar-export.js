// Makes a calendar file with the student's classes, saved exams and academic dates.
import { calendarMissing, isFullCalendar } from "../../shared/academic-calendar.js";
import { calendarFileName, classEvents, dateEvents, examEvents } from "../../shared/calendar-events.js";
import { downloadFile } from "../../shared/download.js";
import { examProgress, examsTitle } from "../../shared/exam-records.js";
import { buildIcs } from "../../shared/ics.js";
import { termName } from "../../shared/term.js";
import { dateStamp } from "../../shared/time.js";
import { hasClassTimes } from "../../shared/timetable.js";
import { $, h, plural } from "../dom.js";
import { go } from "../router.js";
import { courseName, state } from "../store.js";
import { renderChecks } from "../ui/update.js";

const skipped = new Set(); // parts the student switched off

/** Only UIU's calendar itself: without holidays and exam weeks the file would hold classes that do not take place. */
const calendar = () => isFullCalendar(state.calendar) ? state.calendar : null;
const missing = () => calendarMissing(state.calendar, state.profile.program);
const term = () => state.records.term || state.calendar?.term || state.exams.term;

function classesPart() {
  const known = hasClassTimes(state.records.courses);
  const events = classEvents(state.records.courses, calendar(), courseName);
  const about = !known ? "Import your classes first."
    : !calendar() ? missing()
    : events.length ? `${plural(events.length, "class", "classes")} from today until the final exams, with holidays left out and make-up days added.`
    : "No classes are left this trimester.";
  return { name: "classes", title: "Classes", about, events };
}

function examsPart() {
  const events = examEvents(state.exams, courseName, dateStamp());
  const title = examsTitle(state.exams);
  return { name: "exams", title, events, about: events.length
    ? `${plural(events.length, "exam")} with your room. Reminders 1 day and 2 hours before.`
    : state.exams.exams.length ? examProgress(state.exams).text + "." : "Save your exams from UIU's exam site first." };
}

function datesPart() {
  const events = dateEvents(calendar());
  return { name: "dates", title: "Academic dates", events, about: events.length
    ? "Installments, drop and withdrawal deadlines, holidays and exam weeks. Reminders the day before a deadline, and 15 and 7 days before exams start."
    : missing() || "No dates are left this trimester." };
}

const parts = () => [classesPart(), examsPart(), datesPart()];
/** Turns the download on or off, and says why when it is off. */
function renderButton() {
  $("#exportBtn").disabled = !chosen().length;
  $("#exportReason").hidden = chosen().length > 0;
  $("#exportReason").textContent = parts().some(({ events }) => events.length) ? "Choose at least one part."
    : "There is nothing to add right now. Each part above says what it needs.";
}

const chosen = () => parts().filter(({ name, events }) => events.length && !skipped.has(name));

function render() {
  $("#exportTerm").textContent = termName(term()) || "Google, Apple, Outlook or Samsung Calendar";
  $("#exportParts").replaceChildren(...parts().map(({ name, title, about, events }) =>
    h("label", { class: "card export-part" },
      h("input", { type: "checkbox", value: name, checked: events.length > 0 && !skipped.has(name), disabled: !events.length }),
      h("span", { class: "action-copy" }, h("strong", { text: title }), h("span", { text: about })))));
  renderButton();
  renderChecks();
}

async function download() {
  const events = chosen().flatMap(part => part.events);
  if (!events.length) return;
  const name = ["UIU", termName(term())].filter(Boolean).join(" ");
  downloadFile(calendarFileName(term()), buildIcs(name, events), "text/calendar;charset=utf-8");
  await go("calendar-guide", { downloaded: true });
}

export const calendarExport = {
  enter() { render(); },
  refresh() { render(); }
};

export function setupCalendarExport() {
  $("#exportParts").addEventListener("change", ({ target }) => {
    if (target.checked) skipped.delete(target.value);
    else skipped.add(target.value);
    renderButton();
  });
  $("#exportBtn").addEventListener("click", download);
}
