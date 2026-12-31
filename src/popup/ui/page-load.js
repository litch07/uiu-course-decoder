// The import buttons for the pages of UIU: they ask the background to open and read the page, and say what to do when it could not.
import { createLoadNotes } from "../../shared/load-notes.js";
import { loadProblem, waitText } from "../../shared/page-load.js";
import { isHostEnabled } from "../../shared/sites.js";
import { LOAD_NOTES_KEY, MESSAGES } from "../../shared/storage.js";
import { UCAM_HOST } from "../../shared/ucam-page.js";
import { UIU_PAGES } from "../../shared/uiu-pages.js";
import { h, icon } from "../dom.js";
import { go, inTab } from "../router.js";
import { send, state } from "../store.js";
import { showToast } from "./toast.js";
import { openSite, showTab } from "./ucam.js";

const button = (label, run, more = {}) => h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: run, ...more }, label);

/** Made at the first use: without the extension there is no session storage to make it from. */
let kept = null;
const notes = () => kept ??= createLoadNotes(chrome.storage.session);

/**
 * box: the element for progress, steps, problems and questions, a live region
 * isOpen(name): the page with that box is still open
 * done(name, capture): after the page was read. Nothing is saved yet
 * changed(): the buttons of the page have to be drawn again, see busy() and waits()
 */
export function pageLoader({ box, isOpen, done, changed }) {
  let busy = "";     // what is loading now
  let waits = false; // for the student to sign in
  let page = "";     // the one the box was last opened for

  function show(kind, ...children) {
    box().className = "note load-note" + (kind ? " is-" + kind : "");
    box().hidden = !children.length;
    box().replaceChildren(...(children.length ? [h("div", { class: "note-copy" }, children)] : []));
    // In the popup it can start below the edge.
    if (children.length) box().scrollIntoView({ block: "nearest" });
  }

  function explain(name, status, tabId) {
    const strips = name === "exams" || isHostEnabled(UCAM_HOST, state.sites);
    const { title, text, steps, button: way } = loadProblem(name, status, { stays: inTab(), strips });
    waits = status === "signed-out";
    const run = async () => {
      // Back here, the save button is the next step.
      waits = false;
      changed();
      await (way.act === "tab" ? showTab(tabId).catch(() => openSite(name)) : openSite(name));
    };
    show("error", h("p", {}, h("strong", { text: title + " " }), text), steps.length ? h("ol", { class: "steps" }, steps.map(step => h("li", { text: step }))) : null,
      way ? button([way.label, icon("external")], run, { class: "btn btn-small " + (waits ? "btn-primary" : "btn-secondary") }) : null);
  }

  async function finish(name, request) {
    const pressed = document.activeElement;
    busy = name;
    waits = false;
    show("", h("p", { text: waitText(name) }));
    changed();
    let response = null;
    try { response = await request(); } catch (error) { console.warn("[CourseDecoder] Could not read the page:", error); }
    busy = "";
    const here = isOpen(name);
    if (here) show("");
    // No answer, or what was read could not be saved.
    const status = !response?.ok ? "not-saved" : response.status !== "ok" && response.status;
    if (status) {
      // Without the box of this page, a toast says why nothing was saved.
      const { title, text } = loadProblem(name, status);
      if (here) explain(name, status, response?.tabId);
      else showToast(title + " " + text, "error");
    } else if (here) await done(name, response.capture);
    // The student is on another page by now. The background keeps what was read until it is reviewed.
    else showToast(`Your ${name} ${name === "plan" ? "is" : "are"} not saved yet.`, "info", { label: "Review", run: () => go("review-" + name) });
    changed();
    // The button was off while it loaded, which takes the focus away.
    if (here && document.activeElement === document.body) pressed.focus({ preventScroll: true });
  }

  /** Must be called straight from the click: the browser only shows its permission question then. */
  function press(name) {
    if (busy) return;
    // Already granted in Chrome. Firefox lets people switch website access off.
    const access = chrome.permissions.request({ origins: [UIU_PAGES[name].pattern] }).catch(() => true);
    return finish(name, async () => {
      if (await access) return send({ type: MESSAGES.loadPage, page: name });
      // The background never hears of this one, so it is kept here.
      const refused = { ok: true, status: "no-access" };
      await notes().keep(name, refused);
      return refused;
    });
  }

  /** Puts back why the last load of this page saved nothing, or takes it away once something was saved. */
  async function restore(name) {
    const note = await notes().get(name);
    if (busy === name || page !== name || !isOpen(name)) return;
    waits = note?.status === "signed-out";
    if (note) explain(name, note.status, note.tabId);
    else show("");
    changed();
  }

  // While the button waits, the background hands over what it read. Otherwise it keeps it for the review.
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === MESSAGES.isWaiting && busy === message.page && isOpen(message.page)) sendResponse(true);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    const change = area === "session" && changes[LOAD_NOTES_KEY];
    // Only a note that went: a new one is shown by the press itself, and other messages in the box stay.
    if (change && change.oldValue?.[page] && !change.newValue?.[page] && busy !== page && isOpen(page)) restore(page);
  });

  return {
    press, busy: () => !!busy, waits: () => waits,
    /** The page was opened again. */
    reset(name) {
      page = name;
      waits = false;
      show("", ...(busy === name ? [h("p", { text: waitText(name) })] : []));
      if (busy !== name) restore(name);
    }
  };
}
