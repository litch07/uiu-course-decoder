// What a Save button above a table of UIU does: save at once, ask first, or send the student to the review page. Pure functions.
// One click saves when the page was read completely and nothing the student has is lost.
//
// step:   { strip }, or { values, done, asksMore } when something is saved. values: what to store, by its key in KEYS;
//         done(undo): the strip to show afterwards; asksMore: it ends with a question
// strip:  { kind: "start" | "saved" | "same" | "done" | "ask" | "warning", title, text, buttons }
// button: { label, main, act }, where act is one of
//         { answer, asks } or { answer, codes }  send the page again with this answer
//         { show: strip }                        nothing is sent; null shows the first strip again
//         { undo }, { open: view }, { review: true }
import { mergeTaken, removeFromPlan } from "./course-plan.js";
import { meetingGroups, recordRooms } from "./course-records.js";
import { cleanExams, examOf, examProgress, examsLost, examsTitle, examTotal, midtermsToKeep, withoutExams } from "./exam-records.js";
import { changeProfile, PROGRAM_LABELS, programFromUcam } from "./programs.js";
import { changedStates, cleanAcademicRecord, courseStates } from "./record.js";
import { mergeRoutine } from "./routine-import.js";
import { noClassTime, removedTimes, savedDetails } from "./save-review.js";
import { KEYS } from "./storage.js";
import { termName } from "./term.js";
import { dateStamp, formatDate, formatTime, shortDate } from "./time.js";
import { classClashes } from "./timetable.js";
import { joined, plural } from "./words.js";

/** More than this does not fit in a strip and opens in the review page. */
const MAX_LINES = 3;

const button = (label, act, main = false) => ({ label, act, main });
const makeStrip = (kind, title, text, buttons = []) => ({ kind, title, text: [text].flat().filter(Boolean).join(" "), buttons });
const viewButton = (label, view) => button(label, { open: view });
const undoButton = undo => undo ? [button("Undo", { undo })] : [];
const REVIEW = [button("Review", { review: true }, true)];
/** Too much for one line. The review page names every change before anything is saved. */
const reviewMany = title => ({ strip: makeStrip("ask", title, "Review them before saving.", REVIEW) });
const isAre = list => list.length === 1 ? "is" : "are";
const itThem = list => list.length === 1 ? "it" : "them";
const named = codes => codes.length > MAX_LINES ? plural(codes.length, "course") : joined(codes);
const same = (value, other) => JSON.stringify(value) === JSON.stringify(other);

const since = time => time ? ` since ${shortDate(dateStamp(new Date(time)))}` : "";
const lastUpdate = time => time ? ` Last update ${shortDate(dateStamp(new Date(time)))}.` : "";

/** The student answered this very question. A page or saved data that changed in the meantime is asked about again. */
const agreed = (answer, asks) => !!answer?.choice && answer.asks === asks;
const question = (title, asks, label, more = "") => ({
  strip: makeStrip("ask", title, [asks, more], [button("Not now", { show: null }), button(label, { answer: "save", asks }, true)])
});

/** Asks about courses that are saved but not on the page any more. Without an answer they stay. */
const stayOrGo = (before, asks, codes, kept) => makeStrip("ask", before, asks,
  [button("Remove " + itThem(codes), { answer: "remove", codes }), button("Keep " + itThem(codes), { show: kept }, true)]);

/* ---------- Classes ---------- */

/** "Sat and Tue, 10:10 AM" */
function whenText(record, ends) {
  const slots = new Map();
  for (const { days, start, end } of meetingGroups(record)) {
    if (start === null) continue;
    const time = ends ? `${formatTime(start)} to ${formatTime(end)}` : formatTime(start);
    slots.set(time, [...(slots.get(time) ?? []), ...days]);
  }
  return joined([...slots].map(([time, days]) => [joined([...new Set(days)]), time].filter(Boolean).join(", ")));
}

const starts = record => record.meetings.map(({ day, start }) => day + start).join();
const times = record => record.meetings.map(({ day, start, end }) => [day, start, end].join()).join(";");

/** What a course has now, and which of the student's details and class times go with the old section or time. */
function changeText({ code, record, lostRooms }, saved) {
  const when = whenText(record, starts(record) === starts(saved));
  const removes = (rooms = true) => {
    const gone = removedTimes(saved, record, rooms);
    return gone && `Saving removes your ${code} class time: ${gone}.`;
  };
  if (saved.section && saved.section !== record.section) {
    const rooms = recordRooms(saved).length;
    const old = [rooms && plural(rooms, "room").replace(/^\d+ /, ""), saved.faculty && "faculty", saved.note && "note"].filter(Boolean);
    const single = old.length === 1 && rooms < 2;
    return [`${code} is now in section ${[record.section, when].filter(Boolean).join(", ")}.`,
      old.length && `Its ${joined(old)} ${single ? "belongs" : "belong"} to the old section and ${single ? "is" : "are"} not kept.`,
      removes()].filter(Boolean).join(" ");
  }
  if (saved.group && saved.group !== record.group) return [`${code} is now in group ${record.group}.`, removes()].filter(Boolean).join(" ");
  // Nothing new: the class did not move, a time only leaves.
  const before = times(saved).split(";");
  if (removes() && times(record).split(";").every(time => before.includes(time))) return removes();
  // The sentence about lost rooms names them, so the times do not repeat them.
  return [`${code} moved to ${when}.`, removes(!lostRooms.length), lostRooms.length &&
    `Its old ${lostRooms.length === 1 ? "room was" : "rooms were"} ${joined(lostRooms)}. Add the new one.`].filter(Boolean).join(" ");
}

/** Something the student has would be replaced. A section, group or time that was not known yet replaces nothing. */
const replacesDetails = ({ record, lostRooms }, saved) => lostRooms.length > 0 ||
  (!!saved.section && saved.section !== record.section) || (!!saved.group && saved.group !== record.group) ||
  (saved.meetings.some(({ start }) => start !== null) && times(saved) !== times(record));

function classesDone(title, courses, undo) {
  const timed = courses.filter(({ record }) => record.meetings.length);
  const open = timed.filter(({ record }) => record.meetings.some(({ room }) => !room)).map(({ code }) => code);
  return makeStrip("done", title, !open.length ? "" : open.length === timed.length ? "UCAM shows no rooms." : `${named(open)} ${open.length === 1 ? "has" : "have"} no room yet.`, [
    // The registration PDF has every room. A single one is quicker to type.
    ...(open.length ? [button(open.length === 1 ? "Add room" : "Add rooms", { open: open.length === 1 ? "class-edit/" + open[0] : "classes-pdf" })] : []),
    ...undoButton(undo), viewButton("View classes", "week")]);
}

/**
 * saved: My courses; routine: from parseRoutine; missed: rows of the table that were not understood; exams: the saved ones
 * answer: { choice, asks, codes } from a button of the strip before, or null
 */
export function classesStep({ saved, routine, missed = 0, exams, now }, answer = null) {
  const { records, courses, missing, replaces } = mergeRoutine(saved, routine, { source: "ucam", now });
  const by = status => courses.filter(course => course.status === status);
  const [fresh, changed] = [by("new"), by("changed")];
  const save = (title, more = {}) => ({ values: { [KEYS.courseRecords]: records }, done: undo => classesDone(title, courses, undo), asksMore: false, ...more });
  if (!replaces && !fresh.length && !changed.length && !missing.length && !missed && records.term === saved.term) {
    return { strip: makeStrip("same", "", `Nothing changed${since(saved.importedAt)}.`, [viewButton("View classes", "week")]) };
  }
  // Two classes of the page at one time were read wrong. One that only stays from before can overlap: it is asked about below.
  const clashes = classClashes(Object.fromEntries(courses.map(({ code, record }) => [code, record])));
  const things = !routine.term + missed + noClassTime(courses).length + clashes.length;
  if (things) return { strip: makeStrip("warning", "", `Please check ${plural(things, "thing")} before saving.`, REVIEW) };

  if (replaces > records.term) return askOlder(saved, records, answer) ?? save(plural(courses.length, "course") + " saved.");
  if (replaces) {
    const asks = `This replaces your ${termName(replaces)} classes with ${termName(records.term)}.`;
    return agreed(answer, asks) ? save(plural(courses.length, "course") + " saved.") : question("", asks, "Replace");
  }
  if (answer?.choice === "remove") return removeClasses(saved, exams, missing.filter(code => answer.codes?.includes(code)));

  const total = fresh.length + changed.length;
  if (changed.some(course => replacesDetails(course, saved.courses[course.code]))) {
    if (total + missing.length > MAX_LINES) return reviewMany(`${total + missing.length} changes.`);
    const asks = [...changed.map(course => changeText(course, saved.courses[course.code])), ...fresh.map(({ code }) => `${code} is new.`)].join(" ");
    if (!agreed(answer, asks)) return question(plural(total, "change") + ":", asks, total === 1 ? "Save change" : "Save changes");
  } else if (missing.length > MAX_LINES) return reviewMany(`${missing.length} courses are not in UCAM any more.`);

  const title = !saved.order.length || !total ? plural(courses.length, "course") + " saved."
    : changed.length ? plural(total, "change") + " saved." : named(fresh.map(({ code }) => code)) + " added.";
  if (!missing.length) return save(title);
  const examined = missing.map(code => examOf(exams, code)).filter(Boolean);
  const asks = [`${joined(missing)} ${isAre(missing)} not in UCAM any more.`, examined.length && (missing.length === 1
    ? `If you remove it, its saved exam on ${formatDate(examined[0].date)} is also removed.`
    : `If you remove them, their saved exams are also removed: ${joined(examined.map(({ code }) => code))}.`)].filter(Boolean).join(" ");
  if (!total) return { strip: stayOrGo("", asks, missing, makeStrip("same", "", `${joined(missing)} ${missing.length === 1 ? "stays" : "stay"} in My courses.`, [viewButton("View classes", "week")])) };
  return save(title, { asksMore: true, done: undo => stayOrGo(title, asks, missing, classesDone(title, courses, undo)) });
}

function removeClasses(saved, exams, codes) {
  if (!codes.length) return { strip: makeStrip("same", "", "Nothing changed.", [viewButton("View classes", "week")]) };
  const left = withoutExams(exams, codes);
  const gone = examTotal(exams) - examTotal(left);
  const order = saved.order.filter(code => !codes.includes(code));
  return {
    values: { [KEYS.courseRecords]: { ...saved, order, courses: Object.fromEntries(order.map(code => [code, saved.courses[code]])) },
      ...(gone ? { [KEYS.examRecords]: left } : {}) },
    done: undo => makeStrip("done", joined(codes) + " removed.", gone ? `${plural(gone, "saved exam")} ${gone === 1 ? "was" : "were"} also removed.` : "", [...undoButton(undo), viewButton("View classes", "week")]),
    asksMore: false
  };
}

/** An older trimester is more likely a mistake, so keeping what is saved is the main button. */
function askOlder(saved, records, answer) {
  const [shown, old] = [termName(records.term), termName(saved.term)];
  const asks = `UCAM shows ${shown}, which is older than your saved ${old} classes. Replacing removes them with their class times, ` +
    `including any course you added yourself: ${savedDetails(saved).join(", ")}.`;
  if (agreed(answer, asks)) return null;
  const kept = makeStrip("same", "", `Your ${old} classes are kept.`, [viewButton("View classes", "week")]);
  return { strip: makeStrip("warning", "Older trimester.", asks, [button("Replace", { answer: "save", asks }), button("Keep saved", { show: kept }, true)]) };
}

/* ---------- Plan ---------- */

/** saved: My plan; taken: from cleanTaken, with its trimester. Courses the student added by hand stay without a question. */
export function planStep({ saved, taken }, answer = null) {
  const { plan, courses, missing, replaces } = mergeTaken(saved, taken);
  const view = viewButton("View plan", "plan");
  const finish = (title, undo) => makeStrip("done", title, "", [...undoButton(undo), view]);
  if (answer?.choice === "remove") {
    const { plan: left, removed } = removeFromPlan(saved, missing.filter(code => answer.codes?.includes(code)));
    if (removed.length) return { values: { [KEYS.draftCourses]: left }, done: undo => finish(`${joined(removed.map(({ code }) => code))} removed.`, undo), asksMore: false };
  }
  if (replaces) {
    const asks = `This replaces your ${termName(replaces)} plan with ${termName(plan.term)}.`;
    if (!agreed(answer, asks)) return question("", asks, "Replace");
  }
  const fresh = courses.filter(({ status }) => status === "new").map(({ code }) => code);
  const gone = missing.filter(code => saved.courses[code].taken);
  if (same(plan, saved)) return { strip: makeStrip("same", "", "Nothing changed. Your plan has these courses already.", [view]) };
  const title = replaces || !saved.order.length ? `${plural(courses.length, "course")} saved in My plan.`
    : fresh.length ? `${named(fresh)} added to My plan.` : "Your plan is up to date.";
  const asks = `${named(gone)} ${isAre(gone)} not taken in UCAM any more.`;
  return {
    values: { [KEYS.draftCourses]: plan }, asksMore: gone.length > 0,
    done: undo => gone.length ? stayOrGo(fresh.length ? title : "", asks, gone, finish(title, undo)) : finish(title, undo)
  };
}

/* ---------- Results ---------- */

/** saved: the results on this device; found: from cleanResults; profile: the program and batch the student has. No strip names a grade. */
export function resultsStep({ saved, found, profile, catalog, aliases, now }, answer = null) {
  const record = cleanAcademicRecord({ ...found, source: "ucam", loadedAt: now, marked: saved.marked });
  const view = viewButton("View results", "results");
  const program = programFromUcam(found.program, found.batch);
  const next = changeProfile(profile, { program, batch: found.batch || profile.batch });
  const finish = (title, text, undo) => makeStrip("done", title, text, [...undoButton(undo), view]);
  if (answer?.choice === "program" && program) {
    return { values: { [KEYS.studentProfile]: next }, done: undo => finish(`Your program is set to ${PROGRAM_LABELS[program]}.`, "", undo), asksMore: false };
  }
  const [before, after] = [saved, record].map(item => courseStates(item, catalog, aliases));
  const gone = Object.keys(before).filter(code => before[code].attempts.length && !after[code]);
  const other = !!program && !!profile.program && program !== profile.program;
  const sets = !!program && !other && !same(next, profile);
  // UCAM's program is asked about once. After "Keep it" the student does not hear of it at every update.
  const asksProgram = other && saved.program !== found.program;
  if (same(saved.attempts, record.attempts) && saved.cgpa === record.cgpa && !sets && !asksProgram) {
    return { strip: makeStrip("same", "", `Nothing changed${since(saved.loadedAt)}.`, [view]) };
  }
  if (gone.length > MAX_LINES) return reviewMany(`${gone.length} saved courses are not in these results.`);
  if (gone.length) {
    const asks = `${joined(gone)} ${isAre(gone)} not in these results. Saving removes ${itThem(gone)} from your results.`;
    if (!agreed(answer, asks)) return question("Not saved yet.", asks, "Save anyway");
  }
  const changes = Object.keys(changedStates(before, after)).length;
  const title = saved.attempts.length ? "Results updated." : `${plural(Object.keys(after).length, "course")} saved in Results.`;
  const text = [saved.attempts.length && changes && `${plural(changes, "course")} new or changed.`,
    sets && !profile.program && `Your program is set to ${PROGRAM_LABELS[program]}.`].filter(Boolean).join(" ");
  return {
    values: { [KEYS.academicRecord]: record, ...(sets ? { [KEYS.studentProfile]: next } : {}) }, asksMore: asksProgram,
    done: undo => !asksProgram ? finish(title, text, undo) : makeStrip("ask", title,
      `UCAM says your program is ${PROGRAM_LABELS[program]}, but you chose ${PROGRAM_LABELS[profile.program]}.`,
      [button("Change it", { answer: "program" }), button("Keep it", { show: finish(title, text, undo) }, true)])
  };
}

/* ---------- Exams ---------- */

/** "5 final exams" */
const examCount = records => plural(records.exams.length, examsTitle(records).toLowerCase().replace(/s$/, ""));
const leftOut = skipped => skipped ? `${skipped} without a date ${skipped === 1 ? "was" : "were"} left out.` : "";

/** saved: the exams kept now; found: { records, skipped } from readExams */
export function examsStep({ saved, found: { records, skipped = 0 }, now }, answer = null) {
  const clean = cleanExams({ ...records, savedAt: now });
  const view = viewButton("View exams", "exams");
  if (["term", "kind", "exams"].every(name => same(saved[name], clean[name]))) {
    return { strip: makeStrip("same", "", [`Nothing changed${since(saved.savedAt)}.`, leftOut(skipped)], [view]) };
  }
  const { exams: lost, sameSitting } = examsLost(saved, clean, new Date(now));
  let kept = [];
  if (lost.length) {
    const names = lost.length > MAX_LINES ? plural(lost.length, "saved exam") : joined(lost.map(({ code, date }) => `${code} on ${formatDate(date)}`));
    const asks = sameSitting ? `${names} ${isAre(lost)} not in this list.`
      : `This replaces your saved ${examsTitle(saved).toLowerCase()}, which are still to come: ${names}.`;
    if (!agreed(answer, asks)) {
      return !sameSitting ? question("Not saved yet.", asks, "Replace") : { strip: makeStrip("ask", "Not saved yet.", [asks, leftOut(skipped)],
        [button("Remove " + itThem(lost), { answer: "remove", asks }), button("Keep " + itThem(lost), { answer: "keep", asks }, true)]) };
    }
    if (answer.choice === "keep" && sameSitting) kept = lost;
  }
  const all = kept.length ? { ...clean, term: clean.term || saved.term, kind: clean.kind || saved.kind, exams: [...clean.exams, ...kept] } : clean;
  const next = cleanExams({ ...all, midterms: midtermsToKeep(saved, all, new Date(now)) });
  const { over, text } = examProgress(clean, new Date(now));
  return {
    values: { [KEYS.examRecords]: next }, asksMore: false,
    done: undo => makeStrip("done", examCount(clean) + " saved.",
      [kept.length && `Also kept: ${joined(kept.map(({ code }) => code))}.`, over && text && text + ".", leftOut(skipped)], [...undoButton(undo), view])
  };
}

/* ---------- Before the first click ---------- */

const START = {
  classes: ["Import these classes into", "Import classes"], plan: ["Import these courses into", "Import plan"],
  results: ["Import these results into", "Import results"], exams: ["Import these exams into", "Import exams"]
};

/** What is saved already: { text } or null. The names of the four pages are the same as in START. */
const SAVED = {
  classes: ({ term, order, importedAt }) => order.length && importedAt && `Your ${[termName(term), "classes"].filter(Boolean).join(" ")} are available on this device.${lastUpdate(importedAt)}`,
  plan: ({ term, order, courses }) => order.some(code => courses[code].taken) && `Your ${[termName(term), "plan"].filter(Boolean).join(" ")} is available in My plan.`,
  results: ({ attempts, loadedAt }) => attempts.length && `Your results are available on this device.${lastUpdate(loadedAt)}`,
  // The next exams have the same table, so ones that are over do not count.
  exams: (records, now) => !examProgress(records, now).over && `Your ${examsTitle(records).toLowerCase()} are available on this device.${lastUpdate(records.savedAt)}`
};

/** The strip before a click. saved: the cleaned data of this page */
export function startStrip(page, saved, now = new Date()) {
  const text = SAVED[page](saved, now);
  const [offer, label] = START[page];
  return text ? makeStrip("saved", "", text, [button("Update", { answer: "" })]) : makeStrip("start", "Course Decoder", offer, [button(label, { answer: "" }, true)]);
}
