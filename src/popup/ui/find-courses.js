// Search in all courses, on Home and in the course catalog.
import { courseCode, isCourseCode, searchCatalog, searchRank } from "../../shared/catalog.js";
import { usualExamText } from "../../shared/exam-page.js";
import { $, announce, h, icon, plural } from "../dom.js";
import { go } from "../router.js";
import { origin, state } from "../store.js";
import { ORIGIN_TAGS } from "../views/course.js";
import { courseText } from "./course-copy.js";

/** A course that was found. An old code that led to it is shown beside it. */
function foundRow(code, course, query, open) {
  const old = searchRank(code, course, query) === Infinity
    ? Object.keys(state.aliases).find(item => state.aliases[item] === code && searchRank(item, "", query) < 2) : "";
  const tags = [old && "Was " + old, ORIGIN_TAGS[origin(code)]].filter(Boolean);
  return h("button", { type: "button", class: "row", dataset: { code }, onclick: () => open(code) },
    courseText(code, { query, status: [usualExamText(course)], tags: tags.map(text => h("span", { class: "tag", text })), missing: "Name not listed" }),
    icon("chevron-line", "chevron"));
}

const addMissing = text => go("add", isCourseCode(text) ? { code: courseCode(text) } : { name: text });

/** The markup is #<name>Search and #<name>SearchClear, and #<name>Found, which takes the place of #<name>Rest during a search. open(code): opens a course; onFound: the results are new */
export function courseFinder(name, { open = code => go("course", { code }), onFound = () => {} } = {}) {
  const [input, clearButton, found, rest] = ["Search", "SearchClear", "Found", "Rest"].map(part => $(`#${name}${part}`));
  let timer = 0;

  function render() {
    const query = input.value.trim();
    clearButton.hidden = !input.value;
    found.hidden = !query;
    rest.hidden = !!query;
    if (!query) return found.replaceChildren();
    const courses = searchCatalog(state.catalog, query, [], state.aliases);
    const text = courses.length ? plural(courses.length, "course") : `No course has “${query}” in its code or name.`;
    found.replaceChildren(...(courses.length
      ? [h("p", { class: "group-label", text }), h("div", { class: "card rows" }, courses.map(([code, course]) => foundRow(code, course, query, open)))]
      : [h("div", { class: "card empty-state" }, h("p", { text }), h("button", { type: "button", class: "btn btn-primary", text: "Add missing course", onclick: () => addMissing(query) }))]));
    onFound();
    clearTimeout(timer);
    timer = setTimeout(() => announce(text), 400);
  }

  function set(query) {
    input.value = query;
    render();
  }

  input.addEventListener("input", () => {
    render();
    found.closest(".body").scrollTop = 0;
  });
  clearButton.addEventListener("click", () => { set(""); input.focus(); });

  return {
    render, set,
    query: () => input.value,
    /** Escape clears the search first. Returns false when there was nothing to clear. */
    escape() {
      if (!input.value) return false;
      set("");
      input.focus();
      return true;
    }
  };
}
