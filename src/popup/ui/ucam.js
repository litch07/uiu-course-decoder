// Finds the UCAM tab and reads one table from it, only after the student presses Load.
import { UCAM_HOME, UCAM_PATTERN } from "../../shared/ucam-page.js";

/** The tab to read: the wanted page when it is open, or else another UCAM tab. The one used last comes first. */
async function ucamTab(isWanted) {
  const tabs = await chrome.tabs.query({ url: UCAM_PATTERN });
  return tabs.sort((a, b) => isWanted(b.url) - isWanted(a.url) || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0] ?? null;
}

/** Shows the wanted page. Other UCAM tabs are left alone: the student may be in the middle of something there. */
export async function openUcam(isWanted) {
  const tab = await ucamTab(isWanted);
  if (isWanted(tab?.url)) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else await chrome.tabs.create({ url: UCAM_HOME });
}

/** What `reader`, a function of shared/ucam-page.js, found: its result, or { status: "no-access" | "not-open" | "failed" }. */
export async function readUcam(reader, isWanted) {
  // Already granted in Chrome; Firefox lets people switch website access off.
  if (!(await chrome.permissions.request({ origins: [UCAM_PATTERN] }).catch(() => true))) return { status: "no-access" };
  const tab = await ucamTab(isWanted);
  if (!tab) return { status: "not-open" };
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [reader],
      func: async name => (await import(chrome.runtime.getURL("src/shared/ucam-page.js")))[name](document)
    });
    if (result?.status) return result;
  } catch (error) { console.warn("[CourseDecoder] Could not read the UCAM page:", error); }
  return { status: "failed" };
}
