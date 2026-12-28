// The save buttons for the pages of UIU: they ask the background to open and read the page, and say what to do when it could not.
import { loadProblem, waitText } from "../../shared/page-load.js";
import { isHostEnabled } from "../../shared/sites.js";
import { MESSAGES } from "../../shared/storage.js";
import { UCAM_HOST } from "../../shared/ucam-page.js";
import { UIU_PAGES } from "../../shared/uiu-pages.js";
import { h, icon } from "../dom.js";
import { inTab } from "../router.js";
import { send, state } from "../store.js";
import { showToast } from "./toast.js";
import { openSite, showTab } from "./ucam.js";
import { undoAction } from "./undo.js";

const button = (label, run, more = {}) => h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: run, ...more }, label);

/** The message after a save. */
export const showSaved = ({ strip, undo }) =>
  showToast([strip.title, strip.text].filter(Boolean).join(" "), strip.kind === "same" ? "info" : "success", undoAction(undo));

/**
 * box: the element for progress, steps, problems and questions, a live region
 * isOpen(name): the page with that box is still open
 * done(name, response): after something was saved, is the same as before, or has to be reviewed
 * changed(): the buttons of the page have to be drawn again, see busy() and waits()
 */
export function pageLoader({ box, isOpen, done, changed }) {
  let busy = "";     // what is loading now
  let waits = false; // for the student to sign in

  function show(kind, ...children) {
    box().className = "note load-note" + (kind ? " is-" + kind : "");
    box().hidden = !children.length;
    box().replaceChildren(...(children.length ? [h("div", { class: "note-copy" }, children)] : []));
    // In the popup it can start below the edge.
    if (children.length) box().scrollIntoView({ block: "nearest" });
  }

  function explain(name, status, tabId) {
    const strips = name === "exams" || isHostEnabled(UCAM_HOST, state.sites);
    const { error, text, steps, button: way } = loadProblem(name, status, { stays: inTab(), strips });
    waits = status === "signed-out";
    const run = async () => {
      // Back here, the save button is the next step.
      waits = false;
      changed();
      await (way.act === "tab" ? showTab(tabId).catch(() => openSite(name)) : openSite(name));
    };
    show(error ? "error" : "", h("p", { text }), steps.length ? h("ol", { class: "steps" }, steps.map(step => h("li", { text: step }))) : null,
      way ? button([way.label, icon("external")], run, { class: "btn btn-small " + (waits ? "btn-primary" : "btn-secondary") }) : null);
  }

  /** The exams have no review page, so their question stands here with the buttons it has on the exam site. */
  function ask(name, strip, capture) {
    const answer = async ({ act }) => {
      if (!act.answer) return show("");
      await finish(name, () => send({ type: MESSAGES.savePage, capture, safeOnly: true, answer: { choice: act.answer, asks: act.asks } }), capture);
    };
    show("warning", h("p", {}, strip.title ? h("strong", { text: strip.title + " " }) : null, strip.text),
      h("div", { class: "load-actions" }, strip.buttons.map(item => button(item.label, () => answer(item), { class: "btn btn-small " + (item.main ? "btn-primary" : "btn-secondary") }))));
  }

  async function finish(name, request, capture) {
    const pressed = document.activeElement;
    busy = name;
    waits = false;
    show("", h("p", { text: waitText(name) }));
    changed();
    let response = null;
    try { response = await request(); } catch (error) { console.warn("[CourseDecoder] Could not save the page:", error); }
    busy = "";
    const here = isOpen(name);
    if (here) show("");
    if (!response) {
      if (here) show("error", h("p", { text: "Could not save. Nothing was changed." }));
    } else if (response.status && response.status !== "ok") {
      if (here) explain(name, response.status, response.tabId);
    } else if (response.review && name === "exams") {
      if (here) ask(name, response.strip, response.capture);
    } else if (here) await done(name, { capture, ...response });
    else if (response.saved) showSaved(response);
    changed();
    // The button was off while it loaded, which takes the focus away.
    if (here && document.activeElement === document.body) pressed.focus({ preventScroll: true });
  }

  /** Must be called straight from the click: the browser only shows its permission question then. */
  function press(name) {
    if (busy) return;
    // Already granted in Chrome. Firefox lets people switch website access off.
    const access = chrome.permissions.request({ origins: [UIU_PAGES[name].pattern] }).catch(() => true);
    return finish(name, async () => await access ? send({ type: MESSAGES.loadPage, page: name }) : { status: "no-access" });
  }

  return {
    press, busy: () => !!busy, waits: () => waits,
    /** The page was opened again. */
    reset(name) { waits = false; show("", ...(busy === name ? [h("p", { text: waitText(name) })] : [])); }
  };
}
