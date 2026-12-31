// Every write to the catalog and to My courses goes through this service, one at a time.
// It is created with its storage and network access passed in, so tests can run it directly.
import { restorePlan, sheetWithoutStudent } from "../shared/backup.js";
import {
  anyCycle, auditCatalog, baseExam, canUseCatalogSlot, catalogLayers, catalogRevision, cleanAliases, cleanLiveExams, courseCode, currentLive, cycleText, examPair, fitEdits,
  isCourseCode, mergeCatalog, mergeEntry, mergeLayers, newErrors, overrideIssues, pendingExamOverrides, parseJson, sameCourse, samePair, sharedCatalog, validateCatalog,
  validateCourse, withExam, withSharedRules
} from "../shared/catalog.js";
import { addRecords, cleanRecord, cleanRecords, normalizeSection, removeRecords } from "../shared/course-records.js";
import { cleanPlan, cleanTaken, mergeTaken } from "../shared/course-plan.js";
import { slotChanges, takeSlots } from "../shared/exam-check.js";
import { cleanExams, examTotal, mergeExams, withoutExams } from "../shared/exam-records.js";
import { classesStep, examsStep, planStep, resultsStep } from "../shared/page-save.js";
import { changeProfile, cleanProfile } from "../shared/programs.js";
import { cleanAcademicRecord, cleanResults, cleanStudent, isPass, openMarks, RECORD_SOURCES, withMarks } from "../shared/record.js";
import { changeCount, updateDiff } from "../shared/review.js";
import { cleanRoutine, IMPORT_SOURCES, mergeRoutine, missedRows, parseRoutine } from "../shared/routine-import.js";
import { KEYS, MESSAGES, UNDO_KEY } from "../shared/storage.js";
import { isTerm, plannedTerm } from "../shared/term.js";
import { cleanCapture } from "../shared/ucam-page.js";
import { serializer } from "./serialize.js";

/**
 * storage: { get(keys) -> Promise<object>, set(values) -> Promise, remove(keys) -> Promise }
 * session: the same for data that is gone when the browser closes and that no page can read
 * loadBundled: () -> Promise<object>         the courses.json shipped with the extension
 * loadAliases: () -> Promise<object>         the old course codes shipped with it
 */
export function createCatalogService({ storage, session, loadBundled, loadAliases, now = () => Date.now(), log = console }) {
  const serialized = serializer();

  const readLayers = async () =>
    catalogLayers(await loadBundled(), await storage.get([KEYS.userCourses, KEYS.remoteCourses, KEYS.trash, KEYS.deleted, KEYS.liveExams]));

  /** Writes the merged catalog (and any changed layers) for content scripts and the popup. */
  async function save(layers, extra = {}) {
    const courses = mergeLayers(layers);
    const catalogDiagnostics = [...auditCatalog(courses), ...overrideIssues(layers.shared, layers.user)];
    await storage.set({ ...extra, [KEYS.courses]: courses, [KEYS.catalogDiagnostics]: catalogDiagnostics });
    return courses;
  }

  /**
   * Makes the student's edits fit the shared catalog: prerequisites that would go in a circle are replaced, see fitEdits, and
   * edits that match the shared course are dropped, and so are slots from UCAM that no longer fit, see currentLive. Returns { layers, replaced: [code] }.
   */
  function fit(layers) {
    const { user, replaced } = fitEdits(mergeCatalog(layers.shared, {}, [], layers.deleted), layers.user);
    const kept = Object.entries(user).filter(([code, edit]) =>
      !layers.shared[code] || !sameCourse(mergeEntry(layers.shared[code], edit), layers.shared[code]));
    const next = { ...layers, user: Object.fromEntries(kept) };
    return { layers: { ...next, live: currentLive(next) }, replaced };
  }

  async function rebuild() {
    const { layers } = fit(await readLayers());
    await save(layers, { [KEYS.userCourses]: layers.user, ...liveUpdate(layers) });
    return { ok: true };
  }

  const liveUpdate = ({ live }) => ({ [KEYS.liveExams]: Object.keys(live.slots).length ? live : null });
  const layerUpdate = layers => ({
    [KEYS.userCourses]: layers.user, [KEYS.trash]: layers.trash, [KEYS.deleted]: layers.deleted, ...liveUpdate(layers)
  });
  const current = mergeLayers;
  /** Courses in Trash count too, so they can always be restored. */
  const findCircle = layers => anyCycle(mergeCatalog(layers.shared, layers.user, [], layers.deleted));

  /** A course the student saves. A slot from UCAM in it is not theirs, so it stays in its own layer; one they typed takes its place. */
  function ownCourse(layers, code, course) {
    const taken = layers.live.slots[code];
    if (!taken) return course;
    if (samePair(examPair(course), taken.now)) return withExam(course, taken.own ?? taken.was);
    delete layers.live.slots[code];
    return course;
  }

  /** importBatch: courses that are already there are updated, and the answer has the id for Undo. Without it they are refused. */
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
      layers.user[code] = ownCourse(layers, code, mergeEntry(existing, isNameOnly && existing ? incoming.name : incoming));
    }
    layers.trash = layers.trash.filter(code => !codes.has(code));
    layers.deleted = layers.deleted.filter(code => !codes.has(code));
    const circle = findCircle(layers);
    if (circle) return { ok: false, validationError: cycleText(circle) };
    if (importBatch) {
      const invalid = newErrors(before, current(layers), codes)[0];
      if (invalid) return { ok: false, validationError: invalid.message };
    }
    const counts = { addedCount, updatedCount: codes.size - addedCount };
    if (importBatch) return { ok: true, ...counts, undo: await saveWithUndo("courses", layerUpdate(layers), values => save(layers, values)) };
    await save(layers, layerUpdate(layers));
    return { ok: true, ...counts };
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
    const edited = ownCourse(layers, code, mergeEntry(shared, incoming));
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

  /**
   * Takes over exam slots from UCAM's exam routines. changes: from the check, or a part of them.
   * One for a course whose exam the student edited needs own: true, which says that they chose it.
   */
  async function saveExamSlots({ term, changes }) {
    const layers = await readLayers();
    const slots = (Array.isArray(changes) ? changes : []).filter(change => isCourseCode(change?.code ?? "") && Array.isArray(change.now))
      .map(({ code, now: [examDay, examSlot] }) => [courseCode(code), examPair({ examDay, examSlot })]).filter(([, [examDay]]) => examDay);
    if (!slots.length || !isTerm(term)) return { ok: false };
    // Compared again, because the catalog can have changed since the check.
    const chosen = new Set(changes.filter(change => change?.own === true).map(({ code }) => courseCode(code)));
    const wanted = slotChanges(slots, layers).filter(({ code, own }) => !own || chosen.has(code));
    if (!wanted.length) return { ok: true, codes: [] };
    for (const { code, own } of wanted) if (own) clearPersonalSlot(layers, code);
    const next = { ...layers, live: takeSlots(layers, wanted, term, now()) };
    await saveExamData(next);
    return { ok: true, codes: wanted.map(({ code }) => code) };
  }

  async function revertExamSlots({ code }) {
    const layers = await readLayers();
    const live = { ...layers.live, slots: { ...layers.live.slots } };
    if (code !== undefined) {
      if (!isCourseCode(code ?? "")) return { ok: false };
      delete live.slots[courseCode(code)];
    } else {
      for (const key of Object.keys(pendingExamOverrides(layers.live).slots)) delete live.slots[key];
    }
    const next = { ...layers, live };
    await save(next, liveUpdate(next));
    return { ok: true };
  }

  async function useCatalogSlot({ code: raw }) {
    if (!isCourseCode(raw ?? "")) return { ok: false };
    const code = courseCode(raw);
    const layers = await readLayers();
    if (!canUseCatalogSlot(layers, code)) return {
      ok: false, validationError: "The exam slot changed. Check the current slots before clearing your edit."
    };
    clearPersonalSlot(layers, code);
    delete layers.live.slots[code];
    await saveExamData(layers);
    return { ok: true };
  }

  function clearPersonalSlot({ shared, user }, code) {
    if (!Object.hasOwn(user, code) || typeof user[code] === "string") return;
    const edit = { ...user[code] };
    delete edit.examDay;
    delete edit.examSlot;
    if (shared[code] && sameCourse(mergeEntry(shared[code], edit), shared[code])) delete user[code];
    else user[code] = edit;
  }

  const saveExamData = layers => save(layers, { [KEYS.userCourses]: layers.user, ...liveUpdate(layers) });

  const readPlan = async () => cleanPlan((await storage.get(KEYS.draftCourses))[KEYS.draftCourses]);
  const readExams = async () => cleanExams((await storage.get(KEYS.examRecords))[KEYS.examRecords]);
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

  /**
   * Stores the values of one save and keeps what they replace, so undoSave can put it back. kind: "classes", "plan", "results",
   * "exams" or "courses"; each keeps its last save. write: how the values are stored. Returns the id to undo it with, or "" when the browser could not keep the old data.
   */
  async function saveWithUndo(kind, values, write = changed => storage.set(changed)) {
    const keys = Object.keys(values);
    const before = await storage.get(keys);
    await write(values);
    try {
      const id = kind + "-" + now() + "-" + Math.random().toString(36).slice(2, 8);
      const { [UNDO_KEY]: undos } = await session.get(UNDO_KEY);
      await session.set({ [UNDO_KEY]: { ...undos, [kind]: { id, keys, before, after: await storage.get(keys) } } });
      return id;
    } catch (error) {
      log.error?.("[CourseDecoder] Could not keep the earlier data for Undo:", error);
      return "";
    }
  }

  /** Changes a part of the last save, so that its Undo still brings back what was there before it. Returns the id of that Undo, or "". */
  async function amend(kind, values) {
    const { [UNDO_KEY]: undos = {} } = await session.get(UNDO_KEY);
    const last = await findUndo(undos[kind]?.id);
    // What the last save changed already keeps its earlier value, also when there was none.
    const old = await storage.get(Object.keys(values).filter(key => !last?.keys.includes(key)));
    await storage.set(values);
    if (!last) return "";
    const keys = [...new Set([...last.keys, ...Object.keys(values)])];
    await session.set({ [UNDO_KEY]: { ...undos, [kind]: { id: undos[kind].id, keys, before: { ...old, ...last.before }, after: await storage.get(keys) } } });
    return undos[kind].id;
  }

  /** The kept save with this id, as long as nothing it stored was changed since: Undo never erases something newer. */
  async function findUndo(id) {
    const { [UNDO_KEY]: undos = {} } = await session.get(UNDO_KEY);
    const kind = Object.keys(undos).find(name => undos[name].id === id);
    if (!id || !kind) return null;
    const { keys, before, after } = undos[kind];
    const current = await storage.get(keys);
    return keys.every(key => JSON.stringify(current[key]) === JSON.stringify(after[key])) ? { undos, kind, keys, before } : null;
  }

  const canUndo = async ({ id }) => ({ ok: !!await findUndo(id) });

  async function undoSave({ id }) {
    const found = await findUndo(id);
    if (!found) return { ok: false, changed: true };
    const { undos, kind, keys, before } = found;
    if (Object.keys(before).length) await storage.set(before);
    await storage.remove(keys.filter(key => !Object.hasOwn(before, key)));
    delete undos[kind];
    await session.set({ [UNDO_KEY]: undos });
    if (kind === "courses") await rebuild();
    return { ok: true, kind };
  }

  /** Joins a class routine with My courses. The saved exam of a course that leaves goes with it, as when one is removed by hand. */
  async function importRoutine({ routine, source, removeMissing }) {
    const clean = cleanRoutine(routine);
    if (!clean.courses.length || !IMPORT_SOURCES.includes(source)) return { ok: false };
    const exams = await readExams();
    const { records, missing, replaces } = mergeRoutine(await readRecords(), clean, { source, removeMissing: removeMissing === true, now: now() });
    const left = withoutExams(exams, removeMissing === true && !replaces ? missing : []);
    return { ok: true, undo: await saveWithUndo("classes", { [KEYS.courseRecords]: records,
      ...(examTotal(left) < examTotal(exams) ? { [KEYS.examRecords]: left } : {}) }) };
  }

  /** Joins the courses taken in UCAM with My plan. */
  async function savePlan({ taken, removeMissing }) {
    const clean = cleanTaken(taken);
    if (!clean) return { ok: false };
    const { plan } = mergeTaken(await readPlan(), clean, { removeMissing: removeMissing === true });
    return { ok: true, undo: await saveWithUndo("plan", { [KEYS.draftCourses]: plan }) };
  }

  /** Saves the exams of the review page. */
  async function saveExams({ records, removeMissing }) {
    const at = now();
    const clean = cleanExams({ ...records, savedAt: at });
    if (!clean.exams.length) return { ok: false };
    return { ok: true, undo: await saveWithUndo("exams", { [KEYS.examRecords]: mergeExams(await readExams(), clean, { removeMissing: removeMissing === true, now: new Date(at) }).records }) };
  }

  /** Keeps what was read on UCAM or the exam site until the student reviews it in the popup. */
  async function saveCapture({ capture }) {
    const clean = cleanCapture(capture);
    if (!clean || (!clean.kind && !parseRoutine(clean.text))) return { ok: false };
    await storage.set({ [KEYS.pendingImport]: clean });
    return { ok: true };
  }

  /** What saving a captured page does, see page-save.js. */
  async function readStep(capture, answer) {
    const clean = cleanCapture(capture);
    if (!clean) return null;
    if (clean.kind === "exams") return examsStep({ saved: await readExams(), found: clean, now: now() }, answer);
    if (clean.kind === "plan") {
      // Without a trimester on the page, pre-advising is for the one after this.
      return planStep({ saved: await readPlan(), taken: { ...clean, term: clean.term || plannedTerm("", new Date(now())) } }, answer);
    }
    if (clean.kind === "results") {
      const stored = await storage.get([KEYS.studentProfile, KEYS.studentDetails, KEYS.courses]);
      return resultsStep({ student: stored[KEYS.studentDetails] === false ? false : cleanStudent(stored[KEYS.studentDetails]), saved: await readAcademicRecord(), found: clean, profile: cleanProfile(stored[KEYS.studentProfile]),
        catalog: stored[KEYS.courses] ?? {}, aliases: cleanAliases(await loadAliases()), now: now() }, answer);
    }
    const routine = parseRoutine(clean.text, clean);
    return routine && classesStep({ saved: await readRecords(), routine, missed: missedRows(clean.text, routine), exams: await readExams(), now: now() }, answer);
  }

  /**
   * A press on a save button on a page of UIU: { strip } says what happened or asks something.
   */
  async function savePage({ capture, answer }) {
    const step = await readStep(capture, answer);
    if (!step) return { ok: false, empty: true };
    if (!step.values) return { ok: true, strip: step.strip };
    const undo = await (step.amends ? amend : saveWithUndo)(capture.kind ?? "classes", step.values);
    // An older capture of the same page that still waits for a review is over now.
    const { [KEYS.pendingImport]: waiting } = await storage.get(KEYS.pendingImport);
    if (waiting && waiting.kind === capture.kind) await storage.set({ [KEYS.pendingImport]: null });
    return { ok: true, saved: true, undo, strip: step.done(undo) };
  }

  const readAcademicRecord = async () => cleanAcademicRecord((await storage.get(KEYS.academicRecord))[KEYS.academicRecord]);

  /** Replaces the saved results. Courses marked by hand stay while the results do not have them, unless dropMarks is set. profile: the program and batch, when the student wants them saved. student: the name and ID from UCAM, or false when the student leaves them out, which also removes the saved ones. */
  async function saveResults({ results, source, profile, student, dropMarks }) {
    const clean = cleanResults(results);
    if (!clean || !RECORD_SOURCES.includes(source)) return { ok: false };
    const before = await readAcademicRecord();
    const { [KEYS.courses]: catalog = {} } = await storage.get(KEYS.courses);
    const marks = dropMarks === true ? [] : openMarks(before, clean.attempts, catalog, cleanAliases(await loadAliases()));
    const details = student === false ? false : cleanStudent(student);
    const saved = (await storage.get(KEYS.studentProfile))[KEYS.studentProfile];
    return { ok: true, undo: await saveWithUndo("results", { [KEYS.academicRecord]: withMarks({ ...clean, source, loadedAt: now() }, before, marks),
      ...(source === "ucam" && (details || student === false) ? { [KEYS.studentDetails]: details } : {}),
      ...(profile ? { [KEYS.studentProfile]: changeProfile(saved, profile) } : {}) }) };
  }

  /** Marks a course as done, with a grade when the student gives one, or takes the mark away. */
  async function markDone({ code: raw, done, grade }) {
    if (!isCourseCode(raw ?? "")) return { ok: false };
    const code = courseCode(raw);
    const record = await readAcademicRecord();
    const { [code]: old, ...grades } = record.markedGrades ?? {};
    const marked = done !== true ? record.marked.filter(item => item !== code) : record.marked.includes(code) ? record.marked : [...record.marked, code];
    if (done === true && isPass(grade)) grades[code] = grade;
    await storage.set({ [KEYS.academicRecord]: cleanAcademicRecord({ ...record, marked, markedGrades: grades }) });
    return { ok: true };
  }

  /**
   * Puts back what a backup file holds and builds the catalog again. exact: also removes what restorePlan would keep, for Undo.
   * The name and ID saved here never stay beside restored results. personal: puts them back, for Undo, as { student, sheet }.
   * replaced: the courses whose prerequisites in the backup do not fit the shared catalog any more, see fit.
   */
  async function restoreBackup({ data, exact, personal }) {
    const { set, remove } = restorePlan(data, exact === true);
    if (!Object.keys(set).length && exact !== true) return { ok: false };
    const own = exact === true ? personal && { [KEYS.studentDetails]: personal.student ?? null, [KEYS.advisingSheet]: personal.sheet ?? null }
      : set[KEYS.academicRecord] && { [KEYS.studentDetails]: null, [KEYS.advisingSheet]: sheetWithoutStudent((await storage.get(KEYS.advisingSheet))[KEYS.advisingSheet]) };
    const { shared, live } = await readLayers();
    const { layers, replaced } = fit({ shared, live, user: set[KEYS.userCourses] ?? {}, trash: set[KEYS.trash] ?? [], deleted: set[KEYS.deleted] ?? [] });
    // Written before anything is removed, so an interrupted restore loses nothing.
    await save(layers, { ...set, ...own, ...layerUpdate(layers) });
    await storage.remove(remove.filter(key => !Object.hasOwn(layerUpdate(layers), key)));
    return { ok: true, replaced };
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
   * Replaces the shared catalog and keeps a copy for undoShared. A manual catalog update can resolve conflicting exam edits.
   * extra({ before, after, changed, replaced }) returns more values to store in the same write.
   */
  async function applyShared(text, extra, { manual = false } = {}) {
    const data = readShared(text);
    const layers = await readLayers();
    const diff = updateDiff(layers.shared, data);
    const changed = changeCount(diff);
    const candidate = { ...layers, shared: data, user: { ...layers.user },
      live: { ...layers.live, slots: { ...layers.live.slots } } };
    const examEdits = {};
    if (manual && changed) for (const code of Object.keys(data)) {
      const published = examPair(data[code]);
      const pending = layers.live.slots[code];
      const slotChanged = !samePair(published, examPair(layers.shared[code]));
      const resolvesOverride = pending && samePair(published, pending.now);
      if (!slotChanged && !resolvesOverride) continue;
      if (Object.hasOwn(layers.user, code) &&
          !samePair(baseExam(layers, code), examPair(layers.shared[code]))) {
        examEdits[code] = { before: baseExam(layers, code), published };
        clearPersonalSlot(candidate, code);
      }
      delete candidate.live.slots[code];
    }
    const { layers: next, replaced } = fit(candidate);
    const outdated = Object.entries(layers.live.slots).filter(([code]) => !Object.hasOwn(next.live.slots, code));
    const { [KEYS.remoteCourses]: remote = {} } = await storage.get(KEYS.remoteCourses);
    const backup = {
      remote, edits: Object.fromEntries(Object.entries(layers.user).filter(([code]) => replaced.includes(code) || !Object.hasOwn(next.user, code))),
      ...(Object.keys(examEdits).length ? { examEdits } : {}),
      ...(outdated.length ? { live: { ...layers.live, slots: Object.fromEntries(outdated) } } : {}),
      appliedAt: now(), added: diff.toAdd.length, updated: diff.toUpdate.length, removed: diff.toRemove.length
    };
    await save(next, {
      [KEYS.remoteCourses]: data, [KEYS.userCourses]: next.user, ...liveUpdate(next),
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
    const shared = sharedCatalog(await loadBundled(), backup.remote);
    // The slots from UCAM that the update replaced come back too.
    const outdated = cleanLiveExams(backup.live);
    const live = { term: layers.live.term || outdated.term, savedAt: layers.live.savedAt || outdated.savedAt, slots: { ...outdated.slots, ...layers.live.slots } };
    const user = { ...layers.user, ...Object.fromEntries(Object.entries(backup.edits).filter(untouched)) };
    for (const [code, { before, published }] of Object.entries(backup.examEdits ?? {})) {
      if (!layers.live.slots[code] && samePair(baseExam(layers, code), published)) {
        user[code] = withExam(user[code], before);
      }
    }
    const next = { ...layers, shared, user, live: currentLive({ live, shared, user }) };
    const circle = findCircle(next);
    if (circle) return { ok: false, validationError: "Undo does not fit your own courses. " + cycleText(circle) };
    await save(next, { [KEYS.remoteCourses]: backup.remote, [KEYS.userCourses]: next.user, ...liveUpdate(next), [KEYS.catalogBackup]: null, ...extra });
    return { ok: true };
  }

  const handlers = {
    [MESSAGES.addCourses]: addCourses,
    [MESSAGES.editCourse]: editCourse,
    [MESSAGES.updateTrash]: updateTrash,
    [MESSAGES.resetCatalog]: resetCatalog,
    [MESSAGES.saveExamSlots]: saveExamSlots,
    [MESSAGES.revertExamSlots]: revertExamSlots,
    [MESSAGES.useCatalogSlot]: useCatalogSlot,
    [MESSAGES.addRecords]: addToMyCourses,
    [MESSAGES.removeRecords]: removeFromMyCourses,
    [MESSAGES.saveRecord]: saveMyCourse,
    [MESSAGES.importRoutine]: importRoutine,
    [MESSAGES.savePlan]: savePlan,
    [MESSAGES.saveExams]: saveExams,
    [MESSAGES.savePage]: savePage,
    [MESSAGES.saveCapture]: saveCapture,
    [MESSAGES.undoSave]: undoSave,
    [MESSAGES.canUndo]: canUndo,
    [MESSAGES.saveResults]: saveResults,
    [MESSAGES.markDone]: markDone,
    [MESSAGES.restoreBackup]: restoreBackup
  };

  return {
    readLayers,
    rebuild: () => serialized(rebuild).catch(error => {
      log.error?.("[CourseDecoder] Could not build the catalog:", error);
      return { ok: false };
    }),
    applyShared: (text, extra, options) => serialized(() => applyShared(text, extra, options)),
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
