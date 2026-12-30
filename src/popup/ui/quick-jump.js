// Search across destinations and actions without maintaining a second copy of their behavior.
import { searchCatalog } from "../../shared/catalog.js";
import { $, $$, h, icon } from "../dom.js";
import { current, go, inTab, open } from "../router.js";
import { courseName, state } from "../store.js";
import { openDialog } from "./dialogs.js";
import { closeMenu } from "./menu.js";

const VIEWS = [
  ["Home", "home", "dashboard overview"],
  ["Today", "today", "next class schedule"],
  ["My week", "week", "class routine timetable schedule"],
  ["My exams", "exams", "midterm final tentative exam"],
  ["Academic calendar", "dates", "dates holidays deadlines"],
  ["Plan", "plan", "my plan planner"],
  ["Results", "results", "grades transcripts credits"],
  ["Courses", "catalog", "course catalog filter courses prerequisite map"],
  ["All tools", "tools", "menu"],
  ["Settings", "settings", "preferences options"],
  ["Course data", "course-data", "updates changes edits overrides"],
  ["My courses", "my-courses", "registered courses enrolled"],
  ["Electives", "electives", "major optional general education"],
  ["Export plan", "print-plan", "advising sheet registration sheet print plan"],
  ["Add course to plan", "plan-add", "next courses"],
  ["Add to My courses", "add-course", "scheduled class"],
  ["Add to calendar", "calendar-export", "export ics calendar"],
  ["Calendar steps", "calendar-guide", "calendar instructions"],
  ["Export my week", "print-week", "print my week schedule"],
  ["Print class routine", "print-routine", "export pdf class timetable"],
  ["Export my exams", "print-exams", "print exams exam routine"],
  ["Export results", "print-results", "print results academic summary pdf csv markdown"],
  ["Export grading system", "print-grading", "uiu letter grades grade points marks"],
  ["Export calendar", "print-calendar", "print academic calendar dates"],
  ["Routine as image", "timetable-image", "image options download png portrait landscape"],
  ["Website settings", "web-pages", "display mode highlight tooltip inline"],
  ["My program", "program", "degree batch major"],
  ["Backup and restore", "backup", "backup settings"],
  ["Add a catalog course", "add", "create new course course data"],
  ["Import courses", "import-courses", "catalog file"],
  ["Export courses", "export-courses", "catalog file"],
  ["Trash", "trash", "deleted courses"],
  ["Registration PDF", "classes-pdf", "read routine pdf"],
  ["Paste classes", "classes-paste", "paste routine"]
];

// Targets use the controls that already own each action, including its confirmation and updates.
const ACTIONS = [
  ["Check now", "course-data", "updates check course data calendar UCAM exam slots", "#courseCheckNow"],
  ["Check UCAM for changes", "exams", "check tentative exam slots", "#examCheckBtn"],
  ["Import results from UCAM", "update-results", "import from ucam fetch grades"],
  ["Paste results", "results-paste", "import copy grades"],
  ["Import plan from UCAM", "update-plan", "import from ucam update my plan"],
  ["Import classes from UCAM", "add-classes", "import from ucam update routine schedule"],
  ["Reset my changes", "course-data", "reset edits restore catalog", "#resetRow", "#mineTitle"],
  ["Change theme", "settings", "appearance theme toggle light dark system", "#themeOptions [aria-checked=true]"],
  ["Evening reminder", "settings", "notification reminder time", "#reminderToggle"]
];

const REVIEW = { classes: "Review classes", plan: "Review plan", results: "Review results" };
const rank = (label, words, query) => {
  const title = label.toLowerCase();
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  if (title.includes(query)) return 2;
  return query.split(/\s+/).every(word => (title + " " + words.toLowerCase()).includes(word)) ? 3 : Infinity;
};

function matches(query) {
  const capture = state.capture;
  const review = capture && (capture.kind ?? "classes");
  const destinations = REVIEW[review] ? [...VIEWS, [REVIEW[review], "review-" + review, "pending preview import"]] : VIEWS;
  const { code, guessFrom } = current().params;
  const local = [];
  if (code && state.catalog[code]) {
    local.push(["Course details", "course", "selected course", null, null, { code }],
      ["Prerequisite map", "prerequisite-map", "selected course requirements", null, null, { code, guessFrom }],
      ["Edit course details", "details-edit", "edit selected course", null, null, { code }]);
  }
  if (code && state.records.courses[code]) local.push(["Edit class", "class-edit", "section room routine", null, null, { code }]);
  const find = (entries, kind) => entries.map(([label, route, words, target, fallback, params]) =>
    ({ label, route, target, fallback, params, kind, rank: rank(label, words, query) }));
  const pages = [...find([...destinations, ...local], "View"), ...find(ACTIONS, "Action")]
    .filter(item => Number.isFinite(item.rank)).sort((a, b) => a.rank - b.rank);
  if (!query) return pages;
  const courses = searchCatalog(state.catalog, query, [], state.aliases).slice(0, 6).map(([code]) =>
    ({ code, label: [code, courseName(code)].filter(Boolean).join(" · "), kind: "Course" }));
  return [...pages.slice(0, 10), ...courses, ...pages.slice(10)];
}

async function jump({ route, code, target, fallback, params }) {
  if (code) return inTab() ? open("catalog", { code }) : open("course", { code });
  if (params && current()?.name !== route) return go(route, params);
  if (current()?.name !== route) await open(route);
  if (!target || current()?.name !== route) return;
  const control = $(target);
  const fold = control?.closest("details");
  if (fold) fold.open = true;
  if (!control?.checkVisibility()) {
    if (fallback) $(fallback).focus();
    return;
  }
  control.focus();
  if (control.matches("button:not([role=radio])")) control.click();
}

export function setupQuickJump() {
  const mac = /mac/i.test(navigator.userAgentData?.platform || navigator.platform);
  const shortcut = mac ? "⌘ K" : "Ctrl K";
  const searchLabel = `Search views, actions, and courses (${mac ? "⌘K" : "Ctrl+K"})`;
  $("#searchShortcut").textContent = shortcut;
  const dialog = $("#quickJump");
  const input = $("#quickJumpInput");
  const list = $("#quickJumpList");
  const empty = $("#quickJumpEmpty");
  let items = [];
  let active = -1;

  function select(index, scroll = false) {
    list.children[active]?.setAttribute("aria-selected", "false");
    active = index;
    const item = list.children[active];
    if (!item) return input.removeAttribute("aria-activedescendant");
    item.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", item.id);
    if (scroll) item.scrollIntoView({ block: "nearest" });
  }

  function choose(index) {
    if (!items[index]) return;
    dialog.close();
    void jump(items[index]);
  }

  function render() {
    items = matches(input.value.trim().toLowerCase());
    list.replaceChildren(...items.map(({ label, kind }, index) => h("li", {
      id: "quickJumpOption-" + index, role: "option", "aria-selected": "false", onclick: () => choose(index)
    }, h("span", { text: label }), h("span", { class: "meta", text: kind }))));
    list.hidden = !items.length;
    input.setAttribute("aria-expanded", String(!!items.length));
    empty.textContent = items.length ? "" : "No matches. Try a view, action or course code.";
    list.scrollTop = 0;
    select(items.length ? 0 : -1);
  }

  function show() {
    if ($("dialog[open]") || !current()) return;
    closeMenu();
    input.value = "";
    render();
    void openDialog(dialog, input);
  }

  for (const header of $$(".view > .header")) {
    header.insertBefore(h("button", {
      type: "button", class: "icon-btn quick-jump-trigger", dataset: { quickJump: "" },
      "aria-label": searchLabel, "aria-haspopup": "dialog", "aria-controls": dialog.id,
      "aria-keyshortcuts": "Control+K Meta+K", title: searchLabel
    }, icon("search")), $(":scope > .to-settings", header));
  }
  for (const button of $$("[data-quick-jump]")) {
    button.setAttribute("aria-label", searchLabel);
    button.title = searchLabel;
    button.addEventListener("click", show);
  }
  input.addEventListener("input", render);
  input.addEventListener("keydown", event => {
    if (event.isComposing || !items.length) return;
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (step) {
      event.preventDefault();
      select((active + step + items.length) % items.length, true);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(active);
    }
  });
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey ||
        !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" || $("dialog[open]:not(#quickJump)")) return;
    event.preventDefault();
    if (dialog.open) input.focus();
    else show();
  });
}
