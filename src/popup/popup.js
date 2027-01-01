// Popup entry point: builds shared controls, registers the views and opens the first one.
import { codeInText } from "../shared/catalog.js";
import { PROGRAM_GROUPS } from "../shared/programs.js";
import { KEYS, LOOKUP_KEY } from "../shared/storage.js";
import { isTabPage } from "../shared/tab-pages.js";
import { $, $$, h, icon } from "./dom.js";
import * as router from "./router.js";
import { load, state, subscribe } from "./store.js";
import { backup, setupBackup } from "./ui/backup.js";
import { setupHome, home } from "./views/home.js";
import { setupInfo } from "./ui/info.js";
import { setupMenus } from "./ui/menu.js";
import { setupPaper } from "./ui/paper.js";
import { setupQuickJump } from "./ui/quick-jump.js";
import { readSite, checkSite } from "./ui/site.js";
import { setupToast } from "./ui/toast.js";
import { setupChecks } from "./ui/update.js";
import { add, setupAdd } from "./views/add.js";
import { advisingSheet, setupAdvisingSheet } from "./views/advising-sheet.js";
import { calendarExport, setupCalendarExport } from "./views/calendar-export.js";
import { calendarGuide, setupCalendarGuide } from "./views/calendar-guide.js";
import { catalog, setupCatalog } from "./views/catalog.js";
import { courseData, setupCourseData } from "./views/course-data.js";
import { exportPage, importCourses, setupCourseFiles } from "./views/course-files.js";
import { classEdit, setupClassEdit } from "./views/class-edit.js";
import { course, setupCourse } from "./views/course.js";
import { prerequisiteMap, setupPrerequisiteMap } from "./views/roadmap.js";
import { dates, setupDates } from "./views/dates.js";
import { detailsEdit, setupDetailsEdit } from "./views/details-edit.js";
import { electives, setupElectives } from "./views/electives.js";
import { exams, setupExams } from "./views/exams.js";
import { addClasses, importExams, setupFromUcam, updatePlan, updateResults } from "./views/from-ucam.js";
import { printGrading, setupGradingExport } from "./views/grading-export.js";
import { addCourse, myCourses, setupMyCourses } from "./views/my-courses.js";
import { classesPaste, classesPdf, resultsPaste, setupOtherWays } from "./views/other-ways.js";
import { planAdd, setupNext } from "./views/next.js";
import { plan, setupPlan } from "./views/plan.js";
import { printPage, setupPrintPages } from "./views/print-pages.js";
import { program, setupProgram } from "./views/program.js";
import { reviewClasses, reviewExams, reviewPlan, reviewResults, setupReview } from "./views/review.js";
import { results, setupResults } from "./views/results.js";
import { printResults, setupResultsExport } from "./views/results-export.js";
import { applyTheme, settings, setupSettings } from "./views/settings.js";
import { setupTimetableImage, timetableImage } from "./views/timetable-image.js";
import { setupToday, today } from "./views/today.js";
import { tools } from "./views/tools.js";
import { setupTrash, trash } from "./views/trash.js";
import { setupWebPages, webPages } from "./views/web-pages.js";
import { setupWeek, week } from "./views/week.js";

/**
 * Every page with the one above it, where Back leads when it is opened from outside. The three tabs have none; Plan and Results are tabs on a phone.
 * The last item is the data-view of the markup when pages share it.
 */
const PAGES = [
  ["home", home], ["today", today], ["tools", tools],
  ["week", week, "tools"], ["exams", exams, "tools"], ["plan", plan, "tools"], ["results", results, "tools"], ["catalog", catalog, "tools"],
  ["my-courses", myCourses, "week"], ["import-exams", importExams, "exams", "from-ucam"], ["review-exams", reviewExams, "exams", "review"], ["add-course", addCourse, "my-courses"], ["class-edit", classEdit, "my-courses"],
  ["add-classes", addClasses, "week", "from-ucam"], ["classes-pdf", classesPdf, "add-classes"], ["classes-paste", classesPaste, "add-classes", "paste"],
  ["review-classes", reviewClasses, "week", "review"], ["dates", dates, "tools"], ["timetable-image", timetableImage, "print-routine"],
  ["print-week", printPage("print-week"), "week", "print"], ["print-routine", printPage("print-routine"), "tools", "print"],
  ["print-exams", printPage("print-exams"), "exams", "print"], ["print-calendar", printPage("print-calendar"), "dates", "print"],
  ["print-results", printResults, "results"], ["print-grading", printGrading, "results"],
  ["calendar-export", calendarExport, "tools"], ["calendar-guide", calendarGuide, "calendar-export"],
  ["update-plan", updatePlan, "plan", "from-ucam"], ["review-plan", reviewPlan, "plan", "review"], ["print-plan", advisingSheet, "plan", "advising-sheet"],
  ["electives", electives, "plan"], ["plan-add", planAdd, "plan"],
  ["update-results", updateResults, "results", "from-ucam"], ["results-paste", resultsPaste, "update-results", "paste"], ["review-results", reviewResults, "results", "review"],
  ["course", course, "home"], ["prerequisite-map", prerequisiteMap, "catalog"], ["details-edit", detailsEdit, "course"],
  ["add", add, "course-data", "details-edit"], ["trash", trash, "course-data"],
  ["import-courses", importCourses, "course-data"], ["export-courses", exportPage, "course-data"],
  ["settings", settings, "home"], ["web-pages", webPages, "tools"], ["program", program, "settings"],
  ["course-data", courseData, "settings"], ["backup", backup, "settings"]
];

const SETUPS = [setupAdd, setupAdvisingSheet, setupBackup, setupCalendarExport, setupCalendarGuide, setupCatalog, setupCourseData, setupCourseFiles, setupPaper,
  setupClassEdit, setupCourse, setupPrerequisiteMap, setupDates, setupDetailsEdit, setupElectives, setupExams, setupFromUcam, setupHome, setupMyCourses, setupNext, setupOtherWays, setupPlan, setupPrintPages, setupProgram,
  setupResults, setupResultsExport, setupGradingExport, setupReview, setupSettings, setupTimetableImage, setupToday, setupTrash, setupWebPages, setupWeek];

function buildSelects() {
  for (const select of $$("[data-program-options]")) {
    select.replaceChildren(h("option", { value: "", text: select.dataset.emptyLabel }),
      ...PROGRAM_GROUPS.map(([group, programs]) =>
        h("optgroup", { label: group }, programs.map(([value, label]) => h("option", { value, text: label })))));
  }
  for (const select of $$("[data-slot-select]")) {
    select.replaceChildren(...[["", "Not set"], ["T1", "T1"], ["T2", "T2"], ["T3", "T3"], ["T4", "T4"]]
      .map(([value, text]) => h("option", { value, text })));
  }
}

/** Every page leads to Settings from the same place in its header. A wide tab has it in the menu. */
function addSettingsButtons() {
  for (const header of $$(".view:not([data-view='settings'], .drawer) > .header")) {
    // A phone has it in the menu of the page, when the page has one.
    const menu = $(".menu-list", header);
    if (menu) menu.insertBefore(h("button", { type: "button", class: "row to-settings phone-only", title: "Open extension settings", dataset: { open: "settings" }, text: "Settings" }), $(".is-danger", menu));
    header.append(h("button", { type: "button", class: "icon-btn to-settings", title: "Open extension settings", "aria-label": "Settings", dataset: { open: "settings" } }, icon("gear")));
  }
}

function setupNavigation() {
  document.addEventListener("click", event => {
    const target = event.target.closest("[data-open], [data-back]");
    if (!target) return;
    if (target.matches("[data-back]")) router.back();
    else if (target.closest("#side")) router.open(target.dataset.open);
    else if (target.matches(".to-settings")) router.goOnce("settings");
    else router.go(target.dataset.open);
  });
  $("#tabs").addEventListener("click", event => {
    const tab = event.target.closest("[data-tab]")?.dataset.tab;
    if (tab) router.go(tab);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (event.target.closest?.("#toast")) return;
    event.preventDefault();
    router.escape();
  });
}

/** What the background worker left for the popup it opens. Read once. */
async function take(key) {
  const { [key]: text } = await chrome.storage.session.get(key);
  if (text) await chrome.storage.session.remove(key);
  return text?.trim() ?? "";
}

/** The page to start on: the one that was asked for, the course that was looked up, a review that waits, or Home. */
async function openFirst() {
  const { name: view, params } = router.pageOf(location.hash.slice(1));
  const lookup = await take(LOOKUP_KEY); // text picked with "Decode course code" on a page
  if (lookup) {
    const code = codeInText(lookup, state.catalog, state.aliases);
    return code ? router.open("course", { code }) : router.open("home", { query: lookup });
  }
  if (view) return router.open(view, view === "calendar-guide" ? { downloaded: true } : params);
  // A review that needs a tab is offered on Home, so the popup does not open tabs by itself.
  const waiting = state.capture && "review-" + (state.capture.kind ?? "classes");
  if (waiting && !isTabPage(waiting)) return router.open(waiting);
  return router.open("home");
}

/** Keeps Next and the day right while the popup or a tab stays open. */
function followClock() {
  const refresh = () => { if (!document.hidden && ["home", "today", "week"].includes(router.current()?.name)) router.refresh(new Set()); };
  setInterval(refresh, 30000);
  document.addEventListener("visibilitychange", refresh);
}

/** The width of a scrollbar, for the headers of a browser tab, which stand above the part that scrolls. */
function measureScrollbar() {
  const box = h("div", { style: "position:fixed;visibility:hidden;width:50px;overflow-y:scroll;scrollbar-width:thin" });
  document.body.append(box);
  document.documentElement.style.setProperty("--scrollbar", box.offsetWidth - box.clientWidth + "px");
  box.remove();
}

async function start() {
  measureScrollbar();
  buildSelects();
  setupToast();
  addSettingsButtons();
  setupNavigation();
  for (const [name, view, parent, section] of PAGES) router.register(name, view, { parent, section });
  for (const setup of SETUPS) setup();
  setupChecks();
  setupInfo();
  setupMenus();
  setupQuickJump();

  await load();
  applyTheme(state.theme);
  subscribe(keys => {
    if (keys.has(KEYS.theme)) applyTheme(state.theme);
    if (keys.has(KEYS.allowedSites)) checkSite();
    router.refresh(keys);
  });
  await Promise.all([openFirst(), readSite()]);
  followClock();
}

start();
