// Runs in a tab of UIU after the student pressed a save button in the extension, see background/page-loader.js.
import { cleanRecords } from "../shared/course-records.js";
import { KEYS } from "../shared/storage.js";
import { lookAt } from "../shared/uiu-pages.js";

/** What helps to name an exam that several courses share. */
export async function examOptions() {
  const { [KEYS.courseRecords]: mine, [KEYS.courses]: catalog = {} } = await chrome.storage.local.get([KEYS.courseRecords, KEYS.courses]);
  return { mine: cleanRecords(mine).order, catalog };
}

export const lookHere = async name => lookAt(document, name, name === "exams" ? await examOptions() : undefined);
