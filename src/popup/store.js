// Popup state: everything read from storage, plus the bundled catalog.
// Writes to the catalog and My courses go through the background worker (send).
import { catalogLayers, courseOrigin, mergeLayers, uniqueCodes } from "../shared/catalog.js";
import { normalizeSlotTimes } from "../shared/exam-slots.js";
import { isProgram } from "../shared/programs.js";
import { DEFAULT_SITES } from "../shared/sites.js";
import { DISPLAY_MODES, KEYS } from "../shared/storage.js";

export const state = {
  bundled: {},
  layers: { bundled: {}, remote: {}, user: {}, trash: [], deleted: [] },
  catalog: {},
  diagnostics: [],
  plan: [],
  classrooms: {},
  slotTimes: normalizeSlotTimes(),
  theme: "system",
  program: "",
  sites: [...DEFAULT_SITES],
  mode: "highlight",
  showExamInfo: false,
  showPrerequisites: false,
  showSectionClassroom: true,
  lastSyncedAt: 0,
  lastSyncResult: null,
  welcomeDismissed: false
};

const listeners = new Set();
let bundledPromise;

const loadBundled = () => bundledPromise ??= fetch(chrome.runtime.getURL("courses.json")).then(response => response.json());

export async function load() {
  const [bundled, stored] = await Promise.all([loadBundled(), chrome.storage.local.get(null)]);
  state.bundled = bundled;
  apply(stored);
}

function apply(stored) {
  state.layers = catalogLayers(state.bundled, {
    userCourses: stored[KEYS.userCourses],
    remoteCourses: stored[KEYS.remoteCourses],
    softDeletedCourses: stored[KEYS.trash] ?? stored.hiddenCourses,
    hardDeletedCourses: stored[KEYS.deleted] ?? stored.permanentlyDeletedCourses
  });
  state.catalog = mergeLayers(state.layers);
  state.diagnostics = Array.isArray(stored[KEYS.catalogDiagnostics]) ? stored[KEYS.catalogDiagnostics] : [];
  state.plan = uniqueCodes(stored[KEYS.enrolledCourses]);
  state.classrooms = stored[KEYS.classrooms] && typeof stored[KEYS.classrooms] === "object" ? stored[KEYS.classrooms] : {};
  state.slotTimes = normalizeSlotTimes(stored[KEYS.examSlotTimes]);
  state.theme = ["light", "dark"].includes(stored[KEYS.theme]) ? stored[KEYS.theme] : "system";
  state.program = isProgram(stored[KEYS.myProgram]) ? stored[KEYS.myProgram] : "";
  state.sites = Array.isArray(stored[KEYS.allowedSites]) ? stored[KEYS.allowedSites] : [...DEFAULT_SITES];
  state.mode = DISPLAY_MODES.includes(stored[KEYS.mode]) ? stored[KEYS.mode] : "highlight";
  state.showExamInfo = stored[KEYS.showExamInfo] === true;
  state.showPrerequisites = stored[KEYS.showPrerequisites] === true;
  state.showSectionClassroom = stored[KEYS.showSectionClassroom] !== false;
  state.lastSyncedAt = Number(stored[KEYS.lastSyncedAt]) || 0;
  state.lastSyncResult = stored[KEYS.lastSyncResult] || null;
  state.welcomeDismissed = stored[KEYS.welcomeDismissed] === true;
}

/** Calls `listener(changedKeys)` after storage changes have been applied. */
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "local") return;
  apply(await chrome.storage.local.get(null));
  const keys = new Set(Object.keys(changes));
  for (const listener of listeners) listener(keys);
});

export const save = values => chrome.storage.local.set(values);

/** Sends a request to the background worker. Rejects when it did not succeed. */
export async function send(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok && !response?.success && !response?.planChanged) {
    throw new Error(response?.validationError || response?.error || "Could not save. Try again.");
  }
  return response;
}

export const origin = code => courseOrigin(code, state.layers);
export const isPlanned = code => state.plan.includes(code);
