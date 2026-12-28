// Makes a calendar file with the student's classes, saved exams and academic dates.
import { calendarFileName, calendarParts } from "../../shared/calendar-events.js";
import { downloadFile } from "../../shared/download.js";
import { buildIcs } from "../../shared/ics.js";
import { termName } from "../../shared/term.js";
import { $, h } from "../dom.js";
import { go } from "../router.js";
import { courseName, dayData, state } from "../store.js";
import { renderChecks } from "../ui/update.js";

const skipped = new Set(); // parts the student switched off

const term = () => state.records.term || state.calendar?.term || state.exams.term;
const parts = () => calendarParts(dayData(), state.profile.program, courseName);
const chosen = () => parts().filter(({ name, events }) => events.length && !skipped.has(name));

/** Turns the download on or off, and says why when it is off. */
function renderButton() {
  $("#exportBtn").disabled = !chosen().length;
  $("#exportReason").hidden = chosen().length > 0;
  $("#exportReason").textContent = parts().some(({ events }) => events.length) ? "Choose at least one part."
    : "There is nothing to add right now. Each part says what it needs.";
}

function render() {
  $("#exportTerm").textContent = [termName(term()), "a file for your calendar app"].filter(Boolean).join(", ");
  $("#exportParts").replaceChildren(...parts().map(({ name, title, about, events }) =>
    h("label", { class: "row" },
      h("input", { type: "checkbox", value: name, checked: events.length > 0 && !skipped.has(name), disabled: !events.length }),
      h("span", { class: "row-copy" }, h("strong", { text: title }), h("span", { text: about })))));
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
