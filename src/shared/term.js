// UIU term codes: two-digit year and trimester number, e.g. 263 = Fall 2026.

import { dateStamp } from "./time.js";

const SEASONS = ["Spring", "Summer", "Fall"];

export const isTerm = value => typeof value === "string" && /^\d{2}[123]$/.test(value);

/** The ordinal of a UCAM trimester from the student's starting batch, including gaps. */
export function termNumber(batch, term) {
  if (!isTerm(batch) || !isTerm(term) || term < batch) return 0;
  return (Number(term.slice(0, 2)) - Number(batch.slice(0, 2))) * 3 + Number(term[2]) - Number(batch[2]) + 1;
}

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

/**
 * Between which dates classes and exams of a term usually fall, with some room at the end: { from, to }.
 * semesters: for B.Pharm, whose Spring and Fall run for half a year.
 */
export function usualDates(term, semesters = false) {
  const [month, count] = semesters ? { 1: [1, 7], 2: [6, 5], 3: [7, 7] }[term[2]] : { 1: [2, 5], 2: [6, 5], 3: [10, 5] }[term[2]];
  const year = 2000 + Number(term.slice(0, 2));
  return { from: dateStamp(new Date(year, month - 1, 1)), to: dateStamp(new Date(year, month - 1 + count, 0)) };
}

/** The trimester a student plans for: the one their plan names while it is not over, or else the next one. */
export const plannedTerm = (planTerm = "", date = new Date()) => planTerm >= guessTerm(date) ? planTerm : shiftTerm(guessTerm(date), 1);

/** The term `count` trimesters later (or earlier). */
export function shiftTerm(term, count) {
  const index = Number(term.slice(0, 2)) * 3 + Number(term[2]) - 1 + count;
  return String(Math.floor(index / 3)).padStart(2, "0") + (index % 3 + 1);
}
