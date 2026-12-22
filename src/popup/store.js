// Popup state: everything read from storage, plus the bundled catalog.
// Writes to the catalog and My courses go through the background worker (send).
import { cleanCalendars, pickCalendar } from "../shared/academic-calendar.js";
import { catalogLayers, cleanAliases, courseOrigin, mergeLayers, normalizeCourse } from "../shared/catalog.js";
import { cleanCodes, cleanRecords } from "../shared/course-records.js";
import { cleanFeed, cleanNotice } from "../shared/data-feed.js";
import { normalizeSlotTimes } from "../shared/exam-slots.js";
import { cleanProfile } from "../shared/programs.js";
import { DEFAULT_SITES } from "../shared/sites.js";
import { DISPLAY_MODES, KEYS } from "../shared/storage.js";
import { nextClass, nextClassLabel } from "../shared/timetable.js";
import { cleanCapture } from "../shared/ucam-page.js";

export const state = {
  bundled: {},
  layers: { bundled: {}, remote: {}, user: {}, trash: [], deleted: [] },
  catalog: {},
  aliases: {}, // old three-digit codes -> current codes
  diagnostics: [],
  records: cleanRecords(),
  mine: [],
  draft: [],
  calendar: null, // the academic calendar of the trimester in My courses
  capture: null,
  slotTimes: normalizeSlotTimes(),
  theme: "system",
  profile: cleanProfile(),
  sites: [...DEFAULT_SITES],
  mode: "highlight",
  showExamInfo: false,
  showPrerequisites: false,
  showSectionClassroom: true,
  feed: cleanFeed(),
  notice: cleanNotice(),
  backup: null,
  welcomeDismissed: false
};

const listeners = new Set();
let bundledPromise;

const loadFile = path => fetch(chrome.runtime.getURL(path)).then(response => response.json());
const loadBundled = () => bundledPromise ??= Promise.all([loadFile("courses.json"), loadFile("data/aliases.json")]);

export async function load() {
  const [[bundled, aliases], stored] = await Promise.all([loadBundled(), chrome.storage.local.get(null)]);
  state.bundled = bundled;
  state.aliases = cleanAliases(aliases);
  apply(stored);
}

function apply(stored) {
  state.layers = catalogLayers(state.bundled, {
    userCourses: stored[KEYS.userCourses],
    remoteCourses: stored[KEYS.remoteCourses],
    softDeletedCourses: stored[KEYS.trash],
    hardDeletedCourses: stored[KEYS.deleted]
  });
  state.catalog = mergeLayers(state.layers);
  state.diagnostics = Array.isArray(stored[KEYS.catalogDiagnostics]) ? stored[KEYS.catalogDiagnostics] : [];
  state.records = cleanRecords(stored[KEYS.courseRecords]);
  state.mine = state.records.order;
  state.draft = cleanCodes(stored[KEYS.draftCourses]);
  state.calendar = pickCalendar(cleanCalendars(stored[KEYS.academicCalendars]), state.records.term);
  state.capture = cleanCapture(stored[KEYS.pendingImport]);
  state.slotTimes = normalizeSlotTimes(stored[KEYS.examSlotTimes]);
  state.theme = ["light", "dark"].includes(stored[KEYS.theme]) ? stored[KEYS.theme] : "system";
  state.profile = cleanProfile(stored[KEYS.studentProfile]);
  state.sites = Array.isArray(stored[KEYS.allowedSites]) ? stored[KEYS.allowedSites] : [...DEFAULT_SITES];
  state.mode = DISPLAY_MODES.includes(stored[KEYS.mode]) ? stored[KEYS.mode] : "highlight";
  state.showExamInfo = stored[KEYS.showExamInfo] === true;
  state.showPrerequisites = stored[KEYS.showPrerequisites] === true;
  state.showSectionClassroom = stored[KEYS.showSectionClassroom] !== false;
  state.feed = cleanFeed(stored[KEYS.dataFeed]);
  state.notice = cleanNotice(stored[KEYS.updateNotice]);
  state.backup = stored[KEYS.catalogBackup] || null;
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
  if (!response?.ok) {
    throw new Error(response?.validationError || response?.error || "Could not save. Try again.");
  }
  return response;
}

/** The class that is running or comes next, with a `label` such as "Today, 1:51 PM · Room 328". Null when there is none. */
export function comingClass() {
  const next = nextClass(state.records.courses, new Date(), state.calendar);
  return next && { ...next, label: nextClassLabel(next) };
}

export const origin = code => courseOrigin(code, state.layers);
/** The student has this course this trimester or plans to take it. */
export const isMine = code => state.mine.includes(code) || state.draft.includes(code);

/** A course's name from the catalog, or the one UCAM printed for a course that is not in it. */
export const courseName = code => normalizeCourse(state.catalog[code]).name || state.records.courses[code]?.title || "";
