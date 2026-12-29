// Downloads the public exam routines that UCAM shows after a press on "Check UCAM for changes" or when the student opens that page, and compares them with the catalog.
// Nothing is saved here, and no sign-in goes along with the downloads.
import { cleanOfferings } from "../shared/curriculum.js";
import { compareRoutines, ROUTINE_PAGE, routineLinks } from "../shared/exam-check.js";
import { MESSAGES } from "../shared/storage.js";

/**
 * fetchText: address -> Promise<string>
 * readLayers: () -> Promise<layers>         the catalog, see catalogLayers
 * readOfferings: () -> Promise<object>      the offering lists in use, which name the trimester the course data is for
 */
export function createExamCheck({ fetchText, readLayers, readOfferings, log = console }) {
  const problem = validationError => ({ ok: false, validationError });

  async function run() {
    let page;
    try { page = await fetchText(ROUTINE_PAGE); } catch (error) {
      log.warn?.("[CourseDecoder] Could not load UCAM's exam routines:", error);
      return problem("UCAM did not answer. Check your connection, then try again.");
    }
    const links = routineLinks(page);
    if (!links.length) return problem("UCAM shows no exam routines at the moment. Try again later.");
    const texts = await Promise.all(links.map(link => fetchText(link).catch(error => {
      log.warn?.("[CourseDecoder] Could not load an exam routine:", error);
      return null;
    })));
    const since = Object.values(cleanOfferings(await readOfferings())).map(({ term }) => term).sort().at(-1);
    const result = compareRoutines(texts, await readLayers(), since);
    if (!result.read && result.failed) return problem("UCAM's exam routines could not be read. Your exam slots are unchanged.");
    return { ok: true, ...result };
  }

  let running = null;

  return {
    handles: type => type === MESSAGES.checkExams,
    handle: () => running ??= run().catch(error => {
      log.error?.("[CourseDecoder] Could not check the exam routines:", error);
      return problem("The check did not work. Try again.");
    }).finally(() => { running = null; })
  };
}
