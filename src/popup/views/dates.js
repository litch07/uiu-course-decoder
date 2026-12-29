// All academic dates: what is still ahead in UIU's calendar, and which calendar is in use.
import { datesAhead } from "../../shared/academic-calendar.js";
import { calendarPage } from "../../shared/print-pages.js";
import { termName } from "../../shared/term.js";
import { $ } from "../dom.js";
import { state } from "../store.js";
import { dateRow } from "../ui/class-rows.js";
import { previewButtons } from "../ui/paper.js";
import { renderChecks } from "../ui/update.js";

function render() {
  const events = datesAhead(state.calendar);
  $("#datesSubtitle").textContent = termName(state.calendar?.term);
  $("#datesEmpty").hidden = $("#datesHint").hidden = false;
  $("#datesEmpty").hidden = events.length > 0;
  $("#datesHint").hidden = !events.length;
  $("#datesPaper").hidden = !calendarPage(state.calendar).length;
  $("#datesList").replaceChildren(...events.map(dateRow));
  renderChecks();
}

export const dates = { enter: render, refresh: render };

export const setupDates = () => previewButtons("#datesPaper", "the academic calendar", "print-calendar");
