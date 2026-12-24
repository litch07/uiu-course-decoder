// The buttons above the student's routine on UIU's exam site: save the exams, or download them as a calendar file.
import { calendarFileName, examEvents } from "../shared/calendar-events.js";
import { cleanRecords } from "../shared/course-records.js";
import { downloadFile } from "../shared/download.js";
import { examKindName, examProgress, examsTitle } from "../shared/exam-records.js";
import { findExams, readExams } from "../shared/examcon.js";
import { buildIcs } from "../shared/ics.js";
import { KEYS, MESSAGES } from "../shared/storage.js";
import { termName } from "../shared/term.js";
import { formatDate } from "../shared/time.js";
import { NOT_SAVED, placeBar } from "./page-bar.js";

const NONE = "No exam with a date and time was found in this table.";
const ABOUT = "Keep your exam dates, times and rooms in the extension, or add them to your calendar.";

async function read() {
  const { [KEYS.courseRecords]: mine, [KEYS.courses]: catalog = {} } = await chrome.storage.local.get([KEYS.courseRecords, KEYS.courses]);
  return { catalog, ...readExams(document, { mine: cleanRecords(mine).order, catalog }) };
}

/** "5 mid-term exams, Fall 2026" */
const count = records => [`${records.exams.length} ${examsTitle(records).toLowerCase().replace(/s$/, records.exams.length === 1 ? "" : "s")}`,
  termName(records.term)].filter(Boolean).join(", ");

/** Asks before exams that are still to come are lost: they are not in this table, or it is the routine of another sitting. */
function askAbout({ exams, sameSitting, kind }, skipped) {
  const one = exams.length === 1;
  const names = exams.map(({ code, date }) => `${code} on ${formatDate(date)}`).join(", ");
  const remove = { label: one ? "Remove it" : "Remove them", run: () => save("remove") };
  if (sameSitting) {
    return {
      text: [`Not saved yet. You saved ${names} earlier, but ${one ? "it is" : "they are"} not in this table.`,
        skipped ? `${skipped} ${skipped === 1 ? "row" : "rows"} here had no date or time.` : ""].filter(Boolean).join(" "),
      choices: [{ label: one ? "Keep it" : "Keep them", run: () => save("keep", exams.map(({ code }) => code).join(", ")) }, remove]
    };
  }
  return {
    text: `Not saved yet. This is another routine, and ${kind ? `your saved ${examKindName({ kind }).toLowerCase()} exams are` : "exams you saved are"} still to come: ${names}.`,
    choices: [{ label: "Keep my saved exams", run: async () => "Nothing was changed." }, { ...remove, label: "Replace them" }]
  };
}

async function save(missing, kept = "") {
  const { records, skipped } = await read();
  if (!records.exams.length) return NONE;
  const saved = await chrome.runtime.sendMessage({ type: MESSAGES.saveExams, records, missing });
  if (saved?.lost) return askAbout(saved.lost, skipped);
  if (!saved?.ok) return NOT_SAVED;
  const { over, text } = examProgress(records);
  return [`Saved ${count(records)}.`, kept && `Also kept: ${kept}.`, over ? `${text}.` : "",
    skipped ? `${skipped} without a date or time ${skipped === 1 ? "was" : "were"} left out.` : "",
    "They are on the Exams tab of My courses."].filter(Boolean).join(" ");
}

async function download() {
  const { records, catalog } = await read();
  if (!records.exams.length) return NONE;
  const name = ["UIU", examsTitle(records), termName(records.term)].filter(Boolean).join(" ");
  downloadFile(calendarFileName(records.term, records.kind), buildIcs(name, examEvents(records, code => catalog[code]?.name ?? "")), "text/calendar;charset=utf-8");
  await chrome.runtime.sendMessage({ type: MESSAGES.openCalendarGuide });
  return `Downloaded ${count(records)}. The guide shows how to add the file to your calendar.`;
}

const showButtons = () => placeBar("cce-exams", findExams(document),
  [{ label: "Save my exams", run: () => save() }, { label: "Add to calendar (.ics)", run: download }], ABOUT);

/** The table can arrive after the page, once the student has signed in. */
export function start() {
  let timer = null;
  showButtons();
  new MutationObserver(() => { timer ??= setTimeout(() => { timer = null; showButtons(); }, 200); })
    .observe(document.body, { childList: true, subtree: true });
}
