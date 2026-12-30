// "Check UCAM for changes" on My exams: compares UIU's exam routines with the tentative exam days here, after a press only.
import { describeChanges, withExam } from "../../shared/catalog.js";
import { checkText, liveText } from "../../shared/exam-page.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, h, icon, plural } from "../dom.js";
import { go } from "../router.js";
import { isMine, send, state } from "../store.js";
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
  const live = liveText(state.layers.live);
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

/** chosen: courses whose exam the student edited and wants to replace. The others of that kind stay in the message. */
async function update(chosen = []) {
  const { term, changes } = found;
  const isWanted = ({ code, own }) => !own || chosen.includes(code);
  const { codes } = await send({ type: MESSAGES.saveExamSlots, term, changes: changes.filter(isWanted) });
  const left = changes.filter(change => !isWanted(change));
  found = left.length ? { ...found, changes: left } : null;
  render();
  showToast(codes.length ? `${plural(codes.length, "exam slot")} updated from UCAM` : "Your exam slots already match UCAM", "success");
}

async function showChanges() {
  const toUpdate = found.changes.filter(({ code }) => state.catalog[code]).map(({ code, now, own }) => {
    const incoming = withExam(state.catalog[code], now);
    return { code, own, incoming, changes: describeChanges(state.catalog[code], incoming) };
  });
  await review({ toUpdate }, "exams", update);
}

async function check() {
  if (busy) return;
  // Asked for straight from the click: the browser only shows its question then.
  const access = chrome.permissions.request({ origins: ORIGINS }).catch(() => true);
  busy = true;
  error = "";
  found = null;
  render();
  try {
    if (!await access) throw new Error("The browser did not allow reading UCAM and Google Sheets. Allow it, then try again.");
    found = await send({ type: MESSAGES.checkExams });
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
