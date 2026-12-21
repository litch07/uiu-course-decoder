// Every write to the catalog and to My courses goes through this service, one at a time.
// It is created with its storage and network access passed in, so tests can run it directly.
import {
  auditCatalog, catalogLayers, catalogRevision, courseCode, describeChanges, findCycle, mergeCatalog, mergeEntry,
  mergeLayers, newErrors, normalizeCatalog, overrideIssues, parseJson, sameCourse, uniqueCodes, validateCatalog,
  validateCourse
} from "../shared/catalog.js";
import { normalizeClassroom } from "../shared/plan.js";
import { KEYS, LEGACY_KEYS, MESSAGES } from "../shared/storage.js";

export const SHARED_CATALOG_URL = "https://raw.githubusercontent.com/litch07/uiu-course-decoder/main/courses.json";
const MAX_CATALOG_BYTES = 2 * 1024 * 1024;

/**
 * storage: { get(keys) -> Promise<object>, set(values) -> Promise, remove(keys) -> Promise }
 * loadBundled: () -> Promise<object>         the courses.json shipped with the extension
 * fetchShared: () -> Promise<string>         the shared catalog text from GitHub
 */
export function createCatalogService({ storage, loadBundled, fetchShared, now = () => Date.now(), log = console }) {
  let queue = Promise.resolve();
  const serialized = task => {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  };

  /** Moves pre-2.0 key names to the current ones. */
  async function migrateLegacyKeys() {
    const names = Object.keys(LEGACY_KEYS);
    const stored = await storage.get([...names, ...Object.values(LEGACY_KEYS)]);
    const updates = {};
    const legacy = names.filter(name => stored[name] !== undefined);
    for (const name of legacy) {
      const target = LEGACY_KEYS[name];
      updates[target] = [...new Set([...(updates[target] || stored[target] || []), ...(stored[name] || [])])];
    }
    if (!legacy.length) return;
    await storage.set(updates);
    await storage.remove(legacy);
  }

  async function readLayers() {
    const bundled = await loadBundled();
    await migrateLegacyKeys();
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

  async function updatePlan(change) {
    const stored = await storage.get([KEYS.enrolledCourses, KEYS.classrooms]);
    const plan = uniqueCodes(stored[KEYS.enrolledCourses]);
    const classrooms = { ...(stored[KEYS.classrooms] || {}) };
    const code = typeof change.code === "string" ? courseCode(change.code) : "";

    if (Object.hasOwn(change, "classroom")) {
      const details = normalizeClassroom(change.classroom, change.section);
      if (!plan.includes(code) || !details) {
        return { ok: false, validationError: "Choose an enrolled course and enter a valid room and section." };
      }
      if (details.room || details.section) classrooms[code] = details;
      else delete classrooms[code];
      await storage.set({ [KEYS.classrooms]: classrooms });
      return { ok: true, classrooms };
    }

    if (Object.hasOwn(change, "restore")) {
      if (!Array.isArray(change.restore) || !change.restore.length) return { ok: false };
      const next = [...plan];
      for (const entry of change.restore) {
        if (typeof entry?.code !== "string" || validateCourse(entry.code, entry.code) ||
            !Number.isInteger(entry.index) || entry.index < 0) return { ok: false };
        const restored = courseCode(entry.code);
        // Keep a course (and its class details) that was added again after the removal.
        if (next.includes(restored)) continue;
        const details = normalizeClassroom(entry.classroom?.room ?? "", entry.classroom?.section ?? "");
        if (!details) return { ok: false };
        next.splice(entry.index, 0, restored);
        if (details.room || details.section) classrooms[restored] = details;
        else delete classrooms[restored];
      }
      await storage.set({ [KEYS.enrolledCourses]: next, [KEYS.classrooms]: classrooms });
      return { ok: true, enrolledCourses: next, classrooms };
    }

    const removing = change.clear || !change.enrolled;
    const removed = (change.clear ? plan : removing ? plan.filter(item => item === code) : [])
      .map(item => ({ code: item, classroom: classrooms[item] ?? null }));
    // The popup sends what it showed the student; refuse if the plan changed since.
    if (Object.hasOwn(change, "expectedRemoval") && JSON.stringify(removed) !== JSON.stringify(change.expectedRemoval)) {
      return { ok: false, planChanged: true, enrolledCourses: plan, classrooms: stored[KEYS.classrooms] || {} };
    }
    const next = change.clear ? [] : plan.filter(item => item !== code);
    if (removing) for (const entry of removed) delete classrooms[entry.code];
    else next.unshift(code);
    await storage.set({ [KEYS.enrolledCourses]: next, [KEYS.classrooms]: classrooms });
    return {
      ok: true, enrolledCourses: next, classrooms,
      removed: removed.map(entry => ({ ...entry, index: plan.indexOf(entry.code) }))
    };
  }

  async function dismissSyncResult({ result }) {
    const stored = await storage.get(KEYS.lastSyncResult);
    if (stored[KEYS.lastSyncResult] && JSON.stringify(stored[KEYS.lastSyncResult]) === JSON.stringify(result)) {
      await storage.remove(KEYS.lastSyncResult);
    }
    return { ok: true };
  }

  /** Validates a shared catalog and compares it with the current one. Throws a readable error. */
  async function reviewShared(text, layers) {
    if (new Blob([text]).size > MAX_CATALOG_BYTES) throw new Error("Remote catalog too large (exceeds 2 MB safety limit)");
    let data;
    try { data = parseJson(text); } catch { throw new Error("Invalid format: Not valid JSON"); }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid format: Not a JSON object");
    data = validateCatalog(data);

    // Compare whole catalogs, so problems that already exist (e.g. a prerequisite in Trash) do not block an update.
    const before = current(layers);
    const after = mergeCatalog(layers.bundled, data, layers.user, layers.trash, layers.deleted);
    const conflict = newErrors(before, after)[0];
    if (conflict) throw new Error("The update conflicts with your saved catalog. " + conflict.message + ".");

    const oldShared = mergeCatalog(layers.bundled, layers.remote);
    const newShared = mergeCatalog(layers.bundled, data);
    const addedCodes = [];
    const updatedCodes = [];
    const updatedDetails = {};
    for (const [code, course] of Object.entries(newShared)) {
      if (!Object.hasOwn(oldShared, code)) { addedCodes.push(code); continue; }
      const changes = describeChanges(oldShared[code], course);
      if (changes.length) {
        updatedCodes.push(code);
        updatedDetails[code] = changes.map(change => change.field);
      }
    }
    const removedCodes = Object.keys(oldShared).filter(code => !Object.hasOwn(newShared, code));
    const stats = {
      added: addedCodes.length, updated: updatedCodes.length, removed: removedCodes.length,
      addedCodes, updatedCodes, removedCodes, updatedDetails,
      total: Object.keys(data).length,
      warnings: auditCatalog(data).filter(issue => issue.severity === "warning"),
      timestamp: now()
    };
    return { data, stats };
  }

  async function checkForUpdates() {
    try {
      const text = await fetchShared();
      const stored = await storage.get(KEYS.remoteCourses);
      const layers = await readLayers();
      const { data, stats } = await reviewShared(text, layers);
      return { success: true, catalog: data, baselineRevision: JSON.stringify(stored[KEYS.remoteCourses] || {}), stats };
    } catch (error) {
      log.warn?.("[CourseDecoder] Update check failed:", error.message || error);
      return { success: false, error: error.message || "Failed to fetch remote courses" };
    }
  }

  async function applyUpdate({ catalog, baselineRevision }) {
    try {
      const stored = await storage.get(KEYS.remoteCourses);
      if (baselineRevision == null || baselineRevision !== JSON.stringify(stored[KEYS.remoteCourses] || {})) {
        throw new Error("Catalog changed since review. Check for updates again.");
      }
      const layers = await readLayers();
      const { data, stats } = await reviewShared(JSON.stringify(catalog), layers);
      layers.remote = data;
      pruneMatchingEdits(layers);
      await save(layers, {
        [KEYS.remoteCourses]: data, [KEYS.userCourses]: layers.user,
        [KEYS.lastSyncedAt]: stats.timestamp, [KEYS.lastSyncResult]: stats
      });
      return { success: true, lastSyncedAt: stats.timestamp, stats };
    } catch (error) {
      log.warn?.("[CourseDecoder] Update failed:", error.message || error);
      return { success: false, error: error.message || "Could not apply the update" };
    }
  }

  const handlers = {
    [MESSAGES.addCourses]: addCourses,
    [MESSAGES.editCourse]: editCourse,
    [MESSAGES.updateTrash]: updateTrash,
    [MESSAGES.resetCatalog]: resetCatalog,
    [MESSAGES.updatePlan]: updatePlan,
    [MESSAGES.dismissSyncResult]: dismissSyncResult,
    [MESSAGES.applyUpdate]: applyUpdate
  };

  return {
    rebuild: () => serialized(rebuild).catch(error => {
      log.error?.("[CourseDecoder] Could not build the catalog:", error);
      return { ok: false };
    }),
    checkForUpdates,
    handles: type => Object.hasOwn(handlers, type) || type === MESSAGES.checkForUpdates,
    /** Answers one popup message. */
    handle(message) {
      if (message?.type === MESSAGES.checkForUpdates) return checkForUpdates();
      const handler = handlers[message?.type];
      if (!handler) return Promise.resolve({ ok: false });
      return serialized(() => handler(message)).catch(error => {
        log.error?.("[CourseDecoder] Could not save:", error);
        return { ok: false };
      });
    }
  };
}
