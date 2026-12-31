// Background worker: builds the catalog, checks for new data, answers popup messages and registers the page script.
import { createCatalogService } from "./catalog-service.js";
import { injectIntoOpenTabs, injectIntoTab, syncRegistration } from "./content-scripts.js";
import { createDataUpdates, DATA_URL } from "./data-updates.js";
import { defaultSettings } from "./defaults.js";
import { createExamCheck } from "./exam-check.js";
import { migrate } from "./migrate.js";
import { createPageLoader } from "./page-loader.js";
import { listenForClicks, REMINDER_ALARM, runReminder } from "./reminder.js";
import { banner, CATALOG_FILE, cleanNotice } from "../shared/data-feed.js";
import { OFFERINGS_FILE } from "../shared/curriculum.js";
import { createLoadNotes } from "../shared/load-notes.js";
import { calendarAudience, cleanProfile } from "../shared/programs.js";
import { hostFromOrigin } from "../shared/sites.js";
import { KEYS, LOOKUP_KEY, MESSAGES, OPEN_KEY } from "../shared/storage.js";
import { isTabPage, openInTab } from "../shared/tab-pages.js";
import { cleanReminder } from "../shared/tomorrow.js";

const UPDATE_ALARM = "data-updates";
const DECODE_MENU = "decode-selection";
const UPDATE_MINUTES = 12 * 60;

const storage = {
  get: keys => chrome.storage.local.get(keys),
  set: values => chrome.storage.local.set(values),
  remove: keys => chrome.storage.local.remove(keys)
};

async function readPackaged(path) {
  const response = await fetch(chrome.runtime.getURL(path));
  if (!response.ok) throw new Error("Could not read " + path + " (HTTP " + response.status + ")");
  return response.text();
}

/** The version in the address keeps GitHub's cache from answering with an older copy of the file. */
async function fetchBytes(path, version) {
  const response = await fetch(DATA_URL + path + (version ? "?v=" + version : ""), { cache: "no-cache" })
    .catch(() => { throw new Error("No connection. Your data still works."); });
  if (!response.ok) throw new Error("Could not download the course data (HTTP " + response.status + "). Try again later.");
  return new Uint8Array(await response.arrayBuffer());
}

const readJson = async path => JSON.parse(await readPackaged(path));
const catalog = createCatalogService({ storage, session: chrome.storage.session, loadBundled: () => readJson(CATALOG_FILE), loadAliases: () => readJson("data/aliases.json") });
const updates = createDataUpdates({ storage, catalog, loadPackaged: readPackaged, fetchBytes });

/** A public page or file of UIU or Google, loaded without any sign-in. */
async function fetchPublic(address) {
  const response = await fetch(address, { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.text();
}

const examCheck = createExamCheck({
  fetchText: fetchPublic, readLayers: catalog.readLayers,
  readOfferings: async () => (await storage.get(KEYS.programData))[KEYS.programData]?.offerings ?? readJson(OFFERINGS_FILE)
});

const loadNotes = createLoadNotes(chrome.storage.session);
const loader = createPageLoader({ browser: chrome });

/** A dot on the toolbar icon while something read on UCAM waits for a review or Classes has a new message. */
async function showBadge() {
  const stored = await storage.get([KEYS.updateNotice, KEYS.pendingImport]);
  const unseen = stored[KEYS.pendingImport] || banner(cleanNotice(stored[KEYS.updateNotice]))?.unseen;
  await chrome.action.setBadgeBackgroundColor({ color: "#a8492c" });
  await chrome.action.setBadgeTextColor({ color: "#ffffff" });
  await chrome.action.setBadgeText({ text: unseen ? "•" : "" });
}

async function checkForUpdates(options) {
  await updates.check(options);
  await showBadge();
}

async function prepare() {
  await migrate(storage).catch(error => console.error("[CourseDecoder] Could not move data from the older version:", error));
  await updates.usePackaged().catch(error => console.error("[CourseDecoder] Could not use the data in the package:", error));
  await catalog.rebuild();
}

// Browsers on phones may have no right-click menu. Without the "?." the whole background would stop there.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus?.removeAll(() => {
    chrome.contextMenus.create({ id: DECODE_MENU, title: "Decode course code “%s”", contexts: ["selection"] });
  });
});

/**
 * Opens the popup at a view, such as "exams" or "class-edit/CSE 1111", or a tab where the browser does not let the popup open by
 * itself: Chrome before 127, and Firefox while its window is in the background. Pages for big jobs always get a tab.
 */
async function openAt(view) {
  if (isTabPage(view)) return openInTab(view);
  await chrome.storage.session.set({ [OPEN_KEY]: view });
  try {
    await chrome.action.openPopup();
  } catch {
    await chrome.storage.session.remove(OPEN_KEY);
    await openInTab(view);
  }
}

chrome.contextMenus?.onClicked.addListener(({ menuItemId, selectionText = "" }) => {
  if (menuItemId !== DECODE_MENU) return;
  // The popup must be opened during the click itself, so nothing is awaited before it.
  const saved = chrome.storage.session.set({ [LOOKUP_KEY]: selectionText.slice(0, 200) });
  (chrome.action.openPopup?.() ?? Promise.reject()).catch(async () => {
    await saved;
    await openInTab("lookup");
  });
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await prepare();
  const stored = await storage.get([KEYS.mode, KEYS.allowedSites, KEYS.showExamInfo, KEYS.showPrerequisites]);
  const defaults = defaultSettings(stored, reason === "install");
  if (Object.keys(defaults).length) await storage.set(defaults);
  await syncRegistration();
  await injectIntoOpenTabs(defaults[KEYS.allowedSites] || stored[KEYS.allowedSites]);
  await runReminder(storage);
  await checkForUpdates();
});

chrome.runtime.onStartup.addListener(async () => {
  await prepare();
  await syncRegistration();
  await runReminder(storage);
  await checkForUpdates();
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === UPDATE_ALARM) checkForUpdates();
  if (alarm.name === REMINDER_ALARM) runReminder(storage);
});
listenForClicks();

// Creating an alarm again would restart its countdown, so only a missing one is created.
chrome.alarms.get(UPDATE_ALARM).then(alarm => {
  if (!alarm) chrome.alarms.create(UPDATE_ALARM, { delayInMinutes: UPDATE_MINUTES, periodInMinutes: UPDATE_MINUTES });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Opens tabs and answers with what was read, so only the extension's own pages can ask for it.
  if (message?.type === MESSAGES.loadPage && sender.url?.startsWith(chrome.runtime.getURL(""))) {
    // Kept here too, because the popup may be closed before the answer is there.
    loader.load(message.page).then(async response => {
      await loadNotes.keep(message.page, response);
      // A popup closes when the student clicks elsewhere. The review then waits until it is opened again.
      const isThere = !response.capture || await chrome.runtime.sendMessage({ type: MESSAGES.isWaiting, page: message.page }).catch(() => false);
      if (!isThere) await catalog.handle({ type: MESSAGES.saveCapture, capture: response.capture });
      sendResponse(response);
    });
    return true;
  }
  if (message?.type === MESSAGES.enableTab && Number.isInteger(message.tabId)) {
    syncRegistration().then(() => injectIntoTab(message.tabId)).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === MESSAGES.openView && /^[a-z-]+(?:\/[A-Z0-9 ]+)?$/.test(message.view)) {
    openAt(message.view).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === MESSAGES.openCalendarGuide) {
    openInTab("calendar-guide").then(() => sendResponse({ ok: true }));
    return true;
  }
  const service = [catalog, updates, examCheck].find(item => item.handles(message?.type));
  if (!service) return false;
  service.handle(message).then(response => {
    sendResponse(response);
    // A save button on a page of UIU that found nothing new changes no data.
    if (message.type === MESSAGES.savePage && response.ok) loadNotes.drop(message.capture?.kind ?? "classes");
    if (message.type === MESSAGES.saveCapture && response.ok) openAt("review-" + (message.capture.kind ?? "classes"));
  });
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  loadNotes.saved(Object.keys(changes));
  if (changes[KEYS.allowedSites]) syncRegistration();
  if (changes[KEYS.updateNotice] || changes[KEYS.pendingImport]) showBadge();
  const reminder = changes[KEYS.eveningReminder];
  if (reminder) {
    const [before, after] = [cleanReminder(reminder.oldValue), cleanReminder(reminder.newValue)];
    if (before.on !== after.on || before.time !== after.time) runReminder(storage);
  }
  // Graduate programs follow another academic calendar.
  const audience = value => calendarAudience(cleanProfile(value).program);
  const profile = changes[KEYS.studentProfile];
  if (profile && audience(profile.oldValue) !== audience(profile.newValue)) checkForUpdates({ again: true });
});

chrome.permissions.onRemoved?.addListener(async ({ permissions = [] }) => {
  if (permissions.includes("notifications")) {
    const { [KEYS.eveningReminder]: reminder } = await storage.get(KEYS.eveningReminder);
    await storage.set({ [KEYS.eveningReminder]: { ...cleanReminder(reminder), on: false } });
  }
  await syncRegistration();
});

// Access granted from the browser's own site settings also enables the site here.
chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  listenForClicks();
  const { [KEYS.allowedSites]: sites = [] } = await storage.get(KEYS.allowedSites);
  const added = origins.map(hostFromOrigin).filter(host => host && (host.startsWith("*.") || !host.includes("*")) && !sites.includes(host));
  const next = [...sites, ...new Set(added)];
  if (added.length) await storage.set({ [KEYS.allowedSites]: next });
  await syncRegistration();
  await injectIntoOpenTabs(next.filter(site => origins.some(origin => hostFromOrigin(origin) === site)));
});

syncRegistration();
