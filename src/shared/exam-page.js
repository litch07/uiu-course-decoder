// What My exams shows: the saved exams by day, the tentative exams, and the exams that are finished. Pure functions.
import { normalizeCourse } from "./catalog.js";
import { placeText } from "./day.js";
import { daysLeft, EXAM_KINDS, examDays, examOf, examProgress } from "./exam-records.js";
import { examClashes, examLabel, routineGroups, sameDayExams } from "./plan.js";
import { termName } from "./term.js";
import { dateStamp, formatDate, formatTime } from "./time.js";
import { joined, plural } from "./words.js";

export const EXAM_NOT_LISTED = "Exam time not listed";

/** "Day 5, Slot T3", "No central exam" or "Exam time not listed" */
export function usualExamText(course) {
  const { examDay, examSlot } = normalizeCourse(course);
  return examDay === "In-Class" ? "No central exam" : examLabel(examDay, examSlot) || EXAM_NOT_LISTED;
}

/**
 * What a check of UCAM's exam routines found: { title, text }. result: see compareRoutines; isMine(code): the student has that course
 * "3 courses changed" and "In UCAM's exam routines for Spring 2027. 1 is in your courses or plan.", or "No changes found."
 * Courses whose exam the student edited are counted apart, because updating leaves them as they are.
 */
export function checkText({ term, read, failed, changes }, isMine) {
  const missed = failed ? `${plural(failed, "exam routine")} could not be read.` : "";
  if (!read) return { title: "UCAM has no newer exam routine.", text: missed };
  const edited = changes.filter(({ own }) => own).length;
  const others = changes.filter(({ own }) => !own);
  const mine = others.filter(({ code }) => isMine(code)).length;
  const differs = `${plural(edited, "course")} you edited ${edited === 1 ? "differs" : "differ"}`;
  const say = (title, ...parts) => ({ title, text: parts.filter(Boolean).join(" ") });
  if (edited && !others.length) return say(`${differs} from UCAM`, `Your exam ${edited === 1 ? "slot stays" : "slots stay"} unless you choose UCAM's in the review.`, missed);
  return others.length
    ? say(`${plural(others.length, "course")} changed`, `In UCAM's exam routines for ${termName(term)}.`,
      !mine ? "None is in your courses or plan." : `${mine} ${mine === 1 ? "is" : "are"} in your courses or plan.`, edited && `${differs} too. Review to choose.`, missed)
    : { title: "No changes found.", text: [`Checked ${plural(read, "exam routine")} for ${termName(term)}.`, missed].filter(Boolean).join(" ") };
}

/**
 * What the strip on UCAM's exam routine page says: { title, text }. changes: those that are left, see slotChanges; updated: how many were taken over
 * isMine(code): the student has that course; null when the page is not to say it
 */
export function slotStrip(changes, updated, isMine) {
  const edited = changes.filter(({ own }) => own).length;
  const others = changes.filter(({ own }) => !own);
  const mine = isMine ? others.filter(({ code }) => isMine(code)).length : 0;
  const differs = `${plural(edited, "course")} you edited ${edited === 1 ? "differs" : "differ"}`;
  const say = (title, ...parts) => ({ title, text: parts.filter(Boolean).join(" ") });
  if (others.length) {
    return say(`${plural(others.length, "tentative exam slot")} here ${others.length === 1 ? "differs" : "differ"} from the extension.`,
      mine && `${mine} ${mine === 1 ? "is" : "are"} in your courses or plan.`, edited && `${differs} too.`);
  }
  if (updated) return say(`${plural(updated, "exam slot")} updated.`, `You can revert ${updated === 1 ? "it" : "them"} in Course data.`, edited && `${differs} from this page.`);
  return say(`${differs} from this page.`, `Your exam ${edited === 1 ? "slot stays" : "slots stay"} unless you choose UCAM's in the review.`);
}

/**
 * The review in that strip, the student's courses first, then those they edited: [{ code, title, was, now, own }].
 * courseOf(code): the course as the student sees it: { name, examDay, examSlot }
 */
export function slotReview(changes, courseOf, isMine) {
  const rank = ({ code, own }) => own ? 1 : isMine?.(code) ? 0 : 2;
  return changes.toSorted((a, b) => rank(a) - rank(b)).map(({ code, now: [examDay, examSlot], own }) => {
    const { name, ...course } = courseOf(code);
    return { code, own, title: `${name} (${code})`, was: `${own ? "Your edit" : "Now"}: ${usualExamText(course)}`, now: `On UCAM: ${usualExamText({ examDay, examSlot })}` };
  });
}

/** "3 exam slots are from UCAM. You can revert them in Course data.", or "" */
export function liveText({ slots }) {
  const count = Object.keys(slots).length;
  return count ? `${plural(count, "exam slot")} ${count === 1 ? "is" : "are"} from UCAM. You can revert ${count === 1 ? "it" : "them"} in Course data.` : "";
}

/** Saved exams of one day that run at the same time, two by two: ["Exam clash: CSE 2215 and CSE 3313"]. */
export const overlaps = exams => exams.flatMap((exam, index) => exams.slice(index + 1)
  .filter(other => exam.start < other.end && other.start < exam.end)
  .map(other => `Exam clash: ${joined([exam.code, other.code])}`));

/** Same slots first, then days with more than one exam in other slots: [{ kind: "danger" | "warning", day, text }]. */
export function usualWarnings(codes, catalog) {
  const clashes = examClashes(codes, catalog);
  const clashDays = new Set(clashes.map(({ day }) => day));
  return [
    ...clashes.map(({ day, courses }) => ({ kind: "danger", day, text: `Exam clash: ${joined(courses)}` })),
    ...sameDayExams(codes, catalog).filter(({ day }) => !clashDays.has(day))
      .map(({ day, count, courses }) => ({ kind: "warning", day, text: `${count} exams on ${day}: ${joined(courses.map(({ code }) => code))}` }))
  ];
}

const SAVE_THEM = "Save your exam routine when UIU publishes it.";
/** "Midterm exam", "Final exam", or "Exam" when the exam site did not say which */
const examName = kind => EXAM_KINDS[kind] ? EXAM_KINDS[kind] + " exam" : "Exam";

/**
 * saved: the exam records, codes: My courses, term: the trimester of My courses
 * What matters most stands open on top: the saved exams while one of them is running or to come, else the tentative ones.
 * Saved exams are finished once the last one has ended, by its date and end time.
 * {
 *   subtitle,
 *   main: { title, days: [day], missing } or null   the saved exams, as long as they are not finished
 *   tentative: { isMain, note, about, warnings, rows: [{ code, name, text }] } or null   the open section, or a closed group below `main`
 *   closed: [{ key, title, items: [item with `when`] }]   groups below them: the days that are over, and finished exams
 * }
 * day: { date, title, when, tag, clashes: [text], items: [item] }, today and later, nearest first
 * missing: names the courses without a saved exam, or ""
 * item: { code, section, name, start, end, place, rooms, known, stray }
 * known: the course has a page. stray: the student has no such course, for example after dropping it.
 */
export function examPage({ saved, codes, catalog, term = "" }, now = new Date()) {
  const today = dateStamp(now);
  const hasSaved = saved.exams.length > 0;
  const ahead = hasSaved && !examProgress(saved, now).over;
  const item = exam => ({
    code: exam.code, section: exam.section && "Section " + exam.section, name: normalizeCourse(catalog[exam.code]).name || exam.title,
    start: exam.start, end: exam.end, place: exam.room || !exam.rooms.length ? placeText({ ...exam, exam: true }) : "", rooms: exam.room ? [] : exam.rooms,
    known: Object.hasOwn(catalog, exam.code),
    stray: ahead && exam.date >= today && codes.length > 0 && !codes.some(code => code === exam.code || exam.aliases.includes(code))
  });
  const overItem = exam => ({ ...item(exam), when: `${formatDate(exam.date)}, ${formatTime(exam.start)}` });
  const days = ahead ? examDays(saved).filter(({ date }) => date >= today) : [];
  const over = saved.exams.filter(({ date }) => !ahead || date < today).map(overItem);

  const others = ahead ? codes.filter(code => !examOf(saved, code)) : codes;
  const missing = others.filter(code => normalizeCourse(catalog[code]).examDay !== "In-Class");
  // Once the midterm exams are finished, the tentative days are for the final ones.
  const forFinals = !ahead && hasSaved && saved.kind === "midterm" && (!term || !saved.term || term === saved.term);
  const rows = routineGroups(codes, catalog).flatMap(group => group.courses)
    .map(({ code, name }) => ({ code, name, text: usualExamText(catalog[code]) }));
  const notDates = `These are UIU's tentative days and slots${forFinals ? " for the final exam" : ""}, not dates.`;

  return {
    subtitle: termName(ahead ? saved.term || term : term || saved.term),
    main: !ahead ? null : {
      title: examName(saved.kind), missing: missing.length ? `No exam saved for ${joined(missing)}.` : "",
      days: days.map(({ date, exams }) => ({
        date, title: formatDate(date), when: daysLeft(date, today), tag: exams.length > 1 ? `${exams.length} exams on this day` : "", clashes: overlaps(exams), items: exams.map(item)
      }))
    },
    tentative: !hasSaved && !codes.length ? null : {
      isMain: !ahead, about: notDates, warnings: usualWarnings(others, catalog), rows,
      note: !rows.length ? ahead ? "Save your classes to see their tentative exam days." : SAVE_THEM : ahead ? notDates : `${notDates} ${SAVE_THEM}`
    },
    closed: [
      over.length && (ahead ? { key: "past", title: "Past exams", items: over } : { key: "finished", title: `${examName(saved.kind)} (finished)`, items: over }),
      saved.midterms?.length && { key: "midterm", title: `${examName("midterm")} (finished)`, items: saved.midterms.map(overItem) }
    ].filter(Boolean)
  };
}
