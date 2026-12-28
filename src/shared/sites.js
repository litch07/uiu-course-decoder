// Enabled websites: matching a page host against the saved list, and permission patterns.

export const DEFAULT_SITES = Object.freeze(["ucam.uiu.ac.bd", "elms.uiu.ac.bd", "docs.google.com"]);

/**
 * "uiu.ac.bd" matches itself and its subdomains, "*.uiu.ac.bd" matches the same,
 * and other "*" wildcards match any characters.
 */
export function siteMatches(host, site) {
  if (!host || !site) return false;
  const h = String(host).toLowerCase().trim();
  const p = String(site).toLowerCase().trim();
  const base = p.startsWith("*.") ? p.slice(2) : p;
  if (h === base || h.endsWith("." + base)) return true;
  if (!p.includes("*")) return false;
  const pattern = "^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$";
  return new RegExp(pattern, "i").test(h);
}

export const isHostEnabled = (host, sites) => (sites || []).some(site => siteMatches(host, site));

/** What students call a website, or its address. */
export function siteName(host) {
  return { "ucam.uiu.ac.bd": "UCAM", "elms.uiu.ac.bd": "eLMS", "docs.google.com": "Google Sheets" }[host] ?? host;
}

/** The enabled entry that covers more than this one website, such as *.uiu.ac.bd, or "". */
export const widerSite = (host, sites) => (sites || []).includes(host) ? "" : (sites || []).find(site => siteMatches(host, site)) ?? "";

/** Host permission pattern for a saved site, e.g. "*.uiu.ac.bd" -> "*://*.uiu.ac.bd/*". */
export function originPattern(site) {
  const value = String(site).trim().toLowerCase();
  if (value.includes("://")) return value;
  return "*://" + (value.startsWith("*") && !value.startsWith("*.") ? value.replace(/^\*+/, "") : value) + "/*";
}

/** Cleans what a student typed into the website field. Returns "" when it is not an address. */
export function normalizeSiteInput(value) {
  let text = String(value || "").trim().toLowerCase();
  text = text.replace(/^[a-z]+:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "");
  if (!text.includes(".") || !/^(\*\.)?[a-z0-9*.-]+$/.test(text)) return "";
  return text;
}

/** Host from a granted origin, e.g. "*://www.example.com/*" -> "www.example.com". */
export const hostFromOrigin = origin => String(origin).match(/:\/\/([^/:]+)/)?.[1] || "";

/** Files that run on enabled pages. The loader imports the rest of the page script. */
export const CONTENT_SCRIPT = Object.freeze({
  js: ["src/content/loader.js"],
  css: ["src/content/content.css"]
});

/** Permission patterns that cover a saved site: the site itself and, for a plain host, its subdomains. */
export function sitePatterns(site) {
  const own = originPattern(site);
  const value = String(site).trim().toLowerCase();
  return value.includes("*") || value.includes("://") ? [own] : [own, "*://*." + value + "/*"];
}
