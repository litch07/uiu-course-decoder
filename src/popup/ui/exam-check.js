// "Check UCAM for changes" on My exams: compares UIU's exam routines with the tentative exam days here, after a press only.
import { describeChanges, pendingExamOverrides, withExam } from "../../shared/catalog.js";
import { slotChanges } from "../../shared/exam-check.js";
import { checkText, liveText } from "../../shared/exam-page.js";
import { EXAM_REVIEW_KEY, MESSAGES } from "../../shared/storage.js";
import { $, h, icon, plural } from "../dom.js";
import { go } from "../router.js";
import { isMine, send, sendCatalogChange, state } from "../store.js";
import { review } from "./dialogs.js";
import { showToast } from "./toast.js";

/** Granted at the installation. Firefox lets people switch website access off. */
const ORIGINS = ["*://ucam.uiu.ac.bd/*", "*://docs.google.com/*"];

let busy = false;
let found = null; // what the last check found, see compareRoutines, until the student leaves the page
let error = "";
let redraw = () => {}; // draws the buttons of the page again

const button = (text, run, main = false) =>
  h("button", { type: "button", class: "btn btn-small " + (main ? "btn-primary" : "btn-secondary"), disabled: busy, onclick: run }, text);

/** Something waits for the student. Its button is the main one of the page then. */
export const hasChanges = () => !!found?.changes.length;
/** Not only courses whose exam the student edited: those are chosen one by one in the review. */
const canUpdate = () => found.changes.some(({ own }) => !own);

function render() {
  $("#examCheckBtn").disabled = busy;
  $("#examCheckBtn").textContent = busy ? "Checking…" : "Check UCAM for changes";
  const box = $("#examCheck");
  const waits = hasChanges();
  const live = liveText(pendingExamOverrides(state.layers.live));
  $("#examOverrideLink").hidden = !live;
  $("#examOverrideSummary").textContent = live;
  box.className = error ? "note is-error" : waits ? "note load-note" : "";
  if (waits) {
    const { title, text } = checkText(found, isMine);
    box.replaceChildren(h("div", { class: "note-copy" }, h("p", {}, h("strong", { text: title }), h("br"), text),
      h("div", { class: "load-actions" }, canUpdate() && button("Update exam slots", () => update().catch(fail), true), button("Review", showChanges, !canUpdate()))));
  } else if (found && !error) {
    const { title, text } = checkText(found, isMine);
    box.className = "note check-result" + (found.failed ? " is-warning" : "");
    box.replaceChildren(icon(found.failed ? "alert" : found.read ? "check" : "about"),
      h("p", {}, h("strong", { text: title }), text && " " + text));
  } else {
    box.replaceChildren(...(error ? [h("p", { text: error })] : []));
  }
  redraw();
}

function fail({ message }) {
  error = message;
  render();
}

/** Keep permission requests in the click, but let a combined check compare against the updated catalog. */
export async function checkUcamExamSlots(after = Promise.resolve()) {
  const access = chrome.permissions.request({ origins: ORIGINS }).catch(() => true);
  if (!await access) throw new Error("The browser did not allow reading UCAM and Google Sheets. Allow it, then try again.");
  await after;
  return send({ type: MESSAGES.checkExams });
}

/** Drop changes already applied from another view or tab and check whether they are now personal edits. */
export function pendingExamChanges(result) {
  return result.changes.length
    ? { ...result, changes: slotChanges(result.changes.map(({ code, now }) => [code, now]), state.layers) }
    : result;
}

/** chosen: courses whose exam the student edited and wants to replace. */
async function applyExamChanges(result, chosen = []) {
  const { term, changes } = result;
  const isWanted = ({ code, own }) => !own || chosen.includes(code);
  const wanted = changes.filter(isWanted);
  const { codes } = wanted.length ? await sendCatalogChange({ type: MESSAGES.saveExamSlots, term, changes: wanted }) : { codes: [] };
  const remaining = pendingExamChanges(result);
  return { remaining, count: codes.length };
}

function finishExamsUpdate({ remaining, count }) {
  found = remaining.changes.length ? remaining : null;
  render();
  showToast(count ? `${plural(count, "exam slot")} updated from UCAM` : "Your exam slots already match UCAM", "success");
}

async function update() {
  finishExamsUpdate(await applyExamChanges(pendingExamChanges(found)));
}

export async function reviewExamChanges(result, onUpdate) {
  const pending = pendingExamChanges(result);
  const toUpdate = pending.changes.filter(({ code }) => state.catalog[code]).map(({ code, now, own }) => {
    const course = state.catalog[code];
    const previous = state.layers.live.slots[code]?.own;
    const before = previous ? withExam(course, previous) : course;
    const incoming = withExam(course, now);
    return { code, own, incoming, changes: describeChanges(before, incoming) };
  });
  await review({ toUpdate }, "exams", async chosen => onUpdate(await applyExamChanges(pending, chosen)));
}

const showChanges = () => reviewExamChanges(found, finishExamsUpdate);

/** The strip on UCAM's exam routine page sent the student here with what it found. */
export async function reviewFromPage() {
  const { [EXAM_REVIEW_KEY]: waiting } = await chrome.storage.session.get(EXAM_REVIEW_KEY);
  if (!waiting?.changes?.length) return;
  await chrome.storage.session.remove(EXAM_REVIEW_KEY);
  const result = pendingExamChanges(waiting);
  if (!result.changes.length) return showToast("Your exam slots already match UCAM", "success");
  found = result;
  render();
  $("#examCheck").closest("details")?.setAttribute("open", "");
  await showChanges();
}

async function check() {
  if (busy) return;
  const request = checkUcamExamSlots();
  busy = true;
  error = "";
  found = null;
  render();
  try {
    found = await request;
  } catch (problem) {
    error = problem.message;
  }
  busy = false;
  render();
  // Its group can be closed while the check runs. The answer is to be seen.
  $("#examCheck").closest("details")?.setAttribute("open", "");
  // The button was off meanwhile, which takes the focus away.
  if (document.activeElement === document.body) $("#examCheckBtn").focus({ preventScroll: true });
}

/** The page was opened again. */
export function resetExamCheck() {
  found = null;
  error = "";
  render();
}

export const renderExamCheck = render;

export function setupExamCheck(changed) {
  redraw = changed;
  $("#examCheckBtn").addEventListener("click", check);
  $("#examOverrideBtn").addEventListener("click", () => go("course-data", { at: "#liveExams" }));
}
