// The search box that adds courses to My courses or My plan.
import { normalizeCourse, searchCatalog } from "../../shared/catalog.js";
import { scopedSearch } from "../../shared/plan-page.js";
import { $, announce, h, plural } from "../dom.js";
import { state } from "../store.js";
import { go } from "../router.js";
import { courseCopy } from "./course-copy.js";
import { LISTS, requestAdd } from "./my-courses.js";

/**
 * list: "mine" or "draft". The markup is #<name>Search, #<name>SearchClear and #<name>Results; name is the list unless a second search adds to it.
 * row(code, query): makes the row of a course, when the page has its own; it shows the courses of the list too. shown: how many at most. onChange: the search is new
 * scope(): the codes to search first, or null for every course. It needs #<name>Scope with a text and the button that shows all.
 */
export function courseSearch(list, { name = list, row = null, shown = 5, onChange = () => {}, scope = () => null } = {}) {
  const input = $(`#${name}Search`);
  const clearButton = $(`#${name}SearchClear`);
  const box = $(`#${name}Results`);
  const scopeLine = $(`#${name}Scope`);
  const scopeButton = scopeLine && $("button", scopeLine);
  let all = false; // the student asked for the courses outside the scope too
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
    if (!query) {
      if (scopeLine) scopeLine.hidden = true;
      box.replaceChildren();
      return;
    }
    const found = searchCatalog(state.catalog, query, row ? [] : LISTS[list].codes(), state.aliases);
    const codes = scope();
    const scoped = codes && scopedSearch(found, codes, { all, shown });
    const matches = scoped?.matches ?? found;
    const summary = scoped?.text ?? (!matches.length ? row ? "No course found." : `No other course found. It may be in ${LISTS[list].title} already.`
      : plural(matches.length, "course") + " found" + (matches.length > shown ? `, the first ${shown} are shown` : ""));
    if (scopeLine) {
      scopeLine.hidden = !scoped;
      $("span", scopeLine).textContent = summary;
      scopeButton.hidden = !scoped?.link;
      scopeButton.textContent = scoped?.link ?? "";
    }
    const rows = matches.slice(0, shown).map(match => result(match, query));
    box.replaceChildren(...scoped ? [] : [h("p", { class: "list-note", text: summary })], ...row ? [h("ul", { class: "plan-rows", role: "list" }, rows)] : rows);
    clearTimeout(timer);
    timer = setTimeout(() => announce(summary), 400);
  }

  function set(query) {
    input.value = query;
    render();
  }

  input.addEventListener("input", render);
  input.addEventListener("keydown", event => {
    const first = event.key === "Enter" && $(".btn:not([data-remove])", box); // Enter adds, it never removes
    if (first) { event.preventDefault(); first.click(); }
  });
  clearButton.addEventListener("click", () => { set(""); input.focus(); });
  scopeButton?.addEventListener("click", () => { all = !all; render(); });

  return {
    render, set,
    query: () => input.value,
    /** The search starts in its scope again. */
    narrow() { all = false; },
    /** Escape clears the search first. Returns false when there was nothing to clear. */
    escape() {
      if (!input.value) return false;
      set("");
      return true;
    }
  };
}
