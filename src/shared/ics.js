// Writes calendar files (iCalendar, RFC 5545). Pure functions.
//
// event: { id, title, date, until?, start?, end?, place?, note?, remind? }
// Without start and end it lasts the whole day, up to and including `until`. remind: minutes before the event.
// The id stays the same when an event moves, so apps that support it update the event instead of adding another.
import { addDays } from "./time.js";

const ZONE = "Asia/Dhaka";
const HOST = "uiu-course-decoder";
const encoder = new TextEncoder();

const escapeText = value => String(value).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const day = date => date.replaceAll("-", "");
const time = minutes => String(Math.floor(minutes / 60)).padStart(2, "0") + String(minutes % 60).padStart(2, "0") + "00";

/** Lines may be 75 bytes long. Longer ones go on in the next line after a space. */
function fold(line) {
  const parts = [];
  let part = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 74) { parts.push(part); part = ""; size = 0; }
    part += char;
    size += bytes;
  }
  return [...parts, part].join("\r\n ");
}

function eventLines({ id, title, date, until, start, end, place, note, remind = [] }, stamp, sequence) {
  const timed = Number.isInteger(start) && Number.isInteger(end);
  return [
    "BEGIN:VEVENT", `UID:${id}@${HOST}`, "DTSTAMP:" + stamp, "SEQUENCE:" + sequence,
    timed ? `DTSTART;TZID=${ZONE}:${day(date)}T${time(start)}` : "DTSTART;VALUE=DATE:" + day(date),
    timed ? `DTEND;TZID=${ZONE}:${day(date)}T${time(end)}` : "DTEND;VALUE=DATE:" + day(addDays(until ?? date, 1)),
    "SUMMARY:" + escapeText(title),
    place && "LOCATION:" + escapeText(place),
    note && "DESCRIPTION:" + escapeText(note),
    "TRANSP:" + (timed ? "OPAQUE" : "TRANSPARENT"),
    ...remind.flatMap(minutes => ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + escapeText(title), `TRIGGER:-PT${minutes}M`, "END:VALARM"]),
    "END:VEVENT"
  ].filter(Boolean);
}

/** The text of an .ics file. */
export function buildIcs(name, events, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const sequence = Math.floor(now.getTime() / 60_000);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UIU Course Code Decoder//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:" + escapeText(name), "X-WR-TIMEZONE:" + ZONE,
    // Bangladesh has no summer time.
    "BEGIN:VTIMEZONE", "TZID:" + ZONE, "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0600", "TZOFFSETTO:+0600", "TZNAME:+06",
    "END:STANDARD", "END:VTIMEZONE",
    ...events.flatMap(event => eventLines(event, stamp, sequence)),
    "END:VCALENDAR"
  ].map(fold).join("\r\n") + "\r\n";
}
