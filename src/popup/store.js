// Popup state: everything read from storage, plus the bundled catalog.
// Writes to the catalog and My courses go through the background worker (send).
import { cleanCalendars, pickCalendar } from "../shared/academic-calendar.js";
import { cleanSheet } from "../shared/advising-sheet.js";
import { catalogLayers, cleanAliases, cleanLiveExams, courseOrigin, mergeLayers, normalizeCourse, slotsToReview } from "../shared/catalog.js";
import { cleanPlan } from "../shared/course-plan.js";
import { cleanRecords } from "../shared/course-records.js";
import { cleanOfferings, cleanPrograms, majorOf, OFFERINGS_FILE, PROGRAMS_FILE } from "../shared/curriculum.js";
import { eligibility, forProgram, openRequirements, reachedTrimesters } from "../shared/eligibility.js";
import { cleanExams } from "../shared/exam-records.js";
import { cleanFeed, cleanNotice } from "../shared/data-feed.js";
import { cleanProfile, guessProgram } from "../shared/programs.js";
import { cleanAcademicRecord, cleanStudent, completedCredits, courseStates, hasRecord } from "../shared/record.js";
import { DEFAULT_SITES } from "../shared/sites.js";
import { DISPLAY_MODES, KEYS } from "../shared/storage.js";
import { guessTerm, isTerm } from "../shared/term.js";
import { cleanReminder } from "../shared/tomorrow.js";
import { cleanCapture } from "../shared/ucam-page.js";

export const state = {
  bundled: {},
  layers: { shared: {}, live: cleanLiveExams(), user: {}, trash: [], deleted: [] },
  catalog: {},
  programs: {},  // see curriculum.js
  offerings: {}, // the newest list of offered courses per program
  aliases: {}, // old three-digit codes -> current codes
  diagnostics: [],
  records: cleanRecords(),
  mine: [],
  plan: cleanPlan(), // My plan, with `draft` as its codes
  draft: [],
  sheet: cleanSheet(), // typed for the advising sheet
  calendars: {}, // UIU's calendars that are here, by term
  calendar: null, // the academic calendar of the trimester in My courses, see pickCalendar
  exams: cleanExams(), // saved from UIU's exam site
  record: cleanAcademicRecord(), // results and courses marked as done
  states: {},     // what the record says about each course, see courseStates
  completed: 0,   // credits done
  capture: null,
  theme: "system",
  profile: cleanProfile(),
  major: "", // the chosen major when the program has it
  sites: [...DEFAULT_SITES],
  mode: "highlight",
  showExamInfo: false,
  showPrerequisites: false,
  showSectionClassroom: true,
  markMyCourses: true,
  courseAlerts: true,
  reminder: cleanReminder(),
  feed: cleanFeed(),
  notice: cleanNotice(),
  accessDismissed: [], // websites without access whose message was closed
  closedLines: [], // ids of the lines on Today that were closed
  backup: null,
  startClosed: false
};

const listeners = new Set();
let bundledPromise;
let storageRead = 0;
let lastAppliedRead = 0;
let packaged = {}; // the programs and offerings shipped with the extension

const loadFile = path => fetch(chrome.runtime.getURL(path)).then(response => response.json());
const loadBundled = () => bundledPromise ??= Promise.all(["courses.json", "data/aliases.json", PROGRAMS_FILE, OFFERINGS_FILE].map(loadFile));

export async function load() {
  const [[bundled, aliases, programs, offerings], stored] = await Promise.all([loadBundled(), chrome.storage.local.get(null)]);
  state.bundled = bundled;
  state.aliases = cleanAliases(aliases);
  packaged = { programs, offerings };
  apply(stored);
}

function apply(stored) {
  state.layers = catalogLayers(state.bundled, {
    userCourses: stored[KEYS.userCourses],
    remoteCourses: stored[KEYS.remoteCourses],
    softDeletedCourses: stored[KEYS.trash],
    hardDeletedCourses: stored[KEYS.deleted],
    liveExams: stored[KEYS.liveExams]
  });
  state.catalog = mergeLayers(state.layers);
  const { programs, offerings } = { ...packaged, ...stored[KEYS.programData] };
  state.programs = cleanPrograms(programs);
  state.offerings = cleanOfferings(offerings);
  state.diagnostics = Array.isArray(stored[KEYS.catalogDiagnostics]) ? stored[KEYS.catalogDiagnostics] : [];
  state.records = cleanRecords(stored[KEYS.courseRecords]);
  state.mine = state.records.order;
  state.plan = cleanPlan(stored[KEYS.draftCourses]);
  state.draft = state.plan.order;
  state.sheet = cleanSheet(stored[KEYS.advisingSheet]);
  state.profile = cleanProfile(stored[KEYS.studentProfile]);
  state.major = majorOf(state.programs[state.profile.program], state.profile.major);
  state.calendars = cleanCalendars(stored[KEYS.academicCalendars]);
  state.calendar = pickCalendar(state.calendars, state.records.term, state.profile.program);
  state.exams = cleanExams(stored[KEYS.examRecords]);
  state.record = cleanAcademicRecord(stored[KEYS.academicRecord]);
  state.states = courseStates(state.record, state.catalog, state.aliases);
  state.completed = completedCredits(state.states, state.record);
  state.student = cleanStudent(stored[KEYS.studentDetails]);
  state.studentLeftOut = stored[KEYS.studentDetails] === false;
  state.capture = cleanCapture(stored[KEYS.pendingImport]);
  state.theme = ["light", "dark"].includes(stored[KEYS.theme]) ? stored[KEYS.theme] : "system";
  state.sites = Array.isArray(stored[KEYS.allowedSites]) ? stored[KEYS.allowedSites] : [...DEFAULT_SITES];
  state.mode = DISPLAY_MODES.includes(stored[KEYS.mode]) ? stored[KEYS.mode] : "highlight";
  state.showExamInfo = stored[KEYS.showExamInfo] === true;
  state.showPrerequisites = stored[KEYS.showPrerequisites] === true;
  state.showSectionClassroom = stored[KEYS.showSectionClassroom] !== false;
  state.markMyCourses = stored[KEYS.markMyCourses] !== false;
  state.courseAlerts = stored[KEYS.courseAlerts] !== false;
  state.reminder = cleanReminder(stored[KEYS.eveningReminder]);
  state.feed = cleanFeed(stored[KEYS.dataFeed]);
  state.notice = cleanNotice(stored[KEYS.updateNotice]);
  state.accessDismissed = Array.isArray(stored[KEYS.accessDismissed]) ? stored[KEYS.accessDismissed] : [];
  state.closedLines = Array.isArray(stored[KEYS.closedLines]) ? stored[KEYS.closedLines] : [];
  state.backup = stored[KEYS.catalogBackup] || null;
  state.slotReviews = slotsToReview(state.layers, stored[KEYS.slotReviews]);
  state.startClosed = stored[KEYS.welcomeDismissed] === true;
}

/** Calls `listener(changedKeys)` after storage changes have been applied. */
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reads the storage again. keys: what changed, for the open page */
export async function refreshStored(keys = []) {
  const read = ++storageRead;
  const stored = await chrome.storage.local.get(null);
  // A storage event may have started reading before an acknowledged mutation.
  // Keep its notification, but don't replace a newer snapshot with its older data.
  if (read > lastAppliedRead) {
    apply(stored);
    lastAppliedRead = read;
  }
  if (keys.length) {
    const changed = new Set(keys);
    for (const listener of listeners) listener(changed);
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") return refreshStored(Object.keys(changes));
});

export const save = values => chrome.storage.local.set(values);

/** Sends a request and reads back storage. Keys supplied by the caller refresh the open view before returning. */
export async function send(message, changedKeys = []) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) {
    throw new Error(response?.validationError || response?.error || "Could not save. Try again.");
  }
  // The change event can come later than the answer.
  await refreshStored(changedKeys);
  return response;
}

/** Refresh catalog views as soon as a settings or exam action is acknowledged. */
export const sendCatalogChange = message => send(message, [KEYS.userCourses, KEYS.liveExams, KEYS.slotReviews, KEYS.updateNotice, KEYS.courses, KEYS.remoteCourses]);

/** What day.js needs to know about the days. */
export const dayData = () => ({ courses: state.records.courses, exams: state.exams, calendar: state.calendar });

const courseRules = code => forProgram(state.catalog[code], state.profile.program || guessProgram(code));

/** Whether the student can take a course, see eligibility.js. Null without any results. */
export const statusOf = code => hasRecord(state.record) ? eligibility(code, courseRules(code), state.states, state.completed) : null;
/** What a course still asks for: { needs, running, minimum }, or null without any results. */
export const openOf = code => hasRecord(state.record) ? openRequirements(courseRules(code), state.states, state.completed) : null;

/** How many trimesters of their program the student has reached, 0 when it is not known. */
export function reached() {
  const program = state.programs[state.profile.program];
  if (!program?.plan || !hasRecord(state.record)) return 0;
  const batch = state.record.batch || (isTerm(state.profile.batch) ? state.profile.batch : "");
  return reachedTrimesters(program, state.states, batch, guessTerm(), state.major);
}

export const origin = code => courseOrigin(code, state.layers);
/** The student has this course this trimester or plans to take it. */
export const isMine = code => state.mine.includes(code) || state.draft.includes(code);

/** The credits from the catalog, or those UCAM printed. */
export const courseCredits = code => normalizeCourse(state.catalog[code]).credits || state.records.courses[code]?.credits || state.plan.courses[code]?.credits || null;

/** A course's name from the catalog, or the one UCAM printed for a course that is not in it. */
export const courseName = code => normalizeCourse(state.catalog[code]).name || state.records.courses[code]?.title || state.plan.courses[code]?.title || state.states[code]?.title || "";
