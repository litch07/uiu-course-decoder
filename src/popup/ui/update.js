// Course data: Check now, which calendar is in use, what the last update changed, and Undo.
import { calendarVersion } from "../../shared/academic-calendar.js";
import { checkStatus, combinedCheckText } from "../../shared/catalog-page.js";
import { sharedCatalog } from "../../shared/catalog.js";
import { updateDiff } from "../../shared/review.js";
import { calendarAudience } from "../../shared/programs.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, $$, plural } from "../dom.js";
import { sendCatalogChange, state } from "../store.js";
import { review } from "./dialogs.js";
import { checkUcamExamSlots, pendingExamChanges, reviewExamChanges } from "./exam-check.js";
import { showToast } from "./toast.js";

let checking = false;
let checkingBoth = false;
let failed = false; // the last check failed and its message was not brought into view yet
let combined = null;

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
  // On a phone the button can be the last thing on the screen, with the message below it.
  if (failed && error && !checking) {
    failed = false;
    $$("[data-check-error]").find(element => element.checkVisibility())?.scrollIntoView({ block: "nearest" });
  }
  for (const button of $$("[data-check-now]")) {
    button.disabled = checking;
    button.querySelector("span").textContent = error && !checking ? "Try again" : "Check now";
  }
  if (checkingBoth || combined) $("#courseFeedTitle").textContent = "Published feed";
  const exams = combined?.exams && pendingExamChanges(combined.exams);
  const summary = checkingBoth ? "Checking published data and UCAM exam slots…"
    : combined ? combinedCheckText({ ...combined, exams }) : "";
  const live = $("#courseCheckSummary");
  if (live.textContent !== summary) live.textContent = summary;
  $("#courseCheckReview").hidden = checkingBoth || !exams?.changes.length;
  $("#courseCheckReview").disabled = checking;
}

async function checkNow(withExams = false) {
  if (checking) return;
  const pressed = document.activeElement;
  checking = true;
  failed = false;
  checkingBoth = withExams;
  renderChecks();
  try {
    const feed = sendCatalogChange({ type: MESSAGES.checkForUpdates });
    if (withExams) {
      const [data, exams] = await Promise.allSettled([feed, checkUcamExamSlots(feed.catch(() => {}))]);
      combined = { feed: data.status === "fulfilled" ? data.value : null, exams: exams.status === "fulfilled" ? exams.value : null };
      return;
    }
    const { changed, calendar, waiting } = await feed;
    const news = [changed && "Course data updated: " + plural(changed, "course") + " changed", calendar && "Academic calendar updated",
      waiting && `${plural(waiting, "exam slot")} to review in Course data`].filter(Boolean);
    showToast(news.join(". ") || "Your course data and calendar are up to date", "success");
  } catch {
    failed = true; // renderChecks shows the stored reason
  } finally {
    checking = false;
    checkingBoth = false;
    renderChecks();
    if (document.activeElement === document.body && pressed?.checkVisibility()) pressed.focus({ preventScroll: true });
  }
}

export function setupChecks() {
  for (const button of $$("[data-check-now]:not(#courseCheckNow)")) {
    button.addEventListener("click", () => checkNow());
  }
}

export function setupCourseDataChecks() {
  $("#courseCheckNow").addEventListener("click", () => checkNow(true));
  $("#courseCheckReview").addEventListener("click", async () => {
    if (!combined?.exams || checking) return;
    await reviewExamChanges(combined.exams, ({ remaining, count }) => {
      combined = { ...combined, exams: remaining, applied: (combined.applied ?? 0) + count };
      renderChecks();
    });
    if ($("#courseCheckReview").hidden && $("#courseCheckNow").checkVisibility()) $("#courseCheckNow").focus({ preventScroll: true });
  });
}

async function undo() {
  await sendCatalogChange({ type: MESSAGES.undoUpdate });
  showToast("Update undone. Your earlier course data is back.", "success");
}

export const undoUpdate = () => undo().catch(error => showToast(error.message, "error"));

/** Lists every change of the last update, the student's own courses first. */
export async function showUpdate() {
  if (!state.backup) return;
  await review(updateDiff(sharedCatalog(state.bundled, state.backup.remote), state.layers.shared), "update", undo);
}
