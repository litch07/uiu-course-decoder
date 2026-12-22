// Popup entry point: builds shared controls, registers the views and opens the first one.
import { codeInText } from "../shared/catalog.js";
import { PROGRAM_GROUPS } from "../shared/programs.js";
import { KEYS, LOOKUP_KEY } from "../shared/storage.js";
import { $$, h } from "./dom.js";
import * as router from "./router.js";
import { load, state, subscribe } from "./store.js";
import { setupToast } from "./ui/toast.js";
import { add, setupAdd } from "./views/add.js";
import { catalog, setupCatalog } from "./views/catalog.js";
import { courseEdit, setupCourseEdit } from "./views/course-edit.js";
import { courses, setupCourses } from "./views/courses.js";
import { details, setupDetails } from "./views/details.js";
import { home, setupHome, welcome } from "./views/home.js";
import { importView, setupImport } from "./views/import.js";
import { roadmap } from "./views/roadmap.js";
import { applyTheme, settings, setupSettings } from "./views/settings.js";
import { setupTimetable, timetable } from "./views/timetable.js";

function buildSelects() {
  for (const select of $$("[data-program-select]")) {
    select.replaceChildren(h("option", { value: "", text: select.dataset.emptyLabel }),
      ...PROGRAM_GROUPS.map(([group, programs]) =>
        h("optgroup", { label: group }, programs.map(([value, label]) => h("option", { value, text: label })))));
  }
  for (const select of $$("[data-slot-select]")) {
    select.replaceChildren(...[["", "Not set"], ["T1", "T1"], ["T2", "T2"], ["T3", "T3"], ["T4", "T4"]]
      .map(([value, text]) => h("option", { value, text })));
  }
}

function setupNavigation() {
  document.addEventListener("click", event => {
    const target = event.target.closest("[data-open], [data-back]");
    if (!target) return;
    if (target.matches("[data-back]")) router.back();
    else router.go(target.dataset.open);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (event.target.closest?.("#toast")) return;
    event.preventDefault();
    router.escape();
  });
}

/** Text picked with "Decode course code" on a page. Read once. */
async function takeLookup() {
  const { [LOOKUP_KEY]: text } = await chrome.storage.session.get(LOOKUP_KEY);
  if (text) await chrome.storage.session.remove(LOOKUP_KEY);
  return text?.trim() ?? "";
}

async function start() {
  buildSelects();
  setupToast();
  setupNavigation();
  router.register("welcome", welcome);
  router.register("home", home);
  router.register("catalog", catalog);
  router.register("details", details);
  router.register("roadmap", roadmap);
  router.register("add", add);
  router.register("courses", courses);
  router.register("course-edit", courseEdit);
  router.register("timetable", timetable);
  router.register("import", importView);
  router.register("settings", settings);
  setupHome();
  setupCatalog();
  setupDetails();
  setupCourses();
  setupCourseEdit();
  setupTimetable();
  setupImport();
  setupAdd();
  setupSettings();

  await load();
  applyTheme(state.theme);
  subscribe(keys => {
    if (keys.has(KEYS.theme)) applyTheme(state.theme);
    router.refresh(keys);
  });
  const view = location.hash.slice(1);
  const lookup = await takeLookup();
  const code = codeInText(lookup, state.catalog, state.aliases);
  await router.go(state.welcomeDismissed || view || lookup ? "home" : "welcome", { query: code ? "" : lookup }, { root: true });
  if (code) await router.go("details", { code });
  else if (router.has(view)) await router.go(view);
  else if (state.capture) await router.go("import", { source: "ucam" });
}

start();
