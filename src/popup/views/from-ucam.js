// Getting classes, the plan and results from UCAM: one page for the three, with the other ways to get them below.
import { loadText, saveLabel } from "../../shared/page-load.js";
import { isHostEnabled, originPattern } from "../../shared/sites.js";
import { KEYS } from "../../shared/storage.js";
import { UCAM_HOST } from "../../shared/ucam-page.js";
import { $, $$ } from "../dom.js";
import { current, finish, go } from "../router.js";
import { save, state } from "../store.js";
import { showSaved as showSavedList } from "../ui/beside.js";
import { showAbout } from "../ui/info.js";
import { pageLoader, showSaved } from "../ui/page-load.js";
import { showToast } from "../ui/toast.js";
import { readRoutine } from "./review.js";

/** page: its name in the router; after: the page to show once something was saved */
const KINDS = {
  classes: { page: "add-classes", title: "Import classes", after: "week", text: "UCAM gives sections and class times, not rooms." },
  plan: { page: "update-plan", title: "Update my plan", after: "plan",
    text: "Preview your taken courses and confirm which ones to bring into My plan." },
  results: { page: "update-results", title: "Preview UCAM results", after: "results",
    text: "Review the courses, grades, program and batch from UCAM before importing them to this device." }
};

let kind = "classes";

const loader = pageLoader({ box: () => $("#ucamMsg"), isOpen: name => current()?.name === KINDS[name].page, done: saved, changed: drawButton });

/** It is saved already when nothing is lost, as with the buttons on UCAM. Otherwise the review page shows what would change. */
async function saved(name, response) {
  if (response.review) return go("review-" + name, { found: name === "classes" ? readRoutine(response.capture) : response.capture, source: "ucam" });
  await finish(KINDS[name].after);
  showSaved(response);
}

function drawButton() {
  const button = $("#ucamSaveBtn");
  button.textContent = saveLabel(kind);
  button.disabled = loader.busy();
  // Signing in comes first then. Its button stands with the steps.
  button.className = "btn " + (loader.waits() ? "btn-secondary" : "btn-primary");
}

function render() {
  const { title, text } = KINDS[kind];
  $("#ucamTitle").textContent = title;
  $("#ucamInfoBtn").dataset.info = kind;
  $("#ucamText").textContent = loadText(kind);
  $("#ucamMore").textContent = text;
  showSavedList($("#ucamSaved"), kind);
  showAbout($("#ucamAbout"), kind);
  $("#ucamOff").hidden = isHostEnabled(UCAM_HOST, state.sites);
  for (const part of $$("[data-ucam-kind]")) part.hidden = part.dataset.ucamKind !== kind;
  drawButton();
}

async function turnOn() {
  // The permission question must come straight from the click.
  const allowed = await chrome.permissions.request({ origins: [originPattern(UCAM_HOST)] }).catch(() => false);
  if (!allowed) return showToast("The browser did not allow it, so the extension stays off on UCAM.", "error");
  if (!isHostEnabled(UCAM_HOST, state.sites)) await save({ [KEYS.allowedSites]: [...state.sites, UCAM_HOST] });
}

const captured = () => (state.capture?.kind ?? (state.capture ? "classes" : "")) === kind;

const page = name => ({
  enter() {
    kind = name;
    loader.reset(name);
    render();
  },
  refresh(keys) {
    render();
    // Sent here with Review on UCAM while this page was open.
    if (keys.has(KEYS.pendingImport) && captured()) go("review-" + kind);
  }
});

export const [addClasses, updatePlan, updateResults] = ["classes", "plan", "results"].map(page);

/** A button on another page that saves with this one press. The page about it opens and shows how it goes. */
export function startSaving(name) {
  if (name === "results") return go(KINDS.results.page);
  // First, because the browser only shows its permission question straight from the click.
  loader.press(name);
  go(KINDS[name].page);
}

export function setupFromUcam() {
  $("#ucamSaveBtn").addEventListener("click", () => loader.press(kind));
  $("#ucamOnBtn").addEventListener("click", turnOn);
}
