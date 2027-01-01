// Plan: the usual exam days of the next trimester, and below them the planned courses. Add course (next.js) stands beside it, see BESIDE in router.js.
// The tabs My plan and Electives are on both pages. It always opens in a browser tab.
// On a phone a search on the page adds courses; in a wide tab the button Add course opens the drawer.
import { myPlan, planExamNews, planExamOmissions, planStatus, programScope } from "../../shared/plan-page.js";
import { programLine } from "../../shared/programs.js";
import { KEYS } from "../../shared/storage.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, $$, h, icon } from "../dom.js";
import { goFrom, goOnce } from "../router.js";
import { save, state } from "../store.js";
import { courseCopy } from "../ui/course-copy.js";
import { courseSearch } from "../ui/course-search.js";
import { requestAdd, requestRemove } from "../ui/my-courses.js";
import { exportButton } from "../ui/paper.js";
import { renderMajorNote } from "../ui/major.js";
import { checksOf, lineNode } from "../ui/plan-rows.js";
import { showToast } from "../ui/toast.js";
import { addableRow } from "./next.js";
import { datesCard } from "./wide-cards.js";

let search;

/** A search result. After the course is added, its row is gone and the focus goes back to the search. */
const foundRow = (code, query) => addableRow(code, query, async () => {
  if (await requestAdd(code, "draft")) $("#planSearch").focus();
});

/** A course, at its end what to check, and the button that removes it. */
function plannedRow({ code, name, credits, examStatus, taken, known }) {
  const text = courseCopy(code, { name, credits, lines: [examStatus && h("span", { class: "hint plan-exam-status", text: examStatus })] });
  const checks = known ? checksOf(code) : [];
  const status = planStatus(checks, taken).map(lineNode);
  // In a wide tab the table of exam days stands beside the list. On a phone it is below, so the row says it too.
  const days = checks.filter(({ why }) => why === "clash" || why === "day").map(lineNode);
  for (const line of days) line.classList.add("phone-only");
  return h("li", { class: "plan-row" },
    known ? h("button", { type: "button", class: "row-copy", onclick: () => goFrom("plan", "course", { code }) }, text) : h("div", { class: "row-copy" }, text),
    days.length || status.length ? h("div", { class: "plan-status" + (status.length ? "" : " phone-only") }, days, status) : null,
    h("button", { type: "button", class: "icon-btn", title: `Remove ${code} from My plan`, "aria-label": `Remove ${code} from My plan`, onclick: () => requestRemove(code, "draft") }, icon("x")));
}

function examRows({ day, clash, exams }) {
  if (!exams.length) return [h("tr", { class: "is-free" },
    h("th", { scope: "row", text: day }), h("td", { colspan: 2, text: "No exam" }))];
  return exams.map(({ code, slot }) => {
    // A third exam on a clash day may be in a different slot or have no slot yet.
    const sameSlot = clash && slot && exams.some(other => other.code !== code && other.slot === slot);
    const kind = sameSlot ? "is-clash" : exams.length > 1 ? "is-full" : "";
    return h("tr", { class: kind },
      h("th", { scope: "row", text: day }),
      h("td", {}, slot ? h("span", { class: "tag", text: slot }) : "—"),
      h("td", {}, code, sameSlot ? h("span", { class: "clash-label", text: "Clash" }) : null));
  });
}

/** Summarize the most serious issue above the table and highlight the affected rows. */
function renderExams(codes) {
  const { kind, title, days } = planExamNews(codes, state.catalog);
  const { unlisted, noCentral } = planExamOmissions(codes, state.catalog);
  $("#planExams").hidden = !codes.length;
  $("#planExams").className = "exam-banner" + (kind ? " is-" + kind : "");
  $("#planExamsTitle").textContent = title || "Tentative exam days";
  $("#planExamDays").closest("table").hidden = !days.length;
  $("#planExamDays").replaceChildren(...days.flatMap(examRows));
  const groups = [["No tentative time", unlisted], ["No central exam", noCentral]].filter(([, items]) => items.length);
  $("#planExamsNote").replaceChildren(
    ...groups.length ? [h("dl", { class: "plan-exam-omissions" }, groups.map(([label, items]) => h("div", {},
      h("dt", { text: label }), h("dd", {}, h("ul", { role: "list" }, items.map(code => h("li", { text: code })))))))] : [],
    h("p", { text: groups.length ? "Courses without a listed day or a central exam stay off the grid. UIU can still change the days."
      : "UIU can still change the days." }));
}

/** The classes of the planned trimester are saved, so the plan has done its work. */
async function clearPlan() {
  const before = state.plan;
  await save({ [KEYS.draftCourses]: null });
  showToast("Your plan is cleared.", "info", { label: "Undo", run: () => save({ [KEYS.draftCourses]: before }) });
}

function render() {
  const { draft, catalog, plan: { courses } } = state;
  const { count, note, rows } = myPlan(draft, catalog, courses);
  $("#planTitle").textContent = "Plan for " + termName(plannedTerm(state.plan.term));
  $("#planRegistered").hidden = !draft.length || !state.plan.term || state.plan.term !== state.records.term || !state.mine.length;
  $("#planRegisteredText").textContent = `You are registered for ${termName(state.plan.term)}. Clear this plan?`;
  showPlanHeader();
  $("#planSubtitle").textContent = planSubtitle();
  // The empty plan has Import in its card.
  $('[data-view="plan"] [data-plan-import]').hidden = !draft.length;
  renderMajorNote("plan");
  renderExams(draft);
  $("#planEmpty").hidden = !!rows.length;
  $("#planSuggest").hidden = !rows.length; // Add course opens the same page
  $("#planList").hidden = !rows.length;
  $("#planRows").replaceChildren(...rows.map(plannedRow));
  $("#planListTitle").textContent = count || "Planned courses";
  $("#planNote").textContent = [note, "Complete registration in UCAM."].filter(Boolean).join(" ");
  $("#planMore").replaceChildren(...draft.length ? [] : [datesCard(state.calendar, ["registration", "final", "next-term", "classes-begin"])]);
  search.render();
}

/** The line below the title, the same on both tabs. */
export const planSubtitle = () => programLine(state.programs[state.profile.program] && state.profile.program, state.record.batch || state.profile.batch)
  || "Courses for your next trimester";

/** The header of both tabs: Export and Clear plan need a course. */
export function showPlanHeader() {
  for (const row of $$("[data-needs-plan]")) row.hidden = !state.draft.length;
}

export const plan = {
  enter(params, saved) {
    search.narrow();
    search.set(saved?.query ?? "");
    render();
  },
  save: () => ({ query: search.query() }),
  refresh: render,
  escape() {
    if (!search.escape()) return false;
    $("#planSearch").focus();
    return true;
  }
};

export function setupPlan() {
  for (const view of ["plan", "electives"]) exportButton(`#${view}Paper`, "my plan", "print-plan", { compact: `#${view}ExportCompact` });
  search = courseSearch("draft", { name: "plan", row: foundRow, shown: 12,
    scope: () => programScope(state.programs[state.profile.program]),
    // The results stand in place of the plan.
    onChange: query => $("#planBody").classList.toggle("is-searching", !!query) });
  for (const button of [$("#planAdd"), $("#planAddEmpty"), $("#planSuggest")]) button.addEventListener("click", () => goFrom("plan", "plan-add"));
  for (const button of $$("[data-plan-tab]")) button.addEventListener("click", () => {
    if (button.hasAttribute("aria-current")) return;
    if (button.dataset.planTab === "electives") goFrom("plan", "electives", { tab: true });
    else goOnce("plan");
  });
  $("#planClearBtn").addEventListener("click", clearPlan);
  for (const button of $$("[data-plan-clear]")) button.addEventListener("click", () => requestRemove("", "draft"));
}
