// Timetable: a week of classes with holidays, exam weeks and make-up days, and the dates that are coming up.
// The popup shows one day at a time. In a browser tab the whole week is shown as a grid.
import { calendarVersion, dayInfo, dayNote, eventDates, isFullCalendar, upcomingEvents } from "../../shared/academic-calendar.js";
import { calendarAudience } from "../../shared/programs.js";
import { termName } from "../../shared/term.js";
import { addDays, dateStamp, formatDate, formatTime, formatTimeRange, weekdayOf } from "../../shared/time.js";
import { classClashes, hasClassTimes, placeLabel, weekOf, withLanes } from "../../shared/timetable.js";
import { $, h, icon } from "../dom.js";
import { current, go } from "../router.js";
import { courseName, itemsOn, state } from "../store.js";

const PIXELS_PER_MINUTE = 1.05;
let day = "";

/** "CSE 3711 and MATH 1151 overlap on Sat, Tue." */
export const clashText = ({ codes, days }) => `${codes.join(" and ")} overlap on ${days.join(", ")}.`;

const open = ({ code, exam }) => exam ? go("courses", { tab: "exams" }) : go("course-edit", { code });
/** The course name, or the title UIU's exam site showed for an exam of a course that is not known here. */
const nameOf = ({ code, title }) => courseName(code) || title || "";
const placeOf = item => placeLabel(item) || (item.exam ? "Room by ID" : "Room not set");

function classRow(item) {
  const { code, section, start, end, exam, online } = item;
  return h("button", { type: "button", class: "class-row" + (exam ? " is-exam" : ""), onclick: () => open(item), title: exam ? "Open my exams" : "Open class details" },
    h("span", { class: "class-row-time" }, h("strong", { text: formatTime(start) }), h("span", { text: formatTime(end) })),
    h("span", { class: "class-row-copy" }, h("strong", { text: code + (section ? ` (${section})` : "") }), h("span", { text: (exam ? "Exam: " : "") + nameOf(item) })),
    h("span", { class: "class-row-room" + (online ? " is-online" : ""), text: placeOf(item) }));
}

/** "Today, 22 Dec" */
export function dayTitle(date) {
  const today = dateStamp();
  const name = date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : "";
  return name ? name + ", " + formatDate(date).split(", ")[1] : formatDate(date);
}

function renderStrip(dates) {
  const today = dateStamp();
  $("#weekStrip").replaceChildren(...dates.map(date => {
    const items = itemsOn(date);
    const count = items.length;
    const note = dayNote(dayInfo(state.calendar, date));
    return h("button", { type: "button", class: "week-day" + (date === today ? " is-today" : "") + (note ? " has-note" : ""), "aria-pressed": String(date === day),
      "aria-label": [formatDate(date), count ? count + (items[0].exam ? count === 1 ? " exam" : " exams" : count === 1 ? " class" : " classes") : "no classes", note].filter(Boolean).join(", "),
      onclick: () => { day = date; render(); } },
      h("span", { text: weekdayOf(date) }), h("strong", { text: String(Number(date.slice(8))) }),
      h("span", { class: "week-dots", "aria-hidden": "true" }, Array.from({ length: Math.min(count, 4) }, () => h("i"))));
  }));
}

function renderDay() {
  const items = itemsOn(day);
  const note = dayNote(dayInfo(state.calendar, day));
  $("#dayTitle").textContent = dayTitle(day);
  $("#dayNote").textContent = note || (items.length ? "" : "No classes");
  $("#dayNote").hidden = !$("#dayNote").textContent;
  $("#dayClasses").replaceChildren(...items.map(classRow));
}

function gridBlock(item, from) {
  const { code, section, start, end, lane, lanes, exam } = item;
  const block = h("button", { type: "button", class: "grid-class" + (lanes > 1 ? " is-clash" : "") + (exam ? " is-exam" : ""), title: nameOf(item), onclick: () => open(item) },
    h("strong", { text: (exam ? "Exam: " : "") + code + (section ? ` (${section})` : "") }), h("span", { text: exam ? placeOf(item) : placeLabel(item) }),
    h("span", { text: formatTimeRange(start, end) }), h("span", { class: "grid-name", text: nameOf(item) }));
  block.style.top = (start - from) * PIXELS_PER_MINUTE + "px";
  block.style.height = (end - start) * PIXELS_PER_MINUTE - 2 + "px";
  block.style.left = (lane / lanes) * 100 + "%";
  block.style.width = 100 / lanes + "%";
  return block;
}

function renderGrid(dates) {
  const columns = dates.map(date => ({ date, note: dayNote(dayInfo(state.calendar, date)), classes: withLanes(itemsOn(date)) }))
    .filter(({ date, classes, note }) => weekdayOf(date) !== "Fri" || classes.length || note);
  const usual = Object.values(state.records.courses).flatMap(record => record.meetings).filter(meeting => meeting.start !== null)
    .concat(columns.flatMap(({ classes }) => classes.filter(({ exam }) => exam)));
  const from = Math.floor(Math.min(...usual.map(meeting => meeting.start)) / 60) * 60;
  const until = Math.ceil(Math.max(...usual.map(meeting => meeting.end)) / 60) * 60;
  const height = (until - from) * PIXELS_PER_MINUTE + "px";
  const hours = h("div", { class: "grid-hours", "aria-hidden": "true" });
  hours.style.height = height;
  for (let time = from; time < until; time += 60) {
    const label = h("span", { text: formatTime(time).replace(":00", "") });
    label.style.top = (time - from) * PIXELS_PER_MINUTE + "px";
    hours.append(label);
  }
  $("#weekGrid").replaceChildren(h("div", { class: "grid-column" }, h("div", { class: "grid-head" }), hours), ...columns.map(({ date, note, classes }) => {
    const track = h("div", { class: "grid-track" }, classes.map(item => gridBlock(item, from)));
    track.style.height = height;
    track.style.backgroundSize = "100% " + 60 * PIXELS_PER_MINUTE + "px";
    return h("section", { class: "grid-column" + (date === dateStamp() ? " is-today" : ""), "aria-label": formatDate(date) },
      h("div", { class: "grid-head" }, h("strong", { text: formatDate(date) }), h("span", { text: note })), track);
  }));
}

function renderDates() {
  const events = upcomingEvents(state.calendar).filter(event => event.kind !== "grades");
  $("#datesCard").hidden = !events.length;
  $("#datesVersion").textContent = calendarVersion(state.calendar, state.profile.program);
  $("#datesList").replaceChildren(...events.map(event => h("li", {},
    h("span", { class: "date-when", text: eventDates(event) }),
    h("span", { class: "date-what" }, h("strong", { text: event.title }), event.note ? h("span", { text: event.note }) : null))));
}

const missingCalendar = () => calendarAudience(state.profile.program)
  ? "UIU's academic calendar for this trimester is not here yet, so holidays and exam weeks are not marked."
  : "The B.Pharm calendar is not in the extension, so check when classes begin. Holidays and exam weeks are not marked.";

function render() {
  const dates = weekOf(day);
  const known = hasClassTimes(state.records.courses);
  $("#timetableSubtitle").textContent = termName(state.records.term || state.calendar?.term) || "Your classes this week";
  $("#weekTitle").textContent = formatDate(dates[0]).split(", ")[1] + " – " + formatDate(dates[6]).split(", ")[1];
  $("#weekToday").disabled = day === dateStamp();
  $("#timetableEmpty").hidden = known;
  $("#timetableWeek").hidden = !known;
  $("#timetableNotes").replaceChildren(...classClashes(state.records.courses).map(clash => h("p", { class: "import-note warn", text: clashText(clash) })),
    ...(known && !isFullCalendar(state.calendar) ? [h("p", { class: "import-note", text: missingCalendar() })] : []));
  if (known) {
    renderStrip(dates);
    renderDay();
    renderGrid(dates);
  }
  renderDates();
}

function moveWeek(weeks) {
  day = addDays(day, weeks * 7);
  render();
}

export const timetable = {
  enter(params, restored) {
    day = restored?.day ?? params.date ?? dateStamp();
    render();
  },
  save: () => ({ day }),
  refresh() { render(); }
};

export function setupTimetable() {
  $("#weekBack").addEventListener("click", () => moveWeek(-1));
  $("#weekNext").addEventListener("click", () => moveWeek(1));
  $("#weekToday").addEventListener("click", () => { day = dateStamp(); render(); });
  $("#openWeekBtn").addEventListener("click", () => chrome.tabs.create({ url: location.pathname + "#timetable" }));
  // A tab can stay open past midnight.
  document.addEventListener("visibilitychange", () => { if (!document.hidden && current()?.name === "timetable") render(); });
}

/** The card with today's classes or exams on My courses, or null while neither is known. */
export function todayCard(next) {
  const today = dateStamp();
  const items = itemsOn(today);
  if (!items.length && !hasClassTimes(state.records.courses)) return null;
  const note = items[0]?.exam ? "" : dayNote(dayInfo(state.calendar, today)) || (items.length ? "" : "No classes today");
  return h("section", { class: "card today-card", "aria-label": "Today" },
    h("div", { class: "today-head" }, h("h2", { text: dayTitle(today) }),
      h("button", { type: "button", class: "link-btn", onclick: () => go("timetable") }, "Timetable", icon("chevron-line"))),
    note ? h("p", { class: "day-note", text: note }) : null,
    items.map(classRow),
    next && next.days > 0 ? h("p", { class: "today-next", text: next.text }) : null);
}
