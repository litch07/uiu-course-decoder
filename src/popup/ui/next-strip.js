// The next class or exam as an enlarged course row, on Home and Today, and the parts of the rows below it on Home.
import { h } from "../dom.js";
import { courseCredits, courseName } from "../store.js";
import { openItem } from "./class-rows.js";
import { unbroken } from "./course-copy.js";

/** What home.js in src/shared wants to know about a course. */
export const courseOf = code => ({ name: courseName(code), credits: courseCredits(code) });

/** When, the course, and where. */
export const rowParts = (first, second, name, line, place, known = true) => [
  h("span", { class: "row-when" }, h("strong", { text: first }), h("span", { text: second })),
  h("span", { class: "row-copy" }, h("strong", { text: name }), h("span", { class: "course-line", text: unbroken(line) })),
  h("span", { class: "row-place" + (known ? "" : " is-unknown"), text: place })
];

/** One of nextLine in home.js of src/shared. */
export const nextStrip = ({ item, label, when, name, line, place, known }) =>
  h("button", { type: "button", class: "next-strip", onclick: () => openItem(item) }, rowParts(label, when, name, line, place, known));
