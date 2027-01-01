// My week: seven days to choose from, beginning today, then the chosen day and the days after it. A wide browser tab shows all seven side by side.
import { calendarMissing, isFullCalendar } from "../../shared/academic-calendar.js";
import { dayMark, dayText, itemsOn, noTime, weekDays } from "../../shared/day.js";
import { guessTerm, termName } from "../../shared/term.js";
import { addDays, dateStamp, formatDate, shortDate, weekdayOf } from "../../shared/time.js";
import { hasClassTimes, sevenDays } from "../../shared/timetable.js";
import { weeksAhead } from "../../shared/trimester-figures.js";
import { $, $$, h, plural } from "../dom.js";
import { go, hasTop, isWide } from "../router.js";
import { dayData, state } from "../store.js";
import { codeOf, daySection, nameOf, openItem } from "../ui/class-rows.js";
import { exportButton } from "../ui/paper.js";
import { startSaving } from "./from-ucam.js";
import { renderGrid } from "./week-grid.js";
import { card, datesCard } from "./wide-cards.js";

let day = "";
let from = ""; // the first of the seven days
let shownOn = ""; // the date the page was drawn for: a tab can stay open past midnight

/** The seven buttons stay the same ones, so the focus stays on the day that was chosen. */
function renderStrip(data, dates) {
  const today = dateStamp();
  const strip = $("#weekStrip");
  if (!strip.children.length) {
    strip.append(...dates.map(() => h("button", { type: "button", class: "week-day", onclick: event => showDay(event.currentTarget.dataset.date) },
      h("span"), h("strong"), h("i", { "aria-hidden": "true" }))));
  }
  dates.forEach((date, index) => {
    const button = strip.children[index];
    const items = itemsOn(data, date);
    const mark = dayMark(data, date);
    button.dataset.date = date;
    button.dataset.mark = mark;
    button.classList.toggle("is-today", date === today);
    button.setAttribute("aria-pressed", String(date === day));
    button.setAttribute("aria-label", [formatDate(date).replace(",", ""), date === today && "today",
      items.length && (mark === "exam" ? plural(items.length, "exam") : plural(items.length, "class", "classes")), dayText(data, date)].filter(Boolean).join(", "));
    button.children[0].textContent = weekdayOf(date);
    button.children[1].textContent = String(Number(date.slice(8)));
  });
}

/** Before any classes are saved, a wide tab shows UIU's next weeks: holidays, make-up days, exams and deadlines. A phone has a list of them. */
function monthCard(calendar) {
  const weeks = weeksAhead(calendar);
  return weeks.length > 0 && card("Academic calendar", "Open calendar", "dates", h("table", { class: "month" },
    h("thead", {}, h("tr", {}, weeks[0].map(({ date }) => h("th", { scope: "col", text: weekdayOf(date) })))),
    h("tbody", {}, weeks.map(days => h("tr", {}, days.map(({ date, text, kind, today, past }) =>
      h("td", { class: [kind && "is-" + kind, today && "is-today", past && "is-past"].filter(Boolean).join(" "), ...(today ? { "aria-current": "date" } : {}) },
        h("strong", { "aria-label": shortDate(date), text: date.endsWith("-01") || date === weeks[0][0].date ? shortDate(date) : String(Number(date.slice(8))) }), text && h("span", { text }))))))));
}

function render() {
  const data = dayData();
  const { records } = state;
  const today = dateStamp();
  // The day that was open at midnight is no longer today, unless the student chose it.
  if (day === shownOn) day = today;
  if (from === shownOn) from = today;
  shownOn = today;
  const hasDays = hasClassTimes(data.courses) || data.exams.exams.length > 0;
  $("#weekSubtitle").textContent = termName(records.term || data.exams.term || guessTerm());
  $("#weekSaved").textContent = records.importedAt ? `Last updated ${shortDate(dateStamp(new Date(records.importedAt)))}` : "";
  $("#weekLinks").classList.toggle("is-export-only", !state.mine.length);
  for (const button of $$("#weekClassesMenu [data-open]:not(.phone-only)")) button.hidden = !state.mine.length;
  $("#weekTabBtn").hidden = $("#weekPaper").hidden = $("#weekExportCompact").hidden = !hasDays;
  $("#weekActions").hidden = !hasDays && !state.mine.length;
  $("#weekSaved").hidden = !records.importedAt;
  const empty = !hasDays && !state.mine.length;
  const top = hasTop();
  $("#weekEmpty").hidden = !empty;
  // The card leads there, or the menu of a wide tab. Without UIU's calendar the row says what is missing.
  $("#weekDatesRow").hidden = (top && empty) || (isWide() && isFullCalendar(state.calendar));
  $("#weekMonth").replaceChildren(...(top && empty ? [(isWide() && monthCard(data.calendar)) || datesCard(data.calendar)] : []));
  $("#week").hidden = !hasDays;
  const missing = noTime(data.courses);
  $("#weekMissing").hidden = !missing;
  if (missing) {
    $("#weekMissingText").textContent = missing.title;
    $("#weekMissingBtn").textContent = missing.button;
    $("#weekMissingBtn").onclick = () => go(missing.view);
  }
  $("#weekCalendar").textContent = isFullCalendar(state.calendar) ? "" : calendarMissing(state.calendar, state.profile.program) + " Holidays and exam weeks are not marked.";
  if (!hasDays) return;
  const dates = sevenDays(from);
  renderStrip(data, dates);
  $("#weekDays").replaceChildren(...weekDays(data, day, new Date(), dates.at(-1)).map(daySection));
  renderGrid(data, dates, { open: openItem, nameOf, codeOf });
  $("#weekTitle").textContent = dates.filter((_, index) => index % 6 === 0).map(date => shortDate(date)).join(" to ");
  for (const button of [$("#dayToday"), $("#weekToday")]) button.hidden = button.id === "dayToday" ? day === today : from === today;
}

function showDay(date) {
  day = date;
  render();
}

function showFrom(date) {
  from = date;
  showDay(date);
}

function backToToday() {
  showFrom(dateStamp());
  ($("#weekStrip").checkVisibility() ? $('#weekStrip [aria-pressed="true"]') : $("#weekNext")).focus();
}

export const week = {
  enter(params, restored) {
    shownOn = dateStamp();
    from = restored?.from ?? shownOn;
    day = restored?.day ?? from;
    render();
  },
  save: () => ({ from: from === shownOn ? undefined : from, day: day === shownOn || day === from ? undefined : day }),
  refresh: render
};

export function setupWeek() {
  // Start with the list on a split screen. A manual choice survives resizing.
  const compact = matchMedia("(width < 920px)");
  const list = $('#weekMode input[value="list"]');
  const grid = $('#weekMode input[value="grid"]');
  const chooseLayout = () => { (compact.matches ? list : grid).checked = true; };
  chooseLayout();
  compact.addEventListener("change", chooseLayout);
  $("#weekMode").addEventListener("change", () => compact.removeEventListener("change", chooseLayout), { once: true });
  $("#weekUcamBtn").addEventListener("click", () => startSaving("classes"));
  $("#weekBack").addEventListener("click", () => showFrom(addDays(from, -7)));
  $("#weekNext").addEventListener("click", () => showFrom(addDays(from, 7)));
  for (const button of [$("#dayToday"), $("#weekToday")]) button.addEventListener("click", backToToday);
  exportButton("#weekPaper", "my week", "print-week", { code: () => from === dateStamp() ? "" : from, compact: "#weekExportCompact" });
  $("#weekTabBtn").addEventListener("click", () => chrome.tabs.create({ url: location.pathname + "#week" }));
}
