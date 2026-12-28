// Loads the classes, plan, results or exams after the student pressed a button in the extension. A tab that shows the page is read
// where it is. Otherwise the page is opened in a tab of its own behind the student's, read there, and closed again.
// The student's own tabs are never sent to another page, and nobody is signed in: a sign-in form is left for the student.
import { UIU_PAGES } from "../shared/uiu-pages.js";

const LOOK_EVERY = 300;
/** A page that is there but shows neither the table nor a sign-in form may still be filling in. */
const SETTLE = 3000;
const GIVE_UP = 25_000;
/** A sleeping tab, or one with an open message box, never answers. */
const NO_ANSWER = 3000;

const later = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * browser: chrome; save(capture): saves it when nothing has to be asked, see savePage in catalog-service.js
 * wait, now: the clock, for tests
 */
export function createPageLoader({ browser, save, wait = later, now = () => Date.now(), log = console }) {
  /** What the tab shows, see lookAt, or { status: "failed" } for a page that cannot be read, such as the browser's error page. */
  async function look(tabId, name) {
    const reading = browser.scripting.executeScript({
      target: { tabId }, args: [name],
      func: async page => (await import(chrome.runtime.getURL("src/content/read-page.js"))).lookHere(page)
    }).then(([frame]) => frame?.result?.status ? frame.result : { status: "failed" }, () => ({ status: "failed" }));
    return Promise.race([reading, wait(NO_ANSWER).then(() => ({ status: "failed" }))]);
  }

  /** The tabs of the website that are awake: the wanted page first, then the one used last. */
  async function openTabs({ pattern, isPage }) {
    const tabs = await browser.tabs.query({ url: pattern });
    return tabs.filter(tab => !tab.discarded && !tab.frozen)
      .sort((a, b) => isPage(b.url) - isPage(a.url) || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
  }

  /** Looks at a loading tab until it is clear what it shows. followed: the link that led here; the page before it still has it. */
  async function settle(tabId, name, followed) {
    const end = now() + GIVE_UP;
    let since = null;
    while (now() < end) {
      await wait(LOOK_EVERY);
      const tab = await browser.tabs.get(tabId).catch(() => null);
      if (!tab) return { status: "closed" };
      const found = await look(tabId, name);
      if (found.status === "ok" || found.status === "signed-out" || (found.status === "link" && found.link !== followed)) return found;
      if (tab.status !== "complete") since = null;
      else if (now() - (since ??= now()) >= SETTLE) return found;
    }
    return { status: "slow" };
  }

  /** Closes the loader's own tab, unless the student has moved to it. */
  async function close(tabId) {
    const tab = await browser.tabs.get(tabId).catch(() => null);
    if (tab && !tab.active) await browser.tabs.remove(tabId).catch(() => {});
  }

  /** Opens the page in a new tab behind the others. address: the page itself, or where the website begins and its menu leads on */
  async function openAndRead(name, address) {
    const { start } = UIU_PAGES[name];
    const { id } = await browser.tabs.create({ url: address, active: false });
    let followed = address === start ? "" : address;
    let found = await settle(id, name, followed);
    if (found.status === "link") {
      followed = found.link;
      await browser.tabs.update(id, { url: followed });
      found = await settle(id, name, followed);
    }
    // The student signs in there, or the page needs more time: it stays open.
    if (found.status === "signed-out" || found.status === "slow") return { ...found, tabId: id };
    await close(id);
    return found.status === "link" ? { status: "other-page" } : found;
  }

  async function read(name) {
    let link = "";
    let signIn = null;
    for (const { id } of await openTabs(UIU_PAGES[name])) {
      const found = await look(id, name);
      if (found.status === "ok") return found;
      link ||= found.link ?? "";
      if (found.status === "signed-out") signIn ??= id;
    }
    if (signIn !== null && !link) return { status: "signed-out", tabId: signIn };
    return openAndRead(name, link || UIU_PAGES[name].start);
  }

  /**
   * page: "classes", "plan", "results" or "exams". Answers { ok: true, status }. With status "ok" also what save answered and the capture,
   * for the review. With "signed-out" or "slow" also tabId, the tab to show. Other: "empty", "not-found", "other-page", "closed", "failed".
   */
  async function load(page) {
    if (!Object.hasOwn(UIU_PAGES, page)) return { ok: false };
    try {
      const { status, tabId, link, ...capture } = await read(page);
      if (status !== "ok") return { ok: true, status, tabId };
      const saved = await save(capture);
      return saved.empty ? { ok: true, status: "empty" } : { ...saved, status, capture };
    } catch (error) {
      log.error?.("[CourseDecoder] Could not load the page:", error);
      return { ok: true, status: "failed" };
    }
  }

  return { load };
}
