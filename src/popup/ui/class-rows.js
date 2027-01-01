// The rows of classes and exams, the same on Today and in My week, and the rows of academic dates.
import { eventRow } from "../../shared/academic-calendar.js";
import { itemStatus } from "../../shared/course-row.js";
import { isPlainText, overlapTexts, placeText } from "../../shared/day.js";
import { examKindName } from "../../shared/exam-records.js";
import { formatTime } from "../../shared/time.js";
import { h } from "../dom.js";
import { go } from "../router.js";
import { courseName, state } from "../store.js";
import { courseText } from "./course-copy.js";

/** The course name, or the title UIU's exam site showed for a course that is not known here. */
export const nameOf = ({ code, title }) => courseName(code) || title || "";
export const codeOf = ({ code, section }) => code + (section ? ` (${section})` : "");

/** Opens the course page. A course outside the catalog has none, so its exam or its class details open. */
export function openItem({ code, exam }) {
  if (state.catalog[code]) return go("course", { code, at: exam ? "#courseExam" : "" });
  return exam ? go("exams") : go("class-edit", { code });
}

export const examWord = ({ kind }) => kind ? examKindName({ kind }) + " exam" : "Exam";

/** One of shownItems. `when` stands in place of the times, for an exam on another day under a heading that says it is one. */
export function classRow(item, when = null) {
  const { code, start, end, exam, past, next } = item;
  return h("button", { type: "button", class: "row class-row" + (next ? " is-next" : past ? " is-past" : ""), onclick: () => openItem(item) },
    h("span", { class: "class-row-time" }, when ?? [h("strong", { text: formatTime(start) }), h("span", { class: "until", text: formatTime(end) })]),
    courseText(code, { name: nameOf(item), status: [itemStatus(item, exam && !when ? examWord(item) : "")] }),
    h("span", { class: "class-row-room", text: placeText(item) }));
}

/** One of upcomingEvents: its date at the left, then its name with the kind of event below it. */
export function dateRow(event) {
  const { day, weekday, title, tag, tone, detail } = eventRow(event);
  return h("li", { class: "row date-row" },
    h("span", { class: "date-day" }, h("strong", { text: day }), " ", h("span", { text: weekday })),
    h("span", { class: "row-copy" }, h("strong", { text: title }),
      (tag || detail) && h("span", {}, tag && h("span", { class: "tag" + (tone && " is-" + tone), text: tag }), tag && detail && " ", detail)));
}

/** The texts about a day above its rows. A plain text says only that there is nothing. */
export const dayLines = (texts, items, isPlain) => [
  ...texts.map(text => h("p", { class: "line" + (isPlain(text) ? "" : " is-warning"), text })),
  ...overlapTexts(items).map(text => h("p", { class: "line is-warning", text }))
];

/** One of weekDays: its name, what to know about it, and its classes and exams. */
export const daySection = ({ title, when, text, deadlines, items }) => h("section", { class: "day" + (title === "Today" ? " is-today" : ""), "aria-label": `${title}, ${when}` },
  h("div", { class: "section-toolbar" }, h("h2", { text: title }), h("span", { class: "meta", text: when })),
  ...dayLines([text].filter(Boolean), items, isPlainText),
  ...deadlines.map(deadline => h("p", { class: "line is-warning", text: deadline })),
  items.length ? h("div", { class: "rows" }, items.map(item => classRow(item))) : null);
