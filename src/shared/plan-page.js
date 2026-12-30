// What the Plan page says about the planned courses and the ones to add. Pure functions.
import { courseOrigin, normalizeCourse } from "./catalog.js";
import { categoryCourses, isChoice, majorPlan, programCourses } from "./curriculum.js";
import { runningText, shortText } from "./eligibility.js";
import { usualExamText } from "./exam-page.js";
import { creditSummary, routineGroups } from "./plan.js";
import { termName } from "./term.js";
import { joined, plural } from "./words.js";

const BEFORE = { failed: "Failed before", withdrawn: "Withdrawn before", dropped: "Dropped before", other: "Taken before, not counted as completed" };

/**
 * Everything to know before taking a course, the most important thing first: [{ kind: "danger" | "warning" | "success" | "", text, why }].
 * why: what a danger or a warning is about; planStatus leaves out what the exam days above the plan say
 * clash: planned courses in the same usual exam slot; sameDay: those on the same day in another slot
 * own: its entry in courseStates; open: what openRequirements found, or null when no results are saved
 * status: what eligibility found, to say when nothing stands in the way
 * notIn: the list of offered courses that does not have it, such as "Spring 2027"
 */
export function courseChecks({ clash = [], sameDay = [], own = null, open = null, status = null, notIn = "" }) {
  const taken = own?.state === "done" || own?.state === "running";
  const missing = open && !taken && (open.needs.length || open.minimum);
  return [
    clash.length && { kind: "danger", why: "clash", text: `Exam clash with ${joined(clash)}` },
    missing && { kind: "danger", why: "needs", text: shortText(open) },
    sameDay.length && { kind: "warning", why: "day", text: `Same exam day as ${joined(sameDay)}` },
    notIn && { kind: "warning", why: "list", text: `Not in the ${notIn} course offering` },
    status?.kind === "open" && { kind: "success", text: "Prerequisites met" },
    status?.kind === "unknown" && !status.more && { kind: "", text: "No prerequisites listed" },
    ["open", "unknown"].includes(status?.kind) && status.more && { kind: "", text: "Check additional requirements" },
    open && !taken && open.running.length && !missing && { kind: "", text: runningText(open.running) },
    taken && { kind: "", text: own.retaking ? "Completed, retaking" : own.state === "done" ? "Already completed" : "Running now" },
    own && !taken && { kind: "", text: BEFORE[own.state] }
  ].filter(Boolean);
}

/**
 * My plan as Plan and the advising sheet show it: { count, note, rows: [{ code, name, credits, exam, examStatus, taken, known }] }
 * courses: the entries of the plan; exam: its usual exam in words
 */
export function myPlan(codes, catalog, courses) {
  const { total, missing } = creditSummary(codes, catalog, courses);
  return {
    count: codes.length ? `${plural(codes.length, "course")}, ${plural(Number(total.toFixed(1)), "credit")}` : "",
    note: missing ? `${missing === codes.length ? "No credits are" : `The credits of ${plural(missing, "course")} are not`} listed.` : "",
    rows: routineGroups(codes, catalog).flatMap(group => group.courses).map(({ code }) => {
      const known = Object.hasOwn(catalog, code);
      const { name, credits, examDay, examSlot } = normalizeCourse(catalog[code]);
      const examStatus = !examDay ? "No tentative exam time listed"
        : examDay === "In-Class" ? "No central exam" : !examSlot ? "Tentative exam slot not listed" : "";
      return { code, name: name || courses[code]?.title || "", credits: credits ?? courses[code]?.credits ?? null,
        exam: known ? usualExamText(catalog[code]) : "", examStatus, known, taken: courses[code]?.taken === true };
    })
  };
}

/**
 * What stands at the end of a course of My plan, from what courseChecks says, the most important first: [{ kind, text }].
 * The exam days stand above the plan, and what is fine needs no words. taken: taken on UCAM's Pre Advising page
 */
export function planStatus(lines, taken = false) {
  const kept = lines.filter(({ why, kind, text }) => why !== "clash" && why !== "day" && kind !== "success" && text !== "No prerequisites listed");
  return [...kept.filter(({ kind }) => kind), ...(taken ? [{ kind: "", text: "Taken in UCAM" }] : []), ...kept.filter(({ kind }) => !kind)];
}

/**
 * The usual exam days of the planned courses: [{ day: "Day 5", clash, exams: [{ code, slot }] }], every day UIU uses, in order.
 * clash: two of its courses have the same slot
 */
export function planExamDays(codes, catalog) {
  const facts = codes.filter(code => Object.hasOwn(catalog, code)).map(code => ({ code, ...normalizeCourse(catalog[code]) }));
  const last = Math.max(7, ...facts.map(({ examDay }) => Number(examDay?.match(/^Day (\d+)$/)?.[1] ?? 0)));
  return Array.from({ length: last }, (_, index) => "Day " + (index + 1)).map(day => {
    const exams = facts.filter(({ examDay }) => examDay === day).map(({ code, examSlot }) => ({ code, slot: examSlot || "" })).sort((a, b) => a.slot.localeCompare(b.slot));
    return { day, clash: exams.some(({ slot }, index) => slot !== "" && slot === exams[index - 1]?.slot), exams };
  });
}

const NUMBERS = { 2: "Two", 3: "Three", 4: "Four", 5: "Five" };
/** "Day 5", or "days 2 and 5" */
const namedDays = days => days.length === 1 ? days[0].day : "days " + joined(days.map(({ day }) => day.slice(4)));

/**
 * What stands over the exam days: { kind: "danger" | "warning" | "", title, days }. It speaks of the worst thing first:
 * two courses in one slot, then several exams on one day. days: those of planExamDays, or none when no course has a usual exam day
 */
export function planExamNews(codes, catalog) {
  const days = planExamDays(codes, catalog);
  if (!days.some(({ exams }) => exams.length)) return { kind: "", title: "", days: [] };
  const clashes = days.filter(({ clash }) => clash);
  if (clashes.length) {
    const [{ exams }] = clashes;
    const together = exams.filter(({ slot }) => slot && exams.filter(other => other.slot === slot).length > 1);
    const oneSlot = clashes.length === 1 && together.every(({ slot }) => slot === together[0].slot);
    return { kind: "danger", days, title: oneSlot ? `Exam clash: ${joined(together.map(({ code }) => code))}` : "Exam clashes on " + namedDays(clashes) };
  }
  const full = days.filter(({ exams }) => exams.length > 1);
  if (!full.length) return { kind: "", title: "Tentative exam days", days };
  const count = full[0].exams.length;
  return { kind: "warning", days, title: full.length === 1 ? `${NUMBERS[count] ?? count} tentative exams on ${full[0].day}`
    : `${namedDays(full).replace("d", "D")} have more than one tentative exam` };
}

/** Courses left off the day grid. A course with a day but no slot still appears there. */
export function planExamOmissions(codes, catalog) {
  const unlisted = [], noCentral = [];
  for (const code of codes) {
    const { examDay } = normalizeCourse(catalog[code]);
    if (!examDay) unlisted.push(code);
    else if (examDay === "In-Class") noCentral.push(code);
  }
  return { unlisted, noCentral };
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

/**
 * The courses that Add course searches first: the whole program with every major, the department's list of offered courses, those of the
 * student's results, and those the student added to the catalog. Null without a program, so the search covers every course.
 * states: from courseStates; layers: from catalogLayers
 */
export function programScope(program, offering, states, layers) {
  if (!program) return null;
  const own = Object.keys(layers.user).filter(code => courseOrigin(code, layers) === "custom");
  return new Set([...programCourses(program), ...(offering?.courses ?? []), ...Object.keys(states), ...own]);
}

/**
 * A search in the courses of `scope`: { matches, text, link }. link: what the button beside the text says, or "" when there is nothing to change.
 * found: every match, from searchCatalog; planned: the search also finds planned courses of the program, which are left out of `found`
 * all: the student asked for every course; shown: how many rows stand below
 */
export function scopedSearch(found, scope, { all = false, planned = false, shown = Infinity } = {}) {
  const inside = found.filter(([code]) => scope.has(code));
  const more = found.length - inside.length;
  const matches = all ? found : inside;
  const first = matches.length > shown ? `, the first ${shown} are shown` : "";
  return {
    matches,
    text: !found.length ? "No other course found. It may be in My plan already."
      : !matches.length ? `No ${planned ? "other " : ""}course of your program matches`
      : `${plural(matches.length, "course")} found${all ? "" : " in your program"}${first}`,
    link: !more ? "" : all ? "Show only your program" : `Show all UIU courses (${more} more)`
  };
}
