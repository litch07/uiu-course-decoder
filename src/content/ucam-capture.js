// The "Load into UIU Course Decoder" button beside the class routine on UCAM's Student Home page.
import { MESSAGES } from "../shared/storage.js";
import { findSchedule, readSchedule } from "../shared/ucam-page.js";

const BAR_ID = "cce-capture";

export function removeCaptureButton() {
  document.getElementById(BAR_ID)?.remove();
}

export function addCaptureButton() {
  const table = findSchedule(document);
  if (!table || document.getElementById(BAR_ID)) return;
  const bar = document.createElement("div");
  bar.id = BAR_ID;
  bar.className = "cce-capture";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Load into UIU Course Decoder";
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  button.addEventListener("click", async () => {
    button.disabled = true;
    const capture = readSchedule(document);
    let saved = false;
    try { saved = (await chrome.runtime.sendMessage({ type: MESSAGES.saveCapture, capture }))?.ok; } catch { /* the extension was updated or removed */ }
    status.textContent = saved ? "Ready. Open UIU Course Decoder in the toolbar to review and save."
      : chrome.runtime?.id ? "No classes found here." : "Reload this page, then try again.";
    button.disabled = false;
  });
  bar.append(button, status);
  table.before(bar);
}
