// What My exams shows: the saved exams by day, the usual exam days, and the exams that are over. Pure functions.
import { normalizeCourse } from "./catalog.js";
import { placeText } from "./day.js";
import { daysLeft, examDays, examOf, examProgress, examsTitle } from "./exam-records.js";
import { examClashes, examLabel, routineGroups, sameDayExams } from "./plan.js";
import { termName } from "./term.js";
import { dateStamp, formatDate, formatTime } from "./time.js";
import { joined, plural } from "./words.js";

const SITTINGS = { midterm: "Mid-terms", final: "Finals" };

/** "Day 5, Slot T3", "No central exam" or "Exam time not listed" */
export function usualExamText(course) {
  const { examDay, examSlot } = normalizeCourse(course);
  return examDay === "In-Class" ? "No central exam" : examLabel(examDay, examSlot) || "Exam time not listed";
}

/** Saved exams of one day that run at the same time, two by two: ["CSE 2215 and CSE 3313 are at the same time"]. */
const overlaps = exams => exams.flatMap((exam, index) => exams.slice(index + 1)
  .filter(other => exam.start < other.end && other.start < exam.end)
  .map(other => `${joined([exam.code, other.code])} are at the same time`));

/** Same slots first, then days with more than one exam in other slots: [{ kind: "danger" | "warning", text }]. */
export function usualWarnings(codes, catalog) {
  const clashes = examClashes(codes, catalog);
  const clashDays = new Set(clashes.map(({ day }) => day));
  return [
    ...clashes.map(({ courses }) => ({ kind: "danger", text: `Same usual exam slot: ${joined(courses)}` })),
    ...sameDayExams(codes, catalog).filter(({ day }) => !clashDays.has(day))
      .map(({ day, count, courses }) => ({ kind: "warning", text: `${count} exams on ${day}: ${joined(courses.map(({ code }) => code))}` }))
  ];
}

const NOT_DATES = "These are UIU's usual days and slots, not dates.";
const SAVE_THEM = "Save your real dates and rooms when UIU publishes them.";

/**
 * saved: the exam records, codes: My courses, term: the trimester of My courses
 * {
 *   subtitle,
 *   ahead: there are saved exams still to come,
 *   days: [{ date, title, when, tag, clashes: [text], items: [item] }]   today and later, nearest first
 *   usual: { title, note, warnings, rows: [{ code, name, text }] } or null
 *   past: { title, count, items: [item with `when`] } or null
 * }
 * item: { code, section, name, start, end, place, rooms, known, stray }
 * known: the course has a page. stray: the student has no such course, for example after dropping it.
 */
export function examPage({ saved, codes, catalog, term = "" }, now = new Date()) {
  const today = dateStamp(now);
  const ahead = saved.exams.length > 0 && !examProgress(saved, now).over;
  const item = exam => ({
    code: exam.code, section: exam.section && "Section " + exam.section, name: normalizeCourse(catalog[exam.code]).name || exam.title,
    start: exam.start, end: exam.end, place: exam.room || !exam.rooms.length ? placeText({ ...exam, exam: true }) : "", rooms: exam.room ? [] : exam.rooms,
    known: Object.hasOwn(catalog, exam.code),
    stray: ahead && exam.date >= today && codes.length > 0 && !codes.some(code => code === exam.code || exam.aliases.includes(code))
  });
  const all = examDays(saved);
  const days = ahead ? all.filter(({ date }) => date >= today) : [];
  const over = all.filter(day => !days.includes(day)).flatMap(({ date, exams }) =>
    exams.map(exam => ({ ...item(exam), when: `${formatDate(date)}, ${formatTime(exam.start)}` })));

  // Once the saved exams are over, the usual days tell about the next ones.
  const others = ahead ? codes.filter(code => !examOf(saved, code)) : codes;
  const nextFinals = !ahead && saved.kind === "midterm" && saved.exams.length > 0 && (!term || !saved.term || term === saved.term);
  const rows = routineGroups(others, catalog).flatMap(group => group.courses)
    .map(({ code, name }) => ({ code, name, text: usualExamText(catalog[code]) }));
  const usual = ahead ? { title: "No exam saved", note: NOT_DATES }
    : !others.length ? { title: "Your next exams", note: SAVE_THEM }
    : { title: nextFinals ? "Usual days for the finals" : "Usual exam days", note: `${NOT_DATES} ${SAVE_THEM}` };

  return {
    ahead,
    subtitle: [ahead && SITTINGS[saved.kind], termName(ahead ? saved.term || term : term || saved.term)].filter(Boolean).join(", "),
    days: days.map(({ date, exams }) => ({
      date, title: formatDate(date), when: daysLeft(date, today), tag: exams.length > 1 ? `${exams.length} exams on this day` : "", clashes: overlaps(exams), items: exams.map(item)
    })),
    usual: rows.length || (!ahead && saved.exams.length) ? { ...usual, warnings: usualWarnings(others, catalog), rows } : null,
    past: over.length ? { title: ahead ? "Exams that are over" : examsTitle(saved) + ", over", count: plural(over.length, "exam"), items: over } : null
  };
}
