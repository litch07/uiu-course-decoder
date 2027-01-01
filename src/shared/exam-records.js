// Exams saved from UIU's exam site. Pure functions.
//
// { term, kind, savedAt, exams: [exam], midterms? }  kind is "midterm", "final", or "" when the page did not say
// midterms: the finished midterm exams of the same trimester, kept beside the final exams, for My exams and the weeks that are over.
// They stay until the student saves the next routine or removes them. Exams that are over are marked as such.
// exam: { code, aliases, section, title, date, start, end, room, rooms }
// room is the student's own exam room. When it could not be picked, room is "" and rooms lists every room with its ID range.
import { cleanCodes, cleanRecord, MAX_TEXT, normalizeSection, roomLabel } from "./course-records.js";
import { isTerm } from "./term.js";
import { dateStamp, daysBetween, formatDate, formatTimeRange } from "./time.js";

export const EXAM_KINDS = Object.freeze({ midterm: "Midterm", final: "Final" });

const MAX_EXAMS = 30;
const isDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isTime = value => Number.isInteger(value) && value >= 0 && value <= 24 * 60;
const text = value => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) : "";

function cleanExam(value) {
  const [code] = cleanCodes([value?.code]);
  if (!code || !isDate(value.date) || !isTime(value.start) || !isTime(value.end) || value.start >= value.end) return null;
  return {
    code, aliases: cleanCodes(value.aliases).slice(0, 8).filter(alias => alias !== code),
    section: normalizeSection(value.section) ?? "", title: cleanRecord(value).title,
    date: value.date, start: value.start, end: value.end, room: text(value.room),
    rooms: (Array.isArray(value.rooms) ? value.rooms : []).map(text).filter(Boolean).slice(0, 12)
  };
}

const cleanList = value => (Array.isArray(value) ? value : []).slice(0, MAX_EXAMS).map(cleanExam).filter(Boolean)
  .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start || a.code.localeCompare(b.code));

/** Stored or captured exams in date order. Missing or broken data gives an empty list. */
export function cleanExams(value) {
  const exams = cleanList(value?.exams);
  const kind = Object.hasOwn(EXAM_KINDS, value?.kind ?? "") ? value.kind : "";
  const midterms = kind === "final" ? cleanList(value.midterms) : [];
  // Once the last final exam is removed, the midterm exams are what is saved.
  const onlyMidterms = !exams.length && midterms.length > 0;
  return {
    term: isTerm(value?.term) ? value.term : "",
    kind: onlyMidterms ? "midterm" : kind,
    savedAt: Number.isFinite(value?.savedAt) ? value.savedAt : 0,
    exams: onlyMidterms ? midterms : exams,
    ...(midterms.length && !onlyMidterms ? { midterms } : {})
  };
}

/** How many exams are saved, with the finished midterm exams that are kept beside the final ones. */
export const examTotal = ({ exams, midterms = [] }) => exams.length + midterms.length;

/** The exams of one day. */
export const examsOn = ({ exams }, date) => exams.filter(exam => exam.date === date);

/** The exams that are running or still to come. */
function examsLeft({ exams }, now) {
  const today = dateStamp(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  return exams.filter(exam => exam.date > today || (exam.date === today && exam.end > minutes));
}

/** The exam that is running or comes next: { days, exam: true, ...exam }, or null. days is 0 for today. */
export function nextExam(records, now = new Date()) {
  const [next] = examsLeft(records, now);
  return next ? { days: daysBetween(dateStamp(now), next.date), exam: true, ...next } : null;
}

/** Where a saved routine stands: { over, text }, with "Next in 3 days · 2 of 5 left" or "Over since Sat, 12 Dec". */
export function examProgress(records, now = new Date()) {
  const { exams } = records;
  const left = examsLeft(records, now);
  if (!left.length) return { over: true, text: exams.length ? "Over since " + formatDate(exams.at(-1).date) : "" };
  const next = daysLeft(left[0].date, dateStamp(now));
  return { over: false, text: [`Next ${next[0].toLowerCase()}${next.slice(1)}`, left.length < exams.length && `${left.length} of ${exams.length} left`]
    .filter(Boolean).join(" · ") };
}

/** Exams by date: [{ date, exams }]. */
export const examDays = records => [...new Set(records.exams.map(exam => exam.date))].map(date => ({ date, exams: examsOn(records, date) }));

/** "Exam room 403", so it is never taken for a class room. */
export const examRoomLabel = room => "Exam " + roomLabel(room).replace(/^./, letter => letter.toLowerCase());

const isFor = (exam, code) => exam.code === code || exam.aliases.includes(code);

/** The saved exam of a course with its kind, also when the page uses another of its codes. Null when there is none. */
export function examOf({ kind, exams }, code) {
  const exam = exams.find(item => isFor(item, code));
  return exam ? { ...exam, kind } : null;
}

/**
 * What saving another routine would lose: { exams, sameSitting }.
 * exams: the saved ones still to come that `next` does not have. A sitting is the midterm or the final exams of one trimester; the
 * exams of another sitting are all lost, because only one is kept.
 */
export function examsLost(saved, next, now = new Date()) {
  // A page without its notice line does not say which sitting it is, so it is taken for the saved one.
  const sameSitting = ["term", "kind"].every(name => !saved[name] || !next[name] || saved[name] === next[name]);
  const found = exam => sameSitting && next.exams.some(item => [exam.code, ...exam.aliases].some(code => isFor(item, code)));
  return { exams: examsLeft(saved, now).filter(exam => !found(exam)), sameSitting };
}

/** The finished midterm exams to keep when `next`, the final exams of the same trimester, is saved. */
export function midtermsToKeep(saved, next, now = new Date()) {
  if (next.kind !== "final" || (saved.term && next.term && saved.term !== next.term)) return [];
  const left = examsLeft(saved, now);
  return saved.kind === "midterm" ? saved.exams.filter(exam => !left.includes(exam)) : saved.midterms ?? [];
}

const whenOf = ({ date, start, end }) => [date, start, end].join();
const roomOf = ({ room, rooms }) => room || rooms.join();

/**
 * Joins the exams of a page with the saved ones. removeMissing: saved exams still to come that the page does not have go.
 * records: what to save; exams: [{ exam, before, status: "new" | "changed" | "same" }];
 * missing: the saved ones the page does not have; replaced: those of another sitting, which cannot stay
 */
export function mergeExams(saved, found, { removeMissing = false, now = new Date() } = {}) {
  const { exams: lost, sameSitting } = examsLost(saved, found, now);
  const kept = sameSitting && !removeMissing ? lost : [];
  const all = kept.length ? { ...found, term: found.term || saved.term, kind: found.kind || saved.kind, exams: [...found.exams, ...kept] } : found;
  return {
    records: cleanExams({ ...all, midterms: midtermsToKeep(saved, all, now) }),
    exams: found.exams.map(exam => {
      const before = sameSitting ? saved.exams.find(old => [exam.code, ...exam.aliases].some(code => isFor(old, code))) : undefined;
      const moved = !!before && whenOf(before) !== whenOf(exam);
      const other = !!before && roomOf(before) !== roomOf(exam);
      return { exam, before, status: !before ? "new" : moved || other ? "changed" : "same" };
    }),
    missing: sameSitting ? lost : [], replaced: sameSitting ? [] : lost, sameSitting
  };
}

/** The records without the exams of some courses. */
export function withoutExams(records, codes) {
  const keep = exam => !codes.some(code => isFor(exam, code));
  return cleanExams({ ...records, exams: records.exams.filter(keep), midterms: records.midterms?.filter(keep) });
}

/** Only the exams of these courses, for Undo: see restoreExams. */
export function examsOf({ term, kind, savedAt, exams, midterms = [] }, codes) {
  const own = exam => codes.some(code => isFor(exam, code));
  return { term, kind, savedAt, exams: exams.filter(own), midterms: midterms.filter(own) };
}

/** Puts exams from examsOf back. Exams that were imported meanwhile stay as they are. */
export function restoreExams(records, taken) {
  if (!examTotal(taken)) return records;
  if (!examTotal(records)) return cleanExams(taken);
  // When the last final exam left, the midterm exams took its place.
  const now = taken.kind === "final" && records.kind === "midterm" ? { ...records, kind: "final", exams: [], midterms: records.exams } : records;
  if (now.term !== taken.term || now.kind !== taken.kind) return records;
  const join = (kept = [], more = []) => [...kept, ...more.filter(({ code }) => !kept.some(exam => isFor(exam, code)))];
  return cleanExams({ ...now, exams: join(now.exams, taken.exams), midterms: join(now.midterms, taken.midterms) });
}

/** "Midterm", "Final" or "Exam" */
export const examKindName = ({ kind }) => EXAM_KINDS[kind] ?? "Exam";

/** "Midterm exams", "Final exams" or "Exams" */
export const examsTitle = ({ kind }) => kind ? EXAM_KINDS[kind] + " exams" : "Exams";

/** "Midterm on Wed, 9 Dec, 2:30 – 4:30 PM · Exam room 309" for an exam from examOf. */
export const examLabel = ({ kind, date, start, end, room, rooms }) => [
  (kind ? EXAM_KINDS[kind] + " on " : "") + formatDate(date) + ", " + formatTimeRange(start, end),
  room ? examRoomLabel(room) : rooms.length ? "Exam room by student ID" : ""].filter(Boolean).join(" · ");

/**
 * What to show as the exam of a course: the saved one until its day is over, then the usual day and slot again, because the
 * next exam uses them: "Day 4, Slot T2 · Midterm was on Wed, 9 Dec". exam is from examOf, or null.
 */
export function examText(usual, exam, today = dateStamp()) {
  if (!exam) return usual;
  return exam.date >= today ? examLabel(exam) : [usual, `${examKindName(exam)} was on ${formatDate(exam.date)}`].filter(Boolean).join(" · ");
}

/** "Today", "Tomorrow", "in 3 days", or "Over" for a day that has passed. */
export function daysLeft(date, today = dateStamp()) {
  const days = daysBetween(today, date);
  return days < 0 ? "Over" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `in ${days} days`;
}
