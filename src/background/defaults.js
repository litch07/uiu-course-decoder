// The settings an install or update fills in.
import { DEFAULT_SITES } from "../shared/sites.js";
import { KEYS } from "../shared/storage.js";

/** What `stored` lacks. isNew: installed for the first time. Only then the course card starts with exams and prerequisites. */
export function defaultSettings(stored, isNew) {
  const defaults = {};
  if (!stored[KEYS.mode]) defaults[KEYS.mode] = "highlight";
  // An empty list is a choice the student made; only a missing list gets the defaults.
  if (!Array.isArray(stored[KEYS.allowedSites])) defaults[KEYS.allowedSites] = [...DEFAULT_SITES];
  for (const key of [KEYS.showExamInfo, KEYS.showPrerequisites]) if (isNew && stored[key] === undefined) defaults[key] = true;
  return defaults;
}
