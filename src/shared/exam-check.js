// The check for new tentative exam slots: reads the exam routines that UCAM shows and compares them with what the student sees.
// Pure functions. What the student takes over is a layer of the catalog, see cleanLiveExams in catalog.js.
import { baseExam, courseCode, examPair, mergeLayers, samePair } from "./catalog.js";
import { parseTerm } from "./term.js";

/** UCAM's public page with the exam routines, each one a published Google Sheet in a frame. */
export const ROUTINE_PAGE = "https://ucam.uiu.ac.bd/Student/ExamRoutineViewer.aspx";

const MAX_SHEETS = 12;
const SLOTS = [1, 2, 3];
/** A routine with less than this was not read right. */
const MIN_COURSES = 10;
const MIN_DAYS = 4;
/** A routine for the trimester the catalog is for changes a few courses. When more of them differ, its layout has changed. */
const MAX_CHANGED = 1 / 3;

/** The addresses of the sheets in the page, as CSV files. Any other frame is left out. */
export function routineLinks(html) {
  const frames = String(html).matchAll(/<iframe\b[^>]*?\ssrc\s*=\s*["'](https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[\w-]+)\/pubhtml([^"']*)["']/gi);
  const links = [...frames].map(([, sheet, query]) => {
    const gid = query.match(/[?&;]gid=(\d+)/)?.[1];
    return `${sheet}/pub?output=csv${gid ? `&single=true&gid=${gid}` : ""}`;
  });
  return [...new Set(links)].slice(0, MAX_SHEETS);
}

/** The rows of a CSV file. Line breaks and double spaces inside a cell become one space. */
export function readCsv(text) {
  const rows = [[""]];
  let quoted = false;
  const source = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    const row = rows.at(-1);
    if (quoted) {
      if (char !== '"') row[row.length - 1] += char;
      else if (source[i + 1] === '"') { row[row.length - 1] += char; i++; }
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ",") row.push("");
    else if (char === "\n") rows.push([""]);
    else row[row.length - 1] += char;
  }
  return rows.map(row => row.map(cell => cell.replace(/\s+/g, " ").trim()));
}

const dayOf = cell => Number(/^Day ([1-9])$/i.exec(cell ?? "")?.[1] ?? 0);
const inOrder = (found, wanted) => found.length === wanted.length && found.every((value, index) => value === wanted[index]);

/** Days stand side by side, each with a column for Time 1 to 3 (EEE). */
function daysAcross(rows) {
  const at = rows.findIndex(row => row.filter(dayOf).length >= MIN_DAYS);
  if (at < 0) return null;
  let day = 0;
  const columns = (rows[at + 1] ?? []).flatMap((cell, index) => {
    day = dayOf(rows[at][index]) || day;
    const slot = Number(/^Time ([1-9])$/i.exec(cell)?.[1] ?? 0);
    return slot ? [{ index, day, slot }] : [];
  });
  const days = rows[at].map(dayOf).filter(Boolean);
  if (!inOrder(columns.map(({ day, slot }) => day + "/" + slot), days.flatMap(item => SLOTS.map(slot => item + "/" + slot)))) return null;
  return rows.slice(at + 2).flatMap(row => columns.map(({ index, day, slot }) => ({ cell: row[index], day, slot })));
}

/** A row starts with its day, and Morning (Time 1), Noon (Time 2) and Afternoon (Time 3) have a column with codes each (business, English). */
function timeColumns(rows) {
  const slotOf = cell => Number(/\(Time ([1-9])\)/i.exec(cell)?.[1] ?? 0);
  const at = rows.findIndex(row => /^Day$/i.test(row[0]) && row.some(slotOf));
  if (at < 0) return null;
  const columns = rows[at].flatMap((cell, index) => slotOf(cell) ? [{ index, slot: slotOf(cell) }] : []);
  if (!inOrder(columns.map(({ slot }) => slot), SLOTS)) return null;
  return rows.slice(at + 1).filter(row => /^[1-9]$/.test(row[0]))
    .flatMap(row => columns.map(({ index, slot }) => ({ cell: row[index], day: Number(row[0]), slot })));
}

/** A row for each slot of a day, named T1 to T3, with the codes beside it (CSE and Data Science). */
function slotRows(rows) {
  let day = 0;
  const cells = rows.flatMap(row => {
    day = dayOf(row[0]) || day;
    const slot = Number(/^T([1-9])$/i.exec(row[1] ?? "")?.[1] ?? 0);
    return day && slot ? row.slice(2).map(cell => ({ cell, day, slot })) : [];
  });
  return cells.length ? cells : null;
}

/** The four-digit codes in a cell such as "CSI 309/CSE 4509 (BSCSE)". The old three-digit ones stand beside the new ones. */
const codesIn = cell => [...String(cell ?? "").matchAll(/\b([A-Z]{2,5}) ?(\d{4}[A-Z]?)\b/g)].map(([, subject, number]) => courseCode(subject + " " + number));

/** The trimester a routine is for. The first lines name it; notes at the end can name older ones. */
const sheetTerm = rows => parseTerm(rows.slice(0, 6).flat().find(cell => parseTerm(cell)));

/**
 * One exam routine: { term, slots: Map of code -> [examDay, examSlot] }, or null when it is not laid out as expected.
 * A course with exams in several slots of a day has no slot, as in the catalog. One with several days is left out.
 */
export function readSheet(text) {
  const rows = readCsv(text);
  const term = sheetTerm(rows);
  const cells = daysAcross(rows) ?? timeColumns(rows) ?? slotRows(rows);
  if (!term || !cells) return null;
  const found = new Map();
  for (const { cell, day, slot } of cells) {
    for (const code of codesIn(cell)) found.set(code, [...found.get(code) ?? [], { day, slot }]);
  }
  const all = [...found.values()].flat();
  const right = found.size >= MIN_COURSES && new Set(all.map(({ day }) => day)).size >= MIN_DAYS && inOrder([...new Set(all.map(({ slot }) => slot))].sort(), SLOTS);
  if (!right) return null;
  const slots = [...found].filter(([, times]) => times.every(({ day }) => day === times[0].day))
    .map(([code, times]) => [code, ["Day " + times[0].day, times.every(({ slot }) => slot === times[0].slot) ? "T" + times[0].slot : ""]]);
  return { term, slots: new Map(slots) };
}

/**
 * The slots that differ from what the student sees: [{ code, now: [examDay, examSlot], own }], by code. slots: [[code, pair]]
 * own: the student set the exam of this course themselves, so UCAM's only replaces it when they choose that.
 * Left out: courses that are neither in the catalog nor added by the student, and those they removed.
 */
export function slotChanges(slots, layers) {
  const seen = mergeLayers(layers);
  return [...slots].filter(([code, now]) => Object.hasOwn(seen, code) && !samePair(examPair(seen[code]), now))
    .map(([code, now]) => ({ code, now, own: !samePair(baseExam(layers, code), examPair(layers.shared[code])) }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/**
 * What the exam routines change: { term, read, failed, changes }.
 * texts: the CSV files, null for one that did not load. since: the newest trimester the course data is for; older routines are left out
 * read: how many routines were compared; failed: how many could not be read
 */
export function compareRoutines(texts, layers, since = "") {
  const isOld = text => { const term = sheetTerm(readCsv(text)); return !!term && term < since; };
  const sheets = texts.filter(text => text === null || !isOld(text)).map(text => text === null ? null : readSheet(text));
  const known = sheets.filter(Boolean);
  const term = known.map(sheet => sheet.term).sort().at(-1) ?? "";
  const isBroken = ({ slots }) => {
    const compared = [...slots.keys()].filter(code => Object.hasOwn(layers.shared, code)).length;
    return slotChanges(slots, layers).filter(({ own }) => !own).length > compared * MAX_CHANGED;
  };
  const newest = known.filter(sheet => sheet.term === term);
  // A new trimester may move every exam.
  const broken = term === since ? newest.filter(isBroken) : [];
  const compared = newest.filter(sheet => !broken.includes(sheet));
  const slots = new Map();
  const unsure = new Set();
  for (const [code, pair] of compared.flatMap(sheet => [...sheet.slots])) {
    if (slots.has(code) && !samePair(slots.get(code), pair)) unsure.add(code);
    slots.set(code, pair);
  }
  return {
    term, read: compared.length, failed: sheets.filter(sheet => !sheet).length + broken.length,
    changes: slotChanges([...slots].filter(([code]) => !unsure.has(code)), layers)
  };
}

/** The live layer after the student took over `changes`, see slotChanges. A slot that is back to what it was without UCAM needs no entry. */
export function takeSlots(layers, changes, term, now = Date.now()) {
  const slots = { ...layers.live.slots };
  for (const change of changes) {
    const was = examPair(layers.shared[change.code]);
    const own = baseExam(layers, change.code);
    if (samePair(own, change.now)) delete slots[change.code];
    else slots[change.code] = { was, now: change.now, ...(samePair(own, was) ? {} : { own }) };
  }
  return { term, savedAt: now, slots };
}
