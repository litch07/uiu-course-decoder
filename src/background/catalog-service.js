// Every write to the catalog and to My courses goes through this service, one at a time.
// It is created with its storage and network access passed in, so tests can run it directly.
import {
  auditCatalog, catalogLayers, catalogRevision, courseCode, findCycle, isCourseCode, mergeCatalog,
  mergeEntry, mergeLayers, newErrors, overrideIssues, parseJson, sameCourse, validateCatalog, validateCourse
} from "../shared/catalog.js";
import { addRecords, cleanRecord, cleanRecords, normalizeSection, removeRecords } from "../shared/course-records.js";
import { changeCount, updateDiff } from "../shared/review.js";
import { cleanRoutine, IMPORT_SOURCES, mergeRoutine, parseRoutine } from "../shared/routine-import.js";
import { KEYS, MESSAGES } from "../shared/storage.js";
import { cleanCapture } from "../shared/ucam-page.js";
import { serializer } from "./serialize.js";

/**
 * storage: { get(keys) -> Promise<object>, set(values) -> Promise, remove(keys) -> Promise }
 * loadBundled: () -> Promise<object>         the courses.json shipped with the extension
 */
export function createCatalogService({ storage, loadBundled, now = () => Date.now(), log = console }) {
  const serialized = serializer();

  async function readLayers() {
    const bundled = await loadBundled();
    return catalogLayers(bundled, await storage.get([KEYS.userCourses, KEYS.remoteCourses, KEYS.trash, KEYS.deleted]));
  }

  /** Writes the merged catalog (and any changed layers) for content scripts and the popup. */
  async function save(layers, extra = {}) {
    const courses = mergeLayers(layers);
    const catalogDiagnostics = [...auditCatalog(courses), ...overrideIssues(layers.bundled, layers.remote, layers.user)];
    await storage.set({ ...extra, [KEYS.courses]: courses, [KEYS.catalogDiagnostics]: catalogDiagnostics });
    return courses;
  }

  /** Drops saved edits that now match the shared catalog exactly. Returns true when any were dropped. */
  function pruneMatchingEdits(layers) {
    const shared = mergeCatalog(layers.bundled, layers.remote);
    let pruned = false;
    for (const [code, override] of Object.entries(layers.user)) {
      if (shared[code] && sameCourse(mergeEntry(shared[code], override), shared[code])) {
        delete layers.user[code];
        pruned = true;
      }
    }
    return pruned;
  }

  async function rebuild() {
    const layers = await readLayers();
    const pruned = pruneMatchingEdits(layers);
    await save(layers, pruned ? { [KEYS.userCourses]: layers.user } : {});
    return { ok: true };
  }

  const layerUpdate = layers => ({ [KEYS.userCourses]: layers.user, [KEYS.trash]: layers.trash, [KEYS.deleted]: layers.deleted });
  const current = mergeLayers;

  async function addCourses({ entries, importBatch }) {
    if (!Array.isArray(entries) || !entries.length) return { ok: false };
    const layers = await readLayers();
    const before = current(layers);
    const codes = new Set();
    let addedCount = 0;
    for (const { code: raw, incoming, isNameOnly } of entries) {
      const code = courseCode(raw);
      const error = validateCourse(code, incoming) || (codes.has(code) ? "Duplicate normalized course code" : null);
      if (error) return { ok: false, validationError: error };
      codes.add(code);
      const existing = before[code];
      if (!existing) addedCount++;
      // A name-only import entry renames the course and keeps its other details.
      layers.user[code] = importBatch && isNameOnly && existing ? mergeEntry(existing, incoming.name)
        : importBatch ? mergeEntry(existing, incoming) : incoming;
    }
    layers.trash = layers.trash.filter(code => !codes.has(code));
    layers.deleted = layers.deleted.filter(code => !codes.has(code));
    const after = current(layers);
    if (findCycle(after)) return { ok: false, validationError: "These prerequisites create a cycle." };
    if (importBatch) {
      const invalid = newErrors(before, after, codes)[0];
      if (invalid) return { ok: false, validationError: invalid.message };
    }
    await save(layers, layerUpdate(layers));
    return { ok: true, addedCount, updatedCount: codes.size - addedCount };
  }

  async function editCourse({ code: raw, incoming, previous }) {
    const code = courseCode(raw);
    const error = validateCourse(code, incoming);
    if (error) return { ok: false, validationError: error };
    const layers = await readLayers();
    const before = current(layers);
    if (!before[code] || !sameCourse(before[code], previous)) {
      return { ok: false, validationError: "This course changed since you opened it. Reopen it before saving." };
    }
    const shared = mergeCatalog(layers.bundled, layers.remote)[code];
    const edited = mergeEntry(shared, incoming);
    if (shared && sameCourse(edited, shared)) delete layers.user[code];
    else layers.user[code] = edited;
    const after = current(layers);
    if (findCycle(after)) return { ok: false, validationError: "These prerequisites create a cycle." };
    await save(layers, layerUpdate(layers));
    return { ok: true, course: after[code] };
  }

  async function updateTrash({ action, code, codes }) {
    if (!["move", "restore", "delete"].includes(action)) return { ok: false };
    const layers = await readLayers();
    let count;
    if (action === "move") {
      const target = courseCode(code);
      if (!current(layers)[target]) return { ok: true, count: 0 };
      layers.trash.push(target);
      count = 1;
    } else {
      const targets = new Set((codes || [code]).map(courseCode));
      const selected = layers.trash.filter(item => targets.has(item));
      count = selected.length;
      if (!count) return { ok: true, count };
      layers.trash = layers.trash.filter(item => !targets.has(item));
      if (action === "delete") {
        for (const item of selected) delete layers.user[item];
        layers.deleted = [...new Set([...layers.deleted, ...selected])];
      }
    }
    await save(layers, layerUpdate(layers));
    return { ok: true, count };
  }

  async function resetCatalog({ revision, revertedCodes = [] }) {
    const layers = await readLayers();
    if (revision !== catalogRevision(layers)) {
      return { ok: false, validationError: "Catalog changed since review. Review the reset again." };
    }
    const shared = mergeCatalog(layers.bundled, layers.remote);
    const inShared = item => Object.hasOwn(shared, item);
    for (const item of [...layers.trash, ...layers.deleted, ...revertedCodes]) if (inShared(item)) delete layers.user[item];
    layers.trash = layers.trash.filter(item => !inShared(item));
    layers.deleted = layers.deleted.filter(item => !inShared(item));
    await save(layers, layerUpdate(layers));
    return { ok: true };
  }

  const readRecords = async () => cleanRecords((await storage.get(KEYS.courseRecords))[KEYS.courseRecords]);

  /** entries: [{ code, record?, index? }] */
  async function addToMyCourses({ entries }) {
    if (!Array.isArray(entries) || !entries.length || !entries.every(entry => isCourseCode(entry?.code))) return { ok: false };
    await storage.set({ [KEYS.courseRecords]: addRecords(await readRecords(), entries) });
    return { ok: true };
  }

  async function removeFromMyCourses({ codes }) {
    const { records, removed } = removeRecords(await readRecords(), codes);
    if (removed.length) await storage.set({ [KEYS.courseRecords]: records });
    return { ok: true, removed };
  }

  async function saveMyCourse({ code: raw, record }) {
    const code = courseCode(raw);
    const records = await readRecords();
    if (!Object.hasOwn(records.courses, code)) return { ok: false, validationError: code + " is no longer in My courses." };
    if (normalizeSection(record?.section) === null) return { ok: false, validationError: "Enter a valid section." };
    records.courses[code] = cleanRecord(record);
    await storage.set({ [KEYS.courseRecords]: records });
    return { ok: true };
  }

  /** Joins a class routine with My courses. `previous` can be passed to restoreRecords to undo it. */
  async function importRoutine({ routine, source, removeMissing }) {
    const clean = cleanRoutine(routine);
    if (!clean.courses.length || !IMPORT_SOURCES.includes(source)) return { ok: false };
    const previous = await readRecords();
    const { records } = mergeRoutine(previous, clean, { source, removeMissing: removeMissing === true, now: now() });
    await storage.set({ [KEYS.courseRecords]: records });
    return { ok: true, previous };
  }

  /** Keeps a schedule captured on UCAM until the student reviews it in the popup. */
  async function saveCapture({ capture }) {
    const clean = cleanCapture(capture);
    if (!clean || !parseRoutine(clean.text)) return { ok: false };
    await storage.set({ [KEYS.pendingImport]: clean });
    return { ok: true };
  }

  async function restoreRecords({ records }) {
    await storage.set({ [KEYS.courseRecords]: cleanRecords(records) });
    return { ok: true };
  }

  /** Checks a shared catalog against the saved one. Returns the clean catalog or throws a readable error. */
  function checkShared(text, layers) {
    let data;
    try { data = parseJson(text); } catch { throw new Error("The downloaded catalog is not valid JSON."); }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("The downloaded catalog is not in the expected format.");
    data = validateCatalog(data);
    refuseNewErrors(layers, { ...layers, remote: data });
    return data;
  }

  /** Compares whole catalogs, so problems that already exist (e.g. a prerequisite in Trash) do not block a change. */
  function refuseNewErrors(layers, next) {
    const conflict = newErrors(current(layers), current(next))[0];
    if (conflict) throw new Error("The course data conflicts with your saved catalog. " + conflict.message + ".");
  }

  /**
   * Replaces the shared catalog and keeps a copy of the old one for undoShared. Local edits stay on top.
   * extra({ before, after, changed, firstUpdate }) returns more values to store in the same write.
   */
  async function applyShared(text, extra) {
    const layers = await readLayers();
    const data = checkShared(text, layers);
    const next = { ...layers, remote: data, user: { ...layers.user } };
    pruneMatchingEdits(next);
    const diff = updateDiff(layers.bundled, layers.remote, data);
    const changed = changeCount(diff);
    const dropped = Object.entries(layers.user).filter(([code]) => !Object.hasOwn(next.user, code));
    const backup = {
      remote: layers.remote, edits: Object.fromEntries(dropped), appliedAt: now(),
      added: diff.toAdd.length, updated: diff.toUpdate.length, removed: diff.toRemove.length
    };
    await save(next, {
      [KEYS.remoteCourses]: data, [KEYS.userCourses]: next.user,
      ...(changed ? { [KEYS.catalogBackup]: backup } : {}),
      ...extra({ before: current(layers), after: current(next), changed, firstUpdate: !Object.keys(layers.remote).length })
    });
    return { changed };
  }

  /** Puts back the shared catalog from before the last update, with the edits that update made unnecessary. */
  async function undoShared(extra) {
    const backup = (await storage.get(KEYS.catalogBackup))[KEYS.catalogBackup];
    if (!backup) return { ok: false, validationError: "There is no update to undo." };
    const layers = await readLayers();
    const next = { ...layers, remote: backup.remote, user: { ...backup.edits, ...layers.user } };
    try { refuseNewErrors(layers, next); } catch (error) { return { ok: false, validationError: error.message }; }
    await save(next, { [KEYS.remoteCourses]: next.remote, [KEYS.userCourses]: next.user, [KEYS.catalogBackup]: null, ...extra });
    return { ok: true };
  }

  const handlers = {
    [MESSAGES.addCourses]: addCourses,
    [MESSAGES.editCourse]: editCourse,
    [MESSAGES.updateTrash]: updateTrash,
    [MESSAGES.resetCatalog]: resetCatalog,
    [MESSAGES.addRecords]: addToMyCourses,
    [MESSAGES.removeRecords]: removeFromMyCourses,
    [MESSAGES.saveRecord]: saveMyCourse,
    [MESSAGES.importRoutine]: importRoutine,
    [MESSAGES.restoreRecords]: restoreRecords,
    [MESSAGES.saveCapture]: saveCapture
  };

  return {
    rebuild: () => serialized(rebuild).catch(error => {
      log.error?.("[CourseDecoder] Could not build the catalog:", error);
      return { ok: false };
    }),
    applyShared: (text, extra) => serialized(() => applyShared(text, extra)),
    undoShared: extra => serialized(() => undoShared(extra)),
    handles: type => Object.hasOwn(handlers, type),
    /** Answers one popup message. */
    handle(message) {
      const handler = handlers[message?.type];
      if (!handler) return Promise.resolve({ ok: false });
      return serialized(() => handler(message)).catch(error => {
        log.error?.("[CourseDecoder] Could not save:", error);
        return { ok: false };
      });
    }
  };
}
