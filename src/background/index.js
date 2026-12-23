// Background worker: builds the catalog, checks for new data, answers popup messages and registers the page script.
import { createCatalogService } from "./catalog-service.js";
import { injectIntoOpenTabs, injectIntoTab, syncRegistration } from "./content-scripts.js";
import { createDataUpdates, DATA_URL } from "./data-updates.js";
import { migrate } from "./migrate.js";
import { listenForClicks, REMINDER_ALARM, runReminder } from "./reminder.js";
import { banner, CATALOG_FILE, cleanNotice, META_FILE } from "../shared/data-feed.js";
import { calendarAudience, cleanProfile } from "../shared/programs.js";
import { DEFAULT_SITES, hostFromOrigin } from "../shared/sites.js";
import { KEYS, LOOKUP_KEY, MESSAGES, OPEN_KEY } from "../shared/storage.js";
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
    .catch(() => { throw new Error("Could not reach GitHub. Check your connection and try again."); });
  if (!response.ok) throw new Error("Could not download the course data (HTTP " + response.status + "). Try again later.");
  return new Uint8Array(await response.arrayBuffer());
}

const catalog = createCatalogService({ storage, loadBundled: async () => JSON.parse(await readPackaged(CATALOG_FILE)) });
const updates = createDataUpdates({ storage, catalog, loadPackagedList: () => readPackaged(META_FILE), fetchBytes });

/** A dot on the toolbar icon while a captured schedule waits for review or the Home banner has something new. */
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

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: DECODE_MENU, title: "Decode course code “%s”", contexts: ["selection"] });
  });
});

const openTab = view => chrome.tabs.create({ url: chrome.runtime.getURL("src/popup/popup.html#" + view) });

/** Opens the popup at a view, such as "courses/exams", or a tab where the browser does not let the popup open by itself. */
async function openAt(view) {
  await chrome.storage.session.set({ [OPEN_KEY]: view });
  try {
    await chrome.action.openPopup();
  } catch {
    await chrome.storage.session.remove(OPEN_KEY);
    await openTab(view);
  }
}

chrome.contextMenus.onClicked.addListener(({ menuItemId, selectionText = "" }) => {
  if (menuItemId !== DECODE_MENU) return;
  // The popup must be opened during the click itself, so nothing is awaited before it.
  const saved = chrome.storage.session.set({ [LOOKUP_KEY]: selectionText.slice(0, 200) });
  (chrome.action.openPopup?.() ?? Promise.reject()).catch(async () => {
    await saved;
    await openTab("lookup");
  });
});

chrome.runtime.onInstalled.addListener(async () => {
  await prepare();
  const stored = await storage.get([KEYS.mode, KEYS.allowedSites]);
  const defaults = {};
  if (!stored[KEYS.mode]) defaults[KEYS.mode] = "highlight";
  // An empty list is a choice the student made; only a missing list gets the defaults.
  if (!Array.isArray(stored[KEYS.allowedSites])) defaults[KEYS.allowedSites] = [...DEFAULT_SITES];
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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === MESSAGES.enableTab && Number.isInteger(message.tabId)) {
    syncRegistration().then(() => injectIntoTab(message.tabId)).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (message?.type === MESSAGES.openCalendarGuide) {
    openTab("calendar-guide").then(() => sendResponse({ ok: true }));
    return true;
  }
  const service = [catalog, updates].find(item => item.handles(message?.type));
  if (!service) return false;
  service.handle(message).then(response => {
    sendResponse(response);
    // Shows the review right away where the browser allows it. The badge covers the rest.
    if (message.type === MESSAGES.saveCapture && response.ok) chrome.action.openPopup?.().catch(() => {});
    if (message.type === MESSAGES.saveExams && response.ok) openAt("courses/exams");
  });
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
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
