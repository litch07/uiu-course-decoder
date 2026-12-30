// What the Electives page shows: the lists of a program to choose from, and the courses of one list as rows. Pure functions.
import { offeringStatus } from "./curriculum.js";
import { electiveLists, isStarted } from "./eligibility.js";
import { listFigures, wantedCourses } from "./progress-page.js";
import { termName } from "./term.js";
import { plural } from "./words.js";

/** The key of the list with the courses of every major. */
export const ALL = "all";

const unique = lists => [...new Set(lists.flatMap(({ courses }) => courses))];

/**
 * The lists of a program: [{ key, title, isMajor, mine, categories, parts: [{ title, courses }] }].
 * All majors together come first, then each major, then the lists for everyone. Only the courses in `catalog` count, and empty lists are left out.
 * parts: a major can have compulsory courses and electives, which stand below each other
 */
export function electiveChoices(program, catalog, major = "") {
  const inCatalog = list => ({ ...list, courses: list.courses.filter(code => Object.hasOwn(catalog, code)) });
  const lists = id => electiveLists(program, id).map(inCatalog);
  const choice = (key, title, own, more = {}) => ({ key, title, isMajor: false, mine: false, categories: [...new Set(own.map(({ category }) => category))],
    parts: own.map(({ title: part, courses }) => ({ title: own.length > 1 ? part : "", courses })).filter(({ courses }) => courses.length), ...more });
  const majors = Object.entries(program.majors?.items ?? {}).map(([id, title]) => choice(id, title, lists(id).filter(({ own }) => own), { isMajor: true, mine: id === major }));
  const everyone = lists(Object.keys(program.majors?.items ?? {})[0]).filter(({ own }) => !own).map(list => choice("list/" + list.title, list.title, [list]));
  const together = majors.length ? [{ ...choice(ALL, `All ${program.majors.word.toLowerCase()}s`, []), categories: [...new Set(majors.flatMap(({ categories }) => categories))],
    parts: [{ title: "", courses: unique(majors.flatMap(({ parts }) => parts)) }] }] : [];
  return [...together, ...majors, ...everyone].filter(({ parts }) => parts.some(({ courses }) => courses.length));
}

/** How many courses a list has. A course can be in two parts of it. */
export const choiceCount = ({ parts }) => unique(parts).length;

/** The list to start with: the one of a category, as well as it is known, or the student's own major, or the first. */
export function startChoice(choices, category = "") {
  const fits = category ? choices.filter(({ categories }) => categories.includes(category)) : choices;
  return (fits.find(({ mine }) => mine) ?? fits[0] ?? choices[0])?.key ?? "";
}

export const isListed = (offering, code, term) => offeringStatus(offering, code, term)?.listed ?? null;

/** What the line of a course says about the list of offered courses. A full list for the planned trimester says only what it lacks, see courseChecks. */
export const offeredNote = (offering, code, term) =>
  offering && !(offering.complete && offering.term === term) && isListed(offering, code, term) ? "Offered in " + termName(offering.term) : "";

/**
 * The numbers at the top: [{ value, text }]. With results: how far the student is with each list, and how many courses miss no prerequisite.
 * Without: how many courses the lists ask for and have. known: there are results; offeredIn: the trimester with a full list, or ""
 */
export function electiveFigures(program, choices, { states, statusOf, listed, draft = [] }, { known, major = "", offeredIn = "" }) {
  const all = unique(choices.flatMap(({ parts }) => parts));
  const runs = offeredIn ? all.filter(code => listed(code)) : all;
  const progress = listFigures(program, states, major, draft);
  if (!known) {
    const wanted = wantedCourses(program, major);
    const available = all.length && { value: plural(all.length, "elective"), text: "available", title: "Available courses" };
    const offered = offeredIn && { value: plural(runs.length, "course"), text: "offered in " + termName(offeredIn), title: "Offered courses" };
    if (progress.some(figure => figure.planned)) return [...progress, offered || available].filter(Boolean);
    return [wanted && { value: plural(wanted, "elective"), text: "required" }, available, offered].filter(Boolean);
  }
  const free = runs.filter(code => !isStarted(states, code) && statusOf(code)?.kind !== "locked").length;
  return [...progress, all.length && { value: plural(free, "course"), title: "Available courses", text: offeredIn ? `offered in ${termName(offeredIn)}, no prerequisite missing` : "with no prerequisite missing" }].filter(Boolean);
}

/**
 * The parts of a list, with what the student can take now first, then what is not offered or still needs something, and what they did last.
 * facts: { states, statusOf(code), listed(code) }. offeredOnly: without the courses that are not in the list of the trimester
 */
export function electiveParts({ parts }, { states, statusOf, listed }, offeredOnly = false) {
  const rank = code => isStarted(states, code) ? 4 : (listed(code) === false ? 2 : 0) + (statusOf(code)?.kind === "locked" ? 1 : 0);
  return parts.map(({ title, courses }) => ({ title, courses: courses.filter(code => !offeredOnly || listed(code)).sort((a, b) => rank(a) - rank(b)) }))
    .filter(({ courses }) => courses.length);
}
