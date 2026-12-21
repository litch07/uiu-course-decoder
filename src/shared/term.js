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
