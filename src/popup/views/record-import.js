// Load My record from UCAM's Result History page, or from a copy of its table, and review it before it is saved.
import { PROGRAM_LABELS, programFromUcam } from "../../shared/programs.js";
import { attemptText, changedStates, cleanAcademicRecord, completedCredits, courseStates, parseResults, stateLabel } from "../../shared/record.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { termName } from "../../shared/term.js";
import { isCourseHistory } from "../../shared/ucam-page.js";
import { $, h, plural } from "../dom.js";
import { back } from "../router.js";
import { courseName, save, send, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";
import { openUcam, readUcam } from "../ui/ucam.js";

const PROBLEMS = {
  "no-access": "Allow access to UCAM to load your results, or paste the table below.",
  "not-open": "UCAM is not open. Press Open UCAM, sign in, open Registration, My View, Result History, then press Load.",
  "signed-out": "Sign in to UCAM first, then press Load again.",
  "other-page": "In UCAM, open Registration, My View, Result History. Then press Load again.",
  empty: "This page shows no results. Your record here is unchanged.",
  failed: "Could not read the UCAM page. Reload it and try again."
};
const PASTE_PROBLEM = "No results found in this text. Copy the whole Result History table, with the trimester and course ID of each row.";

let results = null; // what the review shows
let source = "ucam";
let saving = false;

function fail(text) {
  $("#resultsMsg").textContent = text;
  $("#resultsMsg").hidden = !text;
}

/** The program and batch UCAM names, when they are not saved yet. */
function foundProfile() {
  const program = programFromUcam(results.program, results.batch);
  const batch = results.batch || state.profile.batch;
  return program && (program !== state.profile.program || batch !== state.profile.batch) ? { program, batch } : null;
}

function showReview(value, from) {
  results = value;
  source = from;
  const profile = foundProfile();
  $("#resultsProfile").checked = !!profile && (!state.profile.program || state.profile.program === profile.program);
  render();
}

function closeReview() {
  results = null;
  if (state.capture) save({ [KEYS.pendingImport]: null });
  render();
}

function card(code, item, change) {
  return h("article", { class: "card import-card" },
    h("div", { class: "import-card-top" }, h("strong", { text: code }), h("span", { class: "origin-badge state-" + item.state, text: stateLabel(item) }),
      change ? h("span", { class: "import-status " + (change === "new" ? "add" : "update"), text: change === "new" ? "New" : "Changed" }) : null),
    h("p", { class: "import-name", text: courseName(code) || item.title }),
    h("p", { class: "import-time", text: item.attempts.map(attemptText).join(" · ") }));
}

function render() {
  $("#resultsStart").hidden = !!results;
  $("#resultsReview").hidden = $("#resultsActionsBar").hidden = !results;
  if (!results) { $("#resultsSubtitle").textContent = "Everything is read on this device"; return; }

  const states = courseStates(cleanAcademicRecord(results), state.catalog, state.aliases);
  const changes = changedStates(state.states, states);
  $("#resultsSubtitle").textContent = `${plural(Object.keys(states).length, "course")} · ${completedCredits(states)} credits done`;

  const counts = new Map();
  for (const item of Object.values(states)) counts.set(item.state, (counts.get(item.state) ?? 0) + 1);
  $("#resultsCounts").replaceChildren(...["done", "running", "failed", "withdrawn", "dropped", "other"].filter(name => counts.has(name))
    .map(name => h("span", { class: "origin-badge state-" + name, text: `${counts.get(name)} ${name}` })));

  const profile = foundProfile();
  $("#resultsProfileRow").hidden = !profile;
  if (profile) $("#resultsProfileText").textContent = `Use ${PROGRAM_LABELS[profile.program]}${profile.batch ? ", batch " + termName(profile.batch) : ""} as My program`;

  const repeat = state.record.attempts.length > 0;
  const [first, rest] = [[], []];
  for (const [code, item] of Object.entries(states)) (repeat && changes[code] ? first : rest).push(card(code, item, repeat && changes[code]));
  // A copy of only some rows would drop the rest of the record.
  const gone = Object.keys(state.states).filter(code => state.states[code].attempts.length && !states[code]);
  $("#resultsGone").hidden = !gone.length;
  $("#resultsGone").textContent = `Not in these results, so saving removes ${gone.length === 1 ? "it" : "them"} from your record: ${gone.join(", ")}.`;
  $("#resultsSame").hidden = !repeat || first.length > 0 || gone.length > 0;
  $("#resultsList").replaceChildren(...first, ...rest);
}

async function load() {
  fail("");
  const page = await readUcam("readResults", isCourseHistory);
  if (page.status === "ok") showReview(page, "ucam");
  else fail(PROBLEMS[page.status] ?? PROBLEMS.failed);
}

function readText() {
  const found = parseResults($("#resultsText").value);
  fail(found ? "" : PASTE_PROBLEM);
  if (found) showReview(found, "paste");
}

async function saveReview() {
  if (saving) return;
  saving = true;
  try {
    // The labels are not in a pasted table, so the ones from the last load stay.
    const { program, batch, degreeCredits } = source === "paste" ? state.record : results;
    const profile = $("#resultsProfile").checked && foundProfile();
    await send({ type: MESSAGES.saveResults, source, results: { ...results, program, batch, degreeCredits }, ...(profile ? { profile } : {}) });
    $("#resultsText").value = "";
    closeReview();
    await back({});
    showToast("Your record is saved on this device", "success");
  } catch { showToast("Could not save your record. Try again.", "error"); } finally { saving = false; }
}

const captured = () => state.capture?.kind === "results" ? state.capture : null;

export const recordImport = {
  enter() {
    results = null;
    fail("");
    render();
    if (captured()) showReview(captured(), "ucam");
  },
  leave() { if (results) closeReview(); },
  async canLeave() {
    if (!results || saving) return true;
    return confirm({ title: "Leave without saving?", desc: "Your record is not saved yet.", confirmLabel: "Leave", cancelLabel: "Keep reviewing" });
  },
  refresh(keys) {
    if (keys.has(KEYS.pendingImport) && captured()) showReview(captured(), "ucam");
    else if (results) render();
  },
  escape() {
    if (!results) return false;
    closeReview();
    return true;
  }
};

export function setupRecordImport() {
  $("#resultsOpenBtn").addEventListener("click", () => openUcam(isCourseHistory));
  $("#resultsLoadBtn").addEventListener("click", load);
  $("#resultsReadBtn").addEventListener("click", readText);
  $("#resultsBackBtn").addEventListener("click", closeReview);
  $("#resultsSaveBtn").addEventListener("click", saveReview);
}
