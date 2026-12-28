// Course data: Check now, which calendar is in use, what the last update changed, and Undo.
import { calendarVersion } from "../../shared/academic-calendar.js";
import { checkStatus } from "../../shared/catalog-page.js";
import { sharedCatalog } from "../../shared/catalog.js";
import { updateDiff } from "../../shared/review.js";
import { calendarAudience } from "../../shared/programs.js";
import { MESSAGES } from "../../shared/storage.js";
import { $$, plural } from "../dom.js";
import { send, state } from "../store.js";
import { review } from "./dialogs.js";
import { showToast } from "./toast.js";

let checking = false;

/** Fills every place that shows the calendar in use or the last check. */
export function renderChecks() {
  const { error } = state.feed;
  const { title, detail } = checkStatus(state.feed, checking);
  for (const element of $$("[data-calendar-version]")) element.textContent = calendarVersion(state.calendar, state.profile.program);
  for (const element of $$("[data-calendar-check]")) element.hidden = !calendarAudience(state.profile.program);
  for (const element of $$("[data-check-time]")) element.textContent = detail || title;
  for (const element of $$("[data-check-title]")) element.textContent = title;
  for (const element of $$("[data-check-detail]")) element.textContent = detail;
  for (const element of $$("[data-check-summary]")) element.textContent = detail ? `${title}. ${detail}` : title;
  for (const element of $$("[data-check-error]")) {
    element.textContent = error;
    element.hidden = !error || checking;
  }
  for (const button of $$("[data-check-now]")) {
    button.disabled = checking;
    button.querySelector("span").textContent = error && !checking ? "Try again" : "Check now";
  }
}

async function checkNow() {
  if (checking) return;
  checking = true;
  renderChecks();
  try {
    const { changed, calendar } = await send({ type: MESSAGES.checkForUpdates });
    const news = [changed && "Course data updated: " + plural(changed, "course") + " changed", calendar && "Academic calendar updated"].filter(Boolean);
    showToast(news.join(". ") || "Your course data and calendar are up to date", "success");
  } catch {
    // renderChecks shows the stored reason.
  } finally {
    checking = false;
    renderChecks();
  }
}

export function setupChecks() {
  for (const button of $$("[data-check-now]")) button.addEventListener("click", checkNow);
}

async function undo() {
  await send({ type: MESSAGES.undoUpdate });
  showToast("Update undone. Your earlier course data is back.", "success");
}

export const undoUpdate = () => undo().catch(error => showToast(error.message, "error"));

/** Lists every change of the last update, the student's own courses first. */
export async function showUpdate() {
  if (!state.backup) return;
  await review(updateDiff(sharedCatalog(state.bundled, state.backup.remote), state.layers.shared), "update", undo);
}
