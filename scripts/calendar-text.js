// Reads the text of an academic calendar from https://www.uiu.ac.bd/academics/calendar/ (date, day and events of each row), as
// calendar-page.js takes it from the page or as a person copies it.
import { CALENDAR_SCHEMA, checkCalendar } from "../src/shared/academic-calendar.js";
import { termName } from "../src/shared/term.js";
import { addDays, parseWeekday, weekdayOf } from "../src/shared/time.js";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ROW = /^([A-Z][a-z]{2,8} \d{1,2}\b.*?\b20\d{2})\s*\t\s*([A-Z][a-z]{2}[a-z]*(?:\s*[-–]\s*[A-Z][a-z]{2}[a-z]*)?)\s*(?:\t\s*(.*))?$/;
const DATES = /^([A-Za-z]+) (\d{1,2})(?:, (20\d{2}))?(?:\s*[-–]\s*(?:([A-Za-z]+) )?(\d{1,2}))?,? (20\d{2})$/;

/** "Regular Saturday Class (online)", "Make-up class: Regular Tuesday Classes" or "Make-up class (Sunday)" */
const MAKEUP = /^(?:make-?\s?up class\W+)?(?:regular\s+)?((?:satur|sun|mon|tues|wednes|thurs|fri)day)\b(?=\W|\s+class)/i;

/** The first matching kind wins. */
const KINDS = [
  [/^classes begin/i, "classes-begin"], [MAKEUP, "makeup"], [/^holiday/i, "holiday"], [/suspended|remain closed/i, "suspended"],
  [/^mid-?\s*term exam/i, "midterm"], [/^final exam/i, "final"], [/^last da(?:y|te) of grade submission/i, "grades"],
  [/^last da(?:y|te)\b/i, "deadline"], [/advising|registration/i, "registration"]
];

/**
 * The line at the bottom of a revised PDF: "Revised 01-24.10.26" is revision 1 of 24 October 2026, "Revised (3) - May 12, 2026" is
 * revision 3. The PDFs are scans, so a 1 can be read as "l".
 */
const REVISED = /^revised\s+\(?[\dlio]+\)?\s*[-–]\s*(?:(\d{1,2})\.(\d{1,2})\.(?:20)?(\d{2})|([a-z]{3})[a-z]*\s+(\d{1,2}),\s*(20\d{2}))$/i;

/** Lines after the table that are not about the trimester's own dates. */
const IGNORED = /^(transportation|uiu will remain closed|admission test|\d+(st|nd|rd|th) admission test|note\s*:)/i;

/** An event or a line with one of these words could change on which days there are classes. */
const ABOUT_CLASSES = /\bclass|\bexam|holiday|vacation|clos(?:e|ing|ure)|\boff\b|suspen|cancel|postpon|resched|online|make-?\s?up/i;

function stamp(month, day, year) {
  const index = MONTHS.indexOf(month.slice(0, 3).toLowerCase());
  const date = new Date(Date.UTC(year, index, day));
  return index >= 0 && date.getUTCDate() === Number(day) ? date.toISOString().slice(0, 10) : "";
}

/** "Jan 25 - Feb 1, 2027" -> ["2027-01-25", "2027-02-01"], or null. */
function parseDates(text) {
  const match = text.replace(/\s+/g, " ").match(DATES);
  if (!match) return null;
  const [, month, day, firstYear, lastMonth = month, lastDay, year] = match;
  const from = stamp(month, day, firstYear ?? year);
  const to = lastDay ? stamp(lastMonth, lastDay, year) : "";
  return from && (!lastDay || to) ? [from, to] : null;
}

const withYear = (date, year) => year + date.slice(4);

/** The date in the "Revised …" line of a PDF: "2026-10-24". "" for another line. */
export function revisionDate(line) {
  const match = line.trim().match(REVISED);
  if (!match) return "";
  const [, day, month, year, name, nameDay, nameYear] = match;
  return name ? stamp(name, nameDay, nameYear) : stamp(MONTHS[month - 1] ?? "", day, "20" + year);
}

/**
 * { calendar, problems, notes }
 * problems: what could make a class day wrong, so a person has to look before it is published
 * notes: what was read in a special way without a risk, such as a corrected year
 */
export function readCalendarText(text, { term, audience, source }) {
  const problems = [];
  const notes = [];
  const events = [];
  const footnotes = new Map();
  let row = null;
  let footnote = "";
  let revised = "";

  function addEvent(title) {
    const stars = title.match(/\*+$/)?.[0] ?? "";
    title = title.replace(/\*+$/, "").replace(/\s+/g, " ").trim();
    const kind = KINDS.find(([pattern]) => pattern.test(title))?.[1] ?? "other";
    if (kind === "other") (ABOUT_CLASSES.test(title) ? problems : notes).push(`Unknown kind of event, shown as it is: "${title}" (${row.dates[0]})`);
    const [from, to] = row.dates;
    events.push({ from, ...(to && { to }), kind, title, stars,
      ...(kind === "makeup" && { runs: parseWeekday(title.match(MAKEUP)[1]), online: /online/i.test(title) }) });
  }

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (REVISED.test(line)) {
      revised = revisionDate(line);
      if (!revised) problems.push(`Could not read the date: "${line}"`);
      [row, footnote] = [null, ""];
      continue;
    }
    const match = raw.match(ROW);
    if (match) {
      const dates = parseDates(match[1]);
      if (!dates) { problems.push(`Could not read the date: "${match[1]}"`); row = null; continue; }
      row = { dates };
      const days = match[2].split(/[-–]/).map(parseWeekday);
      const wrong = () => dates.some((date, index) => date && days[index] && weekdayOf(date) !== days[index]);
      if (wrong()) {
        const year = Number(dates[0].slice(0, 4));
        const fixed = [-1, 1].find(step => dates.every((date, index) => !date || weekdayOf(withYear(date, year + step)) === days[index]));
        if (fixed) row.dates = dates.map(date => date && withYear(date, year + fixed));
        (fixed ? notes : problems).push(`${match[1]} is not a ${match[2]}. ` + (fixed ? `Read as ${year + fixed}.` : "Check it."));
      }
      if (match[3]) addEvent(match[3]);
      continue;
    }
    const star = line.match(/^(\*+)\s*(.+)$/);
    const next = line.match(/^Classes of (.+?) Trimester (?:will )?Begin:\s*([A-Z][a-z]+ \d{1,2}, 20\d{2})(?:\s*\((\w+)\))?/i);
    if (star) {
      [row, footnote] = [null, star[1]];
      footnotes.set(footnote, star[2]);
    } else if (next) {
      const [from] = parseDates(next[2]) ?? [];
      if (!from) problems.push(`Could not read the date: "${line}"`);
      else {
        if (next[3] && weekdayOf(from) !== parseWeekday(next[3])) problems.push(`${next[2]} is not a ${next[3]}. Check it.`);
        events.push({ from, kind: "next-term", title: `${next[1]} classes begin`, stars: "" });
      }
      [row, footnote] = [null, ""];
    } else if (row && /^note\s*:/i.test(line)) events.at(-1).note = line.replace(/^note\s*:\s*/i, "");
    else if (row) addEvent(line);
    else if (footnote && /^for \d{3}/i.test(line)) footnotes.set(footnote, footnotes.get(footnote).replace(/\.?$/, ". ") + line);
    else {
      footnote = "";
      if (!IGNORED.test(line)) (ABOUT_CLASSES.test(line) ? problems : notes).push(`Not used: "${line}"`);
    }
  }

  for (const event of events) {
    const note = event.stars && footnotes.get(event.stars);
    if (event.stars && !note) notes.push(`No footnote for "${event.title}${event.stars}"`);
    if (note && /appearance of the moon/i.test(note)) event.tentative = true;
    // The footnotes repeat the title: "Last date of 1st installment: A fine of …".
    else if (note) event.note = note.replace(/^last da(?:te|y) of [^:]+:\s*/i, "");
    delete event.stars;
  }
  const begin = events.find(event => event.kind === "classes-begin");
  if (begin) {
    for (const { from, to, title } of events) {
      if (from < addDays(begin.from, -40) || (to ?? from) > addDays(begin.from, 200)) problems.push(`Far outside ${termName(term)}: "${title}" (${from})`);
    }
  }
  return { calendar: checkCalendar({ schema: CALENDAR_SCHEMA, term, audience, source, ...(revised && { revised }), events }), problems, notes };
}
