// Whether a student can take a course, which courses of the plan are still missing, and what to take next. Pure functions.
// `states` comes from courseStates in record.js, `credits` are the credits the student has completed.
import { normalizeCourse, prerequisiteCodes } from "./catalog.js";
import { categoryCourses, groupName, isChoice, majorPlan, shownGroups } from "./curriculum.js";
import { stateLabel } from "./record.js";
import { shiftTerm } from "./term.js";
import { joined } from "./words.js";

/** "MINIMUM 85 credits" -> 85. Other notes give null. */
export function creditMinimum(note) {
  const match = String(note ?? "").match(/\b(?:minimum|at least)\b[^\d.;]*(\d{2,3})(?!\d)/i);
  return match && /credit/i.test(note) ? Number(match[1]) : null;
}

/** The catalog has a note about this course that the credit rule does not cover, so the student has to read it. */
function hasOtherRules(course) {
  const note = normalizeCourse(course).prerequisiteNote;
  return !!note && !(creditMinimum(note) !== null && /^(?:minimum|at least)\b[^.;]*\.?$/i.test(note));
}

/** What a course still asks for: { needs, running }, courses by code, and `minimum` completed credits when there are too few. */
export function openRequirements(course, states, credits) {
  const open = prerequisiteCodes(course).filter(item => states[item]?.state !== "done");
  const running = open.filter(item => states[item]?.state === "running");
  const minimum = creditMinimum(normalizeCourse(course).prerequisiteNote);
  return { needs: open.filter(item => !running.includes(item)), running, minimum: minimum !== null && credits < minimum ? minimum : 0 };
}

/** "Missing prerequisites: CSE 2215 and CSE 3521. Requires 85 completed credits". needs: codes or names; minimum: credits, or 0 */
export const shortText = ({ needs, minimum }) => [needs.length && `Missing ${needs.length === 1 ? "prerequisite" : "prerequisites"}: ${joined(needs)}`,
  minimum && `Requires ${minimum} completed credits`].filter(Boolean).join(". ");

/** "Prerequisite running: CSE 2215" */
export const runningText = running => `${running.length === 1 ? "Prerequisite" : "Prerequisites"} running: ${joined(running)}`;

/**
 * course: a catalog record with the prerequisites of the student's program.
 * { kind, text }, where kind is
 *   "done", "running"
 *   "open"     every listed prerequisite is done
 *   "after"    only running courses are left
 *   "locked"   something is missing
 *   "unknown"  the catalog lists no prerequisites
 * and `more` says that the catalog has a note to read
 */
export function eligibility(code, course, states, credits) {
  const own = states[code];
  if (own?.state === "done" || own?.state === "running") return { kind: own.state, text: stateLabel(own) };

  const { prerequisites, prerequisiteNote } = normalizeCourse(course);
  const { needs, running, minimum: short } = openRequirements(course, states, credits);
  const minimum = creditMinimum(prerequisiteNote);
  const again = own ? { failed: "Failed before. ", withdrawn: "Withdrawn before. ", dropped: "Dropped before. " }[own.state] ?? "" : "";
  const more = hasOtherRules(course) ? " Check its additional requirements too." : "";
  const result = (kind, text) => ({ kind, text: again + text, more: !!more });

  if (needs.length || short) {
    return result("locked", shortText({ needs, minimum: short }) + (short ? `, you have ${credits}.` : ".") + more);
  }
  if (running.length) return result("after", `You can take it once ${joined(running)} ${running.length === 1 ? "is" : "are"} completed.` + more);
  if (!prerequisites.length && minimum === null) {
    return result("unknown", more ? "The catalog lists no prerequisite courses, but it has additional requirements. Check them first."
      : "No prerequisites listed. Check with your department.");
  }
  return result("open", "Prerequisites met." + more);
}

/** A catalog record with the prerequisites of one program. */
export function forProgram(course, program) {
  const variant = course?.prerequisiteVariants?.[program];
  return Array.isArray(variant?.prerequisites) ? { ...course, prerequisites: variant.prerequisites } : course;
}

/** Trimesters from `first` to `last`, both counted. */
function countTerms(first, last) {
  let count = 1;
  for (let term = first; term < last; term = shiftTerm(term, 1)) count++;
  return count;
}

/** The course is done or running. */
export const isStarted = (states, code) => ["done", "running"].includes(states[code]?.state);

/**
 * How many trimesters of the plan a student has reached by `term`: counted from the batch, or, without one and for programs
 * with semesters, up to the last trimester where at least half of the courses are done or running. 0 when nothing can be said.
 */
export function reachedTrimesters(program, states, batch, term, major = "") {
  const plan = majorPlan(program, major);
  if (batch && !program.termName && batch <= term) return Math.min(countTerms(batch, term), plan.length);
  return plan.findLastIndex(items => {
    const codes = items.filter(item => item[0] !== "@");
    return codes.length > 0 && codes.filter(code => isStarted(states, code)).length * 2 >= codes.length;
  }) + 1;
}

/** How many of these courses are done or running. Where a course is taken with its lab, both together count as one. */
export function countStarted(category, codes, states) {
  if (!category.withLab) return codes.filter(code => isStarted(states, code)).length;
  return codes.filter((code, index) => index % 2 === 0 && isStarted(states, code) && isStarted(states, codes[index + 1])).length;
}

/**
 * What counts toward a category to choose from: { taken, parts: [{ group, needs, taken }] }.
 * A major needs a number of courses from its own groups (parts). Courses from other groups only fill the places left over.
 */
export function choiceProgress(category, states, major) {
  const parts = (category.groups ?? []).filter(group => major && group.major === major).map(group => {
    const needs = group.needs ?? category.majorNeeds ?? 0;
    return { group, needs, taken: Math.min(needs, countStarted(category, group.courses, states)) };
  });
  const own = parts.reduce((sum, part) => sum + part.taken, 0);
  const free = category.choose - parts.reduce((sum, part) => sum + part.needs, 0);
  return { taken: own + Math.min(free, countStarted(category, categoryCourses(category), states) - own), parts };
}

const hasMajorGroups = category => category.groups?.some(group => group.major) ?? false;

/**
 * How far a student is with the lists to choose from: [{ label, taken, needed, part }].
 * needed is null when UIU gives no number. part: what the line before must have from the major.
 */
export function electiveProgress(program, states, major = "", draft = []) {
  const planned = new Set(draft.filter(code => !isStarted(states, code)));
  const plannedIn = codes => {
    const count = [...new Set(codes)].filter(code => planned.has(code)).length;
    return count ? { planned: count } : {};
  };
  return program.categories.filter(category => category.choose || hasMajorGroups(category)).flatMap(category => {
    if (category.choose) {
      const { taken, parts } = choiceProgress(category, states, major);
      const codes = categoryCourses(category);
      const majorCodes = new Set(parts.flatMap(({ group }) => group.courses));
      const { planned: plannedElsewhere } = plannedIn(codes.filter(code => !majorCodes.has(code)));
      // A part that is the whole category would say the same twice.
      const more = parts.filter(({ needs }) => needs && needs < category.choose)
        .map(({ group, needs, taken: done }, index) => ({
          label: groupName(program, group), taken: done, needed: needs, part: true, ...plannedIn(group.courses),
          ...(index === 0 && plannedElsewhere && { plannedElsewhere })
        }));
      return [{ label: category.name, taken, needed: category.choose, part: false, ...plannedIn(codes) }, ...more];
    }
    const whole = (program.plan ?? []).some(items => items.includes("@" + category.name));
    if (whole && !major) return [];
    const codes = categoryCourses({ groups: shownGroups(category, major) });
    return [{ label: category.name, taken: countStarted(category, codes, states), needed: whole ? codes.length : null, part: false, ...plannedIn(codes) }];
  });
}

const MAJOR_COURSES = 3; // so many courses of a major say something
const MAJOR_LEAD = 2; // and so many more than any other major has

/**
 * The major a student seems to follow, or "": the one with clearly the most completed, running and planned courses. A course and its lab count once.
 * major: the saved one, which is never questioned; dismissed: majors the student said no to
 */
export function likelyMajor(program, states, { planned = [], major = "", dismissed = [] } = {}) {
  if (!program?.majors || major) return "";
  const taken = Object.fromEntries(Object.keys(program.majors.items).map(id => [id, new Set()]));
  for (const category of program.categories) {
    for (const group of (category.groups ?? []).filter(item => item.major)) {
      group.courses.forEach((code, index) => {
        // With labs, every second course is the lab of the one before it.
        if (isStarted(states, code) || planned.includes(code)) taken[group.major].add(category.withLab ? group.courses[index - index % 2] : code);
      });
    }
  }
  const [first, second] = Object.entries(taken).map(([id, codes]) => ({ id, count: codes.size })).sort((a, b) => b.count - a.count);
  return first.count >= MAJOR_COURSES && first.count - (second?.count ?? 0) >= MAJOR_LEAD && !dismissed.includes(first.id) ? first.id : "";
}

/**
 * The electives of a program as lists to choose from: [{ category, title, own, courses }].
 * With a major its own lists come first (own), one for each category or part. Without one, each major is a list. Lists for everyone come last.
 */
export function electiveLists(program, major = "") {
  const lists = new Map();
  const add = (category, title, own, courses) => lists.set(title, { category: category.name, title, own, courses: [...new Set([...(lists.get(title)?.courses ?? []), ...courses])] });
  const choices = program.categories.filter(isChoice);
  const groups = choices.filter(hasMajorGroups).flatMap(category => shownGroups(category, major).map(group => ({ category, group })));
  for (const { category, group } of groups.filter(item => item.group.major)) {
    add(category, major ? [category.name, group.name?.toLowerCase()].filter(Boolean).join(", ") : program.majors.items[group.major], !!major, group.courses);
  }
  for (const { category, group } of groups.filter(item => !item.group.major)) add(category, group.name, false, group.courses);
  for (const category of choices.filter(item => !hasMajorGroups(item))) {
    if (category.courses) add(category, category.name, false, category.courses);
    for (const group of category.groups ?? []) add(category, `${category.name}: ${group.name}`, false, group.courses);
  }
  return [...lists.values()];
}

/**
 * What the first `count` trimesters of the plan have that is neither done nor running:
 * { courses: [code], picks: [{ category, count }] }. picks: places to fill from a list of electives.
 */
export function missingCourses(program, states, count, major = "") {
  const items = majorPlan(program, major).slice(0, count).flat();
  const places = new Map();
  for (const item of items) if (item[0] === "@") places.set(item.slice(1), (places.get(item.slice(1)) ?? 0) + 1);
  const compulsory = [];
  const picks = [...places].flatMap(([name, needed]) => {
    const category = program.categories.find(item => item.name === name);
    // A category without a number is taken as a whole group. Which one is not known without a major.
    if (!category?.choose) return [];
    const { taken, parts } = choiceProgress(category, states, major);
    // Once every place of the category is due, the courses a major asks for by name are known.
    const named = needed < category.choose ? []
      : parts.filter(({ group, needs }) => needs === group.courses.length).flatMap(({ group }) => group.courses.filter(code => !isStarted(states, code)));
    compulsory.push(...named);
    const left = needed - taken - named.length;
    return left > 0 ? [{ category: name, count: left }] : [];
  });
  return { courses: [...new Set([...items.filter(item => item[0] !== "@" && !isStarted(states, item)), ...compulsory])], picks };
}

/**
 * Courses to take next, in the order of the plan: not done, running or planned, without an unclear grade, and with no missing prerequisite.
 * offered: the codes in the department's list for that trimester, or null. statusOf(code) gives the eligibility.
 */
export function suggestedCourses(program, states, { planned = [], offered = null, statusOf, limit = Infinity, major = "" }) {
  return [...new Set(majorPlan(program, major).flat())].filter(code => code[0] !== "@" && !isStarted(states, code) && states[code]?.state !== "other" &&
    !planned.includes(code) &&
    (!offered || offered.includes(code)) && ["open", "after", "unknown"].includes(statusOf(code).kind)).slice(0, limit);
}
