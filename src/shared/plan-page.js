// What the Plan page says about the planned courses and the ones to add. Pure functions.
import { datesAhead } from "./academic-calendar.js";
import { normalizeCourse } from "./catalog.js";
import { categoryCourses, isChoice, majorPlan, programCourses } from "./curriculum.js";
import { usualExamText } from "./exam-page.js";
import { creditSummary, routineGroups } from "./plan.js";
import { termName } from "./term.js";
import { dateStamp, shortDate } from "./time.js";
import { joined, plural } from "./words.js";

const BEFORE = { failed: "Failed before", withdrawn: "Withdrawn before", dropped: "Dropped before", other: "Taken before, not counted as done" };

/**
 * Everything to know before taking a course, the most important thing first: [{ kind: "danger" | "warning" | "success" | "", text, why }].
 * why: what a danger or a warning is about, for planFigures
 * clash: planned courses in the same usual exam slot; sameDay: those on the same day in another slot
 * own: its entry in courseStates; open: what openRequirements found, or null when no results are saved
 * status: what eligibility found, to say when nothing stands in the way
 * notIn: the list of offered courses that does not have it, such as "Spring 2027"
 */
export function courseChecks({ clash = [], sameDay = [], own = null, open = null, status = null, notIn = "" }) {
  const taken = own?.state === "done" || own?.state === "running";
  const missing = open && !taken && (open.needs.length || open.minimum);
  return [
    clash.length && { kind: "danger", why: "clash", text: `Same usual exam slot as ${joined(clash)}` },
    missing && { kind: "danger", why: "needs", text: "Needs " + [open.needs.length && joined(open.needs), open.minimum && `${open.minimum} completed credits`].filter(Boolean).join(", and ") },
    sameDay.length && { kind: "warning", why: "day", text: `Same exam day as ${joined(sameDay)}` },
    notIn && { kind: "warning", why: "list", text: `Not in the ${notIn} list` },
    status?.kind === "open" && { kind: "success", text: "Can take" },
    status?.kind === "unknown" && !status.more && { kind: "", text: "No prerequisites listed" },
    ["open", "unknown"].includes(status?.kind) && status.more && { kind: "", text: "Read its other requirements" },
    open && !taken && open.running.length && !missing && { kind: "", text: `After you pass ${joined(open.running)}` },
    taken && { kind: "", text: own.retaking ? "Already done, running again" : own.state === "done" ? "Already done" : "Running now" },
    own && !taken && { kind: "", text: BEFORE[own.state] }
  ].filter(Boolean);
}

/**
 * My plan as Plan and the advising sheet show it: { count, note, rows: [{ code, name, credits, exam, taken, known }] }
 * courses: the entries of the plan; exam: its usual exam in words
 */
export function myPlan(codes, catalog, courses) {
  const { total, missing } = creditSummary(codes, catalog, courses);
  return {
    count: codes.length ? `${plural(codes.length, "course")}, ${plural(Number(total.toFixed(1)), "credit")}` : "",
    note: missing ? `${missing === codes.length ? "No credits are" : `The credits of ${plural(missing, "course")} are not`} listed.` : "",
    rows: routineGroups(codes, catalog).flatMap(group => group.courses).map(({ code }) => {
      const known = Object.hasOwn(catalog, code);
      const { name, credits } = normalizeCourse(catalog[code]);
      return { code, name: name || courses[code]?.title || "", credits: credits ?? courses[code]?.credits ?? null, exam: known ? usualExamText(catalog[code]) : "", known, taken: courses[code]?.taken === true };
    })
  };
}

const WHY = [["clash", () => "in the same exam slot"], ["needs", count => (count === 1 ? "misses" : "miss") + " a prerequisite"],
  ["list", () => "not in the list of offered courses"], ["day", () => "with exams on the same day"]];

/** The usual exam days of the planned courses: [{ day: "Day 5", exams: [{ code, slot }] }], every day UIU uses, in order. */
export function planExamDays(codes, catalog) {
  const facts = codes.filter(code => Object.hasOwn(catalog, code)).map(code => ({ code, ...normalizeCourse(catalog[code]) }));
  const last = Math.max(7, ...facts.map(({ examDay }) => Number(examDay?.match(/^Day (\d+)$/)?.[1] ?? 0)));
  return Array.from({ length: last }, (_, index) => "Day " + (index + 1)).map(day => ({
    day, exams: facts.filter(({ examDay }) => examDay === day).map(({ code, examSlot }) => ({ code, slot: examSlot || "" })).sort((a, b) => a.slot.localeCompare(b.slot))
  }));
}

/** What stands below the exam days: the courses that are on none of them. */
export function examDaysNote(codes, catalog) {
  const without = test => codes.filter(code => test(Object.hasOwn(catalog, code) ? normalizeCourse(catalog[code]).examDay : ""));
  const [none, central] = [without(day => !day), without(day => day === "In-Class")];
  return [none.length && `${joined(none)} ${none.length === 1 ? "has" : "have"} no usual exam time.`,
    central.length && `${joined(central)} ${central.length === 1 ? "has" : "have"} no central exam.`, "UIU can still change the days."].filter(Boolean).join(" ");
}

/** The day the classes of a trimester begin, or "" when the calendar does not say it or the day is over. */
export function classesBegin(calendar, term, now = new Date()) {
  const event = datesAhead(calendar, dateStamp(now)).find(({ kind, title }) => calendar.term === term ? kind === "classes-begin" : kind === "next-term" && title.startsWith(termName(term)));
  return event?.from ?? "";
}

/**
 * The numbers at the top of Plan: [{ value, text, warning }].
 * checks: what courseChecks says about each planned course; courses: what courseList gives, or null without a program; begin: see classesBegin
 */
export function planFigures({ codes, catalog, courses: entries = {}, checks = [], list = null, term, begin = "" }) {
  if (!codes.length) {
    return [
      list && { value: plural(list.rows.length, "course"), text: list.offered ? "offered in your program" : "in your program" },
      { value: "0 courses", text: "in your plan" },
      begin && { value: shortDate(begin), text: `${termName(term)} classes begin` }
    ].filter(Boolean);
  }
  const { total } = creditSummary(codes, catalog, entries);
  const reasons = checks.map(lines => lines.flatMap(({ why }) => why ?? []));
  const toCheck = reasons.filter(({ length }) => length).length;
  const [why, words] = WHY.find(([key]) => reasons.some(list => list.includes(key))) ?? [];
  const count = reasons.filter(list => list.includes(why)).length;
  const days = planExamDays(codes, catalog).filter(({ exams }) => exams.length);
  const most = Math.max(0, ...days.map(({ exams }) => exams.length));
  const full = days.filter(({ exams }) => exams.length === most);
  const taken = codes.filter(code => entries[code]?.taken).length;
  return [
    { value: plural(codes.length, "course"), text: plural(Number(total.toFixed(1)), "credit") },
    toCheck && { value: `${toCheck} to check`, text: `${count} ${words(count)}`, warning: true },
    most > 1 ? { value: plural(most, "exam"), text: full.length > 1 ? "on each of days " + joined(full.map(({ day }) => day.slice(4))) : "on exam " + full[0].day.toLowerCase(), warning: true }
      : days.length > 1 && { value: plural(days.length, "exam"), text: "on different days" },
    taken && { value: `${taken} taken`, text: "in UCAM already" }
  ].filter(Boolean);
}

/**
 * The courses to choose from when no results say what comes next: { offered, title, note, rows: [{ code, place }] }, in the order of the program.
 * Those of the department's list when it is for the trimester `term`, or else every course of the program.
 * place: the number of the trimester, "Elective", or "" when the plan does not say it
 */
export function courseList(program, offering, term, catalog, major = "") {
  const offered = offering?.term === term;
  const plan = majorPlan(program, major);
  const electives = new Set(program.categories.filter(isChoice).flatMap(categoryCourses));
  const trimester = code => plan.findIndex(items => items.includes(code)) + 1;
  const rows = [...(offered ? offering.courses : programCourses(program, major))].filter(code => Object.hasOwn(catalog, code))
    .map(code => ({ code, place: trimester(code) ? String(trimester(code)) : electives.has(code) ? "Elective" : "" }));
  const order = ({ place }) => Number(place) || (place ? 100 : 99);
  return {
    offered, title: offered ? "Offered in " + termName(term) : "Courses of your program",
    note: !offered ? `The extension has no ${termName(term)} list of your department, so these are all courses of your program.`
      : (offering.complete ? "" : "This list is not complete. ") + "UIU can still change it.",
    rows: rows.sort((a, b) => order(a) - order(b))
  };
}
