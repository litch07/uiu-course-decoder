// Course catalog rules shared by the popup, the background worker and the tests.
// Pure functions only: no DOM and no extension APIs.

const CODE_PATTERN = /^[A-Z]+ [0-9]+[A-Z]*$/;
const NONE = /^none$/i;

export const DEFAULT_CURRICULUM = "BSCSE-current";

/** "cse1111", " CSE  1111 " -> "CSE 1111". */
export function courseCode(value) {
  return String(value).trim().toUpperCase().replace(/\s+/g, " ")
    .replace(/^([A-Z]+)\s*([0-9]+)\s*([A-Z]*)$/, "$1 $2$3");
}

export function isCourseCode(value) {
  return CODE_PATTERN.test(courseCode(value));
}

function normalizePrerequisite(value) {
  return NONE.test(String(value).trim()) ? "None" : courseCode(value);
}

function normalizeExamDay(value) {
  const text = typeof value === "string" ? value.trim() : "";
  const day = text.match(/^(?:day\s*|d)?([1-9]\d*)$/i);
  if (day) return "Day " + Number(day[1]);
  return /^in-class$/i.test(text) ? "In-Class" : "";
}

/** A course record with every field present and cleaned up. */
export function normalizeCourse(value) {
  const record = typeof value === "string" ? { name: value } : (value || {});
  const examDay = normalizeExamDay(record.examDay);
  const slot = typeof record.examSlot === "string" ? record.examSlot.trim().toUpperCase() : "";
  const credits = record.credits === "" || record.credits === null || typeof record.credits === "boolean"
    ? NaN : Number(record.credits);
  return {
    name: typeof record.name === "string" ? record.name.trim() : "",
    examDay,
    examSlot: /^T[1-4]$/.test(slot) && examDay !== "In-Class" ? slot : "",
    prerequisites: Array.isArray(record.prerequisites)
      ? [...new Set(record.prerequisites.filter(p => typeof p === "string").map(normalizePrerequisite).filter(Boolean))].sort()
      : [],
    prerequisiteNote: typeof record.prerequisiteNote === "string" ? record.prerequisiteNote.trim() : "",
    credits: Number.isFinite(credits) && credits > 0 ? credits : null
  };
}

export const prerequisiteCodes = course => normalizeCourse(course).prerequisites.filter(p => p !== "None");

/** Returns an error message for an invalid record, or null. */
export function validateCourse(key, value) {
  if (!isCourseCode(key)) return "Invalid course code";
  if (typeof value === "string") return value.trim() ? null : "Course name is required";
  if (!value || typeof value !== "object" || Array.isArray(value) || typeof value.name !== "string" || !value.name.trim()) {
    return "Course name is required";
  }
  for (const field of ["examDay", "examSlot", "prerequisiteNote"]) {
    if (value[field] != null && typeof value[field] !== "string") return field + " must be text";
  }
  if (value.credits != null && (typeof value.credits !== "number" || !Number.isFinite(value.credits) || value.credits <= 0)) {
    return "Credits must be a finite positive number";
  }
  const day = (value.examDay || "").trim();
  if (day && !/^(?:day\s*|d)?[1-9]\d*$/i.test(day) && !/^in-class$/i.test(day)) return "Invalid exam day";
  const slot = (value.examSlot || "").trim();
  if (slot && !/^T[1-4]$/i.test(slot)) return "Invalid exam slot";
  if (/^in-class$/i.test(day) && slot) return "A course without a central exam cannot have an exam slot";
  if (value.prerequisites != null) {
    const list = value.prerequisites;
    if (!Array.isArray(list)) return "Prerequisites must be an array";
    if (list.some(p => typeof p !== "string" || (!NONE.test(p.trim()) && !isCourseCode(p)))) return "Invalid prerequisite code";
    if (list.some(p => NONE.test(p.trim())) && list.length !== 1) return "None cannot be combined with prerequisites";
    if (list.some(p => courseCode(p) === courseCode(key))) return "A course cannot require itself";
    if (new Set(list.map(courseCode)).size !== list.length) return "Duplicate prerequisite";
  }
  if (value.prerequisiteVariants != null) {
    const variants = value.prerequisiteVariants;
    if (typeof variants !== "object" || Array.isArray(variants)) return "Invalid prerequisite variants";
    for (const variant of Object.values(variants)) {
      if (!variant || !Array.isArray(variant.prerequisites) || typeof variant.source !== "string" || !variant.source.trim()) {
        return "Curriculum prerequisites require a source";
      }
      const error = validateCourse(key, { name: value.name, prerequisites: variant.prerequisites });
      if (error) return error;
    }
  }
  return null;
}

/** Re-keys a catalog by normalized code and normalizes prerequisite codes. Throws on clashing keys. */
export function normalizeCatalog(catalog) {
  const result = Object.create(null);
  for (const [raw, value] of Object.entries(catalog || {})) {
    const key = courseCode(raw);
    if (Object.hasOwn(result, key)) throw new Error("Duplicate normalized course code: " + key);
    if (value && typeof value === "object" && Object.hasOwn(value, "prerequisites")) {
      result[key] = {
        ...value,
        prerequisites: Array.isArray(value.prerequisites)
          ? value.prerequisites.map(normalizePrerequisite) : value.prerequisites
      };
    } else {
      result[key] = value;
    }
  }
  return result;
}

/** Prerequisite graph for one curriculum (program). Without one, the default rules are used. */
export function prerequisiteGraph(catalog, curriculum = "") {
  const records = normalizeCatalog(catalog);
  const forward = new Map();
  const reverse = new Map();
  for (const [key, entry] of Object.entries(records)) {
    const variant = entry?.prerequisiteVariants?.[curriculum];
    if (variant && Array.isArray(variant.prerequisites)) {
      records[key] = { ...entry, prerequisites: variant.prerequisites.map(courseCode) };
    }
    const deps = Array.isArray(records[key]?.prerequisites) ? records[key].prerequisites : [];
    forward.set(key, [...new Set(deps.filter(p => !NONE.test(p)))]);
  }
  for (const [key, deps] of forward) {
    for (const dep of deps) {
      if (!reverse.has(dep)) reverse.set(dep, []);
      reverse.get(dep).push(key);
    }
  }

  /** Breadth-first levels of every course needed before `raw`. */
  function chain(raw) {
    const root = courseCode(raw);
    const directCodes = (forward.get(root) || []).slice();
    const seen = new Set([root]);
    const levels = [];
    let current = directCodes.filter(code => !seen.has(code) && seen.add(code));
    while (current.length) {
      levels.push({ codes: current, depth: levels.length + 1 });
      const next = [];
      for (const code of current) {
        for (const dep of forward.get(code) || []) if (!seen.has(dep)) { seen.add(dep); next.push(dep); }
      }
      current = next;
    }
    return { directCodes, levels };
  }

  /** Topological stages: every course appears after all of its own prerequisites. */
  function stages(raw) {
    const root = courseCode(raw);
    const { directCodes, levels } = chain(root);
    const pending = new Set(levels.flatMap(level => level.codes));
    if (!pending.size && directCodes.includes(root)) return [{ codes: [], unresolved: true }];
    const done = new Set();
    const result = [];
    while (pending.size) {
      const ready = [...pending].filter(code => (forward.get(code) || []).every(dep => done.has(dep))).sort();
      if (!ready.length) {
        result.push({ codes: [...pending].sort(), unresolved: true });
        break;
      }
      result.push({ codes: ready, unresolved: false });
      for (const code of ready) { pending.delete(code); done.add(code); }
    }
    return result;
  }

  return {
    catalog: records, forward, reverse, curriculum: curriculum || DEFAULT_CURRICULUM, chain, stages,
    unlocks: raw => (reverse.get(courseCode(raw)) || []).slice().sort()
  };
}

/** The courses of a prerequisite cycle, each one requiring the next and the last one the first, or null. */
function findCycle(catalog, curriculum) {
  const { forward } = prerequisiteGraph(catalog, curriculum);
  const finished = new Set();
  function visit(key, path) {
    if (path.includes(key)) return path.slice(path.indexOf(key));
    if (finished.has(key)) return null;
    for (const dep of forward.get(key)) {
      const found = forward.has(dep) && visit(dep, [...path, key]);
      if (found) return found;
    }
    finished.add(key);
    return null;
  }
  for (const key of forward.keys()) {
    const found = visit(key, []);
    if (found) return found;
  }
  return null;
}

/** "" for the default rules, then every program that has rules of its own. */
const curriculaOf = records => new Set(["", ...Object.values(records).flatMap(value => Object.keys(value?.prerequisiteVariants || {}))]);

/** A cycle in the default rules or the rules of any program, see findCycle. */
export function anyCycle(catalog) {
  for (const name of curriculaOf(catalog)) {
    const cycle = findCycle(catalog, name);
    if (cycle) return cycle;
  }
  return null;
}

/** "Circular prerequisites: CSE 1111 requires CSE 1112, which requires CSE 1111." */
export const cycleText = cycle => `Circular prerequisites: ${cycle[0]} requires ${[...cycle.slice(1), cycle[0]].join(", which requires ")}.`;

const ISSUE_TEXT = {
  "self-dependency": "self-dependency",
  "duplicate-edge": "duplicate prerequisite",
  "missing-reference": "not in catalog",
  "cross-program": "cross-program prerequisite; verify curriculum"
};

/**
 * Lists catalog problems. Without a curriculum, the default rules and every
 * curriculum variant are checked; with one, only that program's rules.
 */
export function auditCatalog(catalog, curriculum) {
  const records = normalizeCatalog(catalog);
  const issues = [];
  for (const [key, value] of Object.entries(records)) {
    const error = validateCourse(key, value);
    if (error) issues.push({ type: "invalid-record", severity: "error", code: key, message: key + ": " + error });
  }
  for (const name of curriculum ? [curriculum] : curriculaOf(records)) {
    const selected = prerequisiteGraph(records, name).catalog;
    for (const [key, value] of Object.entries(selected)) {
      if (!curriculum && name && !records[key]?.prerequisiteVariants?.[name]) continue;
      const seen = new Set();
      for (const dep of Array.isArray(value?.prerequisites) ? value.prerequisites : []) {
        if (NONE.test(dep)) continue;
        let type;
        let severity = "error";
        if (dep === key) type = "self-dependency";
        else if (seen.has(dep)) type = "duplicate-edge";
        else if (!Object.hasOwn(selected, dep)) type = "missing-reference";
        else if (/^(?:CSE|DS) /.test(key) && /^(?:CSE|DS) /.test(dep) && key.split(" ")[0] !== dep.split(" ")[0]) {
          type = "cross-program";
          severity = "warning";
        }
        if (type) {
          issues.push({
            type, severity, code: key, prerequisite: dep, curriculum: name,
            message: key + " requires " + dep + (name ? " [" + name + "]" : "") + ": " + ISSUE_TEXT[type]
          });
        }
        seen.add(dep);
      }
    }
    const cycle = findCycle(records, name);
    if (cycle) {
      issues.push({
        type: "cycle", severity: "error", code: cycle[0], curriculum: name,
        message: "Prerequisite cycle at " + cycle[0] + (name ? " [" + name + "]" : "")
      });
    }
  }
  return issues;
}

export const issueKey = issue => JSON.stringify([issue.type, issue.code, issue.prerequisite, issue.curriculum]);

/** Errors of the courses `onlyCodes` in `next` that `current` did not already have. */
export function newErrors(current, next, onlyCodes) {
  const known = new Set(auditCatalog(current).map(issueKey));
  return auditCatalog(next).filter(issue => issue.severity === "error" && onlyCodes.has(issue.code) && !known.has(issueKey(issue)));
}

/** Validates a whole catalog and returns it normalized. Throws with a readable message. */
export function validateCatalog(catalog, { allowMissing = false } = {}) {
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) throw new Error("Catalog must be a JSON object");
  const normalized = normalizeCatalog(catalog);
  for (const [key, value] of Object.entries(catalog)) {
    const error = validateCourse(key, value);
    if (error) throw new Error(key + ": " + error);
  }
  const error = auditCatalog(normalized)
    .find(issue => issue.severity === "error" && !(allowMissing && issue.type === "missing-reference"));
  if (error) throw new Error(error.type === "cycle" ? "Prerequisite cycle detected" : error.message);
  return normalized;
}

export function variantSignature(value) {
  return JSON.stringify(Object.entries(value?.prerequisiteVariants || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, entry]) => [
      name,
      (Array.isArray(entry?.prerequisites) ? entry.prerequisites : []).map(courseCode).sort(),
      String(entry?.source || "").trim()
    ]));
}

export function sameCourse(a, b) {
  return JSON.stringify(normalizeCourse(a)) === JSON.stringify(normalizeCourse(b)) &&
    variantSignature(a) === variantSignature(b);
}

const routineText = course => course.examDay === "In-Class" ? "No central exam"
  : [course.examDay, course.examSlot].filter(Boolean).join(" · ") || "Not listed";
const prerequisiteText = list => list.some(p => NONE.test(p)) ? "No prerequisites" : list.join(", ") || "Not listed";

/** Field-by-field differences between two versions of a course, for review screens. */
export function describeChanges(before, after) {
  const old = normalizeCourse(before);
  const next = normalizeCourse(after);
  const changes = [];
  const add = (field, oldVal, newVal) => { if (oldVal !== newVal) changes.push({ field, oldVal, newVal }); };
  add("Course name", old.name, next.name);
  add("Credits", String(old.credits ?? "Not listed"), String(next.credits ?? "Not listed"));
  add("Tentative exam", routineText(old), routineText(next));
  add("Prerequisites", prerequisiteText(old.prerequisites), prerequisiteText(next.prerequisites));
  add("Additional requirements", old.prerequisiteNote || "None", next.prerequisiteNote || "None");
  const variants = value => new Map(JSON.parse(variantSignature(value)).map(([name, codes, source]) =>
    [name, prerequisiteText(codes) + (source ? "\nSource: " + source : "")]));
  const oldVariants = variants(before);
  const newVariants = variants(after);
  for (const name of new Set([...oldVariants.keys(), ...newVariants.keys()])) {
    add("Prerequisites · " + name, oldVariants.get(name) || "No separate rule", newVariants.get(name) || "No separate rule");
  }
  return changes;
}

/** Applies an override layer entry on top of a base entry. */
export function mergeEntry(base, override) {
  const inherited = typeof base === "string" ? { name: base } : (base || {});
  if (typeof override === "string") return { ...inherited, name: override };
  const result = { ...inherited, ...(override || {}) };
  // New default prerequisites must not silently keep another curriculum's old rules.
  const codes = value => JSON.stringify((Array.isArray(value?.prerequisites) ? value.prerequisites : []).map(courseCode).sort());
  if (override && Object.hasOwn(override, "prerequisites") && !Object.hasOwn(override, "prerequisiteVariants") &&
      codes(override) !== codes(inherited)) {
    delete result.prerequisiteVariants;
  }
  return result;
}

/** The student's courses on top of the shared catalog, minus Trash and permanently deleted codes. */
export function mergeCatalog(shared, user = {}, trash = [], deleted = []) {
  const merged = normalizeCatalog(shared);
  for (const [key, value] of Object.entries(normalizeCatalog(user))) merged[key] = mergeEntry(merged[key], value);
  for (const raw of [...trash, ...deleted]) delete merged[courseCode(raw)];
  return merged;
}

const sameRules = (a, b) => JSON.stringify(normalizeCourse(a).prerequisites) === JSON.stringify(normalizeCourse(b).prerequisites) &&
  variantSignature(a) === variantSignature(b);

/** Warnings for the student's prerequisites that differ from the shared catalog. */
export const overrideIssues = (shared, user) => Object.keys(user)
  .filter(code => shared[code] && !sameRules(mergeEntry(shared[code], user[code]), shared[code]))
  .map(code => ({
    type: "prerequisite-override", severity: "warning", code,
    message: code + ": your saved prerequisites differ from the shared catalog. Check them if you did not mean that."
  }));

/** A student's course with the prerequisites of the shared one, or without any when it is not shared. */
export function withSharedRules(course, shared) {
  const { prerequisites: _, prerequisiteVariants: __, ...rest } = typeof course === "string" ? { name: course } : course;
  const { prerequisites = [], prerequisiteVariants } = shared && typeof shared === "object" ? shared : {};
  return { ...rest, prerequisites, ...(prerequisiteVariants && { prerequisiteVariants }) };
}

/**
 * Makes the student's courses fit a shared catalog: prerequisites of theirs that would go in a circle with it give way to the
 * shared ones. Returns { user, replaced: [code] }.
 */
export function fitEdits(shared, edits) {
  const user = { ...edits };
  const replaced = [];
  for (let cycle; (cycle = anyCycle(mergeCatalog(shared, user)));) {
    const own = cycle.filter(code => Object.hasOwn(user, code) && !sameRules(mergeEntry(shared[code], user[code]), shared[code]));
    if (!own.length) break;
    const code = own.find(item => Object.hasOwn(shared, item)) ?? own[0];
    user[code] = withSharedRules(user[code], shared[code]);
    replaced.push(code);
  }
  return { user, replaced };
}

/** JSON.parse that also rejects duplicate keys inside an object. */
export function parseJson(text) {
  const data = JSON.parse(text);
  const frames = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "{") frames.push(new Set());
    else if (char === "}") frames.pop();
    else if (char === '"') {
      const start = i++;
      for (; i < text.length; i++) {
        if (text[i] === "\\") { i++; continue; }
        if (text[i] === '"') break;
      }
      let next = i + 1;
      while (/\s/.test(text[next] || "x")) next++;
      if (text[next] === ":" && frames.length) {
        const key = JSON.parse(text.slice(start, i + 1));
        if (frames.at(-1).has(key)) throw new Error("Duplicate JSON key: " + key);
        frames.at(-1).add(key);
      }
    }
  }
  return data;
}

/** "custom" (added here), "edited" (catalog course changed here) or "catalog". */
export const courseOrigin = (code, { shared, user }) => !Object.hasOwn(user, code) ? "catalog" : Object.hasOwn(shared, code) ? "edited" : "custom";

/** Reads data/aliases.json: old three-digit codes and the codes that replaced them. */
export const cleanAliases = value => Object.fromEntries(Object.entries(value?.codes ?? {})
  .filter(pair => pair.every(code => isCourseCode(code) && courseCode(code) === code)));

/** The catalog code for text such as "cse1111" or the old code "CSE 315", or "" when there is none. */
export function findCode(value, catalog, aliases = {}) {
  const code = courseCode(value);
  if (Object.hasOwn(catalog, code)) return code;
  return Object.hasOwn(aliases, code) && Object.hasOwn(catalog, aliases[code]) ? aliases[code] : "";
}

/** The first course code of the catalog in selected text, or "". */
export function codeInText(text, catalog, aliases = {}) {
  for (const [match] of String(text).matchAll(/(?<![\w-])[A-Za-z]+\s*[0-9]+[A-Za-z]*(?![\w-])/g)) {
    const code = findCode(match, catalog, aliases);
    if (code) return code;
  }
  return "";
}

/** Search rank: 0 exact code, 1 code prefix, 2 code contains, 3 name contains, Infinity no match. */
export function searchRank(code, course, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return 0;
  const compactQuery = q.replace(/\s+/g, "");
  const compactCode = String(code).toLowerCase().replace(/\s+/g, "");
  if (compactCode === compactQuery) return 0;
  if (compactCode.startsWith(compactQuery)) return 1;
  if (compactCode.includes(compactQuery)) return 2;
  return normalizeCourse(course).name.toLowerCase().includes(q) ? 3 : Infinity;
}

/** aliases: old code -> new code (see cleanAliases). A search for an old code finds the course under its new code. */
export function searchCatalog(catalog, query, exclude = [], aliases = {}) {
  const skip = new Set(exclude);
  const old = new Map();
  if (/\d/.test(query)) {
    for (const [before, code] of Object.entries(aliases)) {
      const rank = searchRank(before, "", query);
      if (rank < 2 && !Object.hasOwn(catalog, before)) old.set(code, Math.min(rank, old.get(code) ?? Infinity));
    }
  }
  return Object.entries(catalog)
    .map(([code, course]) => [code, course, skip.has(code) ? Infinity : Math.min(searchRank(code, course, query), old.get(code) ?? Infinity)])
    .filter(([, , rank]) => Number.isFinite(rank))
    .sort((a, b) => a[2] - b[2] || a[0].localeCompare(b[0]))
    .map(([code, course]) => [code, course]);
}

/** Course record as written to an export file. */
export function exportRecord(course) {
  const data = normalizeCourse(course);
  const out = { name: data.name, examDay: data.examDay, examSlot: data.examSlot, prerequisites: data.prerequisites };
  if (data.prerequisiteNote) out.prerequisiteNote = data.prerequisiteNote;
  if (data.credits !== null) out.credits = data.credits;
  if (course && typeof course === "object" && course.prerequisiteVariants) {
    out.prerequisiteVariants = structuredClone(course.prerequisiteVariants);
  }
  return out;
}

/** Identifies the exact catalog state a reset was reviewed against. */
export const catalogRevision = ({ shared, user, trash, deleted }) => JSON.stringify([shared, user, trash, deleted]);

const uniqueCodes = list => [...new Set((Array.isArray(list) ? list : []).filter(c => typeof c === "string").map(courseCode))];

/** The tentative exam of a course: ["Day 5", "T3"], with "" for what it does not say. */
export function examPair(course) {
  const { examDay, examSlot } = normalizeCourse(course);
  return [examDay, examSlot];
}

export const samePair = (a, b) => a[0] === b[0] && a[1] === b[1];

/** A course with another tentative exam. */
export const withExam = (course, [examDay, examSlot]) => ({ ...(typeof course === "string" ? { name: course } : course), examDay, examSlot });

/**
 * The exam slots the student took over from UCAM's exam routines: { term, savedAt, slots: { code: { was, now, own } } }.
 * was: what the shared catalog said then, now: what UCAM said, both as examPair writes them. Broken entries are left out.
 * own: a personal slot retained by a legacy override. accepted: a committed UCAM slot with no pending override action.
 */
export function cleanLiveExams(value) {
  const pair = item => Array.isArray(item) ? examPair({ examDay: item[0], examSlot: item[1] }) : ["", ""];
  const slots = Object.entries(value?.slots ?? {}).filter(([code]) => isCourseCode(code))
    .map(([code, entry]) => [courseCode(code), { was: pair(entry?.was), now: pair(entry?.now), ...(Array.isArray(entry?.own) && { own: pair(entry.own) }), ...(entry?.accepted === true && { accepted: true }) }])
    .filter(([, { was, now, own = was }]) => now[0] && !samePair(own, now));
  return {
    term: /^\d{2}[123]$/.test(value?.term) ? value.term : "", savedAt: Number.isFinite(value?.savedAt) ? value.savedAt : 0,
    slots: Object.fromEntries(slots)
  };
}

/** The exam of a course without the slots from UCAM: the student's own, or that of the shared catalog. */
export const baseExam = ({ shared, user }, code) => examPair(Object.hasOwn(user, code) ? mergeEntry(shared[code], user[code]) : shared[code]);

/** Without the slots of courses whose exam the shared catalog or the student changed since: the newer one wins. */
export const currentLive = ({ live, shared, user }) => ({ ...live, slots: Object.fromEntries(Object.entries(live.slots)
  .filter(([code, { was, own = was }]) => samePair(examPair(shared[code]), was) && samePair(baseExam({ shared, user }, code), own))) });

/** The shared catalog in use: the downloaded one, or the one in the package until there is one. */
export const sharedCatalog = (bundled, remote) => normalizeCatalog(Object.keys(remote || {}).length ? remote : bundled);

/** Catalog layers from stored values (current key names), all normalized. */
export function catalogLayers(bundled, { userCourses, remoteCourses, softDeletedCourses, hardDeletedCourses, liveExams }) {
  const shared = sharedCatalog(bundled, remoteCourses);
  const user = normalizeCatalog(userCourses);
  return {
    shared,
    live: currentLive({ live: cleanLiveExams(liveExams), shared, user }),
    user,
    trash: uniqueCodes(softDeletedCourses),
    deleted: uniqueCodes(hardDeletedCourses)
  };
}

/** Only older, explicitly reversible overrides need an action in Course data. */
export const pendingExamOverrides = live => ({
  ...live, slots: Object.fromEntries(Object.entries(live.slots).filter(([, slot]) => !slot.accepted))
});

/** The live slot can be retired without changing the effective slot. */
export function canUseCatalogSlot({ shared, live, user }, code) {
  const slot = live.slots[code];
  return !!slot?.own && Object.hasOwn(shared, code) && Object.hasOwn(user, code) && samePair(slot.now, examPair(shared[code]));
}

/**
 * The exam slots the catalog changed while the student has another one: [{ code, own, published }], both as examPair writes them.
 * No update takes their own away: it stays in use until they choose. stored: { code: published } from the updates. An entry ends
 * when the two agree, and when the catalog has moved on.
 */
export const slotsToReview = ({ shared, user, trash = [], deleted = [] }, stored) => Object.entries(stored ?? {})
  .filter(([code, slot]) => Object.hasOwn(shared, code) && Object.hasOwn(user, code) && !trash.includes(code) && !deleted.includes(code) && Array.isArray(slot))
  .map(([code, slot]) => ({ code, own: baseExam({ shared, user }, code), published: examPair(shared[code]), slot }))
  .filter(({ own, published, slot }) => samePair(published, slot) && !samePair(own, published))
  .map(({ code, own, published }) => ({ code, own, published }))
  .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

/** The catalog the student sees. An exam they changed themselves stays theirs, unless they chose UCAM's slot for that course. */
export function mergeLayers({ shared, live, user, trash, deleted }) {
  const merged = mergeCatalog(shared, user, trash, deleted);
  for (const [code, { was, now, own = was }] of Object.entries(live?.slots ?? {})) {
    if (Object.hasOwn(merged, code) && samePair(examPair(merged[code]), own)) merged[code] = withExam(merged[code], now);
  }
  return merged;
}
export { uniqueCodes };
