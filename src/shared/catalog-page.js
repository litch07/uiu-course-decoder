// What Course catalog and the Course data page show: the courses by subject or by program, the student's own changes, the last check and files with courses. Pure functions.
import { exportRecord, mergeEntry, normalizeCourse, searchCatalog } from "./catalog.js";
import { groupName, programCourses, programSections } from "./curriculum.js";
import { termName } from "./term.js";
import { plural } from "./words.js";

const byCode = (a, b) => a.localeCompare(b, "en", { numeric: true });

/** Every course by the letters its code starts with: [{ subject, codes }]. */
export const subjectGroups = codes => [...Map.groupBy([...codes].sort(byCode), code => code.split(" ")[0])].map(([subject, own]) => ({ subject, codes: own }));

/** What stands below the title: "1,366 courses in 73 subjects. 2 are added or changed by you." own: how many of them are */
export const catalogText = (codes, own = 0) => `${listTitle(codes.length)} in ${plural(subjectGroups(codes).length, "subject")}.` + (own ? ` ${own} ${own === 1 ? "is" : "are"} added or changed by you.` : "");

/** "1,366 courses", "230 CSE courses" or "78 courses in B.Sc. in CSE" */
export function listTitle(count, { subject = "", program = "" } = {}) {
  const number = count.toLocaleString("en");
  return `${number} ${subject && subject + " "}course${count === 1 ? "" : "s"}${program && " in " + program}`;
}

/**
 * The courses of a program by trimester, then what the plan does not place:
 * [{ key, title, count, note, parts: [{ title, note, codes }], picks: [{ category, text }] }]
 * picks: places in a trimester that are filled from the group with that key
 * offeredOnly: leaves out courses that are not in `offering`
 */
export function programGroups(program, catalog, { major = "", offering = null, offeredOnly = false } = {}) {
  const shown = codes => offeredOnly ? codes.filter(code => offering?.courses.includes(code)) : codes;
  // A place for a whole group holds more than one course, so it is not counted.
  const chosen = ({ category }) => program.categories.find(({ name }) => name === category)?.choose;
  return programSections(program, catalog, major).map(section => {
    const groups = section.groups.map(group => ({ title: groupName(program, major && group.major === major ? { name: group.name } : group) ?? "", note: group.note ?? "", codes: group.courses }));
    const parts = [{ title: "", note: "", codes: section.courses }, ...groups].map(part => ({ ...part, codes: shown(part.codes) })).filter(part => part.codes.length);
    const picks = offeredOnly ? [] : section.picks;
    const count = new Set(parts.flatMap(part => part.codes)).size + picks.reduce((sum, pick) => sum + (chosen(pick) ? pick.count : 0), 0);
    const size = [section.credits && plural(section.credits, "credit"), section.choose && "choose " + section.choose].filter(Boolean).join(", ");
    return { key: section.category ?? section.title, title: section.title, count: count ? plural(count, "course") : "", parts, picks,
      note: [size && size[0].toUpperCase() + size.slice(1), section.note].filter(Boolean).map(text => text.replace(/\.?$/, ".")).join(" ") };
  }).filter(group => group.parts.length || (!offeredOnly && (group.picks.length || group.note)));
}

/** What to know about a program and its newest list of offered courses. term: the trimester that is planned now */
export function programNotes(program, offering, term) {
  return [
    [`Curriculum: ${program.curriculum}`, program.credits && plural(program.credits, "credit")].filter(Boolean).join(", ") + ".",
    !program.plan && "UIU has published no trimester plan for this program, so its courses are listed by category.",
    !offering ? "No list of offered courses was found for this program."
      : !offering.complete ? `Only a part of the ${termName(offering.term)} list is published.`
      : offering.term < term && `The newest list of offered courses is from ${termName(offering.term)}.`
  ].filter(Boolean);
}

/** The student's own courses, their changes to shared ones, and what is in Trash, as codes. */
export function myChanges({ shared, user, trash, deleted }) {
  const hidden = new Set([...trash, ...deleted]);
  const own = Object.keys(user).filter(code => !hidden.has(code)).sort(byCode);
  return { added: own.filter(code => !Object.hasOwn(shared, code)), edited: own.filter(code => Object.hasOwn(shared, code)), trash: [...trash].sort(byCode) };
}

/** How All tools and Course data name Trash, with the number of courses in it */
// next: below the title on Course data, where the title has the number already
export const trashLine = count => count
  ? { title: `Trash (${count})`, text: `${plural(count, "item")} in Trash`, next: "Restore or delete what is there" }
  : { title: "Trash", text: "No deleted courses", next: "No deleted courses" };

/** The courses in Trash with `query` in the code or the name: [{ code, name }] */
export function trashCourses(layers, query = "") {
  const { shared, user } = layers;
  const courses = Object.fromEntries(myChanges(layers).trash.map(code => [code, mergeEntry(shared[code], user[code])]));
  return searchCatalog(courses, query).map(([code, course]) => ({ code, name: normalizeCourse(course).name })).sort((a, b) => byCode(a.code, b.code));
}

const MINUTE = 60_000;

/** "just now", "5 minutes ago" or "3 days ago" */
export function timeAgo(timestamp, now = Date.now()) {
  const minutes = Math.floor((now - timestamp) / MINUTE);
  if (minutes < 1) return "just now";
  const [count, unit] = minutes < 60 ? [minutes, "minute"] : minutes < 24 * 60 ? [minutes / 60, "hour"]
    : minutes < 30 * 24 * 60 ? [minutes / (24 * 60), "day"] : [minutes / (30 * 24 * 60), "month"];
  return plural(Math.floor(count), unit) + " ago";
}

/** How the last check for new data went: { title, detail }. feed: see cleanFeed */
export function checkStatus({ checkedAt, error }, checking = false, now = Date.now()) {
  const last = checkedAt ? timeAgo(checkedAt, now) : "";
  if (checking) return { title: "Checking…", detail: "" };
  if (error) return { title: "The last check failed", detail: last ? `The last good check was ${last}.` : "" };
  return last ? { title: "Up to date", detail: `Checked ${last}.` } : { title: "Not checked yet", detail: "" };
}

/** Summarizes the independent feed and UCAM outcomes of a combined check. */
export function combinedCheckText({ feed, exams, applied = 0 }) {
  const updates = [feed?.changed && `${plural(feed.changed, "course")} updated.`, feed?.calendar && "Academic calendar updated."].filter(Boolean);
  const complete = exams?.read > 0 && !exams.failed;
  const count = exams?.changes.length ?? 0;
  if (feed && !updates.length && complete && !count && !applied) {
    return "Course data, calendar, and UCAM exam slots are up to date.";
  }
  const data = feed ? updates.join(" ") || "Course data and calendar are up to date." : "Couldn’t finish checking the published data.";
  const own = feed?.waiting ? `${plural(feed.waiting, "exam slot")} you edited ${feed.waiting === 1 ? "differs" : "differ"} from the catalog now. Choose below.` : "";
  const slots = count ? `${plural(count, "UCAM exam slot")} to review.`
    : complete && !applied ? "UCAM exam slots are up to date." : "";
  const warning = !exams ? "Couldn’t check UCAM exam slots right now."
    : exams.failed ? "Some UCAM exam routines couldn’t be checked."
    : !exams.read ? "UCAM had no current exam routines to compare." : "";
  return [data, own, applied && `${plural(applied, "UCAM exam slot")} updated.`, slots, warning].filter(Boolean).join(" ");
}

/** "3 new, 5 changed, 1 removed" */
export const updateCounts = ({ added, updated, removed }) =>
  [[added, "new"], [updated, "changed"], [removed, "removed"]].filter(([count]) => count).map(([count, word]) => count + " " + word).join(", ");

/** "Tentative exam slots from UCAM: 3 courses, updated 2 hours ago", or "" without any. live: see cleanLiveExams in catalog.js */
export function liveSlotsText({ savedAt, slots }, now = Date.now()) {
  const count = Object.keys(slots).length;
  return count ? `Tentative exam slots from UCAM: ${plural(count, "course")}, updated ${timeAgo(savedAt, now)}` : "";
}

/** What reverting them brings back, below that line. */
export function liveSlotsNote({ slots }) {
  const own = Object.values(slots).filter(slot => slot.own).length;
  return "When a newer course catalog changes one of these slots, the catalog is used." +
    (own ? ` ${plural(own, "exam slot")} you edited ${own === 1 ? "comes" : "come"} back when you revert.` : "");
}

/**
 * The courses for an export file: { file, courses }.
 * group: "all", "mine", "added", "edited" or a program. query: text in the code or the name
 * major, offeredOnly: only with a program. offeredOnly keeps the courses in its newest list of offered courses
 */
export function exportCourses({ group, major = "", offeredOnly = false, query = "" }, { catalog, layers, programs, offerings, aliases }, stamp) {
  const { added, edited } = myChanges(layers);
  const groups = { all: () => Object.keys(catalog), mine: () => [...added, ...edited], added: () => added, edited: () => edited };
  const wanted = new Set(Object.hasOwn(groups, group) ? groups[group]() : programCourses(programs[group], major));
  const offering = offeredOnly && offerings[group];
  const matches = searchCatalog(catalog, query, [], aliases).map(([code]) => code).filter(code => wanted.has(code) && (!offering || offering.courses.includes(code))).sort(byCode);
  const slug = [group === "all" ? "" : group, major, offering ? "offered " + termName(offering.term) : "", query].map(part => part.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)).filter(Boolean);
  return { file: ["uiu-courses", ...slug, stamp].join("-") + ".json", courses: Object.fromEntries(matches.map(code => [code, exportRecord(catalog[code])])) };
}
