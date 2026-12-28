// Course alerts: what to point out about a course while a student picks or requests courses on UCAM. Pure functions.
import { openRequirements } from "./eligibility.js";
import { joined, plural } from "./words.js";

const TAKEN_BEFORE = ["failed", "withdrawn", "dropped"];

/**
 * The lines under a course title: [{ kind, text, codes }]. Nothing to point out gives [].
 * Two exams on one day in different slots give no alert: that is common, and the plan shows them.
 * course, taken: { key, examDay, examSlot, prerequisites, prerequisiteNote }; taken are the courses to compare exams with.
 * studied: { states, credits } of the saved results, or null when no results are saved.
 * tagged: a tag beside the title says already that the student takes it now
 * nameOf(code): the name of a course, or "". A line names a course first and its code after it.
 * kind: "clash" with the other courses in codes, "missing", "after" or "info". No line names a grade.
 */
export function courseAlerts(course, taken, studied, tagged = false, nameOf = () => "") {
  const alerts = [];
  const named = code => nameOf(code) ? `${nameOf(code)} (${code})` : code;
  const { examDay, examSlot } = course;
  if (examDay && examSlot && examDay !== "In-Class") {
    const codes = [...new Set(taken.filter(other => other.key !== course.key && other.examDay === examDay && other.examSlot === examSlot).map(({ key }) => key))];
    if (codes.length) alerts.push({ kind: "clash", text: "Same exam slot as " + joined(codes.map(named)), codes });
  }
  if (!studied) return alerts;
  const state = studied.states[course.key]?.state;
  if (state === "done") return [...alerts, { kind: "info", text: "Done before" }];
  if (state === "running") return tagged ? alerts : [...alerts, { kind: "info", text: "Running" }];
  const { needs, running, minimum } = openRequirements(course, studied.states, studied.credits);
  if (needs.length || minimum) {
    alerts.push({ kind: "missing", text: "Needs " + joined([...needs.map(named), ...(minimum ? [`${minimum} completed credits`] : [])]) });
  } else if (running.length) alerts.push({ kind: "after", text: "After you pass " + joined(running.map(named)) });
  if (TAKEN_BEFORE.includes(state)) alerts.push({ kind: "info", text: "Taken before, not passed" });
  return alerts;
}

/**
 * The strip above the courses to choose from. alerts: { code: from courseAlerts } of every course in the lists
 * comparesExams: there are courses to compare exams with; hasResults: results are saved
 */
export function alertSummary(alerts, { comparesExams, hasResults }) {
  // Two courses in one slot are one clash, although both say so.
  const clashes = new Set(Object.entries(alerts).flatMap(([code, list]) => list.flatMap(({ codes = [] }) => codes.map(other => [code, other].sort().join("|")))));
  const missing = Object.values(alerts).filter(list => list.some(({ kind }) => kind === "missing")).length;
  const found = [clashes.size && plural(clashes.size, "exam clash", "exam clashes"), missing && plural(missing, "missing prerequisite")].filter(Boolean).join(", ");
  const checked = [comparesExams && "exam clash", hasResults && "missing prerequisite"].filter(Boolean);
  return found || (checked.length ? "No " + checked.join(" or ") : "");
}

/** What the alerts are based on. request: the page is Course Open Request, which has no list of taken courses */
export const alertInfo = request => [
  `Exams are compared with ${request ? "the courses in My plan" : "your Taken Courses"}, by UIU's usual exam days.`,
  "Prerequisites are compared with the results you saved.",
  "UCAM and your advisor decide what you can take."].join(" ");
