// Course alerts on UCAM's Pre Advising and Course Open Request pages: exam clashes and, with results saved, missing prerequisites.
// Reads the course codes of the page's lists each time they change. Nothing is saved and no button of the page is pressed.
import { alertInfo, alertSummary, courseAlerts } from "../shared/course-alerts.js";
import { guideUrl } from "../shared/guide.js";
import { KEYS } from "../shared/storage.js";
import { findOffered, findTaken, isCourseHistory, isOpenRequest, listedCourses, menuLink } from "../shared/ucam-page.js";
import { buildStrip, element, fillStrip, sign, textButton } from "./page-bar.js";
import { resolve, settings, studiedCourses } from "./state.js";

const ID = "cce-alerts";
const LIST = "cce-alert-list";
const MORE_ID = "cce-alerts-more";

let bar = null;
let shown = "";       // what the strip says now
let explained = false; // the info line is open

function fillCell(cell, alerts) {
  const old = cell.querySelector(`:scope > .${LIST}`);
  const text = alerts.map(alert => alert.kind + alert.text).join("|");
  if ((old?.dataset.alerts ?? "") === text) return;
  old?.remove();
  if (!alerts.length) return;
  const box = element("div", LIST);
  box.dataset.alerts = text;
  for (const alert of alerts) {
    const line = element("span", "cce-alert");
    line.dataset.kind = alert.kind;
    line.append(...(alert.kind === "info" ? [] : [sign("warning")]), alert.text);
    box.append(line);
  }
  cell.append(box);
}

/** Only the address is taken from UCAM's own menu, because it holds a part that UCAM makes. */

/** What to save or add for more alerts, as text and links. */
function hints(hasResults, comparesExams) {
  const nodes = [];
  if (!hasResults) {
    const address = menuLink(document, isCourseHistory);
    const link = element("a", "", "Save your results");
    if (address) link.href = address;
    nodes.push(" ", address ? link : "Save your results from Registration, My View, Result History", " to see missing prerequisites too.");
  }
  if (!comparesExams && isOpenRequest(location.href)) nodes.push(" Add courses to My plan to see exam clashes.");
  return nodes;
}

function infoButton() {
  const button = textButton("", () => { explained = !explained; drawInfo(button); });
  button.classList.add("is-info");
  button.setAttribute("aria-label", "What the course alerts are based on");
  button.setAttribute("aria-controls", MORE_ID);
  button.append(element("span", "", "i"));
  return button;
}

function drawInfo(button) {
  bar.querySelector(".cce-strip-more")?.remove();
  button?.setAttribute("aria-expanded", String(explained));
  if (!button || !explained) return;
  const more = element("span", "cce-strip-more", alertInfo(isOpenRequest(location.href)));
  more.id = MORE_ID;
  const link = element("a", "", "Read more in the guide");
  link.href = guideUrl("web-pages", "alerts");
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  more.append(" ", link);
  bar.append(more);
}

function draw(table, summary, hasResults, comparesExams) {
  if (!table) return removeStrip();
  const on = settings.courseAlerts;
  const view = JSON.stringify([on, summary, hasResults, comparesExams]);
  if (!bar?.isConnected || bar.nextElementSibling !== table) {
    removeStrip();
    bar = buildStrip(ID);
    table.before(bar);
  } else if (view === shown) return;
  shown = view;
  const toggle = textButton(on ? "Hide" : "Show", () => { chrome.storage?.local.set({ [KEYS.courseAlerts]: !on }); });
  toggle.setAttribute("aria-label", on ? "Hide course alerts" : "Show course alerts");
  const info = on ? infoButton() : null;
  const wasOnToggle = bar.contains(document.activeElement);
  fillStrip(bar, "app", [element("strong", "", "Course alerts"), on ? (summary && " " + summary + (hasResults ? "" : ".")) : " are hidden", ...(on ? hints(hasResults, comparesExams) : [])],
    [...(info ? [info] : []), toggle]);
  drawInfo(info);
  // Hide and Show stay in one place, so the keyboard stays on them.
  if (wasOnToggle) toggle.focus();
}

function removeStrip() {
  document.getElementById(ID)?.remove();
  bar = null;
}

function removeAlertLists() {
  for (const box of document.querySelectorAll("." + LIST)) box.remove();
}

export function removeCourseAlerts() {
  removeStrip();
  removeAlertLists();
}

/** Safe to call again: only what changed is redrawn. */
export function showCourseAlerts() {
  const offered = findOffered(document);
  const studied = studiedCourses();
  // Hidden alerts read nothing from the lists.
  if (!settings.courseAlerts) {
    draw(offered, "", !!studied, false);
    return removeAlertLists();
  }
  const taken = listedCourses(findTaken(document));
  // Course Open Request has no list of taken courses, so exams are compared with My plan there.
  const codes = isOpenRequest(location.href) ? settings.planned : taken.map(({ code }) => code);
  const picked = codes.map(resolve).filter(Boolean);
  const alerts = {};
  const nameOf = code => resolve(code)?.name ?? "";
  for (const { code, cell } of [...taken, ...listedCourses(offered)]) {
    const course = resolve(code);
    const lines = course ? courseAlerts(course, picked, studied, settings.markMyCourses && !!settings.records[course.key], nameOf) : [];
    if (course) alerts[course.key] = lines;
    fillCell(cell, lines);
  }
  draw(offered, alertSummary(alerts, { comparesExams: picked.length > 0, hasResults: !!studied }), !!studied, picked.length > 0);
}
