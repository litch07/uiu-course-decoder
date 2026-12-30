// The pages for big jobs. They need more room than the popup has, so they always open in a browser tab.
export const TAB_PAGES = ["plan", "update-plan", "review-plan", "advising-sheet", "electives", "plan-add", "catalog", "results", "update-results", "results-paste", "review-results",
  "prerequisite-map", "print-week", "print-routine", "print-exams", "print-calendar", "print-results", "print-plan", "print-grading"];

export const isTabPage = view => TAB_PAGES.includes(view);

const PAGE = "src/popup/popup.html#";

/** Shows a page, such as "plan" or "course/CSE 1111", in the tab of the extension that is open already, or in a new one. */
export async function openInTab(view, browser = chrome) {
  const url = browser.runtime.getURL(PAGE) + encodeURI(view);
  const open = (await browser.tabs.query({})).filter(tab => tab.url?.startsWith(browser.runtime.getURL(PAGE)));
  const tab = open.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
  if (!tab) return void await browser.tabs.create({ url });
  await browser.tabs.update(tab.id, { active: true, ...(tab.url === url ? {} : { url }) });
  await browser.windows?.update(tab.windowId, { focused: true });
}
