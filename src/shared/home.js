// What Home, the first page, shows: the website in the open tab, one line about the extension, and the student at a glance. Pure functions.
import { upcomingEvents } from "./academic-calendar.js";
import { courseLine } from "./course-row.js";
import { dayText, isPlainText, itemsOn, nextItem, overlapTexts, placeText } from "./day.js";
import { examKindName, nextExam } from "./exam-records.js";
import { creditCard } from "./progress-page.js";
import { hasRecord } from "./record.js";
import { DEFAULT_SITES, isHostEnabled, siteName, widerSite } from "./sites.js";
import { guessTerm, plannedTerm, termName } from "./term.js";
import { addDays, dateStamp, daysBetween, duration, formatDate, formatTime, shortDate } from "./time.js";
import { hasClassTimes, placeLabel } from "./timetable.js";
import { joined, plural } from "./words.js";

const STATUS = {
  on: "Course codes are decoded here",
  off: "Off on this website",
  "no-access": "No access. Switch it on to allow it."
};

/** More websites than this are counted, not named. */
const NAMED_SITES = 3;

/**
 * The website in the open tab: { title, name, text, on, locked, wider }. Without one, name says so and text names the websites in the list.
 * host: "" when the tab is no website. status: see ui/site.js. wider: the entry that covers this website and others, which is changed in the list.
 */
export function siteCard({ host, status, wider = "", sites = [] }) {
  if (host) return { title: "This website", name: host, text: STATUS[status], on: status === "on", locked: status === "on" && !!wider, wider };
  return { title: "Websites", name: "No website in this tab", on: false, locked: false, wider: "",
    text: !sites.length ? "Your list of websites is empty"
      : "Works on " + (sites.length > NAMED_SITES ? plural(sites.length, "website") : joined(sites.map(siteName))) };
}

/**
 * The one line about the extension itself, the most urgent one first, or null: { kind: "access" | "waiting" | "news", text, button, view, warning }.
 * lost: websites without access. waiting: "classes", "plan", "results" or "exams" was read on a page of UIU and is not checked yet. news: the message from data-feed.js.
 */
export function homeLine({ lost = [], waiting = "", news = null }) {
  if (lost.length) return { kind: "access", warning: true, text: `Course codes are not decoded on ${joined(lost.map(siteName))}`, button: "Give access" };
  if (waiting) return { kind: "waiting", warning: true, text: `Your ${waiting} from ${waiting === "exams" ? "UIU’s exam site" : "UCAM"} ${waiting === "plan" ? "is" : "are"} not saved yet`, button: "Review and save", view: "review-" + waiting };
  if (news) return { kind: "news", warning: news.kind !== "announcement", text: news.text, button: { calendar: "Open calendar", mine: "See what changed", slots: "Review" }[news.kind] ?? "" };
  return null;
}

/**
 * The card that asks for the program stands on Home until the first classes are saved or the student closes it.
 * courses: the records of My courses
 */
export const showsStart = ({ courses, closed }) => !closed && !Object.keys(courses).length;

/** "Today", "Tomorrow" or "Fri, 25 Dec" */
const dayName = (date, today) => ["Today", "Tomorrow"][daysBetween(today, date)] ?? formatDate(date);

/** The next class or exam as a course row: its name, the line with the code, and at the end the room and the time. */
function nextRow(data, course, now) {
  const count = Object.keys(data.courses).length;
  const next = nextItem(data, now);
  if (!next) {
    if (!count) return { title: "No classes saved yet", text: "Save them from UCAM" };
    return hasClassTimes(data.courses) ? { title: "No classes ahead", text: plural(count, "course") + " saved" } : { title: plural(count, "course"), text: "No class times saved yet" };
  }
  const { date, start, end, running, exam, code } = next;
  const day = daysBetween(dateStamp(now), date) ? dayName(date, dateStamp(now)) + ", " : "";
  const { name, credits } = course(code);
  return { title: name || next.title || code, text: courseLine(code, credits, running ? "Now" : exam ? "Next exam" : "Next class"),
    place: placeText(next), when: running ? "Until " + formatTime(end) : day + formatTime(start) };
}

/**
 * The rows of the student: [{ view, title, text, place?, when? }]. view is the page a row opens. place and when stand at the end of the row.
 * program, major: their names, or "". batch: "251". term: the trimester of My courses. data: see day.js. course: code -> { name, credits }. results: what creditCard needs
 */
export function homeRows({ program = "", major = "", batch = "", term = "", data, course = () => ({}), results }, now = new Date()) {
  const credits = hasRecord(results.record) ? creditCard(results) : null;
  return [
    { view: "program", title: program || "Choose your program",
      text: program ? [major, termName(term || guessTerm(now)), batch && "Batch " + batch].filter(Boolean).join(", ") : "It sets your curriculum and calendar" },
    { view: "today", ...nextRow(data, course, now) },
    credits ? { view: "results", title: credits.title, text: credits.more || "Results" }
      : { view: "results", title: "No results saved yet", text: "Save them to see your progress" }
  ];
}

/* ---------- Home in a browser tab and on a phone ---------- */

/** How many rows stand below the next class, and how many days ahead they are looked for. */
const ROWS = 4;
const DAYS_LISTED = 14;

const examWordOf = exams => exams.kind ? examKindName(exams) + " exam" : "Exam";
const nameFrom = course => ({ code, title }) => course(code).name || title || code;

/** The next class or exam as the strip on Home and Today says it: { item, label, when, name, line, place, known }, or null. */
export function nextLine({ data, course = () => ({}) }, now = new Date()) {
  const next = nextItem(data, now);
  if (!next) return null;
  const today = dateStamp(now);
  const left = daysBetween(today, next.date);
  const soon = next.running ? "Since " + formatTime(next.start) : !left ? "In " + duration(next.start - now.getHours() * 60 - now.getMinutes())
    : !next.exam ? "First class of the day" : left === 1 ? examWordOf(data.exams) : `In ${left} days`;
  return { item: next, label: next.running ? "Now" : next.exam ? "Next exam" : "Next class",
    when: next.running ? "Until " + formatTime(next.end) : `${dayName(next.date, today)}, ${formatTime(next.start)}`,
    name: nameFrom(course)(next), line: courseLine(next.code, course(next.code).credits, soon), place: placeText(next), known: !!placeLabel(next) };
}

/**
 * The next class or exam, and the list below it:
 * { next: { item, label, when, name, line, place, known } | null, texts: what to know about these days, rows: [{ item, day, time, name, line, place, past }] }.
 * The rows are the other classes of today, the ones after them, and the next exam. known: place is a room, not a sentence about it.
 * course: code -> { name, credits }
 */
export function homeDay({ data, course = () => ({}) }, now = new Date()) {
  const today = dateStamp(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const strip = nextLine({ data, course }, now);
  const next = strip?.item;
  const examWord = examWordOf(data.exams);
  const nameOf = nameFrom(course);
  const isNext = ({ code, start }, date) => next?.date === date && next.code === code && next.start === start;
  const on = date => itemsOn(data, date).filter(item => !isNext(item, date)).map(item => ({ ...item, date, past: date === today && item.end <= minutes }));

  // One exam always has a place in the list, as long as the next item is not an exam already.
  const later = nextExam(data.exams, now);
  const exam = later && !next?.exam && later.date !== today ? { ...later, exam: true, past: false } : null;
  const limit = exam ? ROWS - 1 : ROWS;
  let rows = on(today);
  if (rows.length > limit) rows = rows.filter(({ past }) => !past);
  for (let days = 1; days <= DAYS_LISTED && rows.length < limit; days++) rows.push(...on(addDays(today, days)));
  rows = rows.slice(0, limit);
  if (exam && !rows.some(({ code, date }) => code === exam.code && date === exam.date)) rows.push(exam);

  return {
    next: strip,
    texts: [...[...new Set([today, next?.date ?? today])].map(date => [date, dayText(data, date)]).filter(([, text]) => text && !isPlainText(text))
      .map(([date, text]) => `${dayName(date, today)}: ${text}`), ...overlapTexts(itemsOn(data, today).filter(({ end }) => end > minutes))],
    rows: rows.map(item => ({ item, day: dayName(item.date, today), time: formatTime(item.start), name: nameOf(item), past: item.past, place: placeText(item),
      line: courseLine(item.code, course(item.code).credits, item.past ? "Ended" : item.exam ? examWord : "Class") }))
  };
}

/** The two facts below the list, each with the page it opens: [{ view, title, text }]. planned: the number of planned courses */
export function homeFacts({ program = "", results, planned = 0, planTerm = "" }, now = new Date()) {
  const credits = hasRecord(results.record) ? creditCard(results) : null;
  return [
    { view: "results", title: credits?.title ?? "No results saved yet", text: !credits ? "Save them to see your progress" : program || credits.more || "Results" },
    { view: "plan", title: planned ? plural(planned, "course") + " planned" : "No courses planned", text: termName(plannedTerm(planTerm, now)) }
  ];
}

/** "Highlight on 3 websites": how and where course codes are decoded. lost: websites without access */
export function decodeText({ mode, sites, lost = [] }) {
  const count = sites.filter(entry => !lost.includes(entry)).length;
  return count ? `${mode.replace(/^./, letter => letter.toUpperCase())} on ${plural(count, "website")}` : "Off on every website";
}

/* ---------- UIU's dates and the websites ---------- */

const DATES_SHOWN = 5;

/** "Tomorrow", "Fri, 25 Dec", "21 to 24 Jan" or, for one that runs, "Until 24 Jan" */
function dateWords({ from, to = from }, today) {
  if (from <= today) return to > today ? "Until " + shortDate(to) : "Today";
  if (to === from) return daysBetween(today, from) === 1 ? "Tomorrow" : formatDate(from);
  return `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : shortDate(from)} to ${shortDate(to)}`;
}

/** UIU's next dates: [{ title, when }]. What else there is to know stands on Academic calendar. kinds: only these, see EVENT_KINDS */
export const homeDates = (calendar, now = new Date(), kinds = null) => upcomingEvents(calendar, dateStamp(now)).filter(({ kind }) => !kinds || kinds.includes(kind)).slice(0, DATES_SHOWN)
  .map(event => ({ title: event.title, when: dateWords(event, dateStamp(now)) }));

const SITES_SHOWN = 5;

/**
 * The websites with their switches: { rows: [{ entry, name, on, text, locked }], more }. The three of UIU stay when they are off.
 * sites: the list; lost: its entries without access; more: how many of the list are not shown
 */
export function siteSwitches({ sites, lost = [] }) {
  const all = [...DEFAULT_SITES, ...sites.filter(entry => !DEFAULT_SITES.includes(entry))];
  return {
    more: Math.max(0, all.length - SITES_SHOWN),
    rows: all.slice(0, SITES_SHOWN).map(entry => {
      const wider = widerSite(entry, sites);
      const listed = isHostEnabled(entry, sites);
      const blocked = lost.includes(wider || entry);
      return { entry, name: siteName(entry), on: listed && !blocked, locked: listed && !!wider, text: listed && blocked ? "No access. Switch it on to allow it." : wider ? "Part of " + wider : "" };
    })
  };
}
