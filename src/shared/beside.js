// What stands beside a form in a wide browser tab: what is saved now, and the facts of a program. Pure functions.
import { normalizeCourse } from "./catalog.js";
import { termWord } from "./curriculum.js";
import { myPlan } from "./plan-page.js";
import { creditCard } from "./progress-page.js";
import { hasRecord, STATE_LABELS } from "./record.js";
import { plannedTerm, termName } from "./term.js";
import { dateStamp, shortDate } from "./time.js";
import { meetingDays } from "./timetable.js";
import { plural } from "./words.js";

const savedOn = time => time ? "saved on " + shortDate(dateStamp(new Date(time))) : "";
const titled = parts => parts.filter(Boolean).join(", ");

const classRows = ({ order, courses }, catalog) => order.map(code => ({ code, status: [courses[code].section && "Section " + courses[code].section],
  text: normalizeCourse(catalog[code]).name || courses[code].title || "", meta: meetingDays(courses[code]) }));

/**
 * What is saved before the student saves again: { text, rows: [{ title, meta }] } or, for courses, [{ code, text: its name, status?, credits?, meta }].
 * kind: "classes", "plan" or "results"
 */
export function savedNow(kind, { records, plan, record, states, completed, program, catalog }) {
  if (kind === "classes") {
    return records.order.length ? { text: titled([termName(records.term), savedOn(records.importedAt)]), rows: classRows(records, catalog) }
      : { text: "No classes are saved yet.", rows: [] };
  }
  if (kind === "plan") {
    const { count, rows } = myPlan(plan.order, catalog, plan.courses);
    return rows.length ? { text: titled([termName(plannedTerm(plan.term)), count]),
      rows: rows.map(({ code, name, credits }) => ({ code, text: name, credits, meta: "" })) }
      : { text: "No courses are planned yet.", rows: [] };
  }
  if (!hasRecord(record)) return { text: "No results are saved yet.", rows: [] };
  const all = Object.values(states);
  const counts = Object.entries(STATE_LABELS).map(([key, title]) => [title, all.filter(({ state }) => state === key).length]).filter(([, count]) => count);
  const saved = record.attempts.length ? savedOn(record.loadedAt) : "";
  return { text: titled([creditCard({ record, states, completed, program }).title, saved]), rows: counts.map(([title, count]) => ({ title, meta: plural(count, "course") })) };
}

/** What a program is: [[name, value]]. offering: its newest list of offered courses, or undefined */
export const programFacts = (program, offering) => [
  ["Curriculum", program.curriculum],
  ["Credits", program.credits && String(program.credits)],
  ["Length", program.plan?.length && plural(program.plan.length, termWord(program).toLowerCase())],
  [program.majors && program.majors.word + "s", program.majors && String(Object.keys(program.majors.items).length)],
  [offering && "Offered in " + termName(offering.term), offering && plural(offering.courses.length, "course")]
].filter(([name, value]) => name && value);

/** What the degree is made of: [{ name, text }], such as "9 credits, 3 courses to choose". */
export const programParts = program => program.categories.map(({ name, credits, choose }) => ({
  name, text: titled([credits && plural(credits, "credit"), choose && plural(choose, "course") + " to choose"])
}));
