// Shows UCAM or UIU's exam site to the student. Reading a page is the work of background/page-loader.js.
import { UIU_PAGES } from "../../shared/uiu-pages.js";

export async function showTab(id) {
  const tab = await chrome.tabs.update(id, { active: true });
  await chrome.windows?.update(tab.windowId, { focused: true });
}

/** The page itself when it is open already, or else the start of its website in a new tab. Other tabs are left alone. */
export async function openSite(name) {
  const { pattern, start, isPage } = UIU_PAGES[name];
  const tab = (await chrome.tabs.query({ url: pattern })).find(({ url }) => isPage(url));
  if (tab) await showTab(tab.id);
  else await chrome.tabs.create({ url: start });
}
