// What the course card on websites shows. Pure functions.
import { courseFacts, courseLine } from "./course-row.js";
import { examKindName } from "./exam-records.js";
import { dateStamp, formatDate, formatTimeRange } from "./time.js";

const MAX_NEEDS = 3;

/** The saved exam until its day is over, then the usual day and slot again. usual is null while exam details are switched off. */
function examRow(usual, exam, today) {
  if (exam && exam.date >= today) {
    return { label: exam.kind ? examKindName(exam) + " exam" : "Exam", items: [{
      main: formatDate(exam.date), room: exam.room,
      sub: formatTimeRange(exam.start, exam.end) + (!exam.room && exam.rooms.length ? ". Room by student ID" : "") }] };
  }
  if (usual === null) return null;
  return { label: "Tentative exam", items: [{ main: usual || "Not listed", sub: exam ? `${examKindName(exam)} was on ${formatDate(exam.date)}` : "" }] };
}

/** needs: { courses: [{ code, name, credits, state }], none, note } or null. state is "" when the student's results are not known here. */
function needsRow(needs) {
  if (!needs) return null;
  const { courses, none, note } = needs;
  const items = courses.length > MAX_NEEDS
    ? [{ main: courses.map(({ code, state }) => code + (state && ` (${state})`)).join(", "), sub: "" }]
    : courses.map(({ code, name, credits, state }) => {
      const word = state.replace(/^./, letter => letter.toUpperCase());
      return name ? { main: name, sub: courseLine(code, credits, word) } : { main: code, sub: word };
    });
  if (note) items.push({ main: courses.length ? "" : note, sub: courses.length ? note : "" });
  if (!items.length) items.push({ main: none ? "No prerequisites" : "Not listed", sub: "" });
  return { label: "Prerequisites", items };
}

/** The next class, or without class times every room that is known. */
function classRow(own) {
  if (own?.next) {
    const { when, room, online } = own.next;
    return { label: "Next class", items: [{ main: when, room: online ? "" : room, sub: online || room ? "" : "No room yet",
      ...(online && { online: true }) }] };
  }
  return own?.classes.length ? { label: "Class", items: own.classes.map(({ when, room }) => ({ main: when, room, sub: room ? "" : "No room yet" })) } : null;
}

/**
 * course: { key, name, credits }
 * own: from pageClass, or null; exam: the saved exam of the student's section, or null
 * oldCode: the code the page prints when it is an old one; status: what the saved results say about the course
 * { name, code: "CSE 3313", facts: ["3 credits", "Section A"], rows: [{ label, items: [{ main, sub, room }] }] }
 * The name stands on top, the code and the facts below it. room stands at the end of its row and can be copied.
 */
export function courseCard({ course, own = null, usual = null, exam = null, needs = null, status = "", oldCode = "" }, today = dateStamp()) {
  const text = (label, main) => main ? { label, items: [{ main, sub: "" }] } : null;
  return {
    name: course.name,
    code: course.key,
    facts: courseFacts(course.credits, own?.section && "Section " + own.section),
    rows: [
      text("Your section", own?.yourSection), classRow(own), examRow(usual, exam, today), needsRow(needs), text("Your status", status), text("Previous code", oldCode)
    ].filter(Boolean)
  };
}
