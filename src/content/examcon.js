// The strip above the student's routine on UIU's exam site: save the exams, or download them as a calendar file.
import { examFileName, examEvents } from "../shared/calendar-events.js";
import { downloadFile } from "../shared/download.js";
import { cleanExams, examsTitle } from "../shared/exam-records.js";
import { findExams, readExams } from "../shared/examcon.js";
import { buildIcs } from "../shared/ics.js";
import { startStrip } from "../shared/page-save.js";
import { KEYS, MESSAGES } from "../shared/storage.js";
import { termName } from "../shared/term.js";
import { plural } from "../shared/words.js";
import { notFound, placeStrip, refreshStrips, refreshStripTheme } from "./page-bar.js";
import { examOptions } from "./read-page.js";
import { settings } from "./state.js";

const NONE = notFound("No exam with a date and time found here.");
const CALENDAR = { label: "Add to calendar", act: { calendar: true }, main: false };

async function read() {
  const options = await examOptions();
  return { catalog: options.catalog, ...readExams(document, options) };
}

async function firstStrip() {
  const { [KEYS.examRecords]: saved, [KEYS.theme]: theme } = await chrome.storage.local.get([KEYS.examRecords, KEYS.theme]);
  settings.theme = theme || "system";
  const strip = startStrip("exams", cleanExams(saved));
  return { ...strip, buttons: [CALENDAR, ...strip.buttons] };
}

async function download() {
  const { records, catalog } = await read();
  if (!records.exams.length) return NONE;
  const name = ["UIU", examsTitle(records), termName(records.term)].filter(Boolean).join(" ");
  downloadFile(examFileName(records.term, records.kind), buildIcs(name, examEvents(records, code => catalog[code]?.name ?? "")), "text/calendar;charset=utf-8");
  await chrome.runtime.sendMessage({ type: MESSAGES.openCalendarGuide });
  const { buttons } = await firstStrip();
  return { kind: "done", title: `Calendar file with ${plural(records.exams.length, "exam")} downloaded.`, text: "The guide shows how to add it.", buttons };
}

async function run(act) {
  if (act.calendar) return download();
  const { records, skipped } = await read();
  if (!records.exams.length) return NONE;
  const response = await chrome.runtime.sendMessage({ type: MESSAGES.savePage, capture: { kind: "exams", records, skipped },
    answer: { choice: act.answer, asks: act.asks } });
  if (!response?.ok) throw new Error("Not saved");
  const { strip } = response;
  return strip.kind === "done" ? { ...strip, buttons: [CALENDAR, ...strip.buttons] } : strip;
}

const showStrip = () => placeStrip("cce-exams", { what: "exams", find: () => findExams(document), start: firstStrip, run });

/** The table can arrive after the page, once the student has signed in. */
export function start() {
  let timer = null;
  showStrip();
  new MutationObserver(() => { timer ??= setTimeout(() => { timer = null; showStrip(); }, 200); })
    .observe(document.body, { childList: true, subtree: true });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[KEYS.theme]) {
      settings.theme = changes[KEYS.theme].newValue || "system";
      refreshStripTheme();
    }
    refreshStrips();
  });
}
