// Page script entry: reads settings, decorates the page and keeps it up to date.
import { cleanCalendars, pickCalendar } from "../shared/academic-calendar.js";
import { cleanPlan } from "../shared/course-plan.js";
import { cleanRecords } from "../shared/course-records.js";
import { cleanExams } from "../shared/exam-records.js";
import { cleanProfile } from "../shared/programs.js";
import { cleanAcademicRecord } from "../shared/record.js";
import { isHostEnabled } from "../shared/sites.js";
import { KEYS } from "../shared/storage.js";
import { isCourseHistory, isExamRoutine, isOpenRequest, isPreAdvising, isUcamHome } from "../shared/ucam-page.js";
import {
  isInsideSkipped, normalizeCourseSplits, processNode, processTextInPlace, refreshDecorations, refreshInlineTitles, undecorate
} from "./decorate.js";
import { removeCourseAlerts, showCourseAlerts } from "./course-alerts.js";
import { removeExamStrip, showExamStrip } from "./exam-strip.js";
import { refreshStrips, refreshStripTheme } from "./page-bar.js";
import { hasCourses, setAcademicRecord, setAliases, setCourses, settings } from "./state.js";
import { attachTooltip } from "./tooltip.js";
import { removeSaveStrip, showSaveStrip } from "./ucam-capture.js";

const frameDocuments = new Map();
const queued = new Set();
let observer = null;
let scanTimer = null;
let frameStyles = null;

/** This frame, or a page that embeds it, is an enabled website. */
function pageEnabled(sites) {
  if (isHostEnabled(location.hostname, sites)) return true;
  for (const origin of location.ancestorOrigins || []) {
    try { if (origin && origin !== "null" && isHostEnabled(new URL(origin).hostname, sites)) return true; } catch { /* opaque */ }
  }
  try { return window !== window.top && isHostEnabled(window.top.location.hostname, sites); } catch { return false; }
}

/** The main document plus same-origin frames this script decorates. Forgets frames that went away. */
function documents() {
  const before = frameDocuments.size;
  for (const [frame, doc] of frameDocuments) {
    if (frame.isConnected && frame.contentDocument === doc) continue;
    if (frame.contentDocument === doc && frame.contentWindow?.__UIU_COURSE_DECODER_INJECTED__ === doc) {
      delete frame.contentWindow.__UIU_COURSE_DECODER_INJECTED__;
    }
    undecorate(doc);
    frameDocuments.delete(frame);
  }
  if (observer && frameDocuments.size !== before) startObserver();
  return [document, ...frameDocuments.values()];
}

async function addFrameStyles(doc) {
  if (doc.getElementById("cce-custom-styles")) return;
  frameStyles ??= fetch(chrome.runtime.getURL("src/content/content.css")).then(response => response.text()).catch(() => "");
  const style = doc.createElement("style");
  style.id = "cce-custom-styles";
  (doc.head || doc.documentElement).append(style);
  style.textContent = await frameStyles;
}

/**
 * Same-origin frames without their own copy of this script (about:blank, srcdoc, …) are decorated from here.
 * A frame belongs to this script or to its own injected copy, never both.
 */
function adoptFrame(frame) {
  if (!frame || !settings.enabled || !hasCourses()) return;
  try {
    const doc = frame.contentDocument || frame.contentWindow?.document;
    if (!doc || frameDocuments.get(frame) === doc) return;
    if (frameDocuments.has(frame)) {
      undecorate(frameDocuments.get(frame));
      frameDocuments.delete(frame);
      if (observer) startObserver();
    }
    const frameWindow = frame.contentWindow;
    const marker = frameWindow?.__UIU_COURSE_DECODER_INJECTED__;
    if (!frameWindow || marker === true || marker === doc) return;
    const root = doc.body || doc.documentElement;
    if (!root) return;
    frameWindow.__UIU_COURSE_DECODER_INJECTED__ = doc;
    frameDocuments.set(frame, doc);
    addFrameStyles(doc);
    attachTooltip(doc, frameWindow);
    decorate(root);
    observer?.observe(root, { childList: true, subtree: true, characterData: true });
  } catch { /* cross-origin or sandboxed frame */ }
}

function watchFrames(root) {
  if (!root?.querySelectorAll) return;
  for (const frame of root.querySelectorAll("iframe")) {
    if (!frame.dataset.cceHooked) {
      frame.dataset.cceHooked = "1";
      frame.addEventListener("load", () => setTimeout(() => adoptFrame(frame), 100));
    }
    adoptFrame(frame);
  }
}

function decorate(root) {
  normalizeCourseSplits(root);
  processNode(root);
  watchFrames(root);
}

/* ---------- Live page changes, in 100 ms batches ---------- */

function processQueue() {
  scanTimer = null;
  if (!settings.enabled || !hasCourses()) return;
  const tables = new Set();
  const managed = documents();
  for (const node of queued) {
    if (!node.isConnected || !managed.includes(node.ownerDocument)) continue;
    if (settings.mode === "inline") {
      const table = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest("table");
      if (table) tables.add(table);
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      normalizeCourseSplits(node);
      processNode(node);
    } else if (node.nodeType === Node.TEXT_NODE && !isInsideSkipped(node)) {
      if (node.parentNode) normalizeCourseSplits(node.parentNode);
      processTextInPlace(node);
    }
  }
  for (const table of tables) refreshInlineTitles(table);
  queued.clear();
  // Taking or requesting a course redraws the lists of the page without a reload.
  if (hasAlerts()) showPageTools();
}

function queue(node) {
  queued.add(node);
  scanTimer ??= setTimeout(processQueue, 100);
}

const inChartTooltip = node => node.nodeType === Node.ELEMENT_NODE && node.classList?.contains("highcharts-tooltip") ||
  !!node.parentElement?.closest?.(".highcharts-tooltip");

function onMutations(mutations) {
  for (const mutation of mutations) {
    if (mutation.type === "characterData") {
      const target = mutation.target;
      if (target?.nodeType !== Node.TEXT_NODE) continue;
      // Chart tooltips change on every mouse move and must be decorated right away.
      if (inChartTooltip(target)) processTextInPlace(target);
      else queue(target);
      continue;
    }
    if (settings.mode === "inline" && !mutation.addedNodes.length && mutation.target.closest?.("table")) queue(mutation.target);
    for (const node of mutation.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.TEXT_NODE) continue;
      if (node.nodeType === Node.ELEMENT_NODE && (node.tagName === "IFRAME" || node.querySelector?.("iframe"))) {
        watchFrames(node.tagName === "IFRAME" ? node.parentElement || document.body : node);
      }
      if (!inChartTooltip(node)) { queue(node); continue; }
      if (node.nodeType === Node.TEXT_NODE) {
        const parent = processTextInPlace(node);
        if (parent) refreshInlineTitles(parent);
      } else {
        processNode(node);
      }
    }
  }
  documents();
}

function startObserver() {
  observer?.disconnect();
  observer = new MutationObserver(onMutations);
  for (const doc of documents()) {
    observer.observe(doc.body || doc.documentElement, { childList: true, subtree: true, characterData: true });
  }
}

function stopObserver() {
  observer?.disconnect();
  observer = null;
  clearTimeout(scanTimer);
  scanTimer = null;
  queued.clear();
}

/* ---------- Settings ---------- */

function applySettings(data) {
  settings.theme = data[KEYS.theme] || "system";
  settings.mode = data[KEYS.mode] || "highlight";
  settings.showExamInfo = !!data[KEYS.showExamInfo];
  settings.showPrerequisites = !!data[KEYS.showPrerequisites];
  settings.showSectionClassroom = data[KEYS.showSectionClassroom] !== false;
  settings.markMyCourses = data[KEYS.markMyCourses] !== false;
  settings.courseAlerts = data[KEYS.courseAlerts] !== false;
  settings.planned = cleanPlan(data[KEYS.draftCourses]).order;
  settings.program = cleanProfile(data[KEYS.studentProfile]).program;
  setAcademicRecord(cleanAcademicRecord(data[KEYS.academicRecord]));
  applyClasses(data);
}

/** My courses, saved exams and the academic calendar of their trimester. */
function applyClasses(data) {
  const records = cleanRecords(data[KEYS.courseRecords]);
  settings.records = records.courses;
  settings.exams = cleanExams(data[KEYS.examRecords]);
  settings.calendar = pickCalendar(cleanCalendars(data[KEYS.academicCalendars]), records.term, cleanProfile(data[KEYS.studentProfile]).program);
}

function decorateAll() {
  stopObserver();
  for (const doc of documents()) undecorate(doc);
  if (!settings.enabled || !hasCourses()) return;
  attachTooltip(document, window);
  for (const doc of documents()) decorate(doc.body || doc.documentElement);
  startObserver();
}

function refreshAll() {
  stopObserver();
  for (const doc of documents()) refreshDecorations(doc);
  startObserver();
}

const WATCHED = [KEYS.courses, KEYS.mode, KEYS.allowedSites, KEYS.showExamInfo, KEYS.showPrerequisites, KEYS.theme,
  KEYS.courseRecords, KEYS.examRecords, KEYS.academicCalendars, KEYS.showSectionClassroom, KEYS.markMyCourses, KEYS.studentProfile,
  KEYS.academicRecord, KEYS.courseAlerts, KEYS.draftCourses];

/** The UCAM pages where a student picks or requests courses. */
const hasAlerts = () => isPreAdvising(location.href) || isOpenRequest(location.href);

async function onStorageChange(changes, area) {
  if (area !== "local" || !chrome.runtime?.id) return;
  refreshStrips();
  for (const doc of documents()) doc.dispatchEvent(new Event("cce-dismiss-tooltip"));
  const value = key => changes[key]?.newValue;
  let redecorate = false;
  let refresh = false;

  if (changes[KEYS.theme]) {
    settings.theme = value(KEYS.theme) || "system";
    refreshStripTheme();
  }
  if (changes[KEYS.allowedSites]) {
    const enabled = pageEnabled(value(KEYS.allowedSites) || []);
    if (enabled !== settings.enabled) {
      settings.enabled = enabled;
      if (enabled) redecorate = true;
      else { stopObserver(); for (const doc of documents()) undecorate(doc); }
      showPageTools();
    }
  }
  if (changes[KEYS.mode]) { settings.mode = value(KEYS.mode) || "highlight"; redecorate = true; }
  if (changes[KEYS.courses]) { setCourses(value(KEYS.courses) || {}); redecorate = true; }
  if (changes[KEYS.showExamInfo]) { settings.showExamInfo = !!value(KEYS.showExamInfo); refresh = true; }
  if (changes[KEYS.showPrerequisites]) { settings.showPrerequisites = !!value(KEYS.showPrerequisites); refresh = true; }
  if (changes[KEYS.showSectionClassroom]) { settings.showSectionClassroom = value(KEYS.showSectionClassroom) !== false; refresh = true; }
  if (changes[KEYS.markMyCourses]) { settings.markMyCourses = value(KEYS.markMyCourses) !== false; refresh = true; }
  const classKeys = [KEYS.courseRecords, KEYS.examRecords, KEYS.academicCalendars, KEYS.studentProfile];
  if (classKeys.some(key => changes[key])) {
    try { applyClasses(await chrome.storage.local.get(classKeys)); } catch { return; } // extension reloaded
    refresh = true;
  }
  if (changes[KEYS.academicRecord]) { setAcademicRecord(cleanAcademicRecord(value(KEYS.academicRecord))); refresh = true; }
  if (changes[KEYS.studentProfile]) { settings.program = cleanProfile(value(KEYS.studentProfile)).program; refresh = true; }
  if (changes[KEYS.courseAlerts]) settings.courseAlerts = value(KEYS.courseAlerts) !== false;
  if (changes[KEYS.draftCourses]) settings.planned = cleanPlan(value(KEYS.draftCourses)).order;

  if (!settings.enabled) return;
  if (hasAlerts() || isExamRoutine(location.href)) showPageTools();
  if (redecorate) decorateAll();
  else if (refresh) refreshAll();
}

/** The strip on the UCAM pages with something to save, the course alerts where courses are picked, and new exam slots on the exam routine page. */
function showPageTools() {
  const page = isUcamHome(location.href) ? "classes" : isPreAdvising(location.href) ? "plan" : isCourseHistory(location.href) ? "results" : "";
  const shown = settings.enabled && window === window.top;
  if (shown && page) showSaveStrip(page);
  else removeSaveStrip();
  if (shown && hasAlerts() && hasCourses()) showCourseAlerts();
  else removeCourseAlerts();
  if (shown && isExamRoutine(location.href) && hasCourses()) showExamStrip();
  else removeExamStrip();
}

export async function start() {
  let data;
  try { data = await chrome.storage.local.get(WATCHED); } catch { return; } // extension reloaded
  if (!chrome.runtime?.id) return;
  applySettings(data);
  setAliases(await fetch(chrome.runtime.getURL("data/aliases.json")).then(response => response.json()).catch(() => null));
  setCourses(data[KEYS.courses] || {});
  settings.enabled = pageEnabled(data[KEYS.allowedSites] || []);
  chrome.storage.onChanged.addListener(onStorageChange);
  if (settings.enabled && hasCourses()) decorateAll();
  showPageTools();
}
