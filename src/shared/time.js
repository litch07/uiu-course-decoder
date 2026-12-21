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

/** "Saturday", "SAT", "Tues" or "Thurs" -> "Sat", "Tue", "Thu". Returns "" when it is not a day name. */
export function parseWeekday(text) {
  const name = String(text ?? "").trim().toLowerCase().replace(/\.$/, "");
  return name.length < 3 ? "" : WEEKDAYS[DAY_NAMES.findIndex(day => day.startsWith(name))] ?? "";
}

/** The date on this device as "2026-12-21". */
export const dateStamp = (date = new Date()) =>
  date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
