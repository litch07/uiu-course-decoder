// The page Today: what to know about the day, the next class, the rest of the day and the next exam.
import { isPlainText } from "../../shared/day.js";
import { nextLine } from "../../shared/home.js";
import { formatTime } from "../../shared/time.js";
import { hasClassTimes } from "../../shared/timetable.js";
import { aheadOf, examCard, restOfDay, todayCard } from "../../shared/today.js";
import { h, icon } from "../dom.js";
import { go } from "../router.js";
import { classRow, dayLines, daySection } from "./class-rows.js";
import { courseOf, nextStrip } from "./next-strip.js";

const part = (title, link, view, ...body) => h("section", { class: "day" + (view === "exams" ? " next-exam" : ""), "aria-label": title },
  h("div", { class: "section-toolbar" }, h("h2", { text: title }), h("button", { type: "button", class: "text-btn", dataset: { open: view }, text: link })), ...body);

const examRow = ({ when, item, name }) => item ? classRow(item, [h("strong", { text: when }), h("span", { text: formatTime(item.start) })])
  : h("button", { type: "button", class: "row", onclick: () => go("exams") },
    h("span", { class: "row-copy" }, h("strong", { text: name }), h("span", { text: when })), icon("chevron-line", "chevron"));

/** data: see dayData. The next class is said once, on top. On a phone the next day with classes follows the rest of the day. */
export function todayParts(data, phone) {
  const card = todayCard(data);
  const exam = examCard(data, card);
  const next = nextLine({ data, course: courseOf });
  const rest = restOfDay(card);
  const [day] = phone ? aheadOf(data, card).days : [];
  return [
    ...dayLines(card.texts, card.items, text => isPlainText(text.replace(/ today$/, "")) || text.startsWith("No more ")),
    next && nextStrip(next),
    part(rest.title, "Open week", "week", rest.items.length ? h("div", { class: "rows" }, rest.items.map(item => classRow(item))) : h("p", { class: "line", text: rest.none })),
    day && daySection(day),
    exam && part(exam.title, "Open exams", "exams", h("div", { class: "rows" }, examRow(exam)))
  ].filter(Boolean);
}

/** There is nothing to show before the first classes, exams or courses are saved. */
export const hasDay = (data, mine) => hasClassTimes(data.courses) || data.exams.exams.length > 0 || mine.length > 0;
