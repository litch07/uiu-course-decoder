// The strip on UCAM's exam routine page. It only shows when a slot there differs from what the student sees in the extension.
// The background worker loads and compares the routines, see background/exam-check.js. A press opens the review in My exams.
import { examPair, samePair } from "../shared/catalog.js";
import { slotStrip } from "../shared/exam-page.js";
import { MESSAGES } from "../shared/storage.js";
import { buildStrip, element, fillStrip, textButton } from "./page-bar.js";
import { resolve, settings } from "./state.js";

const ID = "cce-exam-slots";
const PROBLEMS = { failed: ["Could not open the review.", "Nothing was changed."], gone: ["", "The extension was updated."] };

let bar = null;
let shown = "";          // what the strip says now
let wanted = false;      // the website is on
let found = null;        // what the check found, see compareRoutines
let isChecked = false;   // one check for each time the page is opened
let isBusy = false;
let problem = "";        // "failed" or "gone"

const send = message => chrome.runtime.sendMessage(message);
const isMine = code => !!settings.records[code] || settings.planned.includes(code);

/** The slot on the page is not the one the student sees. A course they removed meanwhile does not count. */
function differs({ code, now }) {
  const course = resolve(code);
  return !!course && !samePair(examPair(course), now);
}
const left = () => found.changes.filter(differs);

function removeStrip() {
  document.getElementById(ID)?.remove();
  bar = null;
  shown = "";
}

function dismiss() {
  found = null;
  removeStrip();
}

async function review() {
  if (isBusy) return;
  isBusy = true;
  problem = "";
  draw();
  try {
    if (!(await send({ type: MESSAGES.reviewExamSlots, found: { ...found, changes: left() } }))?.ok) throw new Error("Not opened");
  } catch {
    problem = chrome.runtime?.id ? "failed" : "gone";
  }
  isBusy = false;
  draw();
}

function draw() {
  // Once the slots are taken over in the extension nothing differs any more.
  const changes = wanted && found ? left() : [];
  if (!changes.length) return removeStrip();
  // With My courses switched off for websites, the page does not say which courses are the student's.
  const { title, text } = slotStrip(changes, settings.markMyCourses ? isMine : null);
  const view = JSON.stringify([title, text, isBusy, problem]);
  if (bar?.isConnected && view === shown) return;
  if (!bar?.isConnected) {
    removeStrip();
    bar = buildStrip(ID);
    document.body.prepend(bar);
  }
  shown = view;
  const [strong, line] = PROBLEMS[problem] ?? [title, text];
  fillStrip(bar, problem ? "warning" : "app", [...(strong ? [element("strong", "", strong), " "] : []), line],
    problem === "gone" ? [textButton("Reload page", () => location.reload(), true)]
      : [textButton("Dismiss", dismiss), textButton(problem ? "Try again" : "Review exam slots", review, true)]);
  if (isBusy) bar.setAttribute("aria-busy", "true");
  else bar.removeAttribute("aria-busy");
}

export function removeExamStrip() {
  wanted = false;
  removeStrip();
}

/** Safe to call again: the page is checked once, and the strip follows what changes in the extension. */
export async function showExamStrip() {
  wanted = true;
  draw();
  if (isChecked) return;
  isChecked = true;
  // A page without news says nothing, and neither does a check that did not work: My exams has the button for it.
  const result = await send({ type: MESSAGES.checkExams }).catch(() => null);
  if (!result?.ok || !result.changes.length) return;
  found = result;
  draw();
}
