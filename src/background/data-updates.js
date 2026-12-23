// Downloads the public data files from GitHub when data/meta.json lists a new version, and undoes the last update.
import { CALENDAR_FILE, calendarChanges, checkCalendar, cleanCalendars, pickCalendar } from "../shared/academic-calendar.js";
import {
  addUpdate, answerBanner, CATALOG_FILE, changesForYou, checkFile, cleanFeed, cleanNotice, META_FILE, parseMeta, replacedRules, setAnnouncement
} from "../shared/data-feed.js";
import { cleanOfferings, cleanPrograms, OFFERINGS_FILE, PROGRAMS_FILE } from "../shared/curriculum.js";
import { cleanPlan } from "../shared/course-plan.js";
import { cleanRecords } from "../shared/course-records.js";
import { calendarAudience, cleanProfile } from "../shared/programs.js";
import { KEYS, MESSAGES } from "../shared/storage.js";
import { serializer } from "./serialize.js";

export const DATA_URL = "https://raw.githubusercontent.com/litch07/uiu-course-decoder/main/";

/** Data files that are also in the package. */
const PACKAGED = [CATALOG_FILE, PROGRAMS_FILE, OFFERINGS_FILE];

/**
 * catalog: the catalog service, which stores the course catalog
 * loadPackagedList: () -> Promise<string>              the data list shipped with the extension
 * fetchBytes: (path, version) -> Promise<Uint8Array>   downloads one file; version is part of its checksum
 */
export function createDataUpdates({ storage, catalog, loadPackagedList, fetchBytes, now = () => Date.now(), log = console }) {
  const serialized = serializer();
  const decode = bytes => new TextDecoder().decode(bytes);

  async function read() {
    const stored = await storage.get([KEYS.dataFeed, KEYS.updateNotice, KEYS.courseRecords, KEYS.draftCourses, KEYS.studentProfile,
      KEYS.academicCalendars]);
    const records = cleanRecords(stored[KEYS.courseRecords]);
    return {
      feed: cleanFeed(stored[KEYS.dataFeed]),
      notice: cleanNotice(stored[KEYS.updateNotice]),
      codes: [...new Set([...records.order, ...cleanPlan(stored[KEYS.draftCourses]).order])],
      program: cleanProfile(stored[KEYS.studentProfile]).program,
      term: records.term,
      calendars: cleanCalendars(stored[KEYS.academicCalendars])
    };
  }

  /**
   * After installing or updating the extension: data downloaded before the package was made gives way to the data in the package.
   * A catalog the student undid does not come back this way.
   */
  async function usePackaged() {
    const list = parseMeta(await loadPackagedList());
    const { feed } = await read();
    if (list.updated <= feed.updated) return;
    const { [KEYS.remoteCourses]: remote } = await storage.get(KEYS.remoteCourses);
    const undone = Object.keys(remote ?? {}).length > 0 && feed.undone[CATALOG_FILE] === list.files[CATALOG_FILE].sha256;
    const files = Object.fromEntries(PACKAGED.filter(path => !(undone && path === CATALOG_FILE)).map(path => [path, list.files[path].sha256]));
    await storage.set({
      [KEYS.dataFeed]: { ...feed, updated: list.updated, files: { ...feed.files, ...files }, ...(undone ? {} : { previous: {}, undone: {} }) },
      [KEYS.programData]: {},
      ...(undone ? {} : { [KEYS.remoteCourses]: {}, [KEYS.catalogBackup]: null })
    });
  }

  const saveNotice = notice => storage.set({ [KEYS.updateNotice]: notice });

  /** Stores a checked catalog. Returns how many courses changed. */
  async function applyCatalog(text, sha256) {
    const { feed, notice, codes, program } = await read();
    const applied = await catalog.applyShared(text, ({ before, after, changed, replaced }) => {
      const mine = [...changesForYou(codes.filter(code => !replaced.includes(code)), before, after, program), ...replacedRules(replaced)];
      const { [CATALOG_FILE]: _, ...undone } = feed.undone;
      return {
        [KEYS.dataFeed]: {
          ...feed, undone,
          files: { ...feed.files, [CATALOG_FILE]: sha256 },
          previous: changed ? { ...feed.previous, [CATALOG_FILE]: feed.files[CATALOG_FILE] } : feed.previous
        },
        // Right after installing, only changes to the student's own courses are news.
        ...(mine.length || (changed && feed.checkedAt) ? { [KEYS.updateNotice]: addUpdate(notice, { changed, mine }) } : {})
      };
    });
    return applied.changed;
  }

  /** Keeps the calendars of the student's audience, downloading only the ones that are new or changed. */
  async function updateCalendars(files) {
    const { feed, calendars, program } = await read();
    const audience = calendarAudience(program);
    const next = {};
    const hashes = {};
    for (const [path, file] of Object.entries(files)) {
      const [, term, group] = path.match(CALENDAR_FILE) ?? [];
      if (group !== audience) continue;
      hashes[path] = file.sha256;
      next[term] = calendars[term];
      if (feed.files[path] === file.sha256 && next[term]) continue;
      const bytes = await fetchBytes(path, file.sha256.slice(0, 12));
      await checkFile(bytes, file);
      next[term] = checkCalendar(JSON.parse(decode(bytes)));
    }
    const saved = Object.entries(feed.files).filter(([path]) => CALENDAR_FILE.test(path));
    if (JSON.stringify(next) === JSON.stringify(calendars) && saved.length === Object.keys(hashes).length &&
      saved.every(([path, hash]) => hashes[path] === hash)) return;
    await serialized(async () => {
      const current = await read();
      const others = Object.entries(current.feed.files).filter(([path]) => !CALENDAR_FILE.test(path));
      const [before, after] = [calendars, next].map(list => pickCalendar(list, current.term, current.program));
      // A new trimester, another audience or the first download is not a change to tell the student about.
      const changes = before?.term === after?.term && before?.audience === after?.audience ? calendarChanges(before, after) : [];
      await storage.set({
        [KEYS.academicCalendars]: next,
        [KEYS.dataFeed]: { ...current.feed, files: { ...Object.fromEntries(others), ...hashes } },
        ...(changes.length ? { [KEYS.updateNotice]: addUpdate(current.notice, { calendar: changes }) } : {})
      });
    });
  }

  /** Downloads the programs or the offering lists when they changed. The popup uses the packaged ones until then. */
  async function updateProgramData(files, path, name, clean) {
    const file = files[path];
    if (!file || (await read()).feed.files[path] === file.sha256) return;
    const bytes = await fetchBytes(path, file.sha256.slice(0, 12));
    await checkFile(bytes, file);
    const value = clean(JSON.parse(decode(bytes)));
    if (!Object.keys(value).length) throw new Error("The downloaded program data is not in the expected format.");
    await serialized(async () => {
      const { [KEYS.programData]: stored } = await storage.get(KEYS.programData);
      const { feed } = await read();
      await storage.set({
        [KEYS.programData]: { ...stored, [name]: value },
        [KEYS.dataFeed]: { ...feed, files: { ...feed.files, [path]: file.sha256 } }
      });
    });
  }

  /** Downloads the catalog when it changed. Returns how many courses changed. */
  async function updateCatalog(files, manual) {
    const file = files[CATALOG_FILE];
    const { feed } = await read();
    // An undone version stays away until a newer one is published or the student asks for it again.
    if (!file || file.sha256 === feed.files[CATALOG_FILE] || (!manual && file.sha256 === feed.undone[CATALOG_FILE])) return 0;
    const bytes = await fetchBytes(CATALOG_FILE, file.sha256.slice(0, 12));
    await checkFile(bytes, file);
    return serialized(() => applyCatalog(decode(bytes), file.sha256));
  }

  /** Each kind of data is updated on its own, so one bad file does not hold back the others. */
  async function run(manual) {
    const errors = [];
    const attempt = task => task().catch(error => { errors.push(error); });
    const { files, updated, announcement } = parseMeta(decode(await fetchBytes(META_FILE)));
    let changed = 0;
    // A list older than the data in use is an old copy, for example from GitHub's cache.
    if (updated >= (await read()).feed.updated) {
      await attempt(async () => { changed = await updateCatalog(files, manual); });
      await attempt(() => updateCalendars(files));
      await attempt(() => updateProgramData(files, PROGRAMS_FILE, "programs", cleanPrograms));
      await attempt(() => updateProgramData(files, OFFERINGS_FILE, "offerings", cleanOfferings));
      await serialized(async () => {
        const { feed, notice } = await read();
        await storage.set({
          [KEYS.updateNotice]: setAnnouncement(notice, announcement),
          ...(errors.length ? {} : { [KEYS.dataFeed]: { ...feed, updated } })
        });
      });
    }
    if (errors.length) throw errors[0];
    await serialized(async () => storage.set({ [KEYS.dataFeed]: { ...(await read()).feed, checkedAt: now(), error: "" } }));
    return { ok: true, changed };
  }

  let running = null;

  /**
   * Checks for new data. A check that is already running is shared, unless `again` is set: then another one follows it, because
   * something changed that the running one may have missed.
   */
  function check({ manual = false, again = false } = {}) {
    if (running && !again) return running;
    const mine = Promise.resolve(running).then(() => run(manual)).catch(async error => {
      log.warn?.("[CourseDecoder] Update check failed:", error.message || error);
      const message = error.message || "Could not check for updates.";
      await serialized(async () => storage.set({ [KEYS.dataFeed]: { ...(await read()).feed, error: message } }));
      return { ok: false, error: message };
    }).finally(() => { if (running === mine) running = null; });
    return running = mine;
  }

  async function undo() {
    const { feed, notice } = await read();
    const { [CATALOG_FILE]: undone, ...files } = feed.files;
    const { [CATALOG_FILE]: restored, ...previous } = feed.previous;
    return catalog.undoShared({
      [KEYS.dataFeed]: {
        ...feed, previous,
        files: restored ? { ...files, [CATALOG_FILE]: restored } : files,
        undone: undone ? { ...feed.undone, [CATALOG_FILE]: undone } : feed.undone
      },
      // Undo is about the course catalog; a change to the calendar stays in the message.
      [KEYS.updateNotice]: { ...notice, update: notice.update?.calendar.length ? { ...notice.update, changed: 0, mine: [] } : null }
    });
  }

  async function answer({ action }) {
    if (!["seen", "dismiss"].includes(action)) return { ok: false };
    await saveNotice(answerBanner((await read()).notice, action));
    return { ok: true };
  }

  const handlers = {
    [MESSAGES.checkForUpdates]: () => check({ manual: true }),
    [MESSAGES.undoUpdate]: () => serialized(undo),
    [MESSAGES.answerBanner]: message => serialized(() => answer(message))
  };

  return {
    check,
    usePackaged: () => serialized(usePackaged),
    handles: type => Object.hasOwn(handlers, type),
    /** Answers one popup message. */
    handle: message => handlers[message.type](message).catch(error => {
      log.error?.("[CourseDecoder] Could not save:", error);
      return { ok: false };
    })
  };
}
