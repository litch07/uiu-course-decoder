// Settings from storage and the lookups every part of the page script shares.
import { cleanAliases } from "../shared/catalog.js";
import { normalizeSection } from "../shared/course-records.js";
import { pageClass } from "../shared/page-class.js";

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
  program: "",
  records: {},
  calendar: null,
  theme: "system"
};

let courses = {};
let aliases = {};
let compactIndex = new Map();
const compact = code => code.replace(/\s+/g, "");

/** Old three-digit codes lead to the course under its current code. A code in the catalog always comes first. */
function buildIndex() {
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

/** What the card and Inline mode show for a course, depending on the popup toggles. */
export function courseDetails(course) {
  const details = { name: course.name, credits: course.credits || null, exam: null, prereq: null };
  if (settings.showExamInfo) {
    if (course.examDay.trim().toLowerCase() === "in-class") details.exam = "In-Class Evaluation";
    else if (course.examDay || course.examSlot) {
      details.exam = [course.examDay, course.examSlot && "Slot " + course.examSlot].filter(Boolean).join(", ");
    } else details.exam = "Schedule Pending / TBA";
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

/** The section in the "Section" column of a table row, or undefined. */
export function sectionInRow(cell) {
  const row = cell?.closest("tr");
  const table = row?.closest("table");
  for (const heading of [...(table?.rows || [])].slice(0, 3)) {
    if (heading === row || heading.cells.length !== row.cells.length) continue;
    const index = [...heading.cells].findIndex(item => SECTION_HEADING.test(item.textContent.trim()));
    if (index >= 0) return normalizeSection(row.cells[index].textContent) || undefined;
  }
  return undefined;
}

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
  const host = doc.location?.hostname;
  if (!settings.showSectionClassroom || (host !== "ucam.uiu.ac.bd" && host !== "elms.uiu.ac.bd")) return null;
  const section = sectionFromSuffix(data.cceSuffix) || sectionFromSuffix(data.cceAliasSuffix) || sectionInRow(cell);
  return pageClass(settings.records[hasClass(data.cceKey) ? data.cceKey : data.cceAliasKey], section, new Date(), settings.calendar);
}

// Page types with special handling.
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
