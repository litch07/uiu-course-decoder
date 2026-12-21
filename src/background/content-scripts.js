// Keeps the page script registered for enabled websites the student granted access to.
import { CONTENT_SCRIPT, isHostEnabled, sitePatterns } from "../shared/sites.js";
import { KEYS } from "../shared/storage.js";

const REGISTRATION_ID = "cce-dynamic-content-script";

let pending = Promise.resolve();

/** Registers the content script for every enabled site with granted permission. Calls run in order. */
export function syncRegistration() {
  pending = pending.then(async () => {
    if (!chrome.scripting?.registerContentScripts) return;
    try {
      const { [KEYS.allowedSites]: sites = [] } = await chrome.storage.local.get(KEYS.allowedSites);
      const matches = [];
      for (const origin of sites.flatMap(sitePatterns)) {
        if (await chrome.permissions.contains({ origins: [origin] }).catch(() => false)) matches.push(origin);
      }
      const registration = {
        id: REGISTRATION_ID,
        js: CONTENT_SCRIPT.js,
        css: CONTENT_SCRIPT.css,
        matches: [...new Set(matches)].sort(),
        excludeMatches: ["*://*/*.pdf", "*://*/*.svg", "*://*/*.xml"],
        allFrames: true,
        runAt: "document_idle"
      };
      const [existing] = await chrome.scripting.getRegisteredContentScripts({ ids: [REGISTRATION_ID] });
      const same = existing && Object.entries(registration).every(([key, value]) => Array.isArray(value)
        ? JSON.stringify([...(existing[key] || [])].sort()) === JSON.stringify([...value].sort())
        : existing[key] === value);
      if (same) return;
      if (existing) await chrome.scripting.unregisterContentScripts({ ids: [REGISTRATION_ID] });
      if (registration.matches.length) await chrome.scripting.registerContentScripts([registration]);
    } catch (error) {
      console.warn("[CourseDecoder] Could not update the page script registration:", error);
    }
  });
  return pending;
}

/** Runs the page script now in one tab (the registration only covers pages loaded later). */
export async function injectIntoTab(tabId) {
  const target = { tabId, allFrames: true };
  await chrome.scripting.insertCSS({ target, files: CONTENT_SCRIPT.css }).catch(() => {});
  await chrome.scripting.executeScript({ target, files: CONTENT_SCRIPT.js }).catch(() => {});
}

/** Injects into open tabs whose host is enabled (after install, update or a new permission). */
export async function injectIntoOpenTabs(sites) {
  if (!sites?.length) return;
  const tabs = await chrome.tabs.query({}).catch(() => []);
  for (const tab of tabs) {
    if (!tab.id || !tab.url) continue;
    let url;
    try { url = new URL(tab.url); } catch { continue; }
    if (url.protocol.startsWith("http") && isHostEnabled(url.hostname, sites)) await injectIntoTab(tab.id);
  }
}
