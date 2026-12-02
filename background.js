// The Firefox event page loads course-data.js through the manifest.
if (typeof importScripts === "function") importScripts("course-data.js");

const COURSES_URL = chrome.runtime.getURL("courses.json");

let catalogWrites = Promise.resolve();

function queueCatalogWrite(task) {
  const write = catalogWrites.then(task);
  catalogWrites = write.catch(() => { });
  return write;
}

async function loadAndStoreCourses(mutation) {
  try {
    return await queueCatalogWrite(() => writeCatalog(mutation));
  } catch (err) {
    console.error("[CourseDecoder] Failed to save catalog:", err);
    return { ok: false };
  }
}

function sameCourseData(a, b) {
  return JSON.stringify(CourseData.normalizeCourseData(a)) === JSON.stringify(CourseData.normalizeCourseData(b)) &&
    CourseData.variantSignature(a) === CourseData.variantSignature(b);
}

function normalizeClassroom(room, section) {
  if (typeof room !== "string" || typeof section !== "string") return null;
  room = room.trim();
  section = section.trim().toUpperCase();
  if (room.length > 60 || /[\r\n]/.test(room) ||
      (section && !/^(?:[A-Z]{1,2}[0-9]{0,3}|[0-9]{1,5})$/.test(section))) return null;
  return { room, section };
}

// Merge bundled, remote, and custom user courses with local precedence
async function writeCatalog(mutation) {
  const type = mutation?.type;
  if (type === "UPDATE_COURSE_PLAN") {
    const { enrolledCourses = [], classrooms = {} } = await chrome.storage.local.get(["enrolledCourses", "classrooms"]);
    const code = CourseData.code(mutation.code);
    const current = Array.isArray(enrolledCourses) ? [...new Set(enrolledCourses.filter(c => typeof c === "string").map(CourseData.code))] : [];
    const nextClassrooms = { ...classrooms };
    if (Object.hasOwn(mutation, "classroom")) {
      const details = normalizeClassroom(mutation.classroom, mutation.section);
      if (!current.includes(code) || !details) {
        return { ok: false, validationError: "Choose an enrolled course and enter a valid room and section." };
      }
      if (details.room || details.section) nextClassrooms[code] = details;
      else delete nextClassrooms[code];
      await chrome.storage.local.set({ classrooms: nextClassrooms });
      return { ok: true, classrooms: nextClassrooms };
    }

    if (Object.hasOwn(mutation, "restore")) {
      if (!Array.isArray(mutation.restore) || !mutation.restore.length) return { ok: false };
      const next = [...current];
      for (const entry of mutation.restore) {
        if (!entry || typeof entry.code !== "string" || CourseData.validate(entry.code, entry.code) ||
            !Number.isInteger(entry.index) || entry.index < 0) return { ok: false };
        const restoredCode = CourseData.code(entry.code);
        // Keep any course and class details added again since the removal.
        if (next.includes(restoredCode)) continue;
        const details = normalizeClassroom(entry.classroom?.room ?? "", entry.classroom?.section ?? "");
        if (!details) return { ok: false };
        next.splice(entry.index, 0, restoredCode);
        if (details.room || details.section) nextClassrooms[restoredCode] = details;
        else delete nextClassrooms[restoredCode];
      }
      const plan = { enrolledCourses: next, classrooms: nextClassrooms };
      await chrome.storage.local.set(plan);
      return { ok: true, ...plan };
    }

    const removing = mutation.clear || !mutation.enrolled;
    const removed = (mutation.clear ? current : removing ? current.filter(item => item === code) : [])
      .map(code => ({ code, classroom: nextClassrooms[code] ?? null }));
    if (Object.hasOwn(mutation, "expectedRemoval") &&
        JSON.stringify(removed) !== JSON.stringify(mutation.expectedRemoval)) {
      return { ok: false, planChanged: true, enrolledCourses: current, classrooms };
    }

    const next = mutation.clear ? [] : current.filter(item => item !== code);
    if (removing) {
      for (const { code } of removed) delete nextClassrooms[code];
    } else {
      next.unshift(code);
    }
    const plan = { enrolledCourses: next, classrooms: nextClassrooms };
    await chrome.storage.local.set(plan);
    return { ok: true, ...plan,
      removed: removed.map(entry => ({ ...entry, index: current.indexOf(entry.code) })) };
  }
  if (type === "DISMISS_SYNC_RESULT") {
    const { lastSyncResult } = await chrome.storage.local.get("lastSyncResult");
    if (lastSyncResult && JSON.stringify(lastSyncResult) === JSON.stringify(mutation.result)) {
      await chrome.storage.local.remove("lastSyncResult");
    }
    return { ok: true };
  }

  const response = await fetch(COURSES_URL);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bundled = CourseData.normalizeMap(await response.json());

  // Migrate legacy storage keys
  const legacyKeys = await chrome.storage.local.get([
    "hiddenCourses", "permanentlyDeletedCourses",
    "softDeletedCourses", "hardDeletedCourses"
  ]);

  let needsMigration = false;
  let updates = {};
  let toRemove = [];

  if (legacyKeys.hiddenCourses !== undefined) {
    const existingSoft = legacyKeys.softDeletedCourses || [];
    updates.softDeletedCourses = [...new Set([...existingSoft, ...legacyKeys.hiddenCourses])];
    toRemove.push("hiddenCourses");
    needsMigration = true;
  }

  if (legacyKeys.permanentlyDeletedCourses !== undefined) {
    const existingHard = legacyKeys.hardDeletedCourses || [];
    updates.hardDeletedCourses = [...new Set([...existingHard, ...legacyKeys.permanentlyDeletedCourses])];
    toRemove.push("permanentlyDeletedCourses");
    needsMigration = true;
  }

  if (needsMigration) {
    await chrome.storage.local.set(updates);
    await chrome.storage.local.remove(toRemove);
  }

  const { userCourses, softDeletedCourses, remoteCourses, hardDeletedCourses } = await chrome.storage.local.get(["userCourses", "softDeletedCourses", "remoteCourses", "hardDeletedCourses"]);
  const user = CourseData.normalizeMap(userCourses);
  let softDeleted = [...new Set((softDeletedCourses || []).map(CourseData.code))];
  let hardDeleted = [...new Set((hardDeletedCourses || []).map(CourseData.code))];
  const remote = CourseData.normalizeMap(type === "APPLY_CATALOG_UPDATE" ? mutation.remoteCourses : remoteCourses);
  const updatesToSave = {};
  if (type === "APPLY_CATALOG_UPDATE") {
    Object.assign(updatesToSave, { remoteCourses: remote, lastSyncedAt: mutation.lastSyncedAt, lastSyncResult: mutation.lastSyncResult });
  }

  if (!mutation || type === "APPLY_CATALOG_UPDATE") {
    const official = CourseData.mergeCatalog(bundled, remote);
    for (const [code, override] of Object.entries(user)) {
      const baseline = official[code];
      if (!baseline) continue;
      const entry = CourseData.mergeEntry(baseline, override);
      if (sameCourseData(entry, baseline)) {
        delete user[code];
        updatesToSave.userCourses = user;
      }
    }
  }

  let addedCount = 0;
  let count = 0;
  let editedCode;
  const codes = new Set();
  const current = CourseData.mergeCatalog(bundled, remote, user, softDeleted, hardDeleted);
  if (type === "ADD_COURSES") {
    const { entries, importBatch } = mutation;
    if (!Array.isArray(entries) || !entries.length) return { ok: false };
    for (const { code: rawCode, incoming, isNameOnly } of entries) {
      const code = CourseData.code(rawCode);
      const validationError = CourseData.validate(code, incoming);
      if (validationError || codes.has(code)) {
        return { ok: false, validationError: validationError || "Duplicate normalized course code" };
      }
      codes.add(code);
      if (!Object.hasOwn(current, code)) addedCount++;
      const existing = current[code];
      if (importBatch && isNameOnly && existing) {
        const renamed = CourseData.mergeEntry(existing, incoming.name);
        user[code] = { ...renamed, ...CourseData.normalizeCourseData(renamed) };
      } else {
        user[code] = importBatch ? CourseData.mergeEntry(existing, incoming) : incoming;
      }
    }
    softDeleted = softDeleted.filter(code => !codes.has(CourseData.code(code)));
    hardDeleted = hardDeleted.filter(code => !codes.has(CourseData.code(code)));
  } else if (type === "EDIT_COURSE") {
    editedCode = CourseData.code(mutation.code);
    const validationError = CourseData.validate(editedCode, mutation.incoming);
    if (validationError) return { ok: false, validationError };
    if (!current[editedCode] || !sameCourseData(current[editedCode], mutation.previous)) {
      return { ok: false, validationError: "This course changed since you opened it. Reopen it before saving." };
    }
    const official = CourseData.mergeCatalog(bundled, remote)[editedCode];
    const edited = CourseData.mergeEntry(official, mutation.incoming);
    if (official && sameCourseData(edited, official)) delete user[editedCode];
    else user[editedCode] = edited;
  } else if (type === "UPDATE_TRASH") {
    const { action } = mutation;
    if (!["move", "restore", "delete"].includes(action)) return { ok: false };
    if (action === "move") {
      const code = CourseData.code(mutation.code);
      if (!current[code]) return { ok: true, count: 0 };
      softDeleted.push(code);
      count = 1;
    } else {
      const targets = new Set((mutation.codes || [mutation.code]).map(CourseData.code));
      const selected = softDeleted.filter(code => targets.has(code));
      count = selected.length;
      if (!count) return { ok: true, count };
      softDeleted = softDeleted.filter(code => !targets.has(code));
      if (action === "delete") {
        for (const code of selected) delete user[code];
        hardDeleted = [...new Set([...hardDeleted, ...selected])];
      }
    }
  } else if (type === "RESET_CATALOG") {
    const revision = JSON.stringify([bundled, remote, user, softDeleted, hardDeleted]);
    if (mutation.revision !== revision) {
      return { ok: false, validationError: "Catalog changed since review. Review the reset again." };
    }
    const official = CourseData.mergeCatalog(bundled, remote);
    const restored = [...softDeleted, ...hardDeleted].filter(code => Object.hasOwn(official, code));
    for (const code of [...restored, ...mutation.revertedCodes]) {
      if (Object.hasOwn(official, code)) delete user[code];
    }
    softDeleted = softDeleted.filter(code => !Object.hasOwn(official, code));
    hardDeleted = hardDeleted.filter(code => !Object.hasOwn(official, code));
  }

  const changesCourses = type === "ADD_COURSES" || type === "EDIT_COURSE" || type === "UPDATE_TRASH" || type === "RESET_CATALOG";
  if (changesCourses) Object.assign(updatesToSave, { userCourses: user, softDeletedCourses: softDeleted, hardDeletedCourses: hardDeleted });
  const merged = changesCourses ? CourseData.mergeCatalog(bundled, remote, user, softDeleted, hardDeleted) : current;
  if ((type === "ADD_COURSES" || type === "EDIT_COURSE") && CourseData.cycle(merged)) {
    return { ok: false, validationError: "These prerequisites create a cycle." };
  }
  const diagnostics = CourseData.audit(merged);
  if (type === "ADD_COURSES" && mutation.importBatch) {
    const issueKey = issue => JSON.stringify([issue.type, issue.code, issue.prerequisite, issue.curriculum]);
    const existingIssues = new Set(CourseData.audit(current).map(issueKey));
    const invalid = diagnostics.find(issue => issue.severity === "error" && codes.has(issue.code) && !existingIssues.has(issueKey(issue)));
    if (invalid) return { ok: false, validationError: invalid.message };
  }
  const catalogDiagnostics = [...diagnostics, ...CourseData.overrideIssues(bundled, remote, user)];
  await chrome.storage.local.set({ ...updatesToSave, courses: merged, catalogDiagnostics });
  return { ok: true, addedCount, updatedCount: codes.size - addedCount, count, course: merged[editedCode] };
}

// Sync catalog with remote GitHub repository
async function syncCourses(previewOnly = true, candidate = null, expectedRevision = null) {
  const sync = () => reviewCatalogSync(previewOnly, candidate, expectedRevision);
  return previewOnly ? sync() : queueCatalogWrite(sync);
}

async function reviewCatalogSync(previewOnly, candidate, expectedRevision) {
  try {
    let text;
    if (candidate === null) {
      const response = await fetch("https://raw.githubusercontent.com/litch07/uiu-course-decoder/main/courses.json", { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      text = await response.text();
    } else { text = JSON.stringify(candidate); }
    const MAX_SYNC_BYTES = 2 * 1024 * 1024;
    if (new Blob([text]).size > MAX_SYNC_BYTES) {
      throw new Error("Remote catalog too large (exceeds 2 MB safety limit)");
    }
    let data;
    try {
      data = CourseData.parse(text);
    } catch (e) {
      throw new Error("Invalid format: Not valid JSON");
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error("Invalid format: Not a JSON object");
    }

    data = CourseData.validateCatalog(data);

    const { remoteCourses: prevRemote, userCourses, softDeletedCourses, hardDeletedCourses } =
      await chrome.storage.local.get(["remoteCourses", "userCourses", "softDeletedCourses", "hardDeletedCourses"]);
    const revision = JSON.stringify(prevRemote || {});
    if (!previewOnly && (expectedRevision === null || expectedRevision !== revision)) throw new Error("Catalog changed since review. Check for updates again.");
    const bundledResponse = await fetch(COURSES_URL);
    if (!bundledResponse.ok) throw new Error("Could not read the bundled catalog.");
    const bundled = await bundledResponse.json();

    // Compare the combined catalogs so existing missing references from Trash do not block an update.
    const currentCatalog = CourseData.mergeCatalog(bundled, prevRemote, userCourses, softDeletedCourses, hardDeletedCourses);
    const updatedCatalog = CourseData.mergeCatalog(bundled, data, userCourses, softDeletedCourses, hardDeletedCourses);
    const issueKey = issue => JSON.stringify([issue.type, issue.code, issue.prerequisite, issue.curriculum]);
    const existingIssues = new Set(CourseData.audit(currentCatalog).map(issueKey));
    const conflict = CourseData.audit(updatedCatalog).find(issue =>
      issue.severity === "error" && (issue.type === "cycle" || !existingIssues.has(issueKey(issue))));
    if (conflict) throw new Error("The update conflicts with your saved catalog. " + conflict.message + ".");

    const prevOfficial = CourseData.mergeCatalog(bundled, prevRemote);
    const nextOfficial = CourseData.mergeCatalog(bundled, data);
    const addedCodes = [];
    const updatedCodes = [];
    const updatedDetails = {};
    for (const [code, course] of Object.entries(nextOfficial)) {
      if (!Object.hasOwn(prevOfficial, code)) {
        addedCodes.push(code);
        continue;
      }
      const changes = CourseData.describeChanges(prevOfficial[code], course);
      if (changes.length) {
        updatedCodes.push(code);
        updatedDetails[code] = changes.map(change => change.field);
      }
    }
    const removedCodes = Object.keys(prevOfficial).filter(code => !Object.hasOwn(nextOfficial, code));

    const timestamp = Date.now();
    const lastSyncResult = {
      added: addedCodes.length,
      updated: updatedCodes.length,
      removed: removedCodes.length,
      addedCodes,
      updatedCodes,
      removedCodes,
      updatedDetails,
      total: Object.keys(data).length,
      warnings: CourseData.audit(data).filter(issue => issue.severity === "warning"),
      timestamp
    };

    if (previewOnly) return { success: true, catalog: data, baselineRevision: revision, stats: lastSyncResult };

    await writeCatalog({
      type: "APPLY_CATALOG_UPDATE",
      remoteCourses: data,
      lastSyncedAt: timestamp,
      lastSyncResult
    });

    return { success: true, lastSyncedAt: timestamp, stats: lastSyncResult };
  } catch (err) {
    console.warn("[CourseDecoder] Sync failed:", err.message || err);
    return { success: false, error: err.message || "Failed to fetch remote courses" };
  }
}

const DEFAULT_ALLOWED_SITES = [
  "ucam.uiu.ac.bd",
  "elms.uiu.ac.bd",
  "docs.google.com"
];

// Match hostname against wildcard and subdomain patterns
function isDomainAllowed(host, allowedSites) {
  if (!host) return false;
  const h = host.toLowerCase().trim();
  return (allowedSites || []).some((pattern) => {
    if (!pattern) return false;
    const p = pattern.toLowerCase().trim();
    if (h === p) return true;
    if (p.startsWith("*.")) {
      const baseDomain = p.slice(2);
      if (h === baseDomain || h.endsWith("." + baseDomain)) return true;
    }
    if (h.endsWith("." + p)) return true;
    const re = "^" + p.replace(/\./g, "\\.").replace(/\*/g, ".*") + "$";
    try {
      return new RegExp(re, "i").test(h);
    } catch (_) {
      return false;
    }
  });
}

chrome.runtime.onInstalled.addListener(async (details) => {
  await loadAndStoreCourses();

  // Initialize default settings on first install
  const existing = await chrome.storage.local.get(["mode", "allowedSites"]);
  if (!existing.mode) await chrome.storage.local.set({ mode: "highlight" });
  if (!Array.isArray(existing.allowedSites)) {
    await chrome.storage.local.set({ allowedSites: DEFAULT_ALLOWED_SITES });
    existing.allowedSites = DEFAULT_ALLOWED_SITES;
  }

  await syncRegisteredContentScripts();

  // Inject content script into active matching tabs
  if (details && (details.reason === "update" || details.reason === "install")) {
    const allowedSites = existing.allowedSites || [];
    if (allowedSites.length > 0) {
      try {
        const tabs = await chrome.tabs.query({});
        for (const tab of tabs) {
          if (!tab.url || !tab.id) continue;
          try {
            const url = new URL(tab.url);
            if (!url.protocol.startsWith("http")) continue;
            if (isDomainAllowed(url.hostname, allowedSites)) {
              await chrome.scripting.executeScript({
                target: { tabId: tab.id, allFrames: true },
                files: ["content.js"]
              }).catch(() => { });
            }
          } catch (_) { }
        }
      } catch (_) { }
    }
  }
});

// Sync catalog and content scripts on startup
chrome.runtime.onStartup.addListener(async () => {
  await loadAndStoreCourses();
  await syncRegisteredContentScripts();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (["ADD_COURSES", "EDIT_COURSE", "UPDATE_TRASH", "RESET_CATALOG", "UPDATE_COURSE_PLAN", "DISMISS_SYNC_RESULT"].includes(message.type)) {
    loadAndStoreCourses(message).then(sendResponse);
    return true;
  }
  if (message.type === "APPLY_CATALOG_UPDATE") {
    syncCourses(false, message.catalog, message.baselineRevision).then(sendResponse);
    return true;
  }
  if (message.type === "SYNC_COURSES") {
    syncCourses(true).then(sendResponse);
    return true;
  }
});

// Synchronize dynamic content scripts with allowedSites and granted origins
let contentScriptRegistration = Promise.resolve();
function syncRegisteredContentScripts() {
  contentScriptRegistration = contentScriptRegistration.then(async () => {
    if (!chrome.scripting || !chrome.scripting.registerContentScripts) return;

    try {
      const { allowedSites = [] } = await chrome.storage.local.get("allowedSites");

      const validMatches = [];
      for (const site of allowedSites) {
        const matchPattern = site.startsWith("*.")
          ? `*://${site}/*`
          : (site.includes("://") ? site : `*://${site}/*`);

        try {
          const hasPerm = await chrome.permissions.contains({ origins: [matchPattern] });
          if (hasPerm) {
            validMatches.push(matchPattern);
          }
        } catch (_) { }
      }

      const registration = {
        id: "cce-dynamic-content-script",
        js: ["content.js"],
        matches: [...new Set(validMatches)].sort(),
        excludeMatches: ["*://*/*.pdf", "*://*/*.svg", "*://*/*.xml"],
        allFrames: true,
        runAt: "document_idle"
      };
      const [current] = await chrome.scripting.getRegisteredContentScripts({ ids: [registration.id] });
      const unchanged = current && Object.entries(registration).every(([key, value]) =>
        Array.isArray(value) ? JSON.stringify([...(current[key] || [])].sort()) === JSON.stringify([...value].sort()) : current[key] === value);
      if (unchanged) return;
      if (current) await chrome.scripting.unregisterContentScripts({ ids: [registration.id] });
      if (registration.matches.length) await chrome.scripting.registerContentScripts([registration]);
    } catch (err) {
      console.warn("[CourseDecoder] Failed to sync registered content scripts:", err);
    }
  });
  return contentScriptRegistration;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.allowedSites) {
    syncRegisteredContentScripts();
  }
});

chrome.permissions.onRemoved?.addListener(() => {
  syncRegisteredContentScripts();
});

// Register site when origin permission is granted
chrome.permissions.onAdded.addListener(async (permissions) => {
  if (!permissions || !permissions.origins) return;

  const { allowedSites: currentSites = [] } = await chrome.storage.local.get("allowedSites");
  let newSites = [...currentSites];
  let changed = false;

  for (const origin of permissions.origins) {
    const match = origin.match(/:\/\/(?:www\.)?([^\/:]+)/);
    if (match) {
      const host = match[1];
      if (!newSites.includes(host)) {
        newSites.push(host);
        changed = true;
      }
    }
  }

  if (changed) {
    await chrome.storage.local.set({ allowedSites: newSites });
  }

  await syncRegisteredContentScripts();

  // Inject content script into active matching tabs
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.url || !tab.id) continue;
      try {
        const matchesOrigin = permissions.origins.some(origin => {
          const pat = "^" + origin.replace(/\./g, "\\.").replace(/\*/g, ".*") + "$";
          return new RegExp(pat, "i").test(tab.url);
        });
        if (matchesOrigin) {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id, allFrames: true },
            files: ["content.js"]
          }).catch(() => { });
        }
      } catch (_) { }
    }
  } catch (_) { }
});

// Inject content script on navigation for permitted sites
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete") return;
  if (!tab.url || !tab.url.startsWith("http")) return;

  try {
    const url = new URL(tab.url);
    const { allowedSites = [] } = await chrome.storage.local.get("allowedSites");
    const isAllowed = isDomainAllowed(url.hostname, allowedSites);

    if (isAllowed) {
      let hasPerm = false;
      try {
        hasPerm = await chrome.permissions.contains({ origins: [`*://${url.hostname}/*`] });
      } catch (_) { }
      if (!hasPerm) {
        for (const pattern of allowedSites) {
          if (isDomainAllowed(url.hostname, [pattern])) {
            const originPattern = pattern.startsWith("*.") ? `*://${pattern}/*` : `*://${pattern}/*`;
            try {
              if (await chrome.permissions.contains({ origins: [originPattern] })) {
                hasPerm = true;
                break;
              }
            } catch (_) { }
          }
        }
      }

      if (hasPerm) {
        await chrome.scripting.executeScript({
          target: { tabId: tabId, allFrames: true },
          files: ["content.js"]
        }).catch(() => { });
      }
    }
  } catch (_) { }
});

syncRegisteredContentScripts().catch(() => { });
