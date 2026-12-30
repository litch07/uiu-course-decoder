// All academic dates: what is still ahead in UIU's calendar, and which calendar is in use.
import { datesAhead } from "../../shared/academic-calendar.js";
import { calendarPage } from "../../shared/print-pages.js";
import { termName } from "../../shared/term.js";
import { $, h } from "../dom.js";
import { state } from "../store.js";
import { dateRow } from "../ui/class-rows.js";
import { exportButton } from "../ui/paper.js";
import { renderChecks } from "../ui/update.js";

function filterDates() {
  const month = $("#datesMonth").value;
  for (const row of $("#datesList").children) row.hidden = !!month && (row.dataset.from > month || row.dataset.to < month);
}

function render() {
  const events = datesAhead(state.calendar);
  $("#datesSubtitle").textContent = termName(state.calendar?.term);
  $("#datesEmpty").hidden = $("#datesHint").hidden = false;
  $("#datesEmpty").hidden = events.length > 0;
  $("#datesHint").hidden = !events.length;
  $("#datesPaper").hidden = $("#datesExportCompact").hidden = !calendarPage(state.calendar).length;
  const select = $("#datesMonth");
  const months = [...new Set(events.flatMap(({ from, to = from }) => [from.slice(0, 7), to.slice(0, 7)]))].sort();
  const selected = select.value;
  $("#datesToolbar").hidden = !events.length;
  select.hidden = months.length < 2;
  select.replaceChildren(h("option", { value: "", text: "All months" }), ...months.map(month =>
    h("option", { value: month, text: new Date(month + "-01T12:00").toLocaleDateString("en", { month: "long", year: "numeric" }) })));
  if (months.length > 1 && months.includes(selected)) select.value = selected;
  $("#datesList").replaceChildren(...events.map(event => {
    const row = dateRow(event);
    row.dataset.from = event.from.slice(0, 7);
    row.dataset.to = (event.to || event.from).slice(0, 7);
    return row;
  }));
  filterDates();
  renderChecks();
}

export const dates = { enter: render, refresh: render };

export function setupDates() {
  exportButton("#datesPaper", "the academic calendar", "print-calendar", { compact: "#datesExportCompact" });
  $("#datesMonth").addEventListener("change", filterDates);
}
