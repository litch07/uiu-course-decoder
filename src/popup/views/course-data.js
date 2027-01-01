// Course data: the last check and update, the student's own changes, files, and suggestions for everyone.
import { canUseCatalogSlot, pendingExamOverrides } from "../../shared/catalog.js";
import { liveSlotsNote, liveSlotsText, myChanges, timeAgo, trashLine, updateCounts } from "../../shared/catalog-page.js";
import { examLabel } from "../../shared/plan.js";
import { CATALOG_FILE } from "../../shared/data-feed.js";
import { buildCourseReport, reportUrl } from "../../shared/report.js";
import { resetPlan, resetResult } from "../../shared/review.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, $$, h, plural } from "../dom.js";
import { courseName, send, sendCatalogChange, state } from "../store.js";
import { showToast } from "../ui/toast.js";
import { confirm, review } from "../ui/dialogs.js";
import { drawFolds, fold, openFolds } from "../ui/folds.js";
import { renderChecks, setupCourseDataChecks, showUpdate, undoUpdate } from "../ui/update.js";
import { courseRow } from "./course.js";

const label = pair => examLabel(...pair) || "No exam slot listed";
const slotFact = (name, pair) => h("div", {}, h("dt", { text: name }), h("dd", { text: label(pair) }));
const CATALOG_SLOT_HELP = "Clears only your exam slot edit and removes this override. Other edits stay.";
let result = null; // what the last reset did, until the student closes it or leaves the page

function renderUpdate() {
  const last = state.backup;
  $("#lastUpdate").hidden = !last;
  $("#undoneHint").hidden = !!last || !state.feed.undone[CATALOG_FILE];
  if (last) $("#lastUpdateText").textContent = [`Last update ${timeAgo(last.appliedAt)}`, updateCounts(last)].filter(Boolean).join(": ");
  const pending = pendingExamOverrides(state.layers.live);
  $("#liveExamsText").textContent = liveSlotsText(pending);
  $("#liveExamsNote").textContent = liveSlotsNote(pending);
  const slots = Object.entries(pending.slots).sort(([first], [second]) => first.localeCompare(second, undefined, { numeric: true }));
  $("#liveExams").hidden = !slots.length;
  $("#examOverrideList").replaceChildren(...slots.map(([code, { was, now, own }]) => {
    const canUseCatalog = canUseCatalogSlot(state.layers, code);
    const hintId = "catalog-slot-help-" + code.replaceAll(" ", "-");
    return h("li", { class: "exam-override" },
      h("div", { class: "exam-override-copy" },
        h("strong", { text: [code, courseName(code)].filter(Boolean).join(" · ") }),
        h("dl", {},
          slotFact(own ? "Your edit" : "Catalog", own ?? was), slotFact("UCAM", now))),
      h("div", { class: "exam-override-actions" },
        h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-label": "Revert UCAM slot for " + code,
          text: "Revert", onclick: () => revertExams(code).catch(slotError) }),
        canUseCatalog && h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-describedby": hintId,
          "aria-label": "Use catalog slot for " + code, text: "Use catalog slot", onclick: () => useCatalogSlot(code).catch(slotError) })),
      canUseCatalog && h("p", { class: "hint exam-override-help", id: hintId, text: CATALOG_SLOT_HELP }));
  }));
  $("#revertExamsBtn").hidden = slots.length < 2;
}

/** Exam slots the catalog changed while the student has their own. Theirs stays until they choose here. */
function renderSlotReview() {
  const slots = state.slotReviews;
  $("#slotReview").hidden = !slots.length;
  $("#slotReviewList").replaceChildren(...slots.map(({ code, own, published }) => h("li", { class: "exam-override" },
    h("div", { class: "exam-override-copy" },
      h("strong", { text: [code, courseName(code)].filter(Boolean).join(" · ") }),
      h("dl", {}, slotFact("Yours, in use", own), slotFact("Catalog", published))),
    h("div", { class: "exam-override-actions" },
      h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-label": "Keep my slot for " + code, text: "Keep my slot",
        onclick: () => decideSlot({ type: MESSAGES.keepOwnSlot, code }, `Your exam slot for ${code} stays.`).catch(slotError) }),
      h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-label": "Use catalog slot for " + code, text: "Use catalog slot",
        onclick: () => decideSlot({ type: MESSAGES.useCatalogSlot, code, published }, `Using the catalog slot for ${code}. Other edits stay.`).catch(slotError) })))));
}

async function decideSlot(message, done) {
  await sendCatalogChange(message);
  ($("#slotReviewList button") ?? $("#updatesTitle")).focus({ preventScroll: true });
  showToast(done, "success");
}

function renderMine(open = null) {
  const { added, edited, trash } = myChanges(state.layers);
  const { count } = resetPlan(state.layers);
  const list = (key, title, codes) => codes.length > 0 && fold(key, title, plural(codes.length, "course"), ...codes.map(code => courseRow(code, { start: "" })));
  drawFolds($("#mineFolds"), [list("added", "Added by me", added), list("edited", "Edited by me", edited)], open);
  const { title, next } = trashLine(trash.length);
  $("#trashName").textContent = title;
  $("#trashText").textContent = next;
  $("#resetRow").hidden = !count;
  $("#resetText").textContent = `Remove your edits from ${plural(count, "course")}. Courses you added stay.`;
}

/** open: the open groups of the page, or null to keep them */
function renderResult(open = null) {
  $("#resetResult").hidden = !result;
  if (!result) return $("#resetFolds").replaceChildren();
  $("#resetTitle").textContent = `${plural(result.count, "course")} ${result.count === 1 ? "is" : "are"} back to the catalog version`;
  drawFolds($("#resetFolds"), result.groups.map(({ key, title, courses }) =>
    fold(key, title, plural(courses.length, "course"), ...courses.map(({ code, note }) => courseRow(code, { note, start: "" })))), open);
}

function render(open) {
  renderChecks();
  renderUpdate();
  renderSlotReview();
  renderResult(open);
  renderMine(open);
}

async function revertExams(code) {
  const restoresEdit = code && state.layers.live.slots[code]?.own;
  const desc = code
    ? restoresEdit ? "Your previous exam slot edit will apply again and stay under Edited by me."
      : "The catalog exam slot will apply again. Your personal edits stay."
    : "Each course goes back to your previous slot edit or the catalog slot. Your personal edits stay.";
  if (!await confirm({ title: code ? `Revert the UCAM slot for ${code}?` : "Revert all UCAM overrides?", desc, confirmLabel: "Revert" })) return;
  await sendCatalogChange({ type: MESSAGES.revertExamSlots, ...(code && { code }) });
  ($("#examOverrideList button") ?? $("#updatesTitle")).focus({ preventScroll: true });
  showToast(code ? restoresEdit ? `Restored your exam slot edit for ${code}.` : `Reverted the UCAM slot for ${code}.`
    : "Reverted all UCAM overrides. Your edits stay.", "success");
}

async function useCatalogSlot(code) {
  if (!await confirm({ title: `Use the catalog slot for ${code}?`, desc: CATALOG_SLOT_HELP, confirmLabel: "Use catalog slot" })) return;
  await sendCatalogChange({ type: MESSAGES.useCatalogSlot, code });
  ($("#examOverrideList button") ?? $("#updatesTitle")).focus({ preventScroll: true });
  showToast(`Using the catalog slot for ${code}. Other edits stay.`, "success");
}

const slotError = error => showToast(error.message, "error");

async function resetChanges() {
  const plan = resetPlan(state.layers);
  if (!plan.count) return;
  const done = await review(plan.diff, "reset", () => send({ type: MESSAGES.resetCatalog, revision: plan.revision, revertedCodes: plan.revertedCodes }));
  if (!done) return;
  result = resetResult(plan);
  renderResult(result.groups.map(({ key }) => key));
  $("#resetTitle").focus({ preventScroll: true });
  $("#resetResult").scrollIntoView();
}

export const courseData = {
  enter(params, saved) {
    result = saved?.result ?? null;
    render(saved?.open ?? []);
  },
  save: () => ({ open: [...openFolds($("#resetFolds")), ...openFolds($("#mineFolds"))], result }),
  refresh: () => render()
};

export function setupCourseData() {
  setupCourseDataChecks();
  $("#showUpdateBtn").addEventListener("click", showUpdate);
  $("#undoUpdateBtn").addEventListener("click", undoUpdate);
  $("#revertExamsBtn").addEventListener("click", () => revertExams().catch(slotError));
  $("#resetRow").addEventListener("click", resetChanges);
  $("#resetClose").addEventListener("click", () => {
    result = null;
    renderResult();
    $("#mineTitle").focus({ preventScroll: true });
  });
  for (const button of $$("[data-contribute]")) {
    button.addEventListener("click", () => chrome.tabs.create({ url: reportUrl(buildCourseReport(button.dataset.contribute)) }));
  }
}
