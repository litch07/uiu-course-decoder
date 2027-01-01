// What the strip above a table of UIU says before a press. A press saves nothing: it reads the table and opens the review page
// in the extension. Pure functions.
//
// strip:  { kind: "start" | "saved" | "same" | "done" | "warning", title, text, buttons, note }  note: what stands after the title of a start strip
// button: { label, main, act }, where act is { review: true }, or something that only one page or page-bar.js knows
import { examProgress, examsTitle } from "./exam-records.js";
import { termName } from "./term.js";
import { dateStamp, shortDate } from "./time.js";
import { LOCAL_ONLY } from "./words.js";

const lastUpdate = time => time ? ` Last update ${shortDate(dateStamp(new Date(time)))}.` : "";

const START = {
  classes: ["Import these classes into", "Import classes"], plan: ["Import these courses into", "Import plan"],
  results: ["Import these results into", "Import results"], exams: ["Import these exams into", "Import exams"]
};

/** What is saved already: { text } or null. The names of the four pages are the same as in START. */
const SAVED = {
  classes: ({ term, order, importedAt }) => order.length && importedAt && `Your ${[termName(term), "classes"].filter(Boolean).join(" ")} are available on this device.${lastUpdate(importedAt)}`,
  plan: ({ term, order, courses }) => order.some(code => courses[code].taken) && `Your ${[termName(term), "plan"].filter(Boolean).join(" ")} is available in My plan.`,
  results: ({ attempts, loadedAt }) => attempts.length && `Your results are available on this device.${lastUpdate(loadedAt)}`,
  // The next exams have the same table, so ones that are over do not count.
  exams: (records, now) => !examProgress(records, now).over && `Your ${examsTitle(records).toLowerCase()} are available on this device.${lastUpdate(records.savedAt)}`
};

/** The strip before a press. saved: the cleaned data of this page */
export function startStrip(page, saved, now = new Date()) {
  const text = SAVED[page](saved, now);
  const [offer, label] = START[page];
  return text ? { kind: "saved", title: "", text, buttons: [{ label: "Review update", act: { review: true }, main: false }] }
    : { kind: "start", title: "Course Decoder.", text: offer, note: "You review them before anything is saved. " + LOCAL_ONLY, buttons: [{ label, act: { review: true }, main: true }] };
}
