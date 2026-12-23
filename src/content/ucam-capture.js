// The "Load into UIU Course Decoder" button above the class routine on UCAM's Student Home page
// and above Taken Courses on its Pre Advising page. On Result History it loads the results.
import { parseRoutine } from "../shared/routine-import.js";
import { MESSAGES } from "../shared/storage.js";
import { findResults, findSchedule, findTaken, readResults, readSchedule, readTaken } from "../shared/ucam-page.js";
import { NOT_SAVED, placeBar } from "./page-bar.js";

const BAR_ID = "cce-capture";
const PAGES = {
  classes: { find: findSchedule, read: readSchedule, none: "No classes found here." },
  plan: { find: findTaken, read: readTaken, none: "No taken courses found here." },
  results: { find: findResults, read: readResults, label: "Load results into UIU Course Decoder", none: "No results found here." }
};

export function removeCaptureButton() {
  document.getElementById(BAR_ID)?.remove();
}

export function addCaptureButton(page) {
  const { find, read, none, label = "Load into UIU Course Decoder" } = PAGES[page];
  placeBar(BAR_ID, find(document), [{
    label,
    run: async () => {
      const capture = read(document);
      if (capture.status !== "ok" || (page === "classes" && !parseRoutine(capture.text))) return none;
      const saved = await chrome.runtime.sendMessage({ type: MESSAGES.saveCapture, capture });
      return saved?.ok ? "Ready. Open UIU Course Decoder in the toolbar to review and save." : NOT_SAVED;
    }
  }]);
}
