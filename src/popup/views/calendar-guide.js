// How to add a calendar file in Google, Apple, Outlook and phone calendars. The steps are in popup.html.
import { $, $$, arrowKeys } from "../dom.js";

/** The app this student most likely uses. */
const likelyApp = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? "apple" : "google";

function openTab(app, focus = false) {
  for (const button of $$("#guideTabs [data-app]")) {
    const selected = button.dataset.app === app;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  }
  for (const panel of $$("[data-guide]")) panel.hidden = panel.dataset.guide !== app;
}

export const calendarGuide = {
  enter(params, saved) {
    $("#guideDownloaded").hidden = !params.downloaded;
    openTab(saved?.app ?? likelyApp());
  },
  save: () => ({ app: $('#guideTabs [aria-selected="true"]').dataset.app })
};

export function setupCalendarGuide() {
  for (const button of $$("#guideTabs [data-app]")) button.addEventListener("click", () => openTab(button.dataset.app));
  arrowKeys($("#guideTabs"), "[data-app]", button => openTab(button.dataset.app, true));
}
