// My plan: the courses a student wants to take next trimester. Pure functions.
//
// { term, order: [code], courses: { code: { title, credits, taken } } }
// term is "" until the plan was loaded from UCAM. taken: the course is picked on UCAM's Pre Advising page.
import { courseCode } from "./catalog.js";
import { cleanCodes, cleanRecord } from "./course-records.js";
import { isTerm } from "./term.js";

function cleanCourse(value) {
  const { title, credits } = cleanRecord(value);
  return { title, credits, taken: value?.taken === true };
}

/** The stored plan, cleaned. Missing or broken data gives an empty plan. */
export function cleanPlan(value) {
  const order = cleanCodes(value?.order);
  return {
    term: order.length && isTerm(value.term) ? value.term : "",
    order,
    courses: Object.fromEntries(order.map(code => [code, cleanCourse(value.courses?.[code])]))
  };
}

/** Where a planned course came from. An import keeps the title of a course, also once UCAM no longer lists it as taken. */
export const planSource = course => course?.taken || course?.title ? "Imported from UCAM" : "Added manually";

/** Adds courses at their `index`, or first when none is given: entries [{ code, index?, course?, term? }]. */
export function addToPlan(plan, entries) {
  const order = [...plan.order];
  const courses = { ...plan.courses };
  let { term } = plan;
  for (const { code: raw, index = 0, course, term: from = "" } of entries) {
    const code = courseCode(raw);
    if (order.includes(code)) continue;
    order.splice(index, 0, code);
    courses[code] = course;
    term ||= from;
  }
  return cleanPlan({ term, order, courses });
}

/** Removes courses. `removed` can be passed back to addToPlan to undo it. */
export function removeFromPlan(plan, codes) {
  const removed = plan.order.map((code, index) => ({ code, index, course: plan.courses[code], term: plan.term }))
    .filter(entry => codes.includes(entry.code));
  return { plan: cleanPlan({ ...plan, order: plan.order.filter(code => !codes.includes(code)) }), removed };
}

/** The courses read from UCAM's Taken Courses table, with only usable values: { term, courses: [{ code, title, credits }] } or null. */
export function cleanTaken(value) {
  const list = (Array.isArray(value?.courses) ? value.courses : []).slice(0, 40);
  const courses = cleanCodes(list.map(course => course?.code)).map(code => {
    const { title, credits } = cleanRecord(list.find(course => courseCode(course?.code) === code));
    return { code, title, credits };
  });
  return courses.length ? { term: isTerm(value.term) ? value.term : "", courses } : null;
}

/**
 * Joins the courses taken in UCAM with the plan. A plan made for another trimester is replaced.
 * Returns the new plan, courses [{ code, title, credits, status: "new" | "same" }], planned codes that UCAM does not have
 * (kept unless removeMissing) and `replaces`, the trimester of the plan this one takes the place of.
 */
export function mergeTaken(plan, taken, { removeMissing = false } = {}) {
  const replaces = plan.term && taken.term && plan.term !== taken.term ? plan.term : "";
  const codes = taken.courses.map(course => course.code);
  const missing = replaces ? [] : plan.order.filter(code => !codes.includes(code));
  const kept = replaces || removeMissing ? [] : missing;
  const courses = Object.fromEntries([
    ...taken.courses.map(({ code, title, credits }) => [code, { title, credits, taken: true }]),
    ...kept.map(code => [code, { ...plan.courses[code], taken: false }])
  ]);
  return {
    plan: cleanPlan({ term: taken.term || plan.term, order: [...codes, ...kept], courses }),
    courses: taken.courses.map(course => ({ ...course, status: !replaces && plan.order.includes(course.code) ? "same" : "new" })),
    missing, replaces
  };
}
