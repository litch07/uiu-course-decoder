// The whole week side by side. It takes the place of the days and the day card in a wide browser tab.
import { dayText, gridText, itemsOn, nextItem, placeText } from "../../shared/day.js";
import { dateStamp, formatDate, formatTime, formatTimeRange, weekdayOf } from "../../shared/time.js";
import { withLanes } from "../../shared/timetable.js";
import { $, h } from "../dom.js";

/** A length of so many minutes. views.css says how high a minute is, lower in print so that the day fits on a page. */
const minutes = (count, less = "0px") => `calc(var(--minute) * ${count} - ${less})`;
/** A week without any class or exam. */
const USUAL_DAY = { start: 510, end: 990 };

/** A class as a course row: its name on top, below it the code, then the room and the times. isNext: it runs or comes next. */
function block(item, from, isNext, { open, nameOf, codeOf }) {
  const { start, end, lane, lanes, exam } = item;
  const element = h("button", { type: "button", class: "grid-class" + (lanes > 1 ? " is-clash" : "") + (exam ? " is-exam" : "") + (isNext ? " is-next" : ""), title: nameOf(item), onclick: () => open(item) },
    h("strong", { class: "grid-name", text: nameOf(item) }), h("span", { class: "grid-code", text: (exam ? "Exam · " : "") + codeOf(item) }),
    h("span", { class: "grid-place", text: placeText(item) }), h("span", { class: "grid-code grid-time", text: formatTimeRange(start, end) }));
  element.style.top = minutes(start - from);
  element.style.height = minutes(end - start, "2px");
  element.style.left = (lane / lanes) * 100 + "%";
  element.style.width = 100 / lanes + "%";
  return element;
}

/** An empty Friday is left out, unless the week begins with it. item functions: { open, nameOf, codeOf } */
export function renderGrid(data, dates, item) {
  const columns = dates.map(date => ({ date, note: dayText(data, date), items: withLanes(itemsOn(data, date)) }))
    .filter(({ date, items, note }) => weekdayOf(date) !== "Fri" || date === dates[0] || items.length || !/^No (classes|exams)$/.test(note));
  // The hours stay the same from week to week.
  const times = Object.values(data.courses).flatMap(record => record.meetings).filter(meeting => meeting.start !== null)
    .concat(columns.flatMap(({ items }) => items.filter(({ exam }) => exam)));
  if (!times.length) times.push(USUAL_DAY);
  const from = Math.floor(Math.min(...times.map(({ start }) => start)) / 60) * 60;
  const until = Math.ceil(Math.max(...times.map(({ end }) => end)) / 60) * 60;
  const height = minutes(until - from);
  $("#weekGrid").style.setProperty("--minutes", until - from);
  const next = nextItem(data);
  const hours = h("div", { class: "grid-hours", "aria-hidden": "true" });
  hours.style.height = height;
  for (let time = from; time < until; time += 60) {
    const label = h("span", { text: formatTime(time).replace(":00", "") });
    label.style.top = minutes(time - from);
    hours.append(label);
  }
  $("#weekGrid").replaceChildren(h("div", { class: "grid-column" }, h("div", { class: "grid-head" }), hours), ...columns.map(({ date, note, items }) => {
    const track = h("div", { class: "grid-track" + (items.length ? "" : " is-off") }, items.map(entry => block(entry, from, next?.date === date && next.code === entry.code && next.start === entry.start, item)));
    track.style.height = height;
    track.style.backgroundSize = "100% " + minutes(60);
    return h("section", { class: "grid-column" + (date === dateStamp() ? " is-today" : ""), "aria-label": [formatDate(date), note].filter(Boolean).join(", ") },
      h("div", { class: "grid-head" + (items.length ? "" : " is-off") }, h("strong", { text: formatDate(date) }), h("span", { text: gridText(data, date) })), track);
  }));
}
