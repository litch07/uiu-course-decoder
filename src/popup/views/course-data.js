// Course data: the last check and update, the student's own changes, files, and suggestions for everyone.
import { liveSlotsNote, liveSlotsText, myChanges, timeAgo, trashLine, updateCounts } from "../../shared/catalog-page.js";
import { examLabel } from "../../shared/plan.js";
import { CATALOG_FILE } from "../../shared/data-feed.js";
import { buildCourseReport, reportUrl } from "../../shared/report.js";
import { resetPlan, resetResult } from "../../shared/review.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, $$, h, plural } from "../dom.js";
import { courseName, send, state } from "../store.js";
import { showToast } from "../ui/toast.js";
import { confirm, review } from "../ui/dialogs.js";
import { drawFolds, fold, openFolds } from "../ui/folds.js";
import { renderChecks, showUpdate, undoUpdate } from "../ui/update.js";
import { courseRow } from "./course.js";

let result = null; // what the last reset did, until the student closes it or leaves the page

function renderUpdate() {
  const last = state.backup;
  $("#lastUpdate").hidden = !last;
  $("#undoneHint").hidden = !!last || !state.feed.undone[CATALOG_FILE];
  if (last) $("#lastUpdateText").textContent = [`Last update ${timeAgo(last.appliedAt)}`, updateCounts(last)].filter(Boolean).join(": ");
  $("#liveExamsText").textContent = liveSlotsText(state.layers.live);
  $("#liveExamsNote").textContent = liveSlotsNote(state.layers.live);
  const slots = Object.entries(state.layers.live.slots).sort(([first], [second]) => first.localeCompare(second, undefined, { numeric: true }));
  $("#liveExams").hidden = !slots.length;
  const label = pair => examLabel(...pair) || "No exam slot listed";
  $("#examOverrideList").replaceChildren(...slots.map(([code, { was, now, own }]) =>
    h("li", { class: "exam-override" },
      h("div", { class: "exam-override-copy" },
        h("strong", { text: [code, courseName(code)].filter(Boolean).join(" · ") }),
        h("dl", {},
          h("div", {}, h("dt", { text: own ? "Your edit" : "Catalog" }), h("dd", { text: label(own ?? was) })),
          h("div", {}, h("dt", { text: "UCAM" }), h("dd", { text: label(now) })))),
      h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-label": "Revert UCAM slot for " + code,
        text: "Revert", onclick: () => revertExams(code).catch(revertError) }))));
  $("#revertExamsBtn").hidden = slots.length < 2;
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
  $("#resetText").textContent = `${plural(count, "course")} back to the catalog version. Courses you added stay.`;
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
  renderResult(open);
  renderMine(open);
}

async function revertExams(code) {
  const desc = code && state.layers.live.slots[code]?.own
    ? "Your previous exam slot edit will apply again."
    : code ? "The catalog exam slot will apply again." : "Catalog exam slots and your previous exam slot edits will apply again.";
  if (!await confirm({ title: code ? `Revert the UCAM slot for ${code}?` : "Revert all UCAM exam slots?", desc, confirmLabel: "Revert" })) return;
  await send({ type: MESSAGES.revertExamSlots, ...(code && { code }) });
  renderUpdate();
  ($("#examOverrideList button") ?? $("#updatesTitle")).focus({ preventScroll: true });
  showToast(code ? `Reverted the UCAM slot for ${code}.` : "Reverted all UCAM exam slots.", "success");
}

const revertError = error => showToast(error.message, "error");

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
  $("#showUpdateBtn").addEventListener("click", showUpdate);
  $("#undoUpdateBtn").addEventListener("click", undoUpdate);
  $("#revertExamsBtn").addEventListener("click", () => revertExams().catch(revertError));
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
