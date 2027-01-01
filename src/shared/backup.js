// Backup file: what a student saved in the extension, to move to another browser or computer. Pure functions.
// { app: "uiu-course-decoder", backup: 1, createdAt, data: { storage key: value } }
// The shared catalog, calendars and program data are left out, because they are downloaded again.
import { courseCode, validateCourse } from "./catalog.js";
import { cleanPlan } from "./course-plan.js";
import { cleanCodes, cleanRecords } from "./course-records.js";
import { cleanSheet, storedSheet } from "./advising-sheet.js";
import { cleanExams, examsTitle, examTotal } from "./exam-records.js";
import { cleanProfile, PROGRAM_LABELS } from "./programs.js";
import { cleanAcademicRecord, hasRecord } from "./record.js";
import { normalizeSiteInput } from "./sites.js";
import { DISPLAY_MODES, KEYS } from "./storage.js";
import { termName } from "./term.js";
import { cleanReminder } from "./tomorrow.js";
import { joined, plural } from "./words.js";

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

const listed = (value, key = "order") => Array.isArray(value?.[key]) ? value[key] : [];
/** How many entries a value holds, before and after it is cleaned. The classes of a course count too. */
const ENTRIES = {
  [KEYS.userCourses]: value => isObject(value) ? Object.keys(value).length : 1,
  [KEYS.trash]: value => Array.isArray(value) ? value.length : 1,
  [KEYS.deleted]: value => Array.isArray(value) ? value.length : 1,
  [KEYS.allowedSites]: value => Array.isArray(value) ? value.length : 1,
  [KEYS.courseRecords]: value => isObject(value) ? listed(value).reduce((sum, code) => sum + 1 + listed(value.courses?.[code], "meetings").length, 0) : 1,
  [KEYS.draftCourses]: value => isObject(value) ? listed(value).length : 1,
  [KEYS.examRecords]: value => isObject(value) ? listed(value, "exams").length + listed(value, "midterms").length : 1,
  [KEYS.academicRecord]: value => isObject(value) ? listed(value, "attempts").length + listed(value, "marked").length : 1
};
const SETTINGS = [KEYS.mode, KEYS.theme, KEYS.showExamInfo, KEYS.showPrerequisites, KEYS.showSectionClassroom, KEYS.markMyCourses, KEYS.courseAlerts, KEYS.allowedSites, KEYS.eveningReminder];

/** How many entries of a file cannot be used and are left out. */
const damaged = (data, clean) => BACKUP_KEYS.filter(key => data[key] != null).reduce((sum, key) => {
  const count = ENTRIES[key] ?? (() => 1);
  return sum + Math.max(0, count(data[key]) - (clean[key] === undefined ? 0 : count(clean[key])));
}, 0);

/** stored: everything in the extension's storage. The results are left out unless the student wants them in the file. */
export function makeBackup(stored, { withRecord = false, now = Date.now() } = {}) {
  const data = cleanBackup(stored);
  if (!withRecord) delete data[KEYS.academicRecord];
  return { app: APP, backup: VERSION, createdAt: new Date(now).toISOString(), data };
}

/** Reads a backup file: { createdAt, data, skipped }, where skipped counts the damaged entries that are left out. Throws a message for the student when it is not one. */
export function readBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new Error("This file is not a backup from UIU Course Code Decoder."); }
  if (file?.app !== APP || !Number.isInteger(file.backup) || !isObject(file.data)) throw new Error("This file is not a backup from UIU Course Code Decoder.");
  if (file.backup > VERSION) throw new Error("This backup is from a newer version. Update the extension first.");
  const data = cleanBackup(file.data);
  if (!Object.keys(data).length) throw new Error("This backup is empty.");
  return { createdAt: Number.isFinite(Date.parse(file.createdAt)) ? Date.parse(file.createdAt) : 0, data, skipped: damaged(file.data, data) };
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

/* ---------- Before a restore ---------- */

const codesOf = {
  [KEYS.courseRecords]: data => data[KEYS.courseRecords]?.order ?? [],
  [KEYS.draftCourses]: data => data[KEYS.draftCourses]?.order ?? [],
  [KEYS.examRecords]: data => (data[KEYS.examRecords]?.exams ?? []).map(({ code }) => code),
  [KEYS.userCourses]: data => Object.keys(data[KEYS.userCourses] ?? {}),
  [KEYS.trash]: data => [...new Set([...data[KEYS.trash] ?? [], ...data[KEYS.deleted] ?? []])],
  [KEYS.academicRecord]: data => [...new Set([...data[KEYS.academicRecord]?.attempts ?? [], ...(data[KEYS.academicRecord]?.marked ?? []).map(code => ({ code }))].map(({ code }) => code))]
};
/** One course of a value, to see whether the file has other details for it. */
const detailsOf = {
  [KEYS.courseRecords]: (data, code) => data[KEYS.courseRecords].courses[code],
  [KEYS.examRecords]: (data, code) => data[KEYS.examRecords].exams.filter(exam => exam.code === code),
  [KEYS.userCourses]: (data, code) => data[KEYS.userCourses][code],
  [KEYS.academicRecord]: (data, code) => [data[KEYS.academicRecord].attempts.filter(attempt => attempt.code === code), data[KEYS.academicRecord].markedGrades?.[code]]
};
const PARTS = [
  [KEYS.courseRecords, "My courses", data => termName(data[KEYS.courseRecords]?.term)],
  [KEYS.draftCourses, "My plan", data => termName(data[KEYS.draftCourses]?.term)],
  [KEYS.examRecords, "Saved exams", data => data[KEYS.examRecords] && examsTitle(data[KEYS.examRecords]).replace(/ exams$/, ""), "exam"],
  [KEYS.academicRecord, "Results"],
  [KEYS.userCourses, "Courses you added or edited"],
  [KEYS.trash, "Trash"]
];
const LISTED = 6;
const short = codes => codes.length > LISTED ? `${codes.slice(0, LISTED).join(", ")} and ${codes.length - LISTED} more` : joined(codes);

/** The name and ID on this device: from UCAM, for the advising sheet, or typed for an export. */
export const hasPersonal = (stored, typed = false) => !!(stored[KEYS.studentDetails] || typed || cleanSheet(stored[KEYS.advisingSheet]).name || cleanSheet(stored[KEYS.advisingSheet]).studentId);

/** The advising sheet without the name and ID, as it is stored. */
export const sheetWithoutStudent = sheet => storedSheet({ ...cleanSheet(sheet), name: "", studentId: "" });

/**
 * What a restore changes: { rows: [{ label, now, file }], removed: [{ label, text }], kept: text }
 * file: the data of the backup; now: everything saved here, cleaned; personal: a name or ID is saved here
 */
export function compareBackup(file, now, personal = false) {
  const rows = [];
  const removed = [];
  const say = (data, codes, about, word) => codes.length ? [plural(codes.length, word), about?.(data)].filter(Boolean).join(", ") : "None";
  for (const [key, label, about, word = "course"] of PARTS) {
    const [here, there] = [codesOf[key](now), codesOf[key](file)];
    if (!here.length && !there.length) continue;
    if (key === KEYS.academicRecord && !there.length) { rows.push({ label, now: say(now, here, about, word), file: "Not in the file" }); continue; }
    const other = detailsOf[key] ? here.filter(code => there.includes(code) && JSON.stringify(detailsOf[key](now, code)) !== JSON.stringify(detailsOf[key](file, code))).length : 0;
    rows.push({ label, now: say(now, here, about, word), file: say(file, there, about, word) + (other ? ` (${other} different)` : "") });
    const gone = here.filter(code => !there.includes(code));
    if (gone.length) removed.push({ label, text: short(gone) });
  }
  const midterms = data => data[KEYS.examRecords]?.midterms?.length ?? 0;
  if (midterms(now) > midterms(file)) removed.push({ label: "Midterm exams", text: "Those that are over" });
  const program = data => PROGRAM_LABELS[data[KEYS.studentProfile]?.program] ?? "None";
  if (program(now) !== "None" || program(file) !== "None") rows.push({ label: "Program", now: program(now), file: program(file) });
  const different = SETTINGS.filter(key => !(key === KEYS.allowedSites && !file[key]) && JSON.stringify(now[key]) !== JSON.stringify(file[key])).length;
  rows.push({ label: "Settings", now: "Yours", file: different ? `${different} different` : "The same" });
  if (personal && file[KEYS.academicRecord]) removed.push({ label: "Name and student ID", text: "So they cannot go with other results" });
  const keeps = codesOf[KEYS.academicRecord](now).length > 0 && !file[KEYS.academicRecord];
  return { rows, removed, kept: keeps ? "Your results stay, because the file has none." : "" };
}
