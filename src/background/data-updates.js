// Downloads the public data files from GitHub when data/meta.json lists a new version, and undoes the last update.
import { CALENDAR_FILE, calendarNews, checkCalendar, cleanCalendars } from "../shared/academic-calendar.js";
import {
  addUpdate, answerBanner, CATALOG_FILE, changesForYou, checkFile, cleanFeed, cleanNotice, META_FILE, parseMeta, replacedRules, setAnnouncement, slotNews
} from "../shared/data-feed.js";
import { cleanOfferings, cleanPrograms, OFFERINGS_FILE, PROGRAMS_FILE } from "../shared/curriculum.js";
import { cleanPlan } from "../shared/course-plan.js";
import { cleanRecords } from "../shared/course-records.js";
import { calendarAudience, cleanProfile } from "../shared/programs.js";
import { KEYS, MESSAGES } from "../shared/storage.js";
import { serializer } from "./serialize.js";

export const DATA_URL = "https://raw.githubusercontent.com/litch07/uiu-course-decoder/main/";

/** The packaged files that replace older downloads as they are. The calendars in the package are copied, see usePackagedCalendars. */
const PACKAGED = [CATALOG_FILE, PROGRAMS_FILE, OFFERINGS_FILE];

/**
 * catalog: the catalog service, which stores the course catalog
 * loadPackaged: path -> Promise<string>                a data file shipped with the extension
 * fetchBytes: (path, version) -> Promise<Uint8Array>   downloads one file; version is part of its checksum
 */
export function createDataUpdates({ storage, catalog, loadPackaged, fetchBytes, now = () => Date.now(), log = console }) {
  const serialized = serializer();
  const decode = bytes => new TextDecoder().decode(bytes);

  async function read() {
    const stored = await storage.get([KEYS.dataFeed, KEYS.updateNotice, KEYS.courseRecords, KEYS.draftCourses, KEYS.studentProfile,
      KEYS.academicCalendars]);
    return {
      feed: cleanFeed(stored[KEYS.dataFeed]),
      notice: cleanNotice(stored[KEYS.updateNotice]),
      codes: [...new Set([...cleanRecords(stored[KEYS.courseRecords]).order, ...cleanPlan(stored[KEYS.draftCourses]).order])],
      program: cleanProfile(stored[KEYS.studentProfile]).program,
      calendars: cleanCalendars(stored[KEYS.academicCalendars])
    };
  }

  /** Downloads one file of the data list and checks it. */
  async function download(path, file) {
    const bytes = await fetchBytes(path, file.sha256.slice(0, 12));
    await checkFile(bytes, file);
    return decode(bytes);
  }

  /**
   * Uses the calendars in the package when they are newer than the ones here, or when there are none for the student's audience:
   * right after installing, after choosing another program, or while GitHub cannot be reached.
   */
  async function usePackagedCalendars() {
    const list = parseMeta(await loadPackaged(META_FILE));
    const { feed, calendars, program } = await read();
    const here = Object.values(calendars).some(({ audience }) => audience === calendarAudience(program));
    if (list.updated > feed.updated || (list.updated === feed.updated && !here)) await updateCalendars(list.files, loadPackaged);
  }

  /**
   * After installing or updating the extension: data downloaded before the package was made gives way to the data in the package.
   * A catalog the student undid does not come back this way.
   */
  async function usePackaged() {
    const list = parseMeta(await loadPackaged(META_FILE));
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

  /** Stores a checked catalog. Returns how many courses changed, and how many exam slots now wait for the student. */
  async function applyCatalog(text, sha256) {
    const { feed, notice, codes, program } = await read();
    return catalog.applyShared(text, ({ before, after, changed, replaced, waiting }) => {
      const mine = [...changesForYou(codes.filter(code => !replaced.includes(code)), before, after, program), ...replacedRules(replaced), ...slotNews(waiting)];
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
  }

  /**
   * Keeps the listed calendars of the student's audience, loading only the ones that are new or changed. Returns whether there is news.
   * load: (path, file) -> Promise<string>
   */
  async function updateCalendars(files, load) {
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
      next[term] = checkCalendar(JSON.parse(await load(path, file)));
    }
    const saved = Object.entries(feed.files).filter(([path]) => CALENDAR_FILE.test(path));
    if (JSON.stringify(next) === JSON.stringify(calendars) && saved.length === Object.keys(hashes).length &&
      saved.every(([path, hash]) => hashes[path] === hash)) return false;
    const news = calendarNews(calendars, next);
    await serialized(async () => {
      const current = await read();
      const others = Object.entries(current.feed.files).filter(([path]) => !CALENDAR_FILE.test(path));
      await storage.set({
        [KEYS.academicCalendars]: next,
        [KEYS.dataFeed]: { ...current.feed, files: { ...Object.fromEntries(others), ...hashes } },
        ...(news.length ? { [KEYS.updateNotice]: addUpdate(current.notice, { calendar: news }) } : {})
      });
    });
    return news.length > 0;
  }

  /** Downloads the programs or the offering lists when they changed. The popup uses the packaged ones until then. */
  async function updateProgramData(files, path, name, clean) {
    const file = files[path];
    if (!file || (await read()).feed.files[path] === file.sha256) return;
    const value = clean(JSON.parse(await download(path, file)));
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

  /** Downloads the catalog when it changed. Returns what applyCatalog does. */
  async function updateCatalog(files, manual) {
    const file = files[CATALOG_FILE];
    const { feed } = await read();
    // An undone version stays away until a newer one is published or the student asks for it again.
    if (!file || file.sha256 === feed.files[CATALOG_FILE] || (!manual && file.sha256 === feed.undone[CATALOG_FILE])) return { changed: 0, waiting: 0 };
    const text = await download(CATALOG_FILE, file);
    return serialized(() => applyCatalog(text, file.sha256));
  }

  /** Each kind of data is updated on its own, so one bad file does not hold back the others. */
  async function run(manual) {
    const errors = [];
    const attempt = task => task().catch(error => { errors.push(error); });
    await usePackagedCalendars();
    const { files, updated, announcement } = parseMeta(decode(await fetchBytes(META_FILE)));
    let changed = 0;
    let waiting = 0;
    let calendar = false;
    // A list older than the data in use is an old copy, for example from GitHub's cache.
    if (updated >= (await read()).feed.updated) {
      await attempt(async () => { ({ changed, waiting } = await updateCatalog(files, manual)); });
      await attempt(async () => { calendar = await updateCalendars(files, download); });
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
    return { ok: true, changed, ...(waiting && { waiting }), ...(calendar && { calendar }) };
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
    async usePackaged() {
      await usePackagedCalendars();
      await serialized(usePackaged);
    },
    handles: type => Object.hasOwn(handlers, type),
    /** Answers one popup message. */
    handle: message => handlers[message.type](message).catch(error => {
      log.error?.("[CourseDecoder] Could not save:", error);
      return { ok: false };
    })
  };
}
