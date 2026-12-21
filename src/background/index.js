// Background worker: builds the catalog, checks for new data, answers popup messages and registers the page script.
import { createCatalogService } from "./catalog-service.js";
import { injectIntoOpenTabs, injectIntoTab, syncRegistration } from "./content-scripts.js";
import { createDataUpdates, DATA_URL } from "./data-updates.js";
import { migrate } from "./migrate.js";
import { banner, cleanNotice } from "../shared/data-feed.js";
import { DEFAULT_SITES, hostFromOrigin } from "../shared/sites.js";
import { KEYS, MESSAGES } from "../shared/storage.js";

const UPDATE_ALARM = "data-updates";
const UPDATE_MINUTES = 12 * 60;

const storage = {
  get: keys => chrome.storage.local.get(keys),
  set: values => chrome.storage.local.set(values),
  remove: keys => chrome.storage.local.remove(keys)
};

async function loadBundled() {
  const response = await fetch(chrome.runtime.getURL("courses.json"));
  if (!response.ok) throw new Error("Could not read the bundled catalog (HTTP " + response.status + ")");
  return response.json();
}

/** The version in the address keeps GitHub's cache from answering with an older copy of the file. */
async function fetchBytes(path, version) {
  const response = await fetch(DATA_URL + path + (version ? "?v=" + version : ""), { cache: "no-cache" })
    .catch(() => { throw new Error("Could not reach GitHub. Check your connection and try again."); });
  if (!response.ok) throw new Error("Could not download the course data (HTTP " + response.status + "). Try again later.");
  return new Uint8Array(await response.arrayBuffer());
}

const catalog = createCatalogService({ storage, loadBundled });
const updates = createDataUpdates({ storage, catalog, fetchBytes });

/** A dot on the toolbar icon while the Home banner has something new. */
async function showBadge() {
  const unseen = banner(cleanNotice((await storage.get(KEYS.updateNotice))[KEYS.updateNotice]))?.unseen;
  await chrome.action.setBadgeBackgroundColor({ color: "#a8492c" });
  await chrome.action.setBadgeTextColor({ color: "#ffffff" });
  await chrome.action.setBadgeText({ text: unseen ? "•" : "" });
}

async function checkForUpdates() {
  await updates.check();
  await showBadge();
}

async function prepare() {
  await migrate(storage).catch(error => console.error("[CourseDecoder] Could not move data from the older version:", error));
  await catalog.rebuild();
}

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
  await checkForUpdates();
});

chrome.runtime.onStartup.addListener(async () => {
  await prepare();
  await syncRegistration();
  await checkForUpdates();
});

chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === UPDATE_ALARM) checkForUpdates(); });

// Creating an alarm again would restart its countdown, so only a missing one is created.
chrome.alarms.get(UPDATE_ALARM).then(alarm => {
  if (!alarm) chrome.alarms.create(UPDATE_ALARM, { delayInMinutes: UPDATE_MINUTES, periodInMinutes: UPDATE_MINUTES });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === MESSAGES.enableTab && Number.isInteger(message.tabId)) {
    syncRegistration().then(() => injectIntoTab(message.tabId)).then(() => sendResponse({ ok: true }));
    return true;
  }
  const service = [catalog, updates].find(item => item.handles(message?.type));
  if (!service) return false;
  service.handle(message).then(sendResponse);
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[KEYS.allowedSites]) syncRegistration();
  if (changes[KEYS.updateNotice]) showBadge();
});

chrome.permissions.onRemoved?.addListener(() => syncRegistration());

// Access granted from the browser's own site settings also enables the site here.
chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  const { [KEYS.allowedSites]: sites = [] } = await storage.get(KEYS.allowedSites);
  const added = origins.map(hostFromOrigin).filter(host => host && (host.startsWith("*.") || !host.includes("*")) && !sites.includes(host));
  const next = [...sites, ...new Set(added)];
  if (added.length) await storage.set({ [KEYS.allowedSites]: next });
  await syncRegistration();
  await injectIntoOpenTabs(next.filter(site => origins.some(origin => hostFromOrigin(origin) === site)));
});

syncRegistration();
