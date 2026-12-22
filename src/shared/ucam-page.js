// Reads the class schedule from UCAM's Student Home page after the student asks for it.
// The page also shows personal details, so only the schedule table and the current term are read, by id.
import { isTerm, parseTerm } from "./term.js";
import { parseWeekday } from "./time.js";

export const UCAM_PATTERN = "*://ucam.uiu.ac.bd/*";
export const UCAM_HOME = "https://ucam.uiu.ac.bd/";

const TABLE_ID = "ctl00_MainContainer_Class_Schedule";
const TERM_ID = "ctl00_lblCurrent";
const COURSE_CELL = /^[A-Z]{2,5}\s*\d{3,4}[A-Z]?\s*\([\w-]+\)$/i;
const MAX_CAPTURE = 20_000;

export const isUcam = url => /^https?:\/\/ucam\.uiu\.ac\.bd\//i.test(url ?? "");
export const isUcamHome = url => isUcam(url) && /\/StudentHome\.aspx$/i.test(new URL(url).pathname);

/** A cell's text as UCAM wrote it, without the names and marks this extension adds. */
function cellText(cell) {
  let text = "";
  (function visit(node) {
    if (node.nodeType === 3) text += node.nodeValue;
    else if (node.hasAttribute?.("data-cce-done")) text += node.dataset.cceOriginal || node.dataset.cceMatch || "";
    else if (!node.className?.toString().startsWith("cce-")) node.childNodes.forEach(visit);
  })(cell);
  return text.replace(/\s+/g, " ").trim();
}

const readRows = table => [...table.rows].map(row => ({ title: row.title, cells: [...row.cells].map(cellText) }));

const looksLikeSchedule = rows => rows.some(({ cells }) => cells.length === 1 && parseWeekday(cells[0])) &&
  rows.some(({ cells }) => COURSE_CELL.test(cells[0] ?? ""));

/** The schedule table: by its id, or the first table that looks like one if UCAM ever renames it. */
export function findSchedule(doc) {
  const named = doc.getElementById(TABLE_ID);
  if (named) return named;
  return [...doc.querySelectorAll("table")].find(table => !table.querySelector("table") && looksLikeSchedule(readRows(table))) ?? null;
}

/** { status: "ok", term, text, titles }, or { status: "signed-out" | "other-page" | "not-found" }. */
export function readSchedule(doc) {
  const table = findSchedule(doc);
  if (!table) {
    // Only checks that a login form is there. Its fields are never read.
    if (doc.querySelector('input[type="password"]')) return { status: "signed-out" };
    return { status: isUcamHome(doc.location?.href) ? "not-found" : "other-page" };
  }
  const rows = readRows(table);
  const titles = {};
  for (const { title, cells } of rows) if (title && COURSE_CELL.test(cells[0] ?? "")) titles[cells[0].replace(/\s*\(.*$/, "")] = title;
  return {
    status: "ok",
    term: parseTerm(doc.getElementById(TERM_ID)?.textContent),
    text: rows.map(({ cells }) => cells.join("\t")).join("\n"),
    titles
  };
}

/** A capture saved for the review, or null when it is not usable. */
export function cleanCapture(value) {
  if (typeof value?.text !== "string" || !value.text.trim() || value.text.length > MAX_CAPTURE) return null;
  const titles = Object.entries(value.titles ?? {}).filter(([, title]) => typeof title === "string").slice(0, 40);
  return {
    term: isTerm(value.term) ? value.term : "",
    text: value.text,
    titles: Object.fromEntries(titles.map(([code, title]) => [code.slice(0, 20), title.slice(0, 120)]))
  };
}
