// Downloads the public data files from GitHub when data/meta.json lists a new version, and undoes the last update.
import { CALENDAR_FILE, calendarChanges, checkCalendar, cleanCalendars, pickCalendar } from "../shared/academic-calendar.js";
import {
  addUpdate, answerBanner, CATALOG_FILE, changesForYou, checkFile, cleanFeed, cleanNotice, META_FILE, parseMeta, setAnnouncement
} from "../shared/data-feed.js";
import { cleanCodes, cleanRecords } from "../shared/course-records.js";
import { calendarAudience, cleanProfile } from "../shared/programs.js";
import { KEYS, MESSAGES } from "../shared/storage.js";
import { serializer } from "./serialize.js";

export const DATA_URL = "https://raw.githubusercontent.com/litch07/uiu-course-decoder/main/";

/**
 * catalog: the catalog service, which stores the course catalog
 * fetchBytes: (path, version) -> Promise<Uint8Array>   downloads one file; version is part of its checksum
 */
export function createDataUpdates({ storage, catalog, fetchBytes, now = () => Date.now(), log = console }) {
  const serialized = serializer();
  const decode = bytes => new TextDecoder().decode(bytes);

  async function read() {
    const stored = await storage.get([KEYS.dataFeed, KEYS.updateNotice, KEYS.courseRecords, KEYS.draftCourses, KEYS.studentProfile,
      KEYS.academicCalendars]);
    const records = cleanRecords(stored[KEYS.courseRecords]);
    return {
      feed: cleanFeed(stored[KEYS.dataFeed]),
      notice: cleanNotice(stored[KEYS.updateNotice]),
      codes: [...new Set([...records.order, ...cleanCodes(stored[KEYS.draftCourses])])],
      program: cleanProfile(stored[KEYS.studentProfile]).program,
      term: records.term,
      calendars: cleanCalendars(stored[KEYS.academicCalendars])
    };
  }

  const saveNotice = notice => storage.set({ [KEYS.updateNotice]: notice });

  /** Stores a checked catalog. Returns how many courses changed. */
  async function applyCatalog(text, sha256) {
    const { feed, notice, codes, program } = await read();
    const applied = await catalog.applyShared(text, ({ before, after, changed, firstUpdate }) => {
      const mine = changesForYou(codes, before, after, program);
      const { [CATALOG_FILE]: _, ...undone } = feed.undone;
      return {
        [KEYS.dataFeed]: {
          ...feed, undone,
          files: { ...feed.files, [CATALOG_FILE]: sha256 },
          previous: changed ? { ...feed.previous, [CATALOG_FILE]: feed.files[CATALOG_FILE] } : feed.previous
        },
        // Right after installing, only changes to the student's own courses are news.
        ...(mine.length || (changed && !firstUpdate) ? { [KEYS.updateNotice]: addUpdate(notice, { changed, mine }) } : {})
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
    if (JSON.stringify(next) === JSON.stringify(calendars)) return;
    await serialized(async () => {
      const current = await read();
      const others = Object.entries(current.feed.files).filter(([path]) => !CALENDAR_FILE.test(path));
      const [before, after] = [calendars, next].map(list => pickCalendar(list, current.term));
      // A new trimester, another audience or the first download is not a change to tell the student about.
      const changes = before?.term === after?.term && before?.audience === after?.audience ? calendarChanges(before, after) : [];
      await storage.set({
        [KEYS.academicCalendars]: next,
        [KEYS.dataFeed]: { ...current.feed, files: { ...Object.fromEntries(others), ...hashes } },
        ...(changes.length ? { [KEYS.updateNotice]: addUpdate(current.notice, { calendar: changes }) } : {})
      });
    });
  }

  async function run(manual) {
    const meta = parseMeta(decode(await fetchBytes(META_FILE)));
    const file = meta.files[CATALOG_FILE];
    const { feed } = await read();
    let changed = 0;
    // An undone version stays away until a newer one is published or the student asks for it again.
    if (file && file.sha256 !== feed.files[CATALOG_FILE] && (manual || file.sha256 !== feed.undone[CATALOG_FILE])) {
      const bytes = await fetchBytes(CATALOG_FILE, file.sha256.slice(0, 12));
      await checkFile(bytes, file);
      changed = await serialized(() => applyCatalog(decode(bytes), file.sha256));
    }
    await updateCalendars(meta.files);
    await serialized(async () => {
      const current = await read();
      await storage.set({
        [KEYS.dataFeed]: { ...current.feed, checkedAt: now(), error: "" },
        [KEYS.updateNotice]: setAnnouncement(current.notice, meta.announcement)
      });
    });
    return { ok: true, changed };
  }

  let running = null;

  /** Checks for new data. A check that is already running is shared. */
  function check({ manual = false } = {}) {
    return running ??= run(manual).catch(async error => {
      log.warn?.("[CourseDecoder] Update check failed:", error.message || error);
      const message = error.message || "Could not check for updates.";
      await serialized(async () => storage.set({ [KEYS.dataFeed]: { ...(await read()).feed, error: message } }));
      return { ok: false, error: message };
    }).finally(() => { running = null; });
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
    handles: type => Object.hasOwn(handlers, type),
    /** Answers one popup message. */
    handle: message => handlers[message.type](message).catch(error => {
      log.error?.("[CourseDecoder] Could not save:", error);
      return { ok: false };
    })
  };
}
