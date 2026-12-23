// Load Plan next from UCAM's Pre Advising page: read the taken courses, then review them before they are saved.
import { normalizeCourse } from "../../shared/catalog.js";
import { mergeTaken } from "../../shared/course-plan.js";
import { creditSummary, examClashes, examLabel } from "../../shared/plan.js";
import { KEYS } from "../../shared/storage.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { isPreAdvising } from "../../shared/ucam-page.js";
import { $, creditText, h, plural } from "../dom.js";
import { back } from "../router.js";
import { save, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";
import { openUcam, readUcam } from "../ui/ucam.js";

const PROBLEMS = {
  "no-access": "Allow access to UCAM to load your courses, or add them by search in Plan next.",
  "not-open": "UCAM is not open. Press Open UCAM, sign in, open Registration, Registration, Pre Advising (New course), then press Load.",
  "signed-out": "Sign in to UCAM first, then press Load again.",
  "other-page": "In UCAM, open Registration, Registration, Pre Advising (New course). Then press Load again.",
  empty: "UCAM shows no taken courses. The page may be closed outside pre-advising. Your plan here is unchanged.",
  failed: "Could not read the UCAM page. Reload it and try again."
};

let taken = null; // { term, courses } while the review is open
let saving = false;

function fail(text) {
  $("#planMsg").textContent = text;
  $("#planMsg").hidden = !text;
}

const merged = () => mergeTaken(state.plan, taken, { removeMissing: $("#planRemove").checked });

function showReview(value) {
  // Without a term on the page, pre-advising is for the trimester after this one.
  taken = { ...value, term: value.term || plannedTerm() };
  $("#planRemove").checked = false;
  render();
}

function closeReview() {
  taken = null;
  if (state.capture) save({ [KEYS.pendingImport]: null });
  render();
}

function notes({ plan, replaces }) {
  const unknown = plan.order.filter(code => !state.catalog[code]);
  return [
    replaces && `This replaces your ${termName(replaces)} plan with ${termName(plan.term)}.`,
    ...examClashes(plan.order, state.catalog).map(({ day, slot, courses }) => `Exam clash on ${examLabel(day, slot)}: ${courses.join(", ")}.`),
    unknown.length && `Not in the course catalog: ${unknown.join(", ")}. The title and credits from UCAM are kept.`
  ].filter(Boolean);
}

function courseCard({ code, title, credits, status }) {
  const course = normalizeCourse(state.catalog[code]);
  return h("article", { class: "card import-card" },
    h("div", { class: "import-card-top" }, h("strong", { text: code }),
      h("span", { class: "credit-chip", text: creditText(course.credits ?? credits, "Credits not listed") }),
      h("span", { class: "import-status " + (status === "new" ? "add" : ""), text: status === "new" ? "New" : "Already planned" })),
    h("p", { class: "import-name", text: course.name || title }));
}

function render() {
  $("#planStart").hidden = !!taken;
  $("#planReview").hidden = $("#planActionsBar").hidden = !taken;
  if (!taken) { $("#planImportSubtitle").textContent = "Reads the courses you took in Pre Advising"; return; }
  const result = merged();
  const { plan, courses, missing } = result;
  $("#planImportSubtitle").textContent = [termName(plan.term), plural(plan.order.length, "course"),
    creditSummary(plan.order, state.catalog, plan.courses).label].join(" · ");
  $("#planNotes").replaceChildren(...notes(result).map(text => h("p", { class: "import-note warn", text })));
  $("#planList").replaceChildren(...courses.map(courseCard));
  $("#planRemoveRow").hidden = !missing.length;
  $("#planRemoveText").textContent = `Remove ${missing.join(", ")}, not taken in UCAM`;
}

async function load() {
  fail("");
  const page = await readUcam("readTaken", isPreAdvising);
  if (page.status === "ok") showReview(page);
  else fail(PROBLEMS[page.status] ?? PROBLEMS.failed);
}

async function saveReview() {
  if (saving) return;
  saving = true;
  try {
    const previous = state.plan;
    const { plan } = merged();
    await save({ [KEYS.draftCourses]: plan });
    closeReview();
    await back({ tab: "draft" });
    showToast(plural(plan.order.length, "course") + " in your plan", "success", { label: "Undo", run: async () => {
      try {
        await save({ [KEYS.draftCourses]: previous });
        showToast("Your earlier plan is back", "success");
      } catch { showToast("Could not undo. Try again.", "error"); }
    } });
  } catch { showToast("Could not save your plan. Try again.", "error"); } finally { saving = false; }
}

const captured = () => state.capture?.kind === "plan" ? state.capture : null;

export const planImport = {
  enter() {
    taken = null;
    fail("");
    render();
    if (captured()) showReview(captured());
  },
  leave() { if (taken) closeReview(); },
  async canLeave() {
    if (!taken || saving) return true;
    return confirm({ title: "Leave without saving?", desc: "Your plan is not saved yet.", confirmLabel: "Leave", cancelLabel: "Keep reviewing" });
  },
  refresh(keys) {
    if (keys.has(KEYS.pendingImport) && captured()) showReview(captured());
    else if (taken) render();
  },
  escape() {
    if (!taken) return false;
    closeReview();
    return true;
  }
};

export function setupPlanImport() {
  $("#planOpenBtn").addEventListener("click", () => openUcam(isPreAdvising));
  $("#planLoadBtn").addEventListener("click", load);
  $("#planRemove").addEventListener("change", render);
  $("#planBackBtn").addEventListener("click", closeReview);
  $("#planSaveBtn").addEventListener("click", saveReview);
}
