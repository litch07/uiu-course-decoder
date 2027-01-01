// Getting classes, the plan and results from UCAM, and exams from UIU's exam site: one page for the four, with the other ways to get them below.
import { EXAMCON } from "../../shared/examcon.js";
import { loadText, saveLabel } from "../../shared/page-load.js";
import { isHostEnabled, originPattern } from "../../shared/sites.js";
import { KEYS } from "../../shared/storage.js";
import { UCAM_HOST } from "../../shared/ucam-page.js";
import { $, $$ } from "../dom.js";
import { current, go } from "../router.js";
import { save, state } from "../store.js";
import { showSaved as showSavedList } from "../ui/beside.js";
import { showAbout } from "../ui/info.js";
import { pageLoader } from "../ui/page-load.js";
import { showToast } from "../ui/toast.js";
import { readRoutine } from "./review.js";

/** page: its name in the router; info: its text in GUIDE */
const KINDS = {
  classes: { page: "add-classes", title: "Import classes", info: "classes", text: "You see the changes before anything is saved. UCAM gives sections and class times, not rooms." },
  plan: { page: "update-plan", title: "Import plan", info: "import-plan",
    text: "Preview your taken courses and confirm which ones to bring into My plan." },
  results: { page: "update-results", title: "Import results", info: "import-results",
    text: "You review your courses, grades, program and batch before anything is saved. Your name and student ID can be saved too, or left out." },
  exams: { page: "import-exams", title: "Import exams", info: "import-exams", text: "You choose what to save. Saved exams stay until you remove them or import a newer routine." }
};

let kind = "classes";

const loader = pageLoader({ box: () => $("#ucamMsg"), isOpen: name => current()?.name === KINDS[name].page, done: read, changed: drawButton });

/** Nothing is saved yet: the review page shows what would change. */
function read(name, capture) {
  go("review-" + name, { found: name === "classes" ? readRoutine(capture) : capture, source: "ucam" });
}

function drawButton() {
  const button = $("#ucamSaveBtn");
  button.textContent = saveLabel(kind);
  button.disabled = loader.busy();
  // Signing in comes first then. Its button stands with the steps.
  button.className = "btn " + (loader.waits() ? "btn-secondary" : "btn-primary");
}

function render() {
  const { title, info, text } = KINDS[kind];
  $("#ucamTitle").textContent = title;
  $("#ucamInfoBtn").dataset.info = info;
  $("#ucamText").textContent = loadText(kind);
  $("#ucamMore").textContent = text;
  showSavedList($("#ucamSaved"), kind);
  showAbout($("#ucamAbout"), info);
  $("#ucamCardTitle").textContent = kind === "exams" ? "From UIU’s exam site" : "From UCAM";
  $("#ucamOff").hidden = kind === "exams" || isHostEnabled(UCAM_HOST, state.sites);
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

export const [addClasses, updatePlan, updateResults, importExams] = ["classes", "plan", "results", "exams"].map(page);

/** A button on another page that gets them with this one press. The page about it opens and shows how it goes. */
export function startSaving(name) {
  if (name === "results") return go(KINDS.results.page);
  // First, because the browser only shows its permission question straight from the click.
  loader.press(name);
  go(KINDS[name].page);
}

export function setupFromUcam() {
  $("#ucamSaveBtn").addEventListener("click", () => loader.press(kind));
  $("#examSiteBtn").addEventListener("click", () => chrome.tabs.create({ url: EXAMCON }));
  $("#ucamOnBtn").addEventListener("click", turnOn);
}
