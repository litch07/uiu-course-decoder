// Builds the change lists shown before an import, a shared catalog update or a reset.
import {
  auditCatalog, catalogRevision, courseCode, describeChanges, findCycle, issueKey, mergeCatalog, mergeEntry,
  normalizeCourse, validateCourse
} from "./catalog.js";

/** What importing `parsed` (a JSON object keyed by course code) would change in `current`. */
export function importDiff(parsed, current) {
  const toAdd = [];
  const toUpdate = [];
  const unchanged = [];
  const errors = [];
  const seen = new Set();

  for (const [key, value] of Object.entries(parsed)) {
    const code = courseCode(key);
    const invalid = validateCourse(key, value) || (seen.has(code) ? "This course code appears more than once." : null);
    if (invalid) {
      errors.push({ code: key.trim() ? code : "", reason: invalid });
      continue;
    }
    seen.add(code);

    const isNameOnly = typeof value === "string";
    const existing = Object.hasOwn(current, code) ? current[code] : null;
    let incoming = isNameOnly && existing ? mergeEntry(existing, value.trim()) : value;
    const variants = !isNameOnly ? value.prerequisiteVariants : null;
    incoming = normalizeCourse(incoming);
    if (variants) incoming.prerequisiteVariants = variants;
    else if (existing?.prerequisiteVariants &&
      JSON.stringify(normalizeCourse(existing).prerequisites) === JSON.stringify(incoming.prerequisites)) {
      // Unchanged default prerequisites keep the per-program rules.
      incoming.prerequisiteVariants = existing.prerequisiteVariants;
    }

    if (!existing) toAdd.push({ code, incoming, isNameOnly });
    else {
      const changes = describeChanges(existing, incoming);
      if (changes.length) toUpdate.push({ code, incoming, changes, isNameOnly });
      else unchanged.push({ code });
    }
  }

  const changed = [...toAdd, ...toUpdate];
  const next = { ...current };
  for (const item of changed) next[item.code] = item.incoming;
  const cycle = changed.length ? findCycle(next) : null;
  if (cycle) {
    return { toAdd: [], toUpdate: [], unchanged, blocked: true, errors: [...errors, { code: cycle, reason: "Prerequisite cycle detected" }] };
  }
  const touched = new Set(changed.map(item => item.code));
  const known = new Set(auditCatalog(current).map(issueKey));
  const issues = auditCatalog(next);
  const introduced = issues.filter(issue => issue.severity === "error" && touched.has(issue.code) && !known.has(issueKey(issue)));
  if (introduced.length) {
    return { toAdd: [], toUpdate: [], unchanged, blocked: true,
      errors: [...errors, ...introduced.map(issue => ({ code: issue.code, reason: issue.message }))] };
  }
  return {
    toAdd, toUpdate, unchanged, errors,
    warnings: issues.filter(issue => issue.severity === "warning" && touched.has(issue.code))
  };
}

/** What replacing the applied shared catalog with `next` would change. */
export function updateDiff(bundled, previous, next, warnings = []) {
  const before = mergeCatalog(bundled, previous);
  const after = mergeCatalog(bundled, next);
  const diff = { toAdd: [], toUpdate: [], toRemove: [], warnings: [] };
  for (const [code, incoming] of Object.entries(after)) {
    if (!Object.hasOwn(before, code)) diff.toAdd.push({ code, incoming });
    else {
      const changes = describeChanges(before[code], incoming);
      if (changes.length) diff.toUpdate.push({ code, incoming, changes });
    }
  }
  for (const [code, incoming] of Object.entries(before)) {
    if (!Object.hasOwn(after, code)) diff.toRemove.push({ code, incoming });
  }
  const changed = new Set([...diff.toAdd, ...diff.toUpdate].map(item => item.code));
  diff.warnings = warnings.filter(issue => changed.has(issue.code));
  return diff;
}

/** Saved edits to shared courses and removed shared courses that a reset would undo. */
export function resetPlan(layers) {
  const shared = mergeCatalog(layers.bundled, layers.remote);
  const toUpdate = [];
  for (const [code, override] of Object.entries(layers.user)) {
    if (!Object.hasOwn(shared, code)) continue;
    const incoming = shared[code];
    const changes = describeChanges(mergeEntry(incoming, override), incoming);
    if (changes.length) toUpdate.push({ code, incoming, changes });
  }
  const restoredCodes = [...new Set([...layers.trash, ...layers.deleted])].filter(code => Object.hasOwn(shared, code)).sort();
  const revertedCodes = toUpdate.map(item => item.code).sort();
  return {
    diff: { toUpdate, toRestore: restoredCodes.map(code => ({ code, incoming: shared[code] })) },
    restoredCodes,
    revertedCodes,
    revertedDetails: Object.fromEntries(toUpdate.map(item => [item.code, item.changes.map(change => change.field)])),
    count: new Set([...restoredCodes, ...revertedCodes]).size,
    revision: catalogRevision(layers)
  };
}

export const changeCount = diff =>
  new Set([...(diff.toAdd || []), ...(diff.toUpdate || []), ...(diff.toRemove || []), ...(diff.toRestore || [])]
    .map(item => item.code)).size;
