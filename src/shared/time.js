// Times and weekdays as UCAM and UIU documents write them. Times are minutes after midnight.

/** UIU's week starts on Saturday. */
export const WEEKDAYS = Object.freeze(["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]);

const DAY_NAMES = ["saturday", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday"];

/** "08:30:AM", "01:51 PM" or "1:51pm" -> minutes after midnight, or null. */
export function parseTime(text) {
  const match = String(text ?? "").trim().match(/^(\d{1,2}):([0-5]\d)[:\s]*([AP])\.?M\.?$/i);
  if (!match) return null;
  const hours = Number(match[1]);
  if (hours < 1 || hours > 12) return null;
  return (hours % 12 + (match[3].toUpperCase() === "P" ? 12 : 0)) * 60 + Number(match[2]);
}

/** "01:51 PM-03:10 PM" -> { start: 831, end: 910 }, or null when it is not a forward range. */
export function parseTimeRange(text) {
  const parts = String(text ?? "").split(/\s*(?:[-–—]|\bto\b)\s*/i);
  if (parts.length !== 2) return null;
  const [start, end] = parts.map(parseTime);
  return start !== null && end !== null && start < end ? { start, end } : null;
}

/** 831 -> "1:51 PM" */
export function formatTime(minutes) {
  const hours = Math.floor(minutes / 60);
  return (hours % 12 || 12) + ":" + String(minutes % 60).padStart(2, "0") + (hours < 12 ? " AM" : " PM");
}

/** 831, 910 -> "1:51 – 3:10 PM"; both halves of the day are named when they differ. */
export function formatTimeRange(start, end) {
  const from = formatTime(start);
  const to = formatTime(end);
  return (from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from) + " – " + to;
}

/** 831, 910 -> "1:51–3:10", for a class on a grid, where the hours at the side say whether it is morning or afternoon. */
export const clockRange = (start, end) => [start, end].map(value => formatTime(value).replace(/ [AP]M$/, "")).join("–");

/** "Saturday", "SAT", "Tues" or "Thurs" -> "Sat", "Tue", "Thu". Returns "" when it is not a day name. */
export function parseWeekday(text) {
  const name = String(text ?? "").trim().toLowerCase().replace(/\.$/, "");
  return name.length < 3 ? "" : WEEKDAYS[DAY_NAMES.findIndex(day => day.startsWith(name))] ?? "";
}

/** The date on this device as "2026-12-21". */
export const dateStamp = (date = new Date()) =>
  date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");

const utcDate = stamp => new Date(stamp + "T00:00:00Z");

/** "2026-12-19" -> "Sat" */
export const weekdayOf = stamp => WEEKDAYS[(utcDate(stamp).getUTCDay() + 1) % 7];

/** "2026-12-31", 1 -> "2027-01-01" */
export function addDays(stamp, count) {
  const date = utcDate(stamp);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** "2026-12-21", "2026-12-24" -> 3 */
export const daysBetween = (from, to) => Math.round((utcDate(to) - utcDate(from)) / 86_400_000);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-16" -> "16 Dec" */
export const shortDate = stamp => `${Number(stamp.slice(8))} ${MONTHS[Number(stamp.slice(5, 7)) - 1]}`;

const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "22 December" */
export const longDate = stamp => `${Number(stamp.slice(8))} ${LONG_MONTHS[Number(stamp.slice(5, 7)) - 1]}`;

/** "2026-12-16" -> "Wed, 16 Dec" */
export const formatDate = stamp => `${weekdayOf(stamp)}, ${shortDate(stamp)}`;

/** "2 h 10 min" */
export const duration = minutes => [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(" ");
