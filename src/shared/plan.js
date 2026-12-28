// Exam clashes, exam days and credits for a list of courses. Pure functions.
import { normalizeCourse } from "./catalog.js";
import { joined, plural } from "./words.js";

/** "Day 5, Slot T3", or only the part that is known. */
export const examLabel = (day, slot) => [day, slot && slotText(slot)].filter(Boolean).join(", ");

/** "Slot T3" or "Slot not listed" */
export const slotText = slot => slot ? "Slot " + slot : "Slot not listed";

/** "Data Structure (CSE 2215)" */
export function courseLabel(code, catalog) {
  const name = normalizeCourse(catalog[code]).name;
  return name ? name + " (" + code + ")" : code;
}

/** Days with more than one central exam: [{day, count, courses:[{code, slot, name}]}]. */
export function sameDayExams(plan, catalog) {
  const days = new Map();
  for (const code of new Set(plan)) {
    if (!Object.hasOwn(catalog, code)) continue;
    const { examDay, examSlot, name } = normalizeCourse(catalog[code]);
    if (!examDay || examDay === "In-Class") continue;
    if (!days.has(examDay)) days.set(examDay, []);
    days.get(examDay).push({ code, slot: examSlot, name });
  }
  return [...days].filter(([, courses]) => courses.length > 1)
    .map(([day, courses]) => ({ day, count: courses.length, courses }));
}

/** Exams on the same day in the same slot: [{day, slot, courses:[...]}]. */
export function examClashes(plan, catalog) {
  return sameDayExams(plan, catalog).flatMap(({ day, courses }) => {
    const slots = [...new Set(courses.map(course => course.slot))].filter(Boolean).sort();
    return slots.map(slot => ({ day, slot, courses: courses.filter(course => course.slot === slot).map(course => course.code) }))
      .filter(clash => clash.courses.length > 1);
  });
}

/** Other planned exams on the same day as `code`, and which of them share its slot. */
export function examOverlap(code, plan, catalog) {
  const { examDay: day, examSlot: slot } = normalizeCourse(catalog[code]);
  if (!day || day === "In-Class") return null;
  const others = [...new Set(plan)].filter(other => other !== code && normalizeCourse(catalog[other]).examDay === day);
  if (!others.length) return null;
  const conflicts = others.filter(other => slot && normalizeCourse(catalog[other]).examSlot === slot);
  return { day, slot, others, conflicts };
}

/** What to say after adding a course whose exam is on the same day as others, in another slot: "MATH 2205 has its exam on the same day, Day 4." or "". */
export function sameDayText(overlap) {
  if (!overlap) return "";
  const { day, others } = overlap;
  return `${joined(others)} ${others.length === 1 ? "has its exam" : "have their exams"} on the same day, ${day}.`;
}

/** What the course page says about the exam of a course in My courses or My plan, or null. */
export function examNotice(code, plan, catalog) {
  const overlap = examOverlap(code, plan, catalog);
  if (!overlap) return null;
  const { day, slot, others, conflicts } = overlap;
  if (conflicts.length) {
    return {
      kind: "danger",
      text: `Same exam slot as ${conflicts.map(other => courseLabel(other, catalog)).join("; ")}: ${examLabel(day, slot)}.`
    };
  }
  const exams = others.map(other => `${courseLabel(other, catalog)}: ${slotText(normalizeCourse(catalog[other]).examSlot)}`);
  return {
    kind: "warning",
    text: `You have ${others.length + 1} exams on ${day}. ${others.length === 1 ? "Other exam" : "Other exams"}: ${exams.join("; ")}.`
  };
}

/**
 * {total, missing, label} where label reads "13 credits" or "10 credits, 1 not listed".
 * Courses that are not in the catalog use the credits from the student's `records`.
 */
export function creditSummary(plan, catalog, records = {}) {
  const codes = [...new Set(plan)];
  const credits = codes.map(code => normalizeCourse(catalog[code]).credits ?? records[code]?.credits ?? null);
  const total = credits.reduce((sum, value) => sum + (value ?? 0), 0);
  const missing = credits.filter(value => value === null).length;
  return { total, missing, label: plural(Number(total.toFixed(1)), "credit") + (missing ? `, ${missing} not listed` : "") };
}

const dayOrder = day => day.startsWith("Day ") ? Number(day.slice(4))
  : day === "In-Class" ? Number.MAX_SAFE_INTEGER - 1 : Number.MAX_SAFE_INTEGER;

/** Planned courses grouped by exam day, in routine order. */
export function routineGroups(plan, catalog) {
  const rows = plan.map(code => ({ code, ...normalizeCourse(catalog[code]) }))
    .sort((a, b) => dayOrder(a.examDay) - dayOrder(b.examDay) ||
      (a.examSlot || "Z").localeCompare(b.examSlot || "Z") || a.code.localeCompare(b.code, undefined, { numeric: true }));
  const groups = [];
  for (const row of rows) {
    if (groups.at(-1)?.day !== row.examDay) groups.push({ day: row.examDay, courses: [] });
    groups.at(-1).courses.push(row);
  }
  return groups;
}
