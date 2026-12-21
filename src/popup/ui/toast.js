// One toast at a time. It closes after 5 s (10 s when it offers an action such as Undo),
// and the countdown pauses while the pointer or focus is on it or a dialog is open.
import { $, setIcon } from "../dom.js";

const ICONS = { success: "success", error: "close", info: "about" };
let timer = 0;
let remaining = 0;
let startedAt = 0;
let pendingAction = null;

const toast = () => $("#toast");
const bar = () => $("#toastBar");

function hide() {
  clearTimeout(timer);
  pendingAction = null;
  toast().hidden = true;
}

function run() {
  startedAt = performance.now();
  bar().style.transition = `transform ${remaining}ms linear`;
  bar().style.transform = "scaleX(0)";
  timer = setTimeout(hide, remaining);
}

function pause() {
  if (toast().hidden || !timer) return;
  clearTimeout(timer);
  timer = 0;
  remaining -= performance.now() - startedAt;
  const scale = getComputedStyle(bar()).transform;
  bar().style.transition = "none";
  bar().style.transform = scale;
}

function resume() {
  if (toast().hidden || timer) return;
  if (toast().matches(":hover, :focus-within") || document.querySelector("dialog[open]")) return;
  run();
}

/** type: "success" | "error" | "info"; action: { label, run } */
export function showToast(message, type = "success", action = null) {
  const element = toast();
  clearTimeout(timer);
  timer = 0;
  element.hidden = false;
  element.className = "toast is-" + type;
  element.setAttribute("role", type === "error" ? "alert" : "status");
  setIcon($(".toast-icon", element), ICONS[type] || ICONS.success);
  $("#toastMessage").textContent = message;
  const button = $("#toastAction");
  pendingAction = action;
  button.hidden = !action;
  button.textContent = action?.label || "";
  remaining = action ? 10000 : 5000;
  bar().style.transition = "none";
  bar().style.transform = "scaleX(1)";
  void bar().offsetWidth;
  if (document.querySelector("dialog[open]")) timer = 0;
  else run();
}

export function setupToast() {
  const element = toast();
  $("#toastClose").addEventListener("click", hide);
  $("#toastAction").addEventListener("click", async () => {
    const action = pendingAction;
    hide();
    await action?.run();
  });
  element.addEventListener("pointerenter", pause);
  element.addEventListener("pointerleave", resume);
  element.addEventListener("focusin", pause);
  element.addEventListener("focusout", () => setTimeout(resume));
  element.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.stopPropagation(); hide(); }
  });
  // Pause while any dialog is open.
  for (const dialog of document.querySelectorAll("dialog")) {
    new MutationObserver(() => (dialog.open ? pause() : resume())).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }
}
