// The search box that adds courses to My courses or My plan.
import { normalizeCourse, searchCatalog } from "../../shared/catalog.js";
import { $, announce, h, plural } from "../dom.js";
import { state } from "../store.js";
import { go } from "../router.js";
import { courseCopy } from "./course-copy.js";
import { LISTS, requestAdd } from "./my-courses.js";

/**
 * list: "mine" or "draft". The markup is #<list>Search, #<list>SearchClear and #<list>Results.
 * row(code, query): makes the row of a course, when the page has its own. shown: how many at most. onChange: the search is new
 */
export function courseSearch(list, { row = null, shown = 5, onChange = () => {} } = {}) {
  const input = $(`#${list}Search`);
  const clearButton = $(`#${list}SearchClear`);
  const box = $(`#${list}Results`);
  let timer = 0;

  function result([code, course], query) {
    if (row) return row(code, query);
    const data = normalizeCourse(course);
    const exam = data.examDay === "In-Class" ? "No central exam" : [data.examDay, data.examSlot].filter(Boolean).join(" ");
    return h("div", { class: "row" },
      h("button", { type: "button", class: "row-copy", onclick: () => go("course", { code }) },
        courseCopy(code, { query, status: [exam] })),
      h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-label": `Add ${code} to ${LISTS[list].title}`, text: "Add",
        onclick: () => requestAdd(code, list) }));
  }

  function render() {
    const query = input.value.trim();
    clearButton.hidden = !query;
    box.hidden = !query;
    onChange(query);
    if (!query) { box.replaceChildren(); return; }
    const matches = searchCatalog(state.catalog, query, LISTS[list].codes(), state.aliases);
    const summary = !matches.length ? `No other course found. It may be in ${LISTS[list].title} already.`
      : plural(matches.length, "course") + " found" + (matches.length > shown ? `, the first ${shown} are shown` : "");
    const rows = matches.slice(0, shown).map(match => result(match, query));
    box.replaceChildren(h("p", { class: "list-note", text: summary }), ...row ? [h("ul", { class: "plan-rows", role: "list" }, rows)] : rows);
    clearTimeout(timer);
    timer = setTimeout(() => announce(summary), 400);
  }

  function set(query) {
    input.value = query;
    render();
  }

  input.addEventListener("input", render);
  input.addEventListener("keydown", event => {
    const first = event.key === "Enter" && $(".btn", box);
    if (first) { event.preventDefault(); first.click(); }
  });
  clearButton.addEventListener("click", () => { set(""); input.focus(); });

  return {
    render, set,
    query: () => input.value,
    /** Escape clears the search first. Returns false when there was nothing to clear. */
    escape() {
      if (!input.value) return false;
      set("");
      return true;
    }
  };
}
