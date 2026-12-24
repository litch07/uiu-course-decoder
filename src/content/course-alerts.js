// Course alerts on UCAM's Pre Advising and Course Open Request pages: exam clashes and, with results loaded, missing prerequisites.
// Reads the course codes of the page's lists each time they change. Nothing is saved and no button of the page is pressed.
import { courseAlerts } from "../shared/course-alerts.js";
import { KEYS } from "../shared/storage.js";
import { findOffered, findTaken, isOpenRequest, listedCourses } from "../shared/ucam-page.js";
import { resolve, settings, studiedCourses } from "./state.js";

const BAR_ID = "cce-alerts";
const LIST = "cce-alert-list";

function build(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function fillCell(cell, alerts) {
  const old = cell.querySelector(`:scope > .${LIST}`);
  const text = alerts.map(alert => alert.kind + alert.text).join("|");
  if ((old?.dataset.alerts ?? "") === text) return;
  old?.remove();
  if (!alerts.length) return;
  const box = build("div", LIST);
  box.dataset.alerts = text;
  for (const alert of alerts) {
    const line = build("span", "cce-alert", alert.text);
    line.dataset.kind = alert.kind;
    box.append(line);
  }
  cell.append(box);
}

/** What the alerts are based on, and what to load for more of them. */
function explain(hasResults, hasPlan) {
  const request = isOpenRequest(location.href);
  const clashes = !request ? "exam clashes by the usual exam days" : hasPlan ? "exam clashes with your Plan next courses, by the usual exam days" : "";
  const known = [clashes, hasResults && "prerequisites by your loaded results"].filter(Boolean).join(", and ");
  const missing = [
    !hasResults && "For missing prerequisites, load your results from Registration, My View, Result History.",
    request && !hasPlan && "For exam clashes, add courses to Plan next in the extension."
  ].filter(Boolean).join(" ");
  return ["Course alerts from UIU Course Decoder" + (known ? ": " + known : "") + ".", missing, "UCAM and your advisor decide."].filter(Boolean).join(" ");
}

/** The line above the courses to choose from: what the alerts mean, and a button to hide them. */
function placeNote(table, hasResults, hasPlan) {
  const on = settings.courseAlerts;
  const version = [on, hasResults, hasPlan].join();
  const old = document.getElementById(BAR_ID);
  if (old && old.nextElementSibling === table && old.dataset.version === version) return;
  old?.remove();
  if (!table) return;
  const bar = build("div", "cce-capture cce-alerts");
  bar.id = BAR_ID;
  bar.dataset.version = version;
  const button = build("button", "", on ? "Hide alerts" : "Show course alerts");
  button.type = "button";
  button.addEventListener("click", () => { chrome.storage?.local.set({ [KEYS.courseAlerts]: !on }); });
  bar.append(button);
  if (on) bar.append(build("span", "", explain(hasResults, hasPlan)));
  table.before(bar);
}

function removeAlertLists() {
  for (const box of document.querySelectorAll("." + LIST)) box.remove();
}

export function removeCourseAlerts() {
  document.getElementById(BAR_ID)?.remove();
  removeAlertLists();
}

/** Safe to call again: only what changed is redrawn. */
export function showCourseAlerts() {
  const offered = findOffered(document);
  const studied = studiedCourses();
  placeNote(offered, !!studied, settings.planned.length > 0);
  // Hidden alerts read nothing from the lists.
  if (!settings.courseAlerts) return removeAlertLists();
  const taken = listedCourses(findTaken(document));
  // Course Open Request has no list of taken courses, so exams are compared with Plan next there.
  const codes = isOpenRequest(location.href) ? settings.planned : taken.map(({ code }) => code);
  const picked = codes.map(resolve).filter(Boolean);
  for (const { code, cell } of [...taken, ...listedCourses(offered)]) {
    const course = resolve(code);
    fillCell(cell, course ? courseAlerts(course, picked, studied) : []);
  }
}
