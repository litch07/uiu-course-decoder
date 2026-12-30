// The strip on UCAM's exam routine page. It only shows when a slot there differs from what the student sees in the extension.
// The background worker loads and compares the routines, see background/exam-check.js. Nothing changes before a press.
import { examPair, samePair } from "../shared/catalog.js";
import { slotReview, slotStrip } from "../shared/exam-page.js";
import { MESSAGES } from "../shared/storage.js";
import { buildStrip, element, fillStrip, textButton } from "./page-bar.js";
import { resolve, settings } from "./state.js";

const ID = "cce-exam-slots";
const LIST_ID = "cce-exam-slots-list";
const PROBLEMS = { failed: ["Could not update.", "Nothing was changed."], gone: ["", "The extension was updated."] };

let bar = null;
let shown = "";          // what the strip says now
let wanted = false;      // the website is on
let found = null;        // what the check found, see compareRoutines
let isChecked = false;   // one check for each time the page is opened
let updated = new Set(); // the courses that were updated from here
let ticked = new Set();  // courses whose exam the student edited and wants to replace
let isOpen = false;      // the review is open
let isBusy = false;
let problem = "";        // "failed" or "gone"

const send = message => chrome.runtime.sendMessage(message);
const isMine = code => !!settings.records[code] || settings.planned.includes(code);

/** The slot on the page is not the one the student sees. A course they removed meanwhile does not count. */
function differs({ code, now }) {
  const course = resolve(code);
  return !!course && !samePair(examPair(course), now);
}
const left = () => found.changes.filter(change => !updated.has(change.code) && differs(change));
const chosen = () => left().filter(({ code, own }) => !own || ticked.has(code));

function removeStrip() {
  document.getElementById(ID)?.remove();
  bar = null;
  shown = "";
}

function dismiss() {
  found = null;
  updated = new Set();
  removeStrip();
}

async function update() {
  const changes = chosen();
  if (isBusy || !changes.length) return;
  isBusy = true;
  problem = "";
  draw();
  try {
    const response = await send({ type: MESSAGES.saveExamSlots, term: found.term, changes });
    if (!response?.ok) throw new Error("Not saved");
    updated = new Set([...updated, ...response.codes]);
    // One that was not taken over was edited in the extension in the meantime.
    const kept = changes.map(({ code }) => code).filter(code => !updated.has(code));
    found = { ...found, changes: found.changes.map(change => kept.includes(change.code) ? { ...change, own: true } : change) };
    isOpen = false;
    ticked = new Set();
  } catch {
    problem = chrome.runtime?.id ? "failed" : "gone";
  }
  isBusy = false;
  draw();
}

/** Only a course the student edited has a box: UCAM's slot replaces theirs when they tick it. */
function rowNode({ code, title, was, now, own }, onTick) {
  const row = element("li", "");
  row.append(element("strong", "", title), element("span", "", `${was} · ${now}`));
  if (own) {
    const label = element("label", "");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = ticked.has(code);
    box.addEventListener("change", () => { ticked[box.checked ? "add" : "delete"](code); onTick(); });
    label.append(box, "Replace my slot with UCAM’s");
    row.append(label);
  }
  return row;
}

function buttonsFor(changes) {
  if (problem === "gone") return { all: [textButton("Reload page", () => location.reload(), true)] };
  const all = [];
  const canUpdate = changes.some(({ own }) => !own);
  const main = canUpdate || isOpen ? textButton("Update exam slots", update, true) : null;
  const review = changes.length ? textButton("Review", () => { isOpen = !isOpen; draw(); bar?.querySelector("[aria-expanded]")?.focus(); }, !main) : null;
  if (main && changes.length) all.push(main);
  if (review) {
    review.setAttribute("aria-expanded", String(isOpen));
    review.setAttribute("aria-controls", LIST_ID);
    all.push(review);
  }
  if (updated.size) all.push(textButton("Open Course data", () => send({ type: MESSAGES.openView, view: "course-data" }).catch(() => { problem = "gone"; draw(); })));
  return { all: [...all, textButton("Dismiss", dismiss)], main };
}

function draw() {
  if (!wanted || !found) return removeStrip();
  const changes = left();
  if (!changes.length && !updated.size) return removeStrip();
  // With My courses switched off for websites, the page does not say which courses are the student's.
  const mine = settings.markMyCourses ? isMine : null;
  const { title, text } = slotStrip(changes, updated.size, mine);
  const rows = isOpen ? slotReview(changes, resolve, mine) : [];
  const view = JSON.stringify([title, text, rows, isBusy, problem, isOpen]);
  if (bar?.isConnected && view === shown) return;
  if (!bar?.isConnected) {
    removeStrip();
    bar = buildStrip(ID);
    document.body.prepend(bar);
  }
  shown = view;
  const { all, main } = buttonsFor(changes);
  const [strong, line] = PROBLEMS[problem] ?? [title, text];
  document.getElementById(LIST_ID)?.remove();
  fillStrip(bar, problem ? "warning" : changes.length ? "app" : "done", [...(strong ? [element("strong", "", strong), " "] : []), line], all);
  if (isBusy) bar.setAttribute("aria-busy", "true");
  else bar.removeAttribute("aria-busy");
  if (!rows.length || problem === "gone") return;
  const isReady = () => { main.disabled = isBusy || !chosen().length; };
  const list = element("ul", "cce-strip-list");
  list.id = LIST_ID;
  list.append(...rows.map(row => rowNode(row, isReady)));
  bar.append(list);
  isReady();
}

export function removeExamStrip() {
  wanted = false;
  removeStrip();
}

/** Safe to call again: the page is checked once, and the strip follows what changes in the extension. */
export async function showExamStrip() {
  wanted = true;
  // A slot that was reverted in Course data differs again.
  updated = new Set([...updated].filter(code => !found.changes.some(change => change.code === code && differs(change))));
  draw();
  if (isChecked) return;
  isChecked = true;
  // A page without news says nothing, and neither does a check that did not work: My exams has the button for it.
  const result = await send({ type: MESSAGES.checkExams }).catch(() => null);
  if (!result?.ok || !result.changes.length) return;
  found = result;
  draw();
}
