// UIU term codes: two-digit year and trimester number, e.g. 263 = Fall 2026.

const SEASONS = ["Spring", "Summer", "Fall"];

export const isTerm = value => typeof value === "string" && /^\d{2}[123]$/.test(value);

/** "Fall 2026", "263" or "263 - Fall 2026 (Trimester)" -> "263". Returns "" when no term is named. */
export function parseTerm(text) {
  const value = String(text ?? "").trim();
  if (isTerm(value)) return value;
  const match = value.match(/\b(Spring|Summer|Fall)[\s,-]*20(\d{2})\b/i);
  if (!match) return "";
  return match[2] + (SEASONS.findIndex(season => season.toLowerCase() === match[1].toLowerCase()) + 1);
}

/** "263" -> "Fall 2026" */
export const termName = term => isTerm(term) ? SEASONS[term[2] - 1] + " 20" + term.slice(0, 2) : "";

/** The term a date usually falls in: Spring from February, Summer from June, Fall from October to January. */
export function guessTerm(date = new Date()) {
  const month = date.getMonth() + 1;
  const year = date.getFullYear() - (month === 1 ? 1 : 0);
  return String(year % 100).padStart(2, "0") + (month === 1 || month >= 10 ? 3 : month >= 6 ? 2 : 1);
}

/** The term `count` trimesters later (or earlier). */
export function shiftTerm(term, count) {
  const index = Number(term.slice(0, 2)) * 3 + Number(term[2]) - 1 + count;
  return String(Math.floor(index / 3)).padStart(2, "0") + (index % 3 + 1);
}
