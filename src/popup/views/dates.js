// All academic dates: what is still ahead in UIU's calendar of the current trimester, or of another one that is here, and which version it is.
import { calendarChoices, calendarVersion, listedDates } from "../../shared/academic-calendar.js";
import { calendarPage } from "../../shared/print-pages.js";
import { termName } from "../../shared/term.js";
import { $, h } from "../dom.js";
import { setParams } from "../router.js";
import { state } from "../store.js";
import { dateRow } from "../ui/class-rows.js";
import { exportButton } from "../ui/paper.js";
import { renderChecks } from "../ui/update.js";

let term = ""; // the chosen trimester, or "" for the current one

const calendar = () => state.calendars[term] ?? state.calendar;

function filterDates() {
  const month = $("#datesMonth").value;
  for (const row of $("#datesList").children) row.hidden = !!month && (row.dataset.from > month || row.dataset.to < month);
}

function render() {
  const shown = calendar();
  const { title, events } = listedDates(shown);
  const choices = calendarChoices(state.calendars, state.calendar);
  $("#datesSubtitle").textContent = termName(shown?.term);
  $("#datesVersion").textContent = calendarVersion(shown, state.profile.program);
  // With a single calendar there is nothing to choose.
  $("#datesTerm").hidden = choices.length < 2;
  $("#datesTerm").replaceChildren(...choices.map(({ term: value, text }) => h("option", { value, text })));
  $("#datesTerm").value = shown?.term ?? "";
  $("#datesOnly").hidden = choices.length !== 1;
  $("#datesTitle").textContent = title;
  $("#datesEmpty").hidden = events.length > 0;
  $("#datesHint").hidden = !events.length;
  $("#datesPaper").hidden = $("#datesActions").hidden = !calendarPage(shown).length;
  const select = $("#datesMonth");
  const months = [...new Set(events.flatMap(({ from, to = from }) => [from.slice(0, 7), to.slice(0, 7)]))].sort();
  const selected = select.value;
  $("#datesToolbar").hidden = !events.length && choices.length < 2;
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

export const dates = {
  enter(params) {
    term = params?.code ?? "";
    render();
  },
  refresh: render
};

export function setupDates() {
  exportButton("#datesPaper", "the academic calendar", "print-calendar", { code: () => calendar()?.term ?? "", compact: "#datesExportCompact" });
  $("#datesMonth").addEventListener("change", filterDates);
  $("#datesTerm").addEventListener("change", ({ target }) => {
    term = target.value === state.calendar?.term ? "" : target.value;
    setParams("dates", { code: term });
    $("#datesMonth").value = "";
    render();
  });
}
