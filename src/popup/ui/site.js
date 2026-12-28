// The website in the open tab, and whether course codes are decoded there.
import { isHostEnabled, originPattern, widerSite } from "../../shared/sites.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { save, state } from "../store.js";

/** status: "on", "off" or "no-access" when it is in the list but the browser does not allow it. host is "" when the tab is no website. */
export const site = { host: "", tabId: null, status: "off" };

const allowed = pattern => chrome.permissions.contains({ origins: [pattern] }).catch(() => false);

async function siteStatus() {
  if (!site.host || !isHostEnabled(site.host, state.sites)) return "off";
  const patterns = [site.host, ...state.sites.filter(entry => isHostEnabled(site.host, [entry]))].map(originPattern);
  return (await Promise.all(patterns.map(allowed))).includes(true) ? "on" : "no-access";
}

/** The entries of the list the browser gives no access to. */
export async function sitesWithoutAccess() {
  const access = await Promise.all(state.sites.map(entry => allowed(originPattern(entry))));
  return state.sites.filter((_, index) => !access[index]);
}

/** Finds out again whether the open website is decoded. */
export async function checkSite() {
  site.status = await siteStatus();
}

/** Reads the address of the open tab. It stays the same while the popup is open. */
export async function readSite() {
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  try {
    const { protocol, hostname } = new URL(active?.url || "");
    if (protocol === "http:" || protocol === "https:") Object.assign(site, { host: hostname, tabId: active.id });
  } catch { /* no website */ }
  await checkSite();
}

/** Turns decoding on or off for the open website, or for an entry of the list. Returns false when the browser was not allowed to. */
export async function switchSite(on, host = site.host) {
  if (!on) {
    await save({ [KEYS.allowedSites]: state.sites.filter(entry => entry !== host) });
    return true;
  }
  // Ask first: the permission prompt needs the click that started it.
  if (!(await chrome.permissions.request({ origins: [originPattern(host)] }).catch(() => false))) return false;
  if (!isHostEnabled(host, state.sites)) await save({ [KEYS.allowedSites]: [...state.sites, host] });
  if (host === site.host && site.tabId != null) await chrome.runtime.sendMessage({ type: MESSAGES.enableTab, tabId: site.tabId }).catch(() => {});
  return true;
}

/** The wider entry, such as *.uiu.ac.bd, that turns decoding on here, or "". */
export const coveredBy = () => widerSite(site.host, state.sites);
