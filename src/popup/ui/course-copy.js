// What every row about a course says, in the same order everywhere: its name on top, below it the code, the credits and one more fact.
import { courseFacts } from "../../shared/course-row.js";
import { h, highlight } from "../dom.js";
import { courseCredits, courseName } from "../store.js";

/** "3 credits" and "Section B" never break inside. */
export const unbroken = line => line.split(" · ").map(fact => fact.length < 15 ? fact.replaceAll(" ", "\u00a0") : fact).join(" · ");

/**
 * name, credits: when the course is known better than from the catalog; credits: false where they stand beside it already
 * status: the facts after the credits; query: the search to mark; tags: words beside the name; lines: more lines below, as text or elements
 */
export function courseCopy(code, { name = courseName(code), credits = courseCredits(code), status = [], query = "", tags = [], lines = [], missing = "Not in the course catalog" } = {}) {
  const facts = [...courseFacts(credits, ...status), ...(name ? [] : [missing])].join(" · ");
  const codeText = h("span", { class: "code" }, highlight(code, query, { compact: true }));
  return [
    h("span", { class: "title-row" }, h("strong", {}, name ? highlight(name, query) : codeText), tags),
    h("span", { class: "course-line" }, name && codeText, name && facts ? " · " : "", unbroken(facts)),
    ...lines.filter(Boolean).map(line => typeof line === "string" ? h("span", { text: line }) : line)
  ];
}

/** The same as one part of a row. */
export const courseText = (code, options) => h("span", { class: "row-copy" }, courseCopy(code, options));
