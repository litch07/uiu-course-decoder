// Takes the academic calendars out of UIU's calendar page and checks them, for update-calendars.js. Pure functions.
import { termName, usualDates } from "../src/shared/term.js";
import { addDays, daysBetween } from "../src/shared/time.js";

export const CALENDAR_PAGE = "https://www.uiu.ac.bd/academics/calendar/";

const SEASONS = ["spring", "summer", "fall"];
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };

/** The lines of a piece of HTML. */
function linesOf(html) {
  return html.replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ").replace(/<(?:br|\/p|\/li|\/div|\/h\d)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, code, hex, name) =>
      code || hex ? String.fromCodePoint(code ? Number(code) : parseInt(hex, 16)) : ENTITIES[name.toLowerCase()] ?? whole)
    .split("\n").map(line => line.replace(/^\s*•/, "").replace(/\s+/g, " ").trim()).filter(Boolean);
}

const textOf = html => linesOf(html).join(" ");
const all = (html, pattern) => [...html.matchAll(pattern)].map(match => match[1]);

/** "[Revised] Fall 2026 Trimester Undergraduate Programs" -> { term, audience, revised }. audience is "" for the B.Pharm calendar. */
export function readTitle(title) {
  const [, season, year] = title.match(/\b(spring|summer|fall)\s+20(\d{2})\b/i) ?? [];
  const audience = /pharm/i.test(title) ? "" : /undergraduate/i.test(title) ? "ug" : /graduate/i.test(title) ? "grad" : null;
  if (!season || audience === null) return null;
  return { term: year + (SEASONS.indexOf(season.toLowerCase()) + 1), audience, revised: /revised/i.test(title) };
}

/**
 * The calendars on the page: { calendars: [{ title, term, audience, revised, pdf, text }], problems }
 * text is what readCalendarText reads. The B.Pharm calendars are left out.
 */
export function readCalendarPage(html) {
  const calendars = [];
  const problems = [];
  for (const item of html.split(/<div class="calender-item">/).slice(1)) {
    const title = textOf(item.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? "");
    const about = readTitle(title);
    if (!about) { problems.push(`A calendar has a title that was not understood: "${title}"`); continue; }
    if (!about.audience) continue;
    const [table, after = ""] = item.split("</table>");
    const rows = all(table, /<tr\b[^>]*>([\s\S]*?)<\/tr>/g).map(row => all(row, /<td\b[^>]*>([\s\S]*?)<\/td>/g));
    const lines = rows.flatMap(cells => [[textOf(cells[0] ?? ""), textOf(cells[1] ?? ""), ""].join("\t"), ...linesOf(cells.slice(2).join("<br>")), ""]);
    calendars.push({ title, ...about, pdf: after.match(/href="([^"]+\.pdf)"/i)?.[1] ?? "",
      text: [...lines, ...linesOf(after.split(/<div class="calender-links">/)[0])].join("\n") + "\n" });
  }
  if (!calendars.length) problems.push("No calendars were found on the page. UIU may have changed its layout.");
  const names = calendars.map(({ term, audience }) => term + "-" + audience);
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice) problems.push(`The page has two calendars for ${termName(twice.slice(0, 3))} (${twice.slice(4)}).`);
  return { calendars, problems };
}

const lastDay = event => event.to ?? event.from;

/** The last day of a trimester's own dates, usually the end of grade submission. */
export const calendarEnd = calendar => calendar.events.filter(event => event.kind !== "next-term").map(lastDay).sort().at(-1);

/** A calendar is deleted one month after its last day. */
export function isExpired(calendar, today) {
  const end = new Date(calendarEnd(calendar) + "T00:00:00Z");
  const day = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + 1);
  if (end.getUTCDate() !== day) end.setUTCDate(0); // 31 January + 1 month is the last day of February
  return today > end.toISOString().slice(0, 10);
}

/** Trimesters that are long over are not read, so a mistake in an old calendar bothers nobody. */
export const isLongOver = (term, today) => addDays(usualDates(term).to, 60) < today;

/**
 * What does not look like a UIU trimester, in words for a person. The importer already compared every date with its weekday, so a
 * column that moved is found there. previous: the calendar in use, or null.
 */
export function calendarProblems(calendar, previous) {
  const problems = [];
  const of = kind => calendar.events.filter(event => event.kind === kind);
  for (const [kind, name] of [["classes-begin", "first day of classes"], ["midterm", "mid-term exam"], ["final", "final exam"]]) {
    if (of(kind).length !== 1) problems.push(`It has ${of(kind).length} events for the ${name} instead of one.`);
  }
  if (problems.length) return problems;
  const [[begin], [midterm], [final], [next]] = ["classes-begin", "midterm", "final", "next-term"].map(of);
  const weeks = Math.round(daysBetween(begin.from, final.from) / 7);
  if (Math.abs(daysBetween(usualDates(calendar.term).from, begin.from)) > 60) problems.push(`Classes begin on ${begin.from}, far from the usual time for ${termName(calendar.term)}.`);
  if (weeks < 10 || weeks > 17) problems.push(`There are ${weeks} weeks from the first class to the final exams. Usually it is 11 to 14.`);
  if (midterm.from <= begin.from || lastDay(midterm) >= final.from) problems.push("The mid-term exams are not between the first class and the final exams.");
  for (const exam of [midterm, final]) {
    if (daysBetween(exam.from, lastDay(exam)) > 20) problems.push(`"${exam.title}" lasts from ${exam.from} to ${lastDay(exam)}.`);
  }
  if (next && next.from <= lastDay(final)) problems.push(`The next trimester begins on ${next.from}, before the final exams end.`);
  if (calendar.events.length < 12) problems.push(`Only ${calendar.events.length} events were found.`);
  if (previous) {
    const [before] = previous.events.filter(event => event.kind === "classes-begin");
    if (Math.abs(daysBetween(before.from, begin.from)) > 14) problems.push(`The first day of classes moved from ${before.from} to ${begin.from}.`);
    const kept = previous.events.filter(old => calendar.events.some(event => event.title === old.title && event.from === old.from)).length;
    if (kept < previous.events.length / 2) problems.push(`Only ${kept} of the ${previous.events.length} events in use stay the same.`);
  }
  return problems;
}
