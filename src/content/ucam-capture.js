// The strips on UCAM that save the class routine of the home page, the Taken Courses of Pre Advising and the results of
// Result History. The rows of a table are read only after a press.
import { cleanPlan } from "../shared/course-plan.js";
import { cleanRecords } from "../shared/course-records.js";
import { startStrip } from "../shared/page-save.js";
import { cleanAcademicRecord } from "../shared/record.js";
import { KEYS, MESSAGES } from "../shared/storage.js";
import { findResults, findSchedule, findTaken, readResults, readSchedule, readTaken } from "../shared/ucam-page.js";
import { notFound, placeStrip, removeStrip } from "./page-bar.js";

const ID = "cce-capture";
const PAGES = {
  classes: { find: findSchedule, read: readSchedule, key: KEYS.courseRecords, clean: cleanRecords, none: "No classes found here." },
  plan: { find: findTaken, read: readTaken, key: KEYS.draftCourses, clean: cleanPlan, none: "No taken courses found here." },
  results: { find: findResults, read: readResults, key: KEYS.academicRecord, clean: cleanAcademicRecord, none: "No results found here." }
};

export const removeSaveStrip = () => removeStrip(ID);

/** page: "classes", "plan" or "results" */
export function showSaveStrip(page) {
  const { find, read, key, clean, none } = PAGES[page];
  return placeStrip(ID, {
    what: page, find: () => find(document),
    start: async () => startStrip(page, clean((await chrome.storage.local.get(key))[key])),
    async review() {
      const response = await chrome.runtime.sendMessage({ type: MESSAGES.saveCapture, capture: read(document) });
      if (!response?.ok) throw new Error("Not kept for the review");
    },
    async run(act) {
      const capture = read(document);
      if (capture.status !== "ok") return notFound(none);
      const response = await chrome.runtime.sendMessage({ type: MESSAGES.savePage, capture, answer: { choice: act.answer, asks: act.asks, codes: act.codes } });
      if (response?.empty) return notFound(none);
      if (!response?.ok) throw new Error("Not saved");
      return response.strip;
    }
  });
}
