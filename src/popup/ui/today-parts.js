// The classes of the day and the next exam: the page Today.
import { isPlainText } from "../../shared/day.js";
import { formatTime } from "../../shared/time.js";
import { hasClassTimes } from "../../shared/timetable.js";
import { aheadOf, examCard, todayCard } from "../../shared/today.js";
import { h, icon } from "../dom.js";
import { go } from "../router.js";
import { classRow, dayLines, daySection } from "./class-rows.js";

const part = (title, link, view, ...body) => h("section", { class: "day" + (view === "exams" ? " next-exam" : ""), "aria-label": title },
  h("div", { class: "section-toolbar" }, h("h2", { text: title }), h("button", { type: "button", class: "text-btn", dataset: { open: view }, text: link })), ...body);

const examRow = ({ when, item, name }) => item ? classRow(item, [h("strong", { text: when }), h("span", { text: formatTime(item.start) })])
  : h("button", { type: "button", class: "row", onclick: () => go("exams") },
    h("span", { class: "row-copy" }, h("strong", { text: name }), h("span", { text: when })), icon("chevron-line", "chevron"));

/** data: see dayData. The classes of the day, on a phone the next day with classes, and the next exam when there is one. */
export function todayParts(data, phone) {
  const card = todayCard(data);
  const exam = examCard(data, card);
  const [day] = phone ? aheadOf(data, card).days : [];
  return [
    part(card.title, "My week", "week", ...dayLines(card.texts, card.items, text => isPlainText(text.replace(/ today$/, "")) || text.startsWith("No more ")),
      card.items.length ? h("div", { class: "card rows" }, card.items.map(item => classRow(item))) : null),
    day && daySection(day),
    exam && part(exam.title, "My exams", "exams", h("div", { class: "card rows" }, examRow(exam)))
  ].filter(Boolean);
}

/** There is nothing to show before the first classes, exams or courses are saved. */
export const hasDay = (data, mine) => hasClassTimes(data.courses) || data.exams.exams.length > 0 || mine.length > 0;
