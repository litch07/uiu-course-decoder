// Course alerts: what to point out about a course while a student picks or requests courses on UCAM. Pure functions.
import { eligibility } from "./eligibility.js";
import { examLabel } from "./plan.js";
import { STATE_LABELS } from "./record.js";

/**
 * The alerts under a course title: [{ kind, text }]. Nothing to point out gives [].
 * Two exams on one day in different slots give no alert: that is common, and Plan next shows them.
 * course, taken: { key, examDay, examSlot, prerequisites, prerequisiteNote }; taken are the courses to compare exams with.
 * studied: { states, credits } of My record, or null when no results are loaded.
 * kind: "clash", "locked", "after" or "info"
 */
export function courseAlerts(course, taken, studied) {
  const alerts = [];
  const { examDay, examSlot } = course;
  if (examDay && examSlot && examDay !== "In-Class") {
    const clashing = new Set(taken.filter(other => other.key !== course.key && other.examDay === examDay && other.examSlot === examSlot).map(({ key }) => key));
    if (clashing.size) alerts.push({ kind: "clash", text: `Exam clash with ${[...clashing].join(", ")} (${examLabel(examDay, examSlot)})` });
  }
  if (studied) {
    const { kind, text } = eligibility(course.key, course, studied.states, studied.credits);
    const before = studied.states[course.key]?.state;
    if (kind === "locked" || kind === "after") alerts.push({ kind, text });
    else if (kind === "done" || kind === "running") alerts.push({ kind: "info", text });
    else if (["failed", "withdrawn", "dropped"].includes(before)) alerts.push({ kind: "info", text: STATE_LABELS[before] + " before" });
  }
  return alerts;
}
