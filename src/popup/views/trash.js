// Trash: courses that were taken out of the catalog. They can come back or be deleted permanently.
import { trashCourses } from "../../shared/catalog-page.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, announce, h, plural } from "../dom.js";
import { send, state } from "../store.js";
import { courseText } from "../ui/course-copy.js";
import { confirm } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";

/** From this many courses on, the page has a search. */
const SEARCH_FROM = 5;

const update = (action, codes) => send({ type: MESSAGES.updateTrash, action, codes });
const named = codes => codes.length === 1 ? codes[0] : plural(codes.length, "course");
const isShared = code => Object.hasOwn(state.layers.shared, code);

async function restore(codes) {
  try {
    await update("restore", codes);
    showToast(`${named(codes)} ${codes.length === 1 ? "is" : "are"} back in the catalog.`, "success");
  } catch (error) { showToast(error.message, "error"); }
}

async function erase(codes) {
  const own = codes.filter(code => !isShared(code)).length;
  const names = new Map(trashCourses(state.layers).map(({ code, name }) => [code, name]));
  const ok = await confirm({
    title: codes.length === 1 ? "Delete this course permanently?" : `Delete ${named(codes)} permanently?`,
    courses: codes.map(code => ({ code, name: names.get(code) })),
    desc: !own ? `Your changes to ${codes.length === 1 ? "it" : "them"} are deleted too. Only “Reset my changes” brings ${codes.length === 1 ? "it" : "them"} back.`
      : own === codes.length ? "You added " + (own === 1 ? "this course" : "these courses") + " yourself. This cannot be undone."
      : `You added ${own} of them yourself. This cannot be undone.`,
    confirmLabel: "Delete permanently", tone: "danger"
  });
  if (!ok) return;
  try {
    await update("delete", codes);
    showToast(`Deleted ${named(codes)}.`, "success");
  } catch (error) { showToast(error.message, "error"); }
}

function row({ code, name }) {
  return h("div", { class: "row trash-row" },
    courseText(code, { name, missing: "Name not listed" }),
    // Together, so with little room they stand below the name.
    h("div", { class: "buttons" },
      h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-label": `Restore ${code}`, text: "Restore", onclick: () => restore([code]) }),
      h("button", { type: "button", class: "btn btn-secondary btn-small is-danger", "aria-label": `Delete permanently: ${code}`, text: "Delete permanently", onclick: () => erase([code]) })));
}

function render() {
  const count = state.layers.trash.length;
  const search = $("#trashSearch");
  if (!count) search.value = "";
  search.parentElement.hidden = count < SEARCH_FROM && !search.value;
  const query = search.value.trim();
  const courses = trashCourses(state.layers, query);
  $("#trashSearchClear").hidden = !search.value;
  $("#trashMain").hidden = !count;
  $("#trashEmpty").hidden = !!count;
  $("#trashRows").hidden = !courses.length;
  $("#trashRows").replaceChildren(...courses.map(row));
  $("#trashNone").hidden = !!courses.length;
  $("#trashNone").textContent = `No course in Trash has “${query}” in its code or name.`;
  // They mean every course, so they are not there while the page shows only some.
  $("#trashAll").hidden = count < 2 || !!query;
}

function setQuery(query) {
  $("#trashSearch").value = query;
  render();
}

function clearSearch() {
  setQuery("");
  $("#trashSearch").focus();
}

export const trash = {
  enter: (params, saved) => setQuery(saved?.query ?? ""),
  save: () => ({ query: $("#trashSearch").value }),
  refresh: render,
  /** Escape clears the search first. */
  escape() {
    if (!$("#trashSearch").value) return false;
    clearSearch();
    return true;
  }
};

export function setupTrash() {
  let timer = 0;
  $("#trashSearch").addEventListener("input", () => {
    render();
    clearTimeout(timer);
    timer = setTimeout(() => announce(plural($("#trashRows").children.length, "course")), 400);
  });
  $("#trashSearchClear").addEventListener("click", clearSearch);
  $("#restoreAllBtn").addEventListener("click", () => restore([...state.layers.trash]));
  $("#emptyTrashBtn").addEventListener("click", () => erase([...state.layers.trash]));
}
