// Course data: Check now, which calendar is in use, what the last update changed, and Undo.
import { calendarVersion } from "../../shared/academic-calendar.js";
import { sharedCatalog } from "../../shared/catalog.js";
import { updateDiff } from "../../shared/review.js";
import { calendarAudience } from "../../shared/programs.js";
import { MESSAGES } from "../../shared/storage.js";
import { $$, plural } from "../dom.js";
import { send, state } from "../store.js";
import { review } from "./dialogs.js";
import { showToast } from "./toast.js";

let checking = false;

export function relativeTime(timestamp) {
  if (!timestamp) return "Never";
  const minutes = Math.floor((Date.now() - timestamp) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return plural(minutes, "min") + " ago";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return plural(hours, "hour") + " ago";
  const days = Math.floor(hours / 24);
  if (days < 30) return plural(days, "day") + " ago";
  return plural(Math.floor(days / 30), "month") + " ago";
}

/** Fills every place that shows the calendar in use and the last check: Settings, Timetable and Add to my calendar. */
export function renderChecks() {
  const { checkedAt, error } = state.feed;
  const last = checkedAt ? (error ? "Last successful check: " : "Last checked: ") + relativeTime(checkedAt).toLowerCase() : "Not checked yet";
  for (const element of $$("[data-calendar-version]")) element.textContent = calendarVersion(state.calendar, state.profile.program);
  for (const element of $$("[data-calendar-check]")) element.hidden = !calendarAudience(state.profile.program);
  for (const element of $$("[data-check-time]")) element.textContent = checking ? "Checking…" : last;
  for (const element of $$("[data-check-error]")) {
    element.textContent = error;
    element.hidden = !error || checking;
  }
  for (const button of $$("[data-check-now]")) {
    button.disabled = checking;
    button.classList.toggle("is-busy", checking);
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
