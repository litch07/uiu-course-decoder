// Popup state: everything read from storage, plus the bundled catalog.
// Writes to the catalog and My courses go through the background worker (send).
import { cleanCalendars, pickCalendar } from "../shared/academic-calendar.js";
import { catalogLayers, cleanAliases, courseOrigin, mergeLayers, normalizeCourse } from "../shared/catalog.js";
import { cleanPlan } from "../shared/course-plan.js";
import { cleanRecords } from "../shared/course-records.js";
import { cleanOfferings, cleanPrograms, majorOf, OFFERINGS_FILE, PROGRAMS_FILE, termWord } from "../shared/curriculum.js";
import { courseMark, eligibility, forProgram, missingCourses, reachedTrimesters } from "../shared/eligibility.js";
import { cleanExams, examsOn, nextExam } from "../shared/exam-records.js";
import { cleanFeed, cleanNotice } from "../shared/data-feed.js";
import { cleanProfile, guessProgram } from "../shared/programs.js";
import { cleanAcademicRecord, completedCredits, courseStates, hasRecord } from "../shared/record.js";
import { DEFAULT_SITES } from "../shared/sites.js";
import { DISPLAY_MODES, KEYS } from "../shared/storage.js";
import { guessTerm, isTerm } from "../shared/term.js";
import { classesOn, nextClass, nextClassLabel } from "../shared/timetable.js";
import { cleanReminder, tomorrowBrief } from "../shared/tomorrow.js";
import { cleanCapture } from "../shared/ucam-page.js";

export const state = {
  bundled: {},
  layers: { shared: {}, user: {}, trash: [], deleted: [] },
  catalog: {},
  programs: {},  // see curriculum.js
  offerings: {}, // the newest list of offered courses per program
  aliases: {}, // old three-digit codes -> current codes
  diagnostics: [],
  records: cleanRecords(),
  mine: [],
  plan: cleanPlan(), // Plan next, with `draft` as its codes
  draft: [],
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
  reminder: cleanReminder(),
  feed: cleanFeed(),
  notice: cleanNotice(),
  backup: null,
  welcomeDismissed: false
};

const listeners = new Set();
let bundledPromise;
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
    hardDeletedCourses: stored[KEYS.deleted]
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
  state.profile = cleanProfile(stored[KEYS.studentProfile]);
  state.major = majorOf(state.programs[state.profile.program], state.profile.major);
  state.calendar = pickCalendar(cleanCalendars(stored[KEYS.academicCalendars]), state.records.term, state.profile.program);
  state.exams = cleanExams(stored[KEYS.examRecords]);
  state.record = cleanAcademicRecord(stored[KEYS.academicRecord]);
  state.states = courseStates(state.record, state.catalog, state.aliases);
  state.completed = completedCredits(state.states);
  state.capture = cleanCapture(stored[KEYS.pendingImport]);
  state.theme = ["light", "dark"].includes(stored[KEYS.theme]) ? stored[KEYS.theme] : "system";
  state.sites = Array.isArray(stored[KEYS.allowedSites]) ? stored[KEYS.allowedSites] : [...DEFAULT_SITES];
  state.mode = DISPLAY_MODES.includes(stored[KEYS.mode]) ? stored[KEYS.mode] : "highlight";
  state.showExamInfo = stored[KEYS.showExamInfo] === true;
  state.showPrerequisites = stored[KEYS.showPrerequisites] === true;
  state.showSectionClassroom = stored[KEYS.showSectionClassroom] !== false;
  state.markMyCourses = stored[KEYS.markMyCourses] !== false;
  state.reminder = cleanReminder(stored[KEYS.eveningReminder]);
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

/** Sends a request to the background worker. `state` has the result when it is done. Rejects when it did not succeed. */
export async function send(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) {
    throw new Error(response?.validationError || response?.error || "Could not save. Try again.");
  }
  // The change event can come later than the answer.
  apply(await chrome.storage.local.get(null));
  return response;
}

/** What a day holds, first one first: its exams, or else its classes. Exams have `exam` set to true. */
export function itemsOn(date) {
  const exams = examsOn(state.exams, date).map(exam => ({ ...exam, exam: true }));
  return exams.length ? exams : classesOn(state.records.courses, date, state.calendar);
}

/** "Next: CSE 4889, Today, 1:51 PM · Room 328" for the class or exam that is running or comes next, or "". */
export function comingUp(now = new Date()) {
  const time = item => item.date + String(item.start).padStart(4, "0");
  const [next] = [nextExam(state.exams, now), nextClass(state.records.courses, now, state.calendar)].filter(Boolean)
    .sort((a, b) => time(a).localeCompare(time(b)));
  return next ? { ...next, text: `Next: ${next.code}${next.exam ? " exam" : ""}, ${nextClassLabel(next)}` } : null;
}

/** Tomorrow's classes or exams and close dates, see tomorrow.js. */
export const tomorrow = () => tomorrowBrief({ courses: state.records.courses, exams: state.exams, calendar: state.calendar, nameOf: courseName });

const courseRules = code => forProgram(state.catalog[code], state.profile.program || guessProgram(code));

/** Whether the student can take a course, see eligibility.js. Null without anything in My record. */
export const statusOf = code => hasRecord(state.record) ? eligibility(code, courseRules(code), state.states, state.completed) : null;
/** The short form for lists, or null. */
export const markOf = code => hasRecord(state.record) ? courseMark(code, courseRules(code), state.states, state.completed) : null;

/** The trimesters of the student's program they have reached and what is missing in them: { count, word, courses, picks }, or null. */
export function planProgress() {
  const program = state.programs[state.profile.program];
  if (!program?.plan || !hasRecord(state.record)) return null;
  const batch = state.record.batch || (isTerm(state.profile.batch) ? state.profile.batch : "");
  const count = reachedTrimesters(program, state.states, batch, guessTerm(), state.major);
  return count ? { count, word: termWord(program), ...missingCourses(program, state.states, count, state.major) } : null;
}

export const origin = code => courseOrigin(code, state.layers);
/** The student has this course this trimester or plans to take it. */
export const isMine = code => state.mine.includes(code) || state.draft.includes(code);

/** A course's name from the catalog, or the one UCAM printed for a course that is not in it. */
export const courseName = code => normalizeCourse(state.catalog[code]).name || state.records.courses[code]?.title || state.plan.courses[code]?.title || state.states[code]?.title || "";
