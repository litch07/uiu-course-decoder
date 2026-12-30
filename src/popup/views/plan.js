// Plan: the usual exam days of the next trimester, and below them the planned courses. Add course (next.js) stands beside it, see BESIDE in router.js.
// The tabs My plan and Electives are on both pages. It always opens in a browser tab.
import { myPlan, planExamNews, planExamOmissions, planStatus } from "../../shared/plan-page.js";
import { KEYS } from "../../shared/storage.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, $$, h, icon } from "../dom.js";
import { goFrom, goOnce } from "../router.js";
import { save, state } from "../store.js";
import { courseCopy } from "../ui/course-copy.js";
import { requestRemove } from "../ui/my-courses.js";
import { renderMajorNote } from "../ui/major.js";
import { checksOf, lineNode } from "../ui/plan-rows.js";
import { showToast } from "../ui/toast.js";
import { datesCard } from "./wide-cards.js";

/** A course, at its end what to check, and the button that removes it. */
function plannedRow({ code, name, credits, examStatus, taken, known }) {
  const text = courseCopy(code, { name, credits, lines: [examStatus && h("span", { class: "hint plan-exam-status", text: examStatus })] });
  const status = planStatus(known ? checksOf(code) : [], taken);
  return h("li", { class: "plan-row" },
    known ? h("button", { type: "button", class: "row-copy", onclick: () => goFrom("plan", "course", { code }) }, text) : h("div", { class: "row-copy" }, text),
    status.length ? h("div", { class: "plan-status" }, status.map(lineNode)) : null,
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
  $("#planSheet").hidden = $("#planSheetPhone").hidden = !draft.length;
  $("#planRemoveAll").hidden = draft.length < 2;
  renderMajorNote("plan");
  renderExams(draft);
  $("#planEmpty").hidden = !!rows.length;
  $(".plan-list").hidden = !rows.length;
  $("#planRows").replaceChildren(...rows.map(plannedRow));
  $("#planListTitle").textContent = count || "Planned courses";
  $("#planNote").textContent = [note, "Complete registration in UCAM."].filter(Boolean).join(" ");
  $("#planMore").replaceChildren(...draft.length ? [] : [datesCard(state.calendar, ["registration", "final", "next-term", "classes-begin"])]);
}

export const plan = {
  enter: render,
  refresh: render
};

export function setupPlan() {
  for (const button of [$("#planAdd"), $("#planAddPhone")]) button.addEventListener("click", () => goFrom("plan", "plan-add"));
  for (const button of $$("[data-plan-tab]")) button.addEventListener("click", () => {
    if (button.hasAttribute("aria-current")) return;
    if (button.dataset.planTab === "electives") goFrom("plan", "electives", { tab: true });
    else goOnce("plan");
  });
  $("#planClearBtn").addEventListener("click", clearPlan);
  $("#planRemoveAll").addEventListener("click", () => requestRemove("", "draft"));
}
