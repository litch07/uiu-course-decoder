// Settings from storage and the lookups every part of the page script shares.
import { cleanAliases } from "../shared/catalog.js";
import { normalizeSection } from "../shared/course-records.js";
import { cleanExams, examOf, examText } from "../shared/exam-records.js";
import { eligibility } from "../shared/eligibility.js";
import { namesSection, pageClass } from "../shared/page-class.js";
import { cleanAcademicRecord, completedCredits, courseStates, hasRecord } from "../shared/record.js";

export const PROCESSED_ATTR = "data-cce-done";
export const ROUTINE_ORIGIN = "https://ucam.uiu.ac.bd";
export const SHEET_ORIGIN = "https://docs.google.com";

/** Course codes as written on pages: letters, optional space, digits, optional letter suffix. */
export const CODE_PATTERN = /(?<![\w-])[A-Za-z]+\s*[0-9]+[A-Za-z]*(?![\w-])/g;
export const codeMatcher = () => new RegExp(CODE_PATTERN.source, "g");

export const settings = {
  enabled: false,
  mode: "highlight",
  showExamInfo: false,
  showPrerequisites: false,
  showSectionClassroom: true,
  markMyCourses: true,
  courseAlerts: true,
  planned: [], // codes in Plan next
  program: "",
  records: {},
  exams: cleanExams(),
  calendar: null,
  theme: "system"
};

let courses = {};
let aliases = {};
let academicRecord = cleanAcademicRecord();
let studied = null; // { states, credits } of My record, worked out when first needed
let compactIndex = new Map();
const compact = code => code.replace(/\s+/g, "");

/** Old three-digit codes lead to the course under its current code. A code in the catalog always comes first. */
function buildIndex() {
  studied = null;
  compactIndex = new Map([
    ...Object.entries(aliases).filter(([, code]) => Object.hasOwn(courses, code)).map(([old, code]) => [compact(old), code]),
    ...Object.keys(courses).map(code => [compact(code), code])
  ]);
}

export function setCourses(value) {
  courses = value && typeof value === "object" ? value : {};
  buildIndex();
}

export function setAliases(value) {
  aliases = cleanAliases(value);
  buildIndex();
}

export function setAcademicRecord(record) {
  academicRecord = record;
  studied = null;
}

/** What My record says: { states, credits }, or null when it is empty. */
export function studiedCourses() {
  if (!hasRecord(academicRecord)) return null;
  if (!studied) {
    const states = courseStates(academicRecord, courses, aliases);
    studied = { states, credits: completedCredits(states) };
  }
  return studied;
}

/** "Done", "You can take it." or what is missing, for UCAM and eLMS while prerequisites are shown. "" without My record. */
export function recordStatus(course, doc) {
  const record = settings.showPrerequisites && isClassPage(doc.location) ? studiedCourses() : null;
  return record ? eligibility(course.key, course, record.states, record.credits).text : "";
}

export const hasCourses = () => Object.keys(courses).length > 0;
export const hasCourse = key => Object.hasOwn(courses, key);

/** Course details for text such as "cse1111", or null when it is not in the catalog. */
export function resolve(text) {
  const code = compact(String(text).toUpperCase());
  const key = compactIndex.get(code);
  if (!key) return null;
  const data = courses[key];
  const record = data && typeof data === "object" ? data : { name: data };
  // "My program" in the popup selects that program's prerequisite rule when the course has one.
  const variant = settings.program ? record.prerequisiteVariants?.[settings.program] : null;
  return {
    key,
    old: compact(key) !== code,
    name: record.name,
    credits: record.credits || null,
    examDay: record.examDay || "",
    examSlot: record.examSlot || "",
    prerequisites: Array.isArray(variant?.prerequisites) ? variant.prerequisites : record.prerequisites || [],
    prerequisiteNote: record.prerequisiteNote || ""
  };
}

const savedExam = data => examOf(settings.exams, data.cceKey) ?? examOf(settings.exams, data.cceAliasKey);

/** The usual exam day and slot from the catalog. */
function usualExam({ examDay, examSlot }) {
  if (examDay.trim().toLowerCase() === "in-class") return "In-Class Evaluation";
  return [examDay, examSlot && "Slot " + examSlot].filter(Boolean).join(", ");
}

/**
 * What the card and Inline mode show for a course, depending on the popup toggles. A saved exam takes the place of the usual day
 * and slot, unless the page shows another section of the course.
 * data: the marker's data; cell: the table cell it is in, if any
 */
export function courseDetails(course, data, cell) {
  const details = { name: course.name, credits: course.credits || null, exam: null, prereq: null };
  if (settings.showExamInfo) {
    const exam = savedExam(data);
    const own = exam && namesSection(shownSection(data, cell), exam.section) !== false;
    details.exam = examText(usualExam(course), own ? exam : null) || "Schedule Pending / TBA";
  }
  if (settings.showPrerequisites) {
    const codes = course.prerequisites.filter(code => code.toLowerCase() !== "none");
    const none = course.prerequisites.length === 1 && course.prerequisites[0].toLowerCase() === "none";
    const named = codes.map(code => {
      const found = resolve(code);
      return found?.name ? found.name + " (" + code + ")" : code;
    }).join(", ");
    const note = course.prerequisiteNote;
    details.inlinePrereq = codes.join(", ") + (note ? (codes.length ? " · " : "") + note : "");
    const text = note ? (named ? named + " (" + note + ")" : note) : named;
    details.prereq = none ? "No prerequisites" : text || "Prerequisites not listed";
  }
  return details;
}

/** "(B2)" -> "B2" */
export function sectionFromSuffix(suffix) {
  return typeof suffix === "string"
    ? suffix.trim().match(/^\(([A-Z]{1,2}\d{0,3}|\d{1,5})\)$/i)?.[1].toUpperCase() : undefined;
}

const SECTION_HEADING = /^sec(?:tion)?\.?$/i;

/** The text of the "Section" column in the row of a table cell, or undefined. */
function sectionColumn(cell) {
  const row = cell?.closest("tr");
  const table = row?.closest("table");
  for (const heading of [...(table?.rows || [])].slice(0, 3)) {
    if (heading === row || heading.cells.length !== row.cells.length) continue;
    const index = [...heading.cells].findIndex(item => SECTION_HEADING.test(item.textContent.trim()));
    if (index >= 0) return row.cells[index].textContent.trim();
  }
  return undefined;
}

/** The section in the "Section" column of a table row, or undefined when it holds none or several. */
export const sectionInRow = cell => normalizeSection(sectionColumn(cell)) || undefined;

/** The section, or the text of the section column, that the page shows for a course. */
const shownSection = (data, cell) => sectionFromSuffix(data.cceSuffix) || sectionFromSuffix(data.cceAliasSuffix) || sectionColumn(cell);

/** The student has this course in My courses with a section or class times. */
export function hasClass(key) {
  const record = settings.records[key];
  return !!(record?.section || record?.meetings.length);
}

/**
 * The student's section, class times and rooms for UCAM and eLMS (see pageClass), or null elsewhere.
 * data: the marker's data; cell: the table cell it is in, if any
 */
export function sectionDetails(data, doc, cell) {
  const classPage = isClassPage(doc.location);
  if (!settings.showSectionClassroom || (!classPage && !isPublishedSheet(doc.location))) return null;
  const section = sectionFromSuffix(data.cceSuffix) || sectionFromSuffix(data.cceAliasSuffix) || sectionInRow(cell);
  const own = pageClass(settings.records[hasClass(data.cceKey) ? data.cceKey : data.cceAliasKey], section, new Date(), settings.calendar, savedExam(data));
  if (classPage || !own) return own;
  // Exam routine sheets get the exam only. Class times and rooms stay on UCAM and eLMS.
  return own.exam || own.yourSection ? { ...own, section: "", classes: [], next: "", soon: false, chip: "" } : null;
}

/** "section" when the page shows the student's own section of a course, "course" when only the course is known, or "". */
export function ownCourse(data, cell) {
  if (!settings.markMyCourses) return "";
  const record = settings.records[data.cceKey] ?? settings.records[data.cceAliasKey];
  const exam = savedExam(data);
  if (!record && !exam) return "";
  const same = namesSection(shownSection(data, cell), record?.section || exam?.section);
  return same === false ? "" : same ? "section" : "course";
}

// Page types with special handling.
/** Pages of UIU itself, the only ones that show class times, rooms and My record. */
const isClassPage = location => ["ucam.uiu.ac.bd", "elms.uiu.ac.bd"].includes(location?.hostname);
export const isSheetsHome = location => location?.hostname === "docs.google.com" &&
  /^\/spreadsheets(?:\/u\/\d+)?\/?$/.test(location.pathname);
export const isPublishedSheet = location => location?.origin === SHEET_ORIGIN &&
  /^\/spreadsheets\/.*\/pubhtml(?:\/sheet)?\/?$/.test(location.pathname);
export const isRoutineViewer = location => location?.origin === ROUTINE_ORIGIN &&
  /^\/Student\/ExamRoutineViewer\.aspx$/i.test(location.pathname);
/** The editable Sheets grid is drawn on a canvas and is left alone. */
export const isSheetsEditor = location => location?.hostname === "docs.google.com" &&
  /^\/spreadsheets(?:\/|$)/.test(location.pathname) && !isSheetsHome(location) && !isPublishedSheet(location);

export function isSheetContext(element) {
  const location = element.ownerDocument?.location;
  return !!(location?.hostname === "docs.google.com" && location.pathname.startsWith("/spreadsheets/")) ||
    !!element.closest(".waffle, .ritz, .docs-sheet-container");
}

/** Exam routine tables: published Sheets and the UCAM routine viewer. */
export function isExamTableCell(cell) {
  return !!cell && (isSheetContext(cell) || isRoutineViewer(cell.ownerDocument.location));
}

export const INTERACTIVE = "a, button, input, select, textarea, [tabindex]";
