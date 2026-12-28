// The pages the student opened, the visible one last. It starts with one of the tabs. Pure, without the page itself.
//
// entry: { name, params } and whatever the router keeps with it, such as the scroll position
// isTab(name): the page is one of the tabs now. A phone has more of them than the popup.

export function createStack(isTab) {
  let entries = [];
  return {
    /** Opens a page on top of the current one, or in its place. A tab always starts at its first page. */
    go(name, params = {}, replace = false) {
      if (isTab(name)) entries = [];
      else if (replace) entries.pop();
      entries.push({ name, params });
    },
    /** Starts again with these pages: [[name, params]], the tab first. */
    open(pages) {
      entries = pages.map(([name, params = {}]) => ({ name, params }));
    },
    /** Puts back the entries of an earlier time, see page-visits.js. */
    restore(earlier) {
      entries = earlier.slice();
    },
    /** Goes back one page. Returns false on the first page of a tab. */
    back() {
      if (entries.length < 2) return false;
      entries.pop();
      return true;
    },
    /** Goes back to a page that is open below, and closes the pages above it. Returns false when it is not open there. */
    backTo(name) {
      const index = entries.slice(0, -1).findLastIndex(entry => entry.name === name);
      if (index < 0) return false;
      entries = entries.slice(0, index + 1);
      return true;
    },
    /** The tab these pages belong to. */
    tab: () => (entries.findLast(({ name }) => isTab(name)) ?? entries[0])?.name ?? "",
    top: () => entries.at(-1) ?? null,
    entries: () => entries.slice()
  };
}
