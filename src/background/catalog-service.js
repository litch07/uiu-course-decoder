// Every write to the catalog and to My courses goes through this service, one at a time.
// It is created with its storage and network access passed in, so tests can run it directly.
import { restorePlan } from "../shared/backup.js";
import {
  anyCycle, auditCatalog, catalogLayers, catalogRevision, courseCode, cycleText, fitEdits, isCourseCode, mergeCatalog, mergeEntry,
  mergeLayers, newErrors, overrideIssues, parseJson, sameCourse, sharedCatalog, validateCatalog, validateCourse, withSharedRules
} from "../shared/catalog.js";
import { addRecords, cleanRecord, cleanRecords, normalizeSection, removeRecords } from "../shared/course-records.js";
import { cleanExams, examsLost } from "../shared/exam-records.js";
import { changeProfile } from "../shared/programs.js";
import { cleanAcademicRecord, cleanResults, RECORD_SOURCES } from "../shared/record.js";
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

  const readLayers = async () =>
    catalogLayers(await loadBundled(), await storage.get([KEYS.userCourses, KEYS.remoteCourses, KEYS.trash, KEYS.deleted]));

  /** Writes the merged catalog (and any changed layers) for content scripts and the popup. */
  async function save(layers, extra = {}) {
    const courses = mergeLayers(layers);
    const catalogDiagnostics = [...auditCatalog(courses), ...overrideIssues(layers.shared, layers.user)];
    await storage.set({ ...extra, [KEYS.courses]: courses, [KEYS.catalogDiagnostics]: catalogDiagnostics });
    return courses;
  }

  /**
   * Makes the student's edits fit the shared catalog: prerequisites that would go in a circle are replaced, see fitEdits, and
   * edits that match the shared course are dropped. Returns { layers, replaced: [code] }.
   */
  function fit(layers) {
    const { user, replaced } = fitEdits(mergeCatalog(layers.shared, {}, [], layers.deleted), layers.user);
    const kept = Object.entries(user).filter(([code, edit]) =>
      !layers.shared[code] || !sameCourse(mergeEntry(layers.shared[code], edit), layers.shared[code]));
    return { layers: { ...layers, user: Object.fromEntries(kept) }, replaced };
  }

  async function rebuild() {
    const { layers } = fit(await readLayers());
    await save(layers, { [KEYS.userCourses]: layers.user });
    return { ok: true };
  }

  const layerUpdate = layers => ({ [KEYS.userCourses]: layers.user, [KEYS.trash]: layers.trash, [KEYS.deleted]: layers.deleted });
  const current = mergeLayers;
  /** Courses in Trash count too, so they can always be restored. */
  const findCircle = layers => anyCycle(mergeCatalog(layers.shared, layers.user, [], layers.deleted));

  /** importBatch: courses that are already there are updated. Without it they are refused. */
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
      if (existing && !importBatch) return { ok: false, validationError: code + " is already in your catalog. Open it there to change it." };
      if (!importBatch && layers.trash.includes(code)) return { ok: false, validationError: code + " is in Trash. Restore it from there." };
      if (!existing) addedCount++;
      // A name-only import entry renames the course and keeps its other details.
      layers.user[code] = mergeEntry(existing, isNameOnly && existing ? incoming.name : incoming);
    }
    layers.trash = layers.trash.filter(code => !codes.has(code));
    layers.deleted = layers.deleted.filter(code => !codes.has(code));
    const circle = findCircle(layers);
    if (circle) return { ok: false, validationError: cycleText(circle) };
    if (importBatch) {
      const invalid = newErrors(before, current(layers), codes)[0];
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
    const shared = layers.shared[code];
    const edited = mergeEntry(shared, incoming);
    if (shared && sameCourse(edited, shared)) delete layers.user[code];
    else layers.user[code] = edited;
    const circle = findCircle(layers);
    if (circle) return { ok: false, validationError: cycleText(circle) };
    const courses = await save(layers, layerUpdate(layers));
    return { ok: true, course: courses[code] };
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
    const inShared = item => Object.hasOwn(layers.shared, item);
    for (const item of [...layers.trash, ...layers.deleted, ...revertedCodes]) if (inShared(item)) delete layers.user[item];
    layers.trash = layers.trash.filter(item => !inShared(item));
    layers.deleted = layers.deleted.filter(item => !inShared(item));
    const { layers: next } = fit(layers);
    await save(next, layerUpdate(next));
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

  /** Keeps what was captured on UCAM until the student reviews it in the popup. */
  async function saveCapture({ capture }) {
    const clean = cleanCapture(capture);
    if (!clean || (!clean.kind && !parseRoutine(clean.text))) return { ok: false };
    await storage.set({ [KEYS.pendingImport]: clean });
    return { ok: true };
  }

  /**
   * Replaces the saved exams, so finals take the place of mid-terms. When a saved exam that is still to come would be lost,
   * nothing is saved and `lost` names it, see examsLost. Then `missing` says what the student wants: "keep" or "remove".
   */
  async function saveExams({ records, missing }) {
    const clean = cleanExams({ ...records, savedAt: now() });
    if (!clean.exams.length) return { ok: false };
    const saved = cleanExams((await storage.get(KEYS.examRecords))[KEYS.examRecords]);
    const { exams, sameSitting } = examsLost(saved, clean, new Date(now()));
    const keep = missing === "keep" && sameSitting;
    if (exams.length && !keep && missing !== "remove") {
      return { ok: false, lost: { exams: exams.map(({ code, date }) => ({ code, date })), sameSitting, kind: saved.kind } };
    }
    await storage.set({ [KEYS.examRecords]: keep
      ? cleanExams({ ...clean, term: clean.term || saved.term, kind: clean.kind || saved.kind, exams: [...clean.exams, ...exams] }) : clean });
    return { ok: true };
  }

  const readAcademicRecord = async () => cleanAcademicRecord((await storage.get(KEYS.academicRecord))[KEYS.academicRecord]);

  /** Replaces the saved results. Courses marked by hand stay. profile: the program and batch, when the student wants them saved. */
  async function saveResults({ results, source, profile }) {
    const clean = cleanResults(results);
    if (!clean || !RECORD_SOURCES.includes(source)) return { ok: false };
    const { marked } = await readAcademicRecord();
    const saved = (await storage.get(KEYS.studentProfile))[KEYS.studentProfile];
    await storage.set({ [KEYS.academicRecord]: cleanAcademicRecord({ ...clean, source, loadedAt: now(), marked }),
      ...(profile ? { [KEYS.studentProfile]: changeProfile(saved, profile) } : {}) });
    return { ok: true };
  }

  /** Marks a course as done, or takes the mark away. */
  async function markDone({ code: raw, done }) {
    if (!isCourseCode(raw ?? "")) return { ok: false };
    const code = courseCode(raw);
    const record = await readAcademicRecord();
    const marked = record.marked.filter(item => item !== code);
    await storage.set({ [KEYS.academicRecord]: { ...record, marked: done === true ? [...marked, code] : marked } });
    return { ok: true };
  }

  /**
   * Puts back what a backup file holds and builds the catalog again. exact: also removes what restorePlan would keep, for Undo.
   * replaced: the courses whose prerequisites in the backup do not fit the shared catalog any more, see fit.
   */
  async function restoreBackup({ data, exact }) {
    const { set, remove } = restorePlan(data, exact === true);
    if (!Object.keys(set).length) return { ok: false };
    const { shared } = await readLayers();
    const { layers, replaced } = fit({ shared, user: set[KEYS.userCourses] ?? {}, trash: set[KEYS.trash] ?? [], deleted: set[KEYS.deleted] ?? [] });
    // Written before anything is removed, so an interrupted restore loses nothing.
    await save(layers, { ...set, ...layerUpdate(layers) });
    await storage.remove(remove.filter(key => !Object.hasOwn(layerUpdate(layers), key)));
    return { ok: true, replaced };
  }

  async function restoreRecords({ records }) {
    await storage.set({ [KEYS.courseRecords]: cleanRecords(records) });
    return { ok: true };
  }

  /** A downloaded catalog, or an error the student can read. */
  function readShared(text) {
    let data;
    try { data = parseJson(text); } catch { throw new Error("The downloaded catalog is not valid JSON."); }
    if (!data || typeof data !== "object" || Array.isArray(data) || !Object.keys(data).length) {
      throw new Error("The downloaded catalog is not in the expected format.");
    }
    return validateCatalog(data);
  }

  /**
   * Replaces the shared catalog and keeps a copy of the old one for undoShared. The student's edits stay on top, see fit.
   * extra({ before, after, changed, replaced }) returns more values to store in the same write.
   */
  async function applyShared(text, extra) {
    const data = readShared(text);
    const layers = await readLayers();
    const { layers: next, replaced } = fit({ ...layers, shared: data });
    const diff = updateDiff(layers.shared, data);
    const changed = changeCount(diff);
    const { [KEYS.remoteCourses]: remote = {} } = await storage.get(KEYS.remoteCourses);
    const backup = {
      remote, edits: Object.fromEntries(Object.entries(layers.user).filter(([code]) => replaced.includes(code) || !Object.hasOwn(next.user, code))),
      appliedAt: now(), added: diff.toAdd.length, updated: diff.toUpdate.length, removed: diff.toRemove.length
    };
    await save(next, {
      [KEYS.remoteCourses]: data, [KEYS.userCourses]: next.user,
      ...(changed ? { [KEYS.catalogBackup]: backup } : {}),
      ...extra({ before: current(layers), after: current(next), changed, replaced })
    });
    return { changed };
  }

  /** Puts back the shared catalog from before the last update, with the edits that update dropped or changed. */
  async function undoShared(extra) {
    const backup = (await storage.get(KEYS.catalogBackup))[KEYS.catalogBackup];
    if (!backup) return { ok: false, validationError: "There is no update to undo." };
    const layers = await readLayers();
    // An edit the student made after the update stays.
    const untouched = ([code, edit]) => !Object.hasOwn(layers.user, code) || sameCourse(layers.user[code], withSharedRules(edit, layers.shared[code]));
    const next = { ...layers, shared: sharedCatalog(await loadBundled(), backup.remote),
      user: { ...layers.user, ...Object.fromEntries(Object.entries(backup.edits).filter(untouched)) } };
    const circle = findCircle(next);
    if (circle) return { ok: false, validationError: "Undo does not fit your own courses. " + cycleText(circle) };
    await save(next, { [KEYS.remoteCourses]: backup.remote, [KEYS.userCourses]: next.user, [KEYS.catalogBackup]: null, ...extra });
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
    [MESSAGES.saveCapture]: saveCapture,
    [MESSAGES.saveExams]: saveExams,
    [MESSAGES.saveResults]: saveResults,
    [MESSAGES.markDone]: markDone,
    [MESSAGES.restoreBackup]: restoreBackup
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
