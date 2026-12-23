// The buttons above the student's routine on UIU's exam site: save the exams, or download them as a calendar file.
import { calendarFileName, examEvents } from "../shared/calendar-events.js";
import { cleanRecords } from "../shared/course-records.js";
import { downloadFile } from "../shared/download.js";
import { examKindName } from "../shared/exam-records.js";
import { findExams, readExams } from "../shared/examcon.js";
import { buildIcs } from "../shared/ics.js";
import { KEYS, MESSAGES } from "../shared/storage.js";
import { termName } from "../shared/term.js";
import { placeBar } from "./page-bar.js";

const NONE = "No exams found here.";

async function read() {
  const { [KEYS.courseRecords]: mine, [KEYS.courses]: catalog = {} } = await chrome.storage.local.get([KEYS.courseRecords, KEYS.courses]);
  return { catalog, records: readExams(document, { mine: cleanRecords(mine).order, catalog }) };
}

async function save() {
  const { records } = await read();
  if (!records.exams.length) return NONE;
  const saved = await chrome.runtime.sendMessage({ type: MESSAGES.saveExams, records });
  const count = records.exams.length;
  return saved?.ok ? `Saved ${count} ${count === 1 ? "exam" : "exams"}. Find them in UIU Course Decoder, on the Exams tab of My courses.` : "Could not save your exams. Try again.";
}

async function download() {
  const { records, catalog } = await read();
  if (!records.exams.length) return NONE;
  const name = ["UIU", examKindName(records), "exams", termName(records.term)].filter(Boolean).join(" ");
  downloadFile(calendarFileName(records.term, records.kind), buildIcs(name, examEvents(records, code => catalog[code]?.name ?? "")), "text/calendar;charset=utf-8");
  await chrome.runtime.sendMessage({ type: MESSAGES.openCalendarGuide });
  return "Downloaded. The guide shows how to add the file to your calendar.";
}

const showButtons = () => placeBar("cce-exams", findExams(document),
  [{ label: "Save to UIU Course Decoder", run: save }, { label: "Add to calendar (.ics)", run: download }]);

/** The table can arrive after the page, once the student has signed in. */
export function start() {
  let timer = null;
  showButtons();
  new MutationObserver(() => { timer ??= setTimeout(() => { timer = null; showButtons(); }, 200); })
    .observe(document.body, { childList: true, subtree: true });
}
