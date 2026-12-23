// Whether a student can take a course, which courses of the plan are still missing, and what to take next. Pure functions.
// `states` comes from courseStates in record.js, `credits` are the credits the student has completed.
import { normalizeCourse, prerequisiteCodes } from "./catalog.js";
import { categoryCourses } from "./curriculum.js";
import { stateLabel } from "./record.js";
import { shiftTerm } from "./term.js";

/** "CSE 1110, CSE 1112 and CSE 2215" */
const joined = codes => codes.length < 2 ? codes.join("") : codes.slice(0, -1).join(", ") + " and " + codes.at(-1);

/** "MINIMUM 85 credits" -> 85. Other notes give null. */
export function creditMinimum(note) {
  const match = String(note ?? "").match(/\b(?:minimum|at least)\b[^\d.;]*(\d{2,3})(?!\d)/i);
  return match && /credit/i.test(note) ? Number(match[1]) : null;
}

/**
 * course: a catalog record with the prerequisites of the student's program.
 * { kind, label, text }, where kind is
 *   "done", "running"
 *   "open"     every listed prerequisite is done
 *   "after"    only running courses are left
 *   "locked"   something is missing
 *   "unknown"  the catalog lists no prerequisites
 */
export function eligibility(code, course, states, credits) {
  const own = states[code];
  if (own?.state === "done" || own?.state === "running") return { kind: own.state, label: stateLabel(own), text: stateLabel(own) };

  const { prerequisites, prerequisiteNote } = normalizeCourse(course);
  const open = prerequisiteCodes(course).filter(item => states[item]?.state !== "done");
  const running = open.filter(item => states[item]?.state === "running");
  const needs = open.filter(item => !running.includes(item));
  const minimum = creditMinimum(prerequisiteNote);
  const short = minimum !== null && credits < minimum;
  const again = own ? { failed: "Failed before. ", withdrawn: "Withdrawn before. ", dropped: "Dropped before. " }[own.state] ?? "" : "";
  // A note that is nothing but the credit rule was checked here.
  const checked = minimum !== null && /^(?:minimum|at least)\b[^.;]*\.?$/i.test(prerequisiteNote);
  const more = prerequisiteNote && !checked ? " Check its additional requirements too." : "";
  const result = (kind, label, text) => ({ kind, label, text: again + text });

  if (needs.length || short) {
    const parts = [needs.length && "Needs " + joined(needs), short && `${needs.length ? "needs" : "Needs"} ${minimum} completed credits, you have ${credits}`].filter(Boolean);
    return result("locked", needs.length ? "Needs " + needs[0] + (needs.length > 1 ? " +" + (needs.length - 1) : "") : `Needs ${minimum} credits`, parts.join("; ") + "." + more);
  }
  if (running.length) return result("after", "After " + running[0] + (running.length > 1 ? " +" + (running.length - 1) : ""), `You can take it after you pass ${joined(running)}.` + more);
  if (!prerequisites.length && minimum === null) {
    return result("unknown", "", more ? "The catalog lists no prerequisite courses, but it has additional requirements. Check them first."
      : "The catalog lists no prerequisites. Check with your department.");
  }
  return result("open", "Can take", "You can take it." + more);
}

/** A catalog record with the prerequisites of one program. */
export function forProgram(course, program) {
  const variant = course?.prerequisiteVariants?.[program];
  return Array.isArray(variant?.prerequisites) ? { ...course, prerequisites: variant.prerequisites } : course;
}

/** What a course list shows beside a course: a failed, withdrawn or dropped course says so before anything else. */
export function courseMark(code, course, states, credits) {
  const own = states[code];
  if (own) return { kind: own.state, label: stateLabel(own) };
  const { kind, label } = eligibility(code, course, states, credits);
  return label ? { kind, label } : null;
}

/** Trimesters from `first` to `last`, both counted. */
function countTerms(first, last) {
  let count = 1;
  for (let term = first; term < last; term = shiftTerm(term, 1)) count++;
  return count;
}

const started = (states, code) => ["done", "running"].includes(states[code]?.state);

/**
 * How many trimesters of the plan a student has reached by `term`: counted from the batch, or, without one and for programs
 * with semesters, up to the last trimester where at least half of the courses are done or running. 0 when nothing can be said.
 */
export function reachedTrimesters(program, states, batch, term) {
  const plan = program.plan ?? [];
  if (batch && !program.termName && batch <= term) return Math.min(countTerms(batch, term), plan.length);
  return plan.findLastIndex(items => {
    const codes = items.filter(item => item[0] !== "@");
    return codes.length > 0 && codes.filter(code => started(states, code)).length * 2 >= codes.length;
  }) + 1;
}

/**
 * What the first `count` trimesters of the plan have that is neither done nor running:
 * { courses: [code], picks: [{ category, count }] }. picks: places to fill from a list of electives.
 */
export function missingCourses(program, states, count) {
  const items = (program.plan ?? []).slice(0, count).flat();
  const places = new Map();
  for (const item of items) if (item[0] === "@") places.set(item.slice(1), (places.get(item.slice(1)) ?? 0) + 1);
  const picks = [...places].flatMap(([name, needed]) => {
    const category = program.categories.find(item => item.name === name);
    // A category without a number is taken as a whole group, which the plan does not split into courses.
    if (!category?.choose) return [];
    const taken = categoryCourses(category).filter(code => started(states, code)).length;
    return taken < needed ? [{ category: name, count: needed - taken }] : [];
  });
  return { courses: [...new Set(items.filter(item => item[0] !== "@" && !started(states, item)))], picks };
}

/**
 * Courses to take next, in the order of the plan: not done, running or planned, without an unclear grade, and with no missing prerequisite.
 * offered: the codes in the department's list for that trimester, or null. statusOf(code) gives the eligibility.
 */
export function suggestedCourses(program, states, { planned = [], offered = null, statusOf, limit = 6 }) {
  return [...new Set((program.plan ?? []).flat())].filter(code => code[0] !== "@" && !started(states, code) && states[code]?.state !== "other" &&
    !planned.includes(code) &&
    (!offered || offered.includes(code)) && ["open", "after", "unknown"].includes(statusOf(code).kind)).slice(0, limit);
}
