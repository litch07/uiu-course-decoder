// Reads the student's own exam routine on UIU's exam site after they press a button there.
// The site signs students in with their UCAM password: its form is never read or filled.
// The student ID in the notice line only picks the exam room and is not returned.
import { courseCode } from "./catalog.js";
import { cleanExams } from "./exam-records.js";
import { cellLines, cellText, everyRow, headingRows, plainTables } from "./page-text.js";
import { parseTerm } from "./term.js";
import { parseTimeRange } from "./time.js";

export const EXAMCON = "https://examcon.uiu.ac.bd/";

const TABLE_ID = "datatable-tabletools";
const HEADERS = { codes: /\bcode\b/i, section: /\bsection\b/i, title: /\btitle\b/i, date: /\bdate\b/i, time: /\btime\b/i, room: /\broom\b/i };
const NOTICE = /\b(mid|final)[\w\s-]*exam\s+schedule\s+of\b.*\((\d{9,10})\)\s*(.*)/i;
const ROOM = /^(.+?)\s*\(\s*(\d{9,10})\s*(?:-|–|to)\s*(\d{9,10})\s*\)$/i;

/** Older student IDs have 9 digits. Newer ones have 10, with a 4-digit serial: "011182034" -> "0111820034". */
export const longId = id => id.length === 9 ? id.slice(0, 6) + "0" + id.slice(6) : id;

/** "The Mid-term Exam schedule of … (0112330000) for the Fall 2026" -> { kind, id, term }, or null. */
export function parseNotice(line) {
  const match = String(line ?? "").replace(/\s+/g, " ").match(NOTICE);
  return match && { kind: match[1].toLowerCase() === "mid" ? "midterm" : "final", id: match[2], term: parseTerm(match[3]) };
}

/** The room whose ID range holds the student's ID: { room, rooms }. Without exactly one, every room is listed. */
export function pickRoom(lines, id) {
  const entries = lines.map(line => {
    const [, room, from, to] = line.match(ROOM) ?? [];
    return room ? { line, room, from: longId(from), to: longId(to) } : { line, room: line };
  });
  if (entries.length === 1 && !entries[0].from) return { room: entries[0].room, rooms: [] };
  const own = id ? new Set(entries.filter(({ from, to }) => from && from <= longId(id) && longId(id) <= to).map(({ room }) => room)) : new Set();
  return own.size === 1 ? { room: [...own][0], rooms: [] } : { room: "", rooms: lines };
}

/** The code to show for an exam that several courses share: the student's own course, or else one from the catalog. */
export const pickCode = (codes, mine, catalog) => codes.find(code => mine.includes(code)) ?? codes.find(code => Object.hasOwn(catalog, code)) ?? codes[0];

/** Where each value stands in a header row, or null when it is not the header of the exam routine. */
export function examColumns(cells) {
  const columns = Object.fromEntries(Object.entries(HEADERS).map(([name, pattern]) => [name, cells.findIndex(cell => pattern.test(cell))]));
  return Object.values(columns).includes(-1) ? null : columns;
}

/** One row as an exam. rows: { codes, section, title, date, time } as text, room as lines. */
export function parseExam({ codes, section, title, date, time, room }, { id = "", mine = [], catalog = {} } = {}) {
  const list = codes.split("/").map(courseCode).filter(Boolean);
  return { code: pickCode(list, mine, catalog), aliases: list, section, title, date, ...parseTimeRange(time), ...pickRoom(room, id) };
}

const isHeader = row => !!examColumns([...row.cells].map(cellText));

/** The exam routine table, or null while the student is not signed in. Reads only column titles, unless it is passed everyRow. */
export function findExams(doc, rowsOf = headingRows) {
  const fits = table => rowsOf(table).some(isHeader);
  const table = doc.getElementById(TABLE_ID) ?? plainTables(doc).find(fits);
  return table && fits(table) ? table : null;
}

/** The innermost element that holds the whole notice line. */
function findNotice(doc) {
  const matches = [...doc.querySelectorAll("p, div, span, strong, b, label, h1, h2, h3, h4, h5, h6, td, li")]
    .filter(element => element.textContent.length < 400 && parseNotice(element.textContent));
  return parseNotice(matches.at(-1)?.textContent);
}

/** { records, skipped } from the page: the exams, and how many rows could not be read. mine and catalog help to name shared exams. */
export function readExams(doc, options = {}) {
  const table = findExams(doc, everyRow);
  if (!table) return { records: cleanExams(), skipped: 0 };
  const { kind, id, term } = findNotice(doc) ?? {};
  const header = [...table.rows].findIndex(isHeader);
  const columns = examColumns([...table.rows[header].cells].map(cellText));
  const rows = [...table.rows].slice(header + 1).filter(row => row.cells.length > Math.max(...Object.values(columns)));
  const records = cleanExams({ term, kind, exams: rows.map(row => {
    const texts = Object.fromEntries(Object.entries(columns).map(([name, column]) => [name, cellText(row.cells[column])]));
    return parseExam({ ...texts, room: cellLines(row.cells[columns.room]) }, { ...options, id });
  }) });
  return { records, skipped: rows.length - records.exams.length };
}
