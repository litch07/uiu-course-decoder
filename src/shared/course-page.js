// What the course page says: the student's class, exam and results, and which courses belong to this one. Pure functions.
import { normalizeCourse, prerequisiteCodes } from "./catalog.js";
import { meetingGroups, realSection, roomLabel } from "./course-records.js";
import { creditMinimum } from "./eligibility.js";
import { examKindName } from "./exam-records.js";
import { examLabel } from "./plan.js";
import { termName } from "./term.js";
import { dateStamp, formatDate, formatTime } from "./time.js";
import { joined, plural } from "./words.js";

export const creditsText = credits => credits ? plural(credits, "credit") : "Credits not listed";

/** "3 credits, trimester 3 of B.Sc. in CSE", or "3 credits, B.Sc. in CSE: Electives" for a course without a trimester. */
export function placeLine(credits, place = "", program = "") {
  const where = /^(?:Trimester|Semester) \d+$/.test(place) ? `${place.toLowerCase()} of ${program}` : place && `${program}: ${place}`;
  return [creditsText(credits), where].filter(Boolean).join(", ");
}

const timeSpan = (start, end) => `${formatTime(start)} to ${formatTime(end)}`;

/**
 * The class times of a record, one for all days that share it: [{ when: "Sat and Tue, 8:30 AM to 9:50 AM", room: "Room 305" }].
 * room is "" while it is not known. missing: the place of the first meeting without a room in the record, or -1.
 */
export const classTimes = record => meetingGroups(record).map(({ days, start, end, room }) => ({
  when: [joined(days), start !== null && timeSpan(start, end)].filter(Boolean).join(", ") || "Class time not set",
  room: room && roomLabel(room),
  missing: room ? -1 : record.meetings.findIndex(meeting => !meeting.room && meeting.start === start && meeting.end === end)
}));

/** "Section B" and "Faculty ABC", or "" for what is not known. */
export const sectionText = record => [realSection(record) && "Section " + realSection(record), record.group && "Group " + record.group].filter(Boolean).join(", ");
export const facultyText = ({ faculty }) => faculty && (/^faculty\b/i.test(faculty) ? faculty : "Faculty " + faculty);

/** What the saved results say in one sentence, or "". */
function resultText({ state, retaking, marked, attempts }) {
  if (marked) return "Marked as completed by you";
  if (state === "done") {
    if (retaking) return "You have completed this course and are retaking it.";
    return attempts.some(({ status }) => status === "waived") ? "This course is waived for you." : "You have completed this course.";
  }
  const last = attempts.findLast(({ status, grade }) => ({ running: status === "running", failed: grade === "F",
    withdrawn: status === "withdrawn", dropped: status === "dropped" })[state] ?? true);
  const when = last?.term ? " in " + termName(last.term) : "";
  return { running: `Running${when}`, failed: `Failed${when}`, withdrawn: `Withdrawn${when}`, dropped: `Dropped${when}` }[state]
    ?? `UCAM shows ${last?.grade ? "the grade " + last.grade : "no grade"}${when}`;
}

/**
 * What a course is to the student besides a class of this trimester, and what can be done with it.
 * own: its entry in courseStates; planTerm: the trimester of the plan
 * lines: [{ kind: "plan" | "marked" | "result", text }], more than one can be true
 * add: "" when it is in a list already, "main", or "second" after a pass; mark: the student can say it is done
 */
export function standing({ mine = false, planned = false, planTerm = "", own = null }) {
  const running = own?.state === "running";
  const lines = [
    planned && { kind: "plan", text: "In my plan" + (planTerm ? " for " + termName(planTerm) : "") },
    // The class above says it already.
    own && !(running && mine) && { kind: own.marked ? "marked" : "result", text: resultText(own) }
  ].filter(Boolean);
  const free = !mine && !planned;
  return { lines, add: !free ? "" : own?.state === "done" || running ? "second" : "main", mark: free && !own };
}

const RESULTS = { running: "Running", dropped: "Dropped", withdrawn: "Withdrawn", waived: "Waived" };
/** Each time the course was taken: [{ term: "Fall 2024", result: "B+" }]. */
export const resultRows = (own = null) => (own?.attempts ?? []).map(({ term, grade, status }) =>
  ({ term: termName(term) || "Trimester not listed", result: RESULTS[status] ?? (grade || "No grade yet") }));

/**
 * The exam: the saved one until its day is over, then the usual day and slot again.
 * { title, text, room, rooms, saved }. rooms: the lines to find the room by student ID in. saved: there is a saved exam to remove.
 */
export function examInfo(course, exam = null, today = dateStamp()) {
  if (exam && exam.date >= today) {
    return { title: `${formatDate(exam.date)}, ${timeSpan(exam.start, exam.end)}`, text: exam.kind ? examKindName(exam) + " exam" : "Exam",
      room: exam.room && roomLabel(exam.room), rooms: exam.room ? [] : exam.rooms, saved: true };
  }
  const { examDay, examSlot } = normalizeCourse(course);
  const inClass = examDay === "In-Class";
  const text = inClass ? "Assessed in class or by lab viva" : "Tentative exam day";
  return { title: inClass ? "No central exam" : examLabel(examDay, examSlot) || "Not listed yet",
    text: exam ? `${text}. ${examKindName(exam)} was on ${formatDate(exam.date)}.` : text, room: "", rooms: [], saved: !!exam };
}

/**
 * The courses to pass before this one: { rows: [{ code, state }], notes }.
 * course: a catalog record with the prerequisites of the student's program. states: from courseStates, or null when nothing is saved.
 */
export function needs(course, states = null, credits = 0) {
  const { prerequisites, prerequisiteNote: note } = normalizeCourse(course);
  const rows = prerequisiteCodes(course).map(code => ({ code, state: !states ? ""
    : { done: "Completed", running: "Running" }[states[code]?.state] ?? "Not completed" }));
  const own = states && creditMinimum(note) !== null ? ` You have ${credits}.` : "";
  const sentence = note && !/[.!?]$/.test(note) ? note + "." : note;
  return { rows, notes: [note ? sentence + own : rows.length ? "" : prerequisites.length ? "No prerequisites." : "No prerequisites listed. Check with your department."].filter(Boolean) };
}

/** The courses that need this one, those of the student's program first. */
export const nextCourses = (codes, inProgram = new Set()) => [...codes].sort((a, b) => inProgram.has(b) - inProgram.has(a));

/**
 * The steps of the prerequisite map: [{ title, unresolved, rows: [{ code, note }] }], the courses to pass first in order.
 * stages: from the prerequisite graph. direct: the courses this one needs itself. ownNeeds: code -> what that course needs.
 */
export const mapSteps = (stages, direct, ownNeeds) => stages.map(({ codes, unresolved }, index) => ({
  title: unresolved ? "Circular prerequisites" : stages.length > 1 ? `Step ${index + 1}` : "",
  unresolved: !!unresolved,
  rows: codes.map(code => {
    const own = ownNeeds(code);
    // The last step is all needed by this course itself; an earlier one says so where it is.
    const also = index < stages.length - 1 && direct.includes(code) ? "Also a direct prerequisite" : "";
    return { code, note: [own.length ? "Requires " + joined(own) : "", also].filter(Boolean).join(". ") };
  })
}));

/** What the map holds, in one line. missing: how many of the courses this one needs itself are not passed. */
export const mapSummary = (before, after, missing) =>
  `${before ? plural(before, "prerequisite") : "No prerequisites listed"}. ${after ? `Required for ${plural(after, "course")}` : "Not a prerequisite for any other course"}.`
  + (missing ? ` ${plural(missing, "prerequisite")} not completed.` : "");
