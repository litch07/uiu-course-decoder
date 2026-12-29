// Backup file: what a student saved in the extension, to move to another browser or computer. Pure functions.
// { app: "uiu-course-decoder", backup: 1, createdAt, data: { storage key: value } }
// The shared catalog, calendars and program data are left out, because they are downloaded again.
import { courseCode, validateCourse } from "./catalog.js";
import { cleanPlan } from "./course-plan.js";
import { cleanCodes, cleanRecords } from "./course-records.js";
import { cleanExams, examTotal } from "./exam-records.js";
import { cleanProfile } from "./programs.js";
import { cleanAcademicRecord, hasRecord } from "./record.js";
import { normalizeSiteInput } from "./sites.js";
import { DISPLAY_MODES, KEYS } from "./storage.js";
import { cleanReminder } from "./tomorrow.js";

const APP = "uiu-course-decoder";
const VERSION = 1;
export const MAX_BACKUP = 5_000_000;

const isObject = value => !!value && typeof value === "object" && !Array.isArray(value);
const oneOf = values => value => values.includes(value) ? value : undefined;
const yesNo = value => typeof value === "boolean" ? value : undefined;

/** Courses the student added or edited. Entries that are not valid are left out. */
const cleanUserCourses = value => isObject(value)
  ? Object.fromEntries(Object.entries(value).filter(([code, course]) => !validateCourse(code, course)).map(([code, course]) => [courseCode(code), course])) : undefined;

/** How each value is cleaned. undefined leaves it out. */
const CLEAN = {
  [KEYS.userCourses]: cleanUserCourses,
  [KEYS.trash]: cleanCodes,
  [KEYS.deleted]: cleanCodes,
  [KEYS.courseRecords]: cleanRecords,
  [KEYS.draftCourses]: cleanPlan,
  [KEYS.examRecords]: value => { const exams = cleanExams(value); return exams.exams.length ? exams : undefined; },
  [KEYS.studentProfile]: cleanProfile,
  [KEYS.academicRecord]: value => { const record = cleanAcademicRecord(value); return hasRecord(record) ? record : undefined; },
  [KEYS.mode]: oneOf(DISPLAY_MODES),
  [KEYS.theme]: oneOf(["system", "light", "dark"]),
  [KEYS.showExamInfo]: yesNo,
  [KEYS.showPrerequisites]: yesNo,
  [KEYS.showSectionClassroom]: yesNo,
  [KEYS.markMyCourses]: yesNo,
  [KEYS.courseAlerts]: yesNo,
  [KEYS.allowedSites]: value => Array.isArray(value)
    ? [...new Set(value.filter(site => typeof site === "string").map(normalizeSiteInput).filter(Boolean))].slice(0, 100) : undefined,
  [KEYS.eveningReminder]: value => isObject(value) ? cleanReminder(value) : undefined
};

export const BACKUP_KEYS = Object.keys(CLEAN);

/** The usable values of a backup. */
export const cleanBackup = data => Object.fromEntries(BACKUP_KEYS.flatMap(key => {
  const value = isObject(data) && data[key] != null ? CLEAN[key](data[key]) : undefined;
  return value === undefined ? [] : [[key, value]];
}));

/** stored: everything in the extension's storage. The results are left out unless the student wants them in the file. */
export function makeBackup(stored, { withRecord = false, now = Date.now() } = {}) {
  const data = cleanBackup(stored);
  if (!withRecord) delete data[KEYS.academicRecord];
  return { app: APP, backup: VERSION, createdAt: new Date(now).toISOString(), data };
}

/** Reads a backup file: { createdAt, data }. Throws a message for the student when it is not one. */
export function readBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new Error("This file is not a backup from UIU Course Code Decoder."); }
  if (file?.app !== APP || !Number.isInteger(file.backup) || !isObject(file.data)) throw new Error("This file is not a backup from UIU Course Code Decoder.");
  if (file.backup > VERSION) throw new Error("This backup is from a newer version. Update the extension first.");
  const data = cleanBackup(file.data);
  if (!Object.keys(data).length) throw new Error("This backup is empty.");
  return { createdAt: Number.isFinite(Date.parse(file.createdAt)) ? Date.parse(file.createdAt) : 0, data };
}

/** What a restore writes and removes. A saved value the file does not have goes, except (unless exact) the results and the website list. */
export function restorePlan(data, exact = false) {
  const set = cleanBackup(data);
  const kept = exact ? [] : [KEYS.academicRecord, KEYS.allowedSites];
  return { set, remove: BACKUP_KEYS.filter(key => !Object.hasOwn(set, key) && !kept.includes(key)) };
}

/** What a backup holds, for the review: ["8 courses in My courses", ...]. */
export function backupSummary(data) {
  const count = (number, one, rest = "", many = one + "s") => number ? `${number} ${number === 1 ? one : many}${rest}` : "";
  return [
    count(data[KEYS.courseRecords]?.order.length, "course", " in My courses"),
    count(data[KEYS.draftCourses]?.order.length, "course", " in My plan"),
    count(data[KEYS.examRecords] && examTotal(data[KEYS.examRecords]), "saved exam"),
    count(Object.keys(data[KEYS.userCourses] ?? {}).length, "course", " you added or edited"),
    data[KEYS.academicRecord] && "Your results",
    "Settings"
  ].filter(Boolean);
}
