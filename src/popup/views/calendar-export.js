// Makes a calendar file with the student's classes, saved exams and academic dates.
import { calendarFileName, calendarParts } from "../../shared/calendar-events.js";
import { downloadFile } from "../../shared/download.js";
import { buildIcs } from "../../shared/ics.js";
import { termName } from "../../shared/term.js";
import { $, h, icon, plural } from "../dom.js";
import { go } from "../router.js";
import { courseName, dayData, state } from "../store.js";
import { renderChecks } from "../ui/update.js";

const ICONS = { classes: "clock", exams: "exams", dates: "calendar" };
const skipped = new Set(); // parts the student switched off

const term = () => state.records.term || state.calendar?.term || state.exams.term;
const parts = () => calendarParts(dayData(), state.profile.program, courseName);
const chosen = () => parts().filter(({ name, events }) => events.length && !skipped.has(name));

/** How much goes into the file, or why there is nothing to download. */
function renderButton() {
  const count = chosen().flatMap(({ events }) => events).length;
  $("#exportBtn").disabled = !count;
  $("#exportEvents").textContent = count ? plural(count, "event") : "Nothing to download";
  $("#exportReason").textContent = count ? "in this file" : parts().some(({ events }) => events.length) ? "Choose at least one part." : "Each part says what it needs.";
}

function render() {
  $("#exportTerm").textContent = [termName(term()), "a file for your calendar app"].filter(Boolean).join(", ");
  $("#exportParts").replaceChildren(...parts().map(({ name, title, about, events }) =>
    h("label", { class: "row" },
      h("input", { type: "checkbox", value: name, checked: events.length > 0 && !skipped.has(name), disabled: !events.length }), icon(ICONS[name], "lead"),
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
