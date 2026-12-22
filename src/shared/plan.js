// Exam clashes, exam days and credits for a list of courses. Pure functions.
import { normalizeCourse } from "./catalog.js";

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

/** Notice shown on a planned course's details page, or null. */
export function examNotice(code, plan, catalog) {
  const overlap = examOverlap(code, plan, catalog);
  if (!overlap) return null;
  const { day, slot, others, conflicts } = overlap;
  if (conflicts.length) {
    return {
      kind: "danger",
      text: `Exam clash on ${examLabel(day, slot)} with ${conflicts.map(other => courseLabel(other, catalog)).join("; ")}. ` +
        "Replace one of them in My courses, then check again."
    };
  }
  const exams = others.map(other => `${courseLabel(other, catalog)}: ${slotText(normalizeCourse(catalog[other]).examSlot)}`);
  return {
    kind: "warning",
    text: `You have ${others.length + 1} exams on ${day}. ${others.length === 1 ? "Other exam" : "Other exams"}: ${exams.join("; ")}.`
  };
}

/**
 * {total, missing, label} where label reads "13.0 credits" or "10.0 known credits · 1 missing".
 * Courses that are not in the catalog use the credits from the student's `records`.
 */
export function creditSummary(plan, catalog, records = {}) {
  const codes = [...new Set(plan)];
  const credits = codes.map(code => normalizeCourse(catalog[code]).credits ?? records[code]?.credits ?? null);
  const total = credits.reduce((sum, value) => sum + (value ?? 0), 0);
  const missing = credits.filter(value => value === null).length;
  return { total, missing, label: total.toFixed(1) + (missing ? " known credits · " + missing + " missing" : " credits") };
}

const compareDays = (a, b) => a.localeCompare(b, undefined, { numeric: true });

/** Short and full text for the Home card badges. */
export function homeExamSummary(clashes, sameDay) {
  const slotsByDay = new Map();
  for (const clash of clashes) {
    if (!slotsByDay.has(clash.day)) slotsByDay.set(clash.day, new Set());
    slotsByDay.get(clash.day).add(clash.slot);
  }
  const conflictParts = [...slotsByDay].sort((a, b) => compareDays(a[0], b[0]))
    .map(([day, slots]) => day + " (" + [...slots].sort(compareDays).join(", ") + ")");
  const dayParts = sameDay.slice().sort((a, b) => compareDays(a.day, b.day)).map(day => day.count + " exams on " + day.day);
  const compact = (parts, prefix) => parts.length ? {
    label: prefix + parts.slice(0, 2).join("; ") +
      (parts.length > 2 ? " · +" + (parts.length - 2) + (parts.length === 3 ? " more day" : " more days") : ""),
    full: prefix + parts.join("; ")
  } : null;
  return {
    conflicts: compact(conflictParts, clashes.length === 1 ? "Exam clash: " : "Exam clashes: "),
    sameDay: compact(dayParts, "")
  };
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
