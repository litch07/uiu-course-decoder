// The academic calendar of a trimester: when classes run, holidays, exam weeks and deadlines. Pure functions.
//
// data/calendar/<term>-<audience>.json: { schema, term, audience, source, revised?, events: [event] }
// revised: the date of UIU's latest revision, "2026-10-24". Without it UIU's first version is in use.
// event: { from, to?, kind, title, note?, runs?, online?, tentative? }  dates are "2026-12-21"; `to` is for more than one day
import { calendarAudience } from "./programs.js";
import { isTerm, shiftTerm, termName, usualDates } from "./term.js";
import { addDays, dateStamp, formatDate, shortDate, WEEKDAYS, weekdayOf } from "./time.js";

export const CALENDAR_SCHEMA = 1;
export const CALENDAR_FILE = /^data\/calendar\/(\d{2}[123])-(ug|grad)\.json$/;
export const EVENT_KINDS = ["registration", "classes-begin", "makeup", "holiday", "suspended", "midterm", "final", "deadline", "grades",
  "next-term", "other"];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** "Sat" -> "Saturday" */
export const DAY_NAMES = { Sat: "Saturday", Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday" };
const isDate = value => typeof value === "string" && DATE.test(value) && !Number.isNaN(Date.parse(value));

/** UIU writes "Mid-Term Exam" and "Final Exam". The extension says "Midterm exam" and "Final exam" everywhere. */
const inOurWords = text => text.replace(/\bmid[- ]?term exam\b/gi, "Midterm exam").replace(/\bfinal exam\b/gi, "Final exam");

function checkEvent({ from, to, kind, title, note, runs, online, tentative } = {}) {
  if (!isDate(from) || (to !== undefined && (!isDate(to) || to <= from)) || !EVENT_KINDS.includes(kind) ||
    typeof title !== "string" || !title.trim() || (kind === "makeup" && !WEEKDAYS.includes(runs))) {
    throw new Error("The academic calendar has an event that is not valid: " + (title || from));
  }
  return { from, ...(to && { to }), kind, title: inOurWords(title), ...(typeof note === "string" && note && { note: inOurWords(note) }),
    ...(kind === "makeup" && { runs, online: online === true }), ...(tentative === true && { tentative }) };
}

/** A downloaded calendar with only the known fields. Throws a readable error when it cannot be used. */
export function checkCalendar(value) {
  if (value?.schema !== CALENDAR_SCHEMA || !isTerm(value.term) || !Array.isArray(value.events)) {
    throw new Error("The academic calendar is not in the expected format.");
  }
  if (value.revised !== undefined && !isDate(value.revised)) throw new Error("The academic calendar has a revision date that is not valid.");
  const events = value.events.map(checkEvent).sort((a, b) => a.from.localeCompare(b.from));
  for (const kind of ["classes-begin", "final"]) {
    if (!events.some(event => event.kind === kind)) throw new Error(`The academic calendar has no "${kind}" event.`);
  }
  return { schema: CALENDAR_SCHEMA, term: value.term, audience: String(value.audience ?? ""), source: String(value.source ?? ""),
    ...(value.revised && { revised: value.revised }), events };
}

/** The stored calendars by term. Broken ones are left out. */
export function cleanCalendars(value) {
  const calendars = {};
  for (const [term, calendar] of Object.entries(value && typeof value === "object" ? value : {})) {
    try { if (calendar.term === term) calendars[term] = checkCalendar(calendar); } catch { /* downloaded again at the next check */ }
  }
  return calendars;
}

const eventOf = (calendar, kind) => calendar.events.find(event => event.kind === kind);
const lastDay = event => event.to ?? event.from;
/** "Holiday: Victory Day" -> "Victory Day" */
const withoutHoliday = title => title.replace(/^Holiday:\s*/i, "");
const covers = (event, date) => event.from <= date && date <= lastDay(event);

/**
 * What can be said about a trimester before UIU's calendar for it is here: { term, outline: true, from, to, events }.
 * The calendars beside it say when classes begin and when the next trimester does. Otherwise the usual months are taken.
 */
function outlineOf(calendars, term, program) {
  const begins = calendars[shiftTerm(term, -1)]?.events.find(({ kind }) => kind === "next-term")?.from;
  const following = calendars[shiftTerm(term, 1)];
  const usual = usualDates(term, calendarAudience(program) === "");
  return { term, outline: true, from: begins ?? usual.from, to: following ? addDays(eventOf(following, "classes-begin").from, -1) : usual.to,
    events: begins ? [{ from: begins, kind: "classes-begin", title: termName(term) + " classes begin" }] : [] };
}

/**
 * The calendar of the student's trimester, or an outline until UIU's is here, see outlineOf. Without a trimester, the calendar that
 * is running now, or null when none is.
 */
export function pickCalendar(calendars, term, program = "", today = dateStamp()) {
  if (term) return calendars[term] ?? outlineOf(calendars, term, program);
  const known = Object.values(calendars).sort((a, b) => a.term.localeCompare(b.term));
  const running = known.find(calendar => today <= lastDay(eventOf(calendar, "final")));
  if (running || !known.length) return running ?? null;
  // Between two trimesters the last one is over. Once the next one has begun, nothing is known about it.
  const next = known.at(-1).events.find(({ kind }) => kind === "next-term");
  return next && next.from <= today ? null : known.at(-1);
}

/** UIU's calendar itself is here, with holidays, exam weeks and deadlines. */
export const isFullCalendar = calendar => !!calendar && !calendar.outline;

/**
 * What a date is on the calendar: { runs, online, kind, title, tentative }.
 * runs is the weekday whose classes take place, or "" when there are none. Without any calendar every week is a normal week.
 */
export function dayInfo(calendar, date) {
  const normal = { runs: weekdayOf(date), online: false, kind: "", title: "", tentative: false };
  if (!calendar) return normal;
  const over = { ...normal, runs: "", kind: "after", title: termName(calendar.term) + " is over" };
  if (calendar.outline) {
    if (date > calendar.to) return over;
    if (date >= calendar.from) return normal;
    return { ...normal, runs: "", kind: "before",
      title: calendar.events.length ? "Classes begin on " + formatDate(calendar.from) : termName(calendar.term) + " has not started yet" };
  }
  const begin = eventOf(calendar, "classes-begin").from;
  if (date < begin) return { ...normal, runs: "", kind: "before", title: "Classes begin on " + formatDate(begin) };
  const event = ["midterm", "final", "holiday", "suspended", "makeup"]
    .map(kind => calendar.events.find(item => item.kind === kind && covers(item, date))).find(Boolean);
  if (event) {
    return { runs: event.runs ?? "", online: event.online === true, kind: event.kind,
      title: withoutHoliday(event.title), tentative: event.tentative === true };
  }
  return date > lastDay(eventOf(calendar, "final")) ? over : normal;
}

/** One line about a day that is not a normal class day, or "". */
export function dayNote({ kind, title, runs, online, tentative }) {
  if (!kind) return "";
  if (kind === "makeup") return `${DAY_NAMES[runs]}'s classes${online ? ", all online. No classes on campus" : ""}`;
  if (kind === "before" || kind === "after") return title;
  return "No classes: " + (kind === "suspended" ? "suspended by UIU" : title) + (tentative ? " (date may change)" : "");
}

/** Events that are running or still to come, soonest first. */
export const upcomingEvents = (calendar, today = dateStamp()) => (calendar?.events ?? []).filter(event => lastDay(event) >= today);

/**
 * The trimesters to choose from on Academic calendar, the earliest first: [{ term, text: "Fall 2026 (now)" }].
 * calendars: those here, by term. current: see pickCalendar; it is a choice without UIU's calendar too
 */
export const calendarChoices = (calendars, current) => [...new Set([...Object.keys(calendars), current?.term].filter(Boolean))].sort()
  .map(term => ({ term, text: termName(term) + (term === current?.term ? " (now)" : "") }));

/** What Academic calendar lists: { title, events }, the dates ahead, or every date of a trimester that is over. */
export function listedDates(calendar, today = dateStamp()) {
  const ahead = upcomingEvents(calendar, today);
  return ahead.length || !calendar?.events.length ? { title: "Upcoming dates", events: ahead } : { title: "All dates", events: calendar.events };
}

/** "Wed, 16 Dec" or "Sat, 5 Dec – Sat, 12 Dec" */
export const eventDates = ({ from, to }) => to ? formatDate(from) + " – " + formatDate(to) : formatDate(from);

/** What each kind of event is called in the list of dates, and the colour of its tag. The others have no tag. */
const EVENT_TAGS = {
  midterm: ["Exam", "warning"], final: ["Exam", "warning"], deadline: ["Deadline", "accent"],
  holiday: ["Holiday", "success"], suspended: ["No classes", "success"],
  "classes-begin": ["Class", ""], makeup: ["Class", ""], "next-term": ["Class", ""], registration: ["Registration", ""],
  grades: ["Grades", ""]
};

/** An event as a row of dates: { day: "5 Dec", weekday: "Sat", title, tag, tone, detail: "Until Sat, 12 Dec" }. */
export function eventRow({ from, to, kind, title, note }) {
  const [tag = "", tone = ""] = EVENT_TAGS[kind] ?? [];
  return { day: shortDate(from), weekday: weekdayOf(from), title: withoutHoliday(title), tag, tone,
    detail: [to && "Until " + formatDate(to), note].filter(Boolean).join(". ") };
}

/** "24 Oct 2026" */
export const fullDate = stamp => `${shortDate(stamp)} ${stamp.slice(0, 4)}`;

/** Why UIU's calendar of the student's trimester is not here, or "" when it is. */
export function calendarMissing(calendar, program = "", today = dateStamp()) {
  if (!calendarAudience(program)) return "The B.Pharm calendar is not in the extension.";
  if (!calendar) return "UIU's calendar for this trimester is not here yet.";
  if (!calendar.outline) return "";
  const name = termName(calendar.term);
  return today > calendar.to ? `${name} is over, so its calendar is no longer here.` : `UIU's calendar for ${name} is not here yet.`;
}

/** Which calendar is in use: "Fall 2026, undergraduate. Revised by UIU on 24 Oct 2026." */
export function calendarVersion(calendar, program = "", today = dateStamp()) {
  return calendarMissing(calendar, program, today) || `${termName(calendar.term)}, ${calendar.audience === "grad" ? "graduate" : "undergraduate"}. ` +
    (calendar.revised ? `Revised by UIU on ${fullDate(calendar.revised)}.` : "UIU's main version, not revised.");
}

/** Titles of events that were added, removed or moved between two versions of a calendar, leaving out past ones. */
export function calendarChanges(before, after, today = dateStamp()) {
  const list = calendar => new Map(upcomingEvents(calendar, addDays(today, -1)).map(event => [JSON.stringify(event), event.title]));
  const [old, next] = [list(before), list(after)];
  return [...new Set([...[...next].filter(([key]) => !old.has(key)), ...[...old].filter(([key]) => !next.has(key))].map(([, title]) => title))];
}

/**
 * What to tell the student after a download: [{ term, isNew, revised, titles }].
 * before, after: calendars by term. isNew: UIU's calendar of a later trimester arrived. revised: the date of a new revision, or "".
 * titles: the coming events that changed. The first download and another audience are not news.
 */
export function calendarNews(before, after, today = dateStamp()) {
  const news = [];
  for (const calendar of Object.values(after)) {
    const { term, audience } = calendar;
    const known = Object.values(before).filter(old => old.audience === audience).map(old => old.term);
    if (!known.includes(term)) {
      if (known.length && known.every(old => old < term)) news.push({ term, isNew: true, revised: "", titles: [] });
      continue;
    }
    const titles = calendarChanges(before[term], calendar, today);
    const revised = calendar.revised !== before[term].revised && upcomingEvents(calendar, today).length ? calendar.revised ?? "" : "";
    if (titles.length || revised) news.push({ term, isNew: false, revised, titles });
  }
  return news;
}

const listTitles = titles => titles.slice(0, 2).join(", ") + (titles.length > 2 ? ` and ${titles.length - 2} more` : "");

/** One message about calendar news. */
export const newsText = news => news.map(({ term, isNew, revised, titles }) => {
  const name = termName(term);
  if (isNew) return `UIU's academic calendar for ${name} is here, with holidays, exam weeks and deadlines.`;
  const what = revised ? `UIU revised the ${name} academic calendar on ${fullDate(revised)}` : `The ${name} academic calendar changed`;
  return what + (titles.length ? ": " + listTitles(titles) : ". The dates ahead stay the same") + ".";
}).join(" ");

/** Stored news, cleaned. */
export const cleanNews = value => (Array.isArray(value) ? value : []).filter(item => isTerm(item?.term)).map(({ term, isNew, revised, titles }) => ({
  term, isNew: isNew === true, revised: isDate(revised) ? revised : "",
  titles: (Array.isArray(titles) ? titles : []).filter(title => typeof title === "string")
}));

/** Unread news with newer news added: one entry for each trimester. */
export function mergeNews(old, news) {
  const merged = new Map(old.map(item => [item.term, item]));
  for (const item of news) {
    const known = merged.get(item.term);
    merged.set(item.term, known ? { ...item, isNew: known.isNew, revised: item.revised || known.revised,
      titles: [...new Set([...known.titles, ...item.titles])] } : item);
  }
  return [...merged.values()];
}
