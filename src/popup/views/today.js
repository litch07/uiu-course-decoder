// Today, in the popup and on a phone: at most one line about something else, the classes of the day and the next exam. A wide tab has all of it on Home.
import { DAY_NAMES } from "../../shared/academic-calendar.js";
import { KEYS } from "../../shared/storage.js";
import { dateStamp, shortDate, weekdayOf } from "../../shared/time.js";
import { todayLine } from "../../shared/today.js";
import { calendarFigures, todayFigures } from "../../shared/trimester-figures.js";
import { $ } from "../dom.js";
import { go, isPhone } from "../router.js";
import { dayData, save, state } from "../store.js";
import { showLine } from "../ui/line.js";
import { hasDay, todayParts } from "../ui/today-parts.js";
import { startSaving } from "./from-ucam.js";
import { datesCard, showFigures } from "./wide-cards.js";

/** Enough to know what was closed this trimester. */
const CLOSED_KEPT = 20;

/** The one line about the student's days, or null. Home shows it too outside the popup. */
export const dayLine = () => todayLine({ data: dayData(), term: state.records.term, offered: state.offerings[state.profile.program]?.term,
  planned: state.draft.length > 0, closed: state.closedLines });
export const closeDayLine = ({ id }) => save({ [KEYS.closedLines]: [...state.closedLines, id].slice(-CLOSED_KEPT) });

function render() {
  const data = dayData();
  const today = dateStamp();
  const empty = !hasDay(data, state.mine);
  $("#todayDate").textContent = `${DAY_NAMES[weekdayOf(today)]}, ${shortDate(today)}`;
  const line = dayLine();
  showLine("today", line, () => go(line.view), () => closeDayLine(line));
  $("#todayEmpty").hidden = !empty;
  const phone = isPhone();
  // On a phone, the next class is enough: the rest stands right below it.
  showFigures($("#todayFigures"), !phone ? [] : empty ? calendarFigures(data) : todayFigures(data).slice(0, 1));
  $("#todayDates").replaceChildren(...(phone && empty ? [datesCard(data.calendar)] : []));
  $("#todayParts").replaceChildren(...(empty ? [] : todayParts(data, phone)));
}

export const today = { enter: render, refresh: render };

export function setupToday() {
  $("#todayUcamBtn").addEventListener("click", () => startSaving("classes"));
}
