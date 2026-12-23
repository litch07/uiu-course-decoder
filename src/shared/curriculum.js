// Programs with their categories and trimester plan, and the newest list of offered courses per program. Pure functions.
// data/programs.json: { program: { curriculum, source, credits?, majors?, categories, plan?, planCredits?, termName?, ... } }
// majors: { word: "Major", items: { id: name } }. A group of a category with `major: id` belongs to that major; other groups are for everyone.
// data/offerings.json: { program: { term, complete, published, source, courses, plan?, notes? } }
// A plan entry is a course code, or "@Electives" for one course from the category with that name.
import { isProgram } from "./programs.js";
import { isTerm, termName } from "./term.js";

export const PROGRAMS_FILE = "data/programs.json";
export const OFFERINGS_FILE = "data/offerings.json";

const isObject = value => !!value && typeof value === "object" && !Array.isArray(value);
const isList = value => Array.isArray(value) && value.every(item => typeof item === "string");
const known = value => Object.entries(isObject(value) ? value : {}).filter(([key, item]) => isProgram(key) && isObject(item));

const isCategory = majors => item => isObject(item) && typeof item.name === "string" && (item.courses === undefined || isList(item.courses)) &&
  (item.groups === undefined || (Array.isArray(item.groups) && item.groups.every(group => isList(group?.courses) &&
    (group.major === undefined ? typeof group.name === "string" : Object.hasOwn(majors, group.major)))));

const hasMajors = value => typeof value?.word === "string" && isObject(value.items) && Object.values(value.items).every(name => typeof name === "string");

/** Programs from a data file or storage. Entries that cannot be shown are left out. */
export const cleanPrograms = value => Object.fromEntries(known(value).filter(([, program]) =>
  (program.majors === undefined || hasMajors(program.majors)) &&
  Array.isArray(program.categories) && program.categories.every(isCategory(program.majors?.items ?? {})) &&
  (program.plan === undefined || (Array.isArray(program.plan) && program.plan.every(isList)))));

/** Offering lists from a data file or storage. */
export const cleanOfferings = value => Object.fromEntries(known(value).filter(([, offering]) => isTerm(offering.term) && isList(offering.courses)));

/** Every course code a category names, in all its groups. */
export const categoryCourses = category =>
  [...new Set([...(category.courses ?? []), ...(category.groups ?? []).flatMap(group => group.courses)])];

/** The saved major when the program has it, or "". */
export const majorOf = (program, major) => Object.hasOwn(program?.majors?.items ?? {}, major) ? major : "";

/** "Major", "Concentration" and so on in lower case, as `one` or many. */
export const majorWord = (program, one = true) => program.majors.word.toLowerCase() + (one ? "" : "s");

/** The groups of a category to show: those of the chosen major and those for everyone, or all of them without a major. */
export const shownGroups = (category, major = "") =>
  (category.groups ?? []).filter(group => !major || !group.major || group.major === major);

/** "Data", or "Marketing, compulsory" for a part of a major. */
export const groupName = (program, group) => group.major
  ? program.majors.items[group.major] + (group.name ? ", " + group.name.toLowerCase() : "") : group.name;

/** Categories a student picks from; the rest is taken by everyone. */
export const isChoice = category => Boolean(category.choose || category.groups || category.optional);

export const sumCredits = values => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;

/** Credits of one plan entry: a course, or one course from the named category. */
export function planCredits(item, program, courses) {
  if (item[0] !== "@") return courses[item]?.credits ?? 0;
  const category = program.categories.find(({ name }) => name === item.slice(1));
  return (category?.credits ?? 0) / (category?.choose ?? 1);
}

/** "2 courses from Electives", or "One group from Major" when the category is taken as a whole group. */
export function pickText(name, program, count = 1) {
  const whole = !program.categories.find(category => category.name === name)?.choose;
  return `${count === 1 ? "One" : count} ${whole ? "group" : "course"}${count === 1 ? "" : "s"} from ${name}`;
}

/** Credits of a trimester: the total UIU prints, or the sum of its courses. */
export const trimesterCredits = (program, index, courses) =>
  program.planCredits?.[index] ?? sumCredits(program.plan[index].map(item => planCredits(item, program, courses)));

const capital = value => value[0].toUpperCase() + value.slice(1);
/** "Trimester", or "Semester" for programs whose plan uses them. */
export const termWord = program => capital(program.termName ?? "trimester");

/** Every course of a program: its categories and its plan. With a major, without the courses only other majors have. */
export const programCourses = (program, major = "") => new Set([
  ...program.categories.flatMap(category => categoryCourses({ ...category, groups: shownGroups(category, major) })),
  ...(program.plan ?? []).flat().filter(item => item[0] !== "@")]);

/** The trimester plan. With a major, the places its whole group fills hold the courses of that group. */
export const majorPlan = (program, major = "") => (program.plan ?? []).map(items => items.flatMap(item => {
  const category = major && item[0] === "@" && program.categories.find(({ name }) => name === item.slice(1));
  return category && !category.choose ? category.groups?.find(group => group.major === major)?.courses ?? [item] : [item];
}));

/**
 * The program as a list to show: its trimesters, then what the plan does not place; or its categories when there is no plan.
 * [{ title, category, credits, choose, note, fold, courses: [code], picks: [{ category, text }], groups: [{ major, name, note, courses }] }]
 * fold: a list to pick from, shown closed. picks: places in a trimester that are filled from another list.
 */
export function programSections(program, courses, major = "") {
  const plan = majorPlan(program, major);
  const placed = new Set(plan.flat());
  const trimesters = plan.map((items, index) => {
    const picks = new Map();
    for (const item of items) if (item[0] === "@") picks.set(item.slice(1), (picks.get(item.slice(1)) ?? 0) + 1);
    return { title: `${termWord(program)} ${index + 1}`, credits: trimesterCredits(program, index, courses), courses: items.filter(item => item[0] !== "@"),
      picks: [...picks].map(([category, count]) => ({ category, text: pickText(category, program, count) })), groups: [], fold: false };
  });
  const rest = program.categories.map(category => {
    const choice = isChoice(category);
    const partly = plan.length > 0 && !choice && !category.after;
    const left = list => plan.length && !choice ? list.filter(code => !placed.has(code)) : list;
    const groups = shownGroups(category, major);
    const own = groups.some(group => group.major === major) && major;
    // The plan above already has the courses of a whole group.
    if (own && !category.choose && placed.has(groups.find(group => group.major).courses[0])) return null;
    return { title: category.name + (partly ? ", not in the plan" : own ? ": " + program.majors.items[major] : ""), category: category.name, credits: partly ? null : category.credits ?? null, choose: category.choose ?? null,
      note: [category.after && capital(category.after), category.note].filter(Boolean).join(". "),
      courses: left(category.courses ?? []), picks: [], groups, fold: choice && plan.length > 0 };
  }).filter(section => section && (section.courses.length || section.groups.length || (section.note && !plan.length)));
  return [...trimesters, ...rest];
}

/** Where a program has a course: "Trimester 7", the name of its category, or "" when it is not in the program. */
export function coursePlace(program, code) {
  const index = (program.plan ?? []).findIndex(items => items.includes(code));
  if (index >= 0) return `${termWord(program)} ${index + 1}`;
  const category = program.categories.find(item => categoryCourses(item).includes(code));
  if (!category) return "";
  const groups = (category.groups ?? []).filter(group => group.courses.includes(code));
  if (groups.length < 2) return [category.name, ...groups.map(group => groupName(program, group))].join(", ");
  const majors = [...new Set(groups.map(group => program.majors?.items[group.major]).filter(Boolean))];
  return category.name + (!majors.length ? "" : majors.length < 3 ? ", " + majors.join(" and ") : `, ${majors.length} ${majorWord(program, false)}`);
}

/** Where the department's list puts a course when that is another trimester than the plan's, or "". */
export function listedElsewhere(program, offering, code) {
  const listed = offering?.plan?.[code];
  const planned = (program.plan ?? []).findIndex(items => items.includes(code)) + 1;
  return listed && planned && listed !== planned ? `The ${termName(offering.term)} list has it in ${termWord(program).toLowerCase()} ${listed}.` : "";
}

/** The programs that have a course, with its place in each: [{ program, place }]. */
export const usedIn = (programs, code) => Object.entries(programs)
  .map(([program, value]) => ({ program, place: coursePlace(value, code) })).filter(item => item.place);

/**
 * Whether the department's list has a course: { listed, text, note }, or null when nothing can be said.
 * "Not in the list" needs a complete list for the trimester `from` or a later one; an older list only says what ran then.
 */
export function offeringStatus(offering, code, from) {
  if (!offering) return null;
  const name = termName(offering.term);
  if (offering.courses.includes(code)) {
    return { listed: true, text: `Offered in ${name}`, note: offering.notes?.[code] ?? "" };
  }
  return offering.complete && offering.term >= from ? { listed: false, text: `Not in the ${name} list`, note: "" } : null;
}
