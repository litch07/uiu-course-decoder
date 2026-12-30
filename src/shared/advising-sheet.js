// What the student may type for the advising sheet: a trimester, their name and their student ID. It stays on the device. Pure functions.
import { spreadsheetCsv } from "./csv.js";

const LIMITS = { term: 40, name: 80, studentId: 20 };

const text = (value, limit) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "";

/** { term, name, studentId, forTerm }: forTerm is the planned trimester the typed one was written for. */
export function cleanSheet(value) {
  const sheet = Object.fromEntries(Object.entries(LIMITS).map(([key, limit]) => [key, text(value?.[key], limit)]));
  return { ...sheet, forTerm: sheet.term ? text(value?.forTerm, 10) : "" };
}

/** The filled in details of the student: [["Name", "…"], ["Student ID", "…"]]. */
export function sheetLines(value) {
  const { name, studentId } = cleanSheet(value);
  return [["Name", name], ["Student ID", studentId]].filter(([, filled]) => filled);
}

/** The top of the sheet: { title, term, lines }. A typed trimester counts until the planned one changes. Empty fields have no line. */
export function sheetHead(value, plannedTerm, plannedName) {
  const { term, forTerm } = cleanSheet(value);
  return { title: "Course plan", term: term && forTerm === plannedTerm ? term : plannedName, lines: sheetLines(value) };
}

/** What is stored: null when every field is empty. */
export const storedSheet = value => {
  const sheet = cleanSheet(value);
  return sheet.term || sheet.name || sheet.studentId ? sheet : null;
};

/** A spreadsheet of planned courses. Sheet-only personal details stay out of the CSV. */
export const planCsv = (term, rows) => spreadsheetCsv([
  ["Trimester", "Course Code", "Course Name", "Credits", "Tentative exam"],
  ...rows.map(({ code, name, credits, exam }) => [term, code, name, credits, exam || "Not listed"])
]);
