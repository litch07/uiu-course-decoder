// Keeps why a load from a page of UIU saved nothing for a popup that closed before the load was over. It is said once and then forgotten.
import { KEYS, LOAD_NOTES_KEY } from "./storage.js";

/** The page whose note is over when this saved data changes, however it was saved. */
export const SAVED_AS = { [KEYS.courseRecords]: "classes", [KEYS.draftCourses]: "plan", [KEYS.academicRecord]: "results", [KEYS.examRecords]: "exams" };

/** area: chrome.storage.session */
export function createLoadNotes(area) {
  const all = async () => (await area.get(LOAD_NOTES_KEY))[LOAD_NOTES_KEY] ?? {};
  let queue = Promise.resolve();

  /** Changes run one after another, so two of them cannot undo each other. note: { status, tabId }, or null to forget */
  function set(page, note) {
    queue = queue.then(async () => {
      const notes = await all();
      if (!note && !notes[page]) return;
      const { [page]: _, ...rest } = notes;
      await area.set({ [LOAD_NOTES_KEY]: note ? { ...rest, [page]: note } : rest });
    }).catch(error => console.warn("[CourseDecoder] Could not keep the state of a load:", error));
    return queue;
  }

  return {
    /** The note, which is gone after this. */
    async take(page) {
      await queue;
      const note = (await all())[page] ?? null;
      await set(page, null);
      return note;
    },
    drop: page => set(page, null),
    /** response: from page-loader.js. Keeps a note when nothing was saved, and forgets the older one when something was. */
    keep(page, response) {
      // ok with another status: nothing was read. Not ok with a status: it was read, but could not be saved.
      const status = response?.ok ? (response.status !== "ok" && response.status) : response?.status && "not-saved";
      return set(page, status ? { status, ...(response.tabId === undefined ? {} : { tabId: response.tabId }) } : null);
    },
    /** keys: the saved data that changed */
    saved: keys => Promise.all(keys.filter(key => SAVED_AS[key]).map(key => set(SAVED_AS[key], null)))
  };
}
