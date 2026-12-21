// Background worker: builds the catalog, answers popup messages and manages page script registration.
import { createCatalogService, SHARED_CATALOG_URL } from "./catalog-service.js";
import { injectIntoOpenTabs, injectIntoTab, syncRegistration } from "./content-scripts.js";
import { migrate } from "./migrate.js";
import { DEFAULT_SITES, hostFromOrigin } from "../shared/sites.js";
import { KEYS, MESSAGES } from "../shared/storage.js";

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

async function fetchShared() {
  const response = await fetch(SHARED_CATALOG_URL, { cache: "no-cache" });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.text();
}

const catalog = createCatalogService({ storage, loadBundled, fetchShared });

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
});

chrome.runtime.onStartup.addListener(async () => {
  await prepare();
  await syncRegistration();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === MESSAGES.enableTab && Number.isInteger(message.tabId)) {
    syncRegistration().then(() => injectIntoTab(message.tabId)).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (!catalog.handles(message?.type)) return false;
  catalog.handle(message).then(sendResponse);
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[KEYS.allowedSites]) syncRegistration();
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
