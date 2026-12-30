// Finds course codes in page text and wraps them. There are three display modes: "highlight", "tooltip" (a dotted line) and
// "inline" (the course name is written too). Every mode opens the same card, see tooltip.js.
import { roomLabel, SECTION_SUFFIX } from "../shared/course-records.js";
import { examLabel } from "../shared/exam-records.js";
import { roomOn } from "../shared/page-class.js";
import { cellText } from "../shared/page-text.js";
import { parseTimeRange, parseWeekday } from "../shared/time.js";
import { isCourseHistory, isOpenRequest, isPreAdvising } from "../shared/ucam-page.js";
import {
  INTERACTIVE, PROCESSED_ATTR, codeMatcher, hasCourses, isExamTableCell, isRoutineViewer, isRunning, isSheetContext,
  isSheetsEditor, isSheetsHome, ownCourse, resolve, sectionDetails, settings
} from "./state.js";

const MIN_NAME_WIDTH = 90;
const CHART = "svg, .highcharts-tooltip";
const SVG_NS = "http://www.w3.org/2000/svg";
/** Keeps the title an element had while its codes are marked. */
const TITLE_ATTR = "data-cce-title";
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "CODE", "PRE",
  "KBD", "SAMP", "MATH", "CANVAS", "IFRAME", "OBJECT", "EMBED", "HEAD", "META", "LINK", "TITLE"]);
/** Labels this script adds beside codes. They are never decorated themselves. */
const LABELS = ".cce-global-tooltip, .cce-exam-names, .cce-class-note, .cce-tag, .cce-strip, .cce-alert-list";

export function shouldSkipElement(element) {
  if (!element || element.nodeType !== Node.ELEMENT_NODE) return false;
  if (element.matches(LABELS)) return true;
  return SKIP_TAGS.has(element.tagName.toUpperCase()) || element.isContentEditable ||
    element.getAttribute?.("contenteditable") === "true";
}

export function isInsideSkipped(node) {
  if (isSheetsEditor(node.ownerDocument?.location)) return true;
  for (let element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement; element; element = element.parentElement) {
    if (shouldSkipElement(element) || element.hasAttribute?.(PROCESSED_ATTR)) return true;
  }
  return false;
}

const wrapClass = mode => mode === "inline" ? "cce-inline" : mode === "tooltip" ? "cce-tooltip-wrap" : "cce-highlight";

const normalize = value => value.replace(/\s+/g, " ").trim().toLowerCase();

/** `text` holds the whole name of the course, not only a part of a longer word. */
const holdsName = (text, name) => new RegExp("(^|[^a-z0-9])" + normalize(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z0-9])", "i").test(normalize(text));

/** UCAM's weekly schedule on the student's home page, where every course is their own. */
const isClassRoutine = table => table?.ownerDocument.location.hostname === "ucam.uiu.ac.bd" && !isRoutineViewer(table.ownerDocument.location) &&
  (table.closest(".panel")?.querySelector(".panel-heading")?.textContent.trim() === "Class Routine" ||
    [...table.rows].some(row => row.cells.length === 1 && parseWeekday(row.cells[0].textContent)));

function span(doc, className, text) {
  const element = doc.createElement("span");
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/* ---------- Course names ---------- */

/**
 * Where the name of a course goes: "under" its code, "beside" it in running text, or "" when the page already prints it or
 * has no place for it. presentation: from coursePresentations
 */
function namePlace(parent, course, { omitName, alone, last, single } = {}) {
  const cell = parent.closest("td, th");
  if (omitName || !course.name) return "";
  if (cell) {
    // Exam tables get one label for each cell, see refreshExamNames.
    const printed = [...cell.parentElement.cells].some(item => item !== cell && holdsName(cellText(item), course.name));
    return isExamTableCell(cell) || printed || !last || !single ? "" : "under";
  }
  return alone ? "under" : "beside";
}

function buildNamed(wrap, matchText, course, place) {
  const doc = wrap.ownerDocument;
  const title = span(doc, "cce-inline-title");
  title.append(span(doc, "cce-inline-code", matchText));
  if (wrap.dataset.cceSuffix) title.append(span(doc, "cce-inline-section", wrap.dataset.cceSuffix));
  wrap.replaceChildren(title);
  if (!place) return;
  wrap.dataset.cceName = place;
  wrap.append(...(place === "beside" ? [" "] : []), span(doc, "cce-inline-name", place === "beside" ? `(${course.name})` : course.name));
}

/** Shows exam-table course names under their codes, once per cell. */
function refreshExamNames(area) {
  if (settings.mode !== "inline") return;
  const namesByCell = new Map();
  const comparable = text => text.toLowerCase().replace(/&/g, "and").replace(/[\s.]+/g, "");
  for (const marker of area.querySelectorAll(`td [${PROCESSED_ATTR}], th [${PROCESSED_ATTR}]`)) {
    const cell = marker.closest("td, th");
    const course = resolve(marker.dataset.cceKey);
    if (!isExamTableCell(cell) || !course?.name) continue;
    const nextCell = cell.nextElementSibling;
    // Some published routines already print the title beside the code.
    if (nextCell && !nextCell.querySelector(`[${PROCESSED_ATTR}], .cce-exam-names`)) {
      const existing = nextCell.textContent;
      if ([existing, ...existing.split("/")].some(name => comparable(name) === comparable(course.name))) continue;
    }
    if (!namesByCell.has(cell)) namesByCell.set(cell, new Map());
    const names = namesByCell.get(cell);
    if (!names.has(course.name)) names.set(course.name, course.key);
  }
  for (const label of area.querySelectorAll(".cce-exam-names")) {
    if (!namesByCell.has(label.parentElement)) label.remove();
  }
  for (const [cell, names] of namesByCell) {
    const text = [...names].map(([name, code]) => names.size === 1 ? name : code + " · " + name).join("\n");
    const label = cell.querySelector(":scope > .cce-exam-names") || span(cell.ownerDocument, "cce-exam-names");
    label.classList.toggle("cce-single-name", names.size === 1);
    if (label.textContent !== text) label.textContent = text;
    // The saved exam stays below the names. Both must not take turns at the end, or the page would never come to rest.
    const note = cell.querySelector(":scope > .cce-class-note");
    if (label.parentNode !== cell || label.nextSibling !== note) cell.insertBefore(label, note);
  }
}

/** The day heading above a row of UCAM's class schedule: "Sat" to "Fri", or "". */
function scheduleDay(row) {
  for (let above = row.previousElementSibling; above; above = above.previousElementSibling) {
    if (above.cells?.length === 1) return parseWeekday(above.cells[0].textContent);
  }
  return "";
}

/** Short notes for the student's own courses: the room under each time on UCAM's class schedule, and the saved exam in exam routines. */
function refreshClassNotes(area) {
  if (settings.mode !== "inline") return;
  const notes = new Map();
  for (const marker of area.querySelectorAll(`td [${PROCESSED_ATTR}], th [${PROCESSED_ATTR}]`)) {
    const cell = marker.closest("td, th");
    const examTable = isExamTableCell(cell);
    if (!examTable && !isClassRoutine(cell.closest("table"))) continue;
    const own = sectionDetails(marker.dataset, cell.ownerDocument, cell);
    if (!own || own.yourSection) continue;
    if (examTable) {
      if (own.exam && settings.showExamInfo) notes.set(cell, [...notes.get(cell) ?? [], "Your exam: " + examLabel(own.exam)]);
      continue;
    }
    const time = cell.nextElementSibling;
    const start = time && parseTimeRange([...time.childNodes].filter(node => !node.classList?.contains("cce-class-note"))
      .map(node => node.textContent).join("").trim())?.start;
    const room = roomOn(settings.records[marker.dataset.cceKey], scheduleDay(cell.parentElement), start);
    if (room && start !== undefined && start !== null) notes.set(time, [roomLabel(room)]);
  }
  for (const note of area.querySelectorAll(".cce-class-note")) if (!notes.has(note.parentElement)) note.remove();
  for (const [cell, texts] of notes) {
    const text = [...new Set(texts)].join(", ");
    const note = cell.querySelector(":scope > .cce-class-note") || span(cell.ownerDocument, "cce-class-note");
    if (note.textContent !== text) note.textContent = text;
    if (cell.lastChild !== note) cell.append(note);
  }
}

/* ---------- Tags on the student's own courses ---------- */

/**
 * The tag for every marker that gets one: "Running" where courses are picked for the next trimester, and "Yours" in lists
 * that also hold courses or sections of others. Pages where every course is the student's own need no tag.
 */
function ownTags(doc) {
  const tags = new Map();
  if (!settings.markMyCourses || isCourseHistory(doc.location?.href)) return tags;
  const advising = isPreAdvising(doc.location?.href) || isOpenRequest(doc.location?.href);
  const routines = new Map();
  const inRoutine = table => {
    if (table && !routines.has(table)) routines.set(table, isClassRoutine(table));
    return !!table && routines.get(table);
  };
  const seen = new Map();
  let others = advising;
  // From the end, so an old and a new code of one course in a cell get one tag, after the last of them.
  for (const wrap of [...doc.querySelectorAll(`[${PROCESSED_ATTR}="1"]`)].reverse()) {
    if (wrap.ownerSVGElement || wrap.closest(".highcharts-tooltip") || inRoutine(wrap.closest("table"))) continue;
    const cell = wrap.closest("td, th");
    if (!(advising ? isRunning(wrap.dataset) : ownCourse(wrap.dataset, cell))) { others = true; continue; }
    const key = settings.records[wrap.dataset.cceKey] ? wrap.dataset.cceKey : wrap.dataset.cceAliasKey ?? wrap.dataset.cceKey;
    const place = cell ?? wrap.parentElement;
    if (!seen.has(place)) seen.set(place, new Set());
    if (seen.get(place).has(key)) continue;
    seen.get(place).add(key);
    tags.set(wrap, advising ? "Running" : "Yours");
  }
  return others ? tags : new Map();
}

/** After the section a page prints behind a code, or, where courses are picked, after the title in the next cell. */
function placeTag(wrap, tag) {
  const title = tag.textContent === "Running" ? wrap.closest("td, th")?.nextElementSibling : null;
  if (title && cellText(title)) {
    title.insertBefore(tag, title.querySelector(":scope > .cce-alert-list"));
    return;
  }
  const named = wrap.querySelector(":scope > .cce-inline-title");
  if (named) { named.append(tag); return; }
  const next = wrap.nextSibling;
  const suffix = next?.nodeType === Node.TEXT_NODE && next.nodeValue.match(SECTION_SUFFIX)?.[0];
  if (!suffix) { wrap.after(tag); return; }
  if (next.nodeValue.length > suffix.length) next.splitText(suffix.length);
  next.after(tag);
}

const tagOf = new WeakMap();

function refreshTags(doc) {
  const tags = ownTags(doc);
  const kept = new Set();
  for (const [wrap, text] of tags) {
    const old = tagOf.get(wrap);
    if (old?.isConnected && old.textContent === text) { kept.add(old); continue; }
    const tag = span(doc, "cce-tag", text);
    placeTag(wrap, tag);
    tagOf.set(wrap, tag);
    kept.add(tag);
  }
  for (const tag of doc.querySelectorAll(".cce-tag")) if (!kept.has(tag)) tag.remove();
}

/** Names under codes take the width of their cell. In a very narrow one there is no name, and the card has it. */
export function refreshInlineTitles(root) {
  const area = root.closest?.("table") || root;
  refreshExamNames(area);
  refreshClassNotes(area);
  const names = [...area.querySelectorAll("td .cce-inline-name, th .cce-inline-name")];
  const narrow = names.map(name => name.closest("td, th").clientWidth < MIN_NAME_WIDTH);
  names.forEach((name, index) => name.classList.toggle("cce-narrow", narrow[index]));
}

/* ---------- Finding codes ---------- */

const PHRASING = new Set(["A", "B", "STRONG", "I", "EM", "U", "SMALL", "SPAN", "LABEL", "FONT"]);

/** The element whose text belongs together with a code: its cell, paragraph or heading, or the first one that is not only formatting. */
function textBlock(parent) {
  const block = parent.closest("h1, h2, h3, h4, h5, h6, td, th, p, li, dt, dd");
  if (block) return block;
  let element = parent;
  while (PHRASING.has(element.tagName) && element.parentElement) element = element.parentElement;
  return element;
}

/**
 * For each code in a text node: whether it is one of a pair for the same course ("CSE 1111 / CSE 1112 (A)"), whether the page
 * already prints the course name, and how it stands in its text: `last` (nothing follows), `single` (no other course)
 * and `alone` (the text is nothing but this course).
 */
function coursePresentations(textNode) {
  const parent = textNode.parentElement;
  if (isSheetContext(parent)) return new Map();
  const root = textBlock(parent);
  let original = "";
  let offset = 0;
  (function visit(node) {
    if (node === textNode) offset = original.length;
    if (node.nodeType === Node.TEXT_NODE) { original += node.nodeValue; return; }
    if (node.nodeType === Node.ELEMENT_NODE && shouldSkipElement(node)) return;
    if (node.hasAttribute?.(PROCESSED_ATTR)) { original += node.dataset.cceOriginal || node.dataset.cceMatch || ""; return; }
    for (const child of node.childNodes || []) visit(child);
  })(root);
  const matches = [...original.matchAll(codeMatcher())]
    .map(match => ({ index: match.index, end: match.index + match[0].length, course: resolve(match[0]) }));
  const result = new Map();
  matches.forEach((item, i) => {
    if (!item.course) return;
    const linked = other => other?.course && normalize(other.course.name) === normalize(item.course.name) &&
      /^\s*\/\s*$/.test(original.slice(Math.min(item.end, other.end), Math.max(item.index, other.index)));
    const previous = linked(matches[i - 1]);
    const next = linked(matches[i + 1]);
    // eLMS titles can pair a catalog code with an older code that is not in the catalog.
    const legacyPair = !next && parent.ownerDocument.location?.hostname === "elms.uiu.ac.bd"
      ? original.slice(item.end).match(/^\s*\/\s*([A-Z]{2,5}\s*\d{3,4}[A-Z]?)\s*(\([A-Z0-9]{1,5}\))/i) : null;
    const aliasSuffix = next ? original.slice(matches[i + 1].end).match(SECTION_SUFFIX)?.[0]
      : legacyPair && !resolve(legacyPair[1]) ? legacyPair[2] : undefined;
    const rest = original.slice(item.end);
    const single = matches.every(other => !other.course || normalize(other.course.name) === normalize(item.course.name));
    const last = !rest.slice(rest.match(SECTION_SUFFIX)?.[0].length ?? 0).trim();
    result.set(item.index - offset, {
      alias: !!(previous || next),
      omitName: !!next || holdsName(original, item.course.name), last, single,
      alone: last && single && /^[\s/]*$/.test(original.slice(0, item.end).replace(codeMatcher(), "")),
      aliasKey: (next ? matches[i + 1] : previous ? matches[i - 1] : null)?.course.key,
      aliasSuffix
    });
  });
  return result;
}

/** Joins codes split by formatting ("<b>CSE</b> 1111", "CSE<br>1111") so they can be matched. */
export function normalizeCourseSplits(root) {
  if (!root?.querySelectorAll || isSheetsHome(root.ownerDocument?.location) || isInsideSkipped(root)) return;
  try {
    for (const element of root.querySelectorAll("td, th, span, p, a, b, strong, i, em, label, div, li, h1, h2, h3, h4, h5, h6")) {
      if (!element.children.length || isInsideSkipped(element) || element.querySelector(`[${PROCESSED_ATTR}]`)) continue;
      if (element.querySelector("div, p, table, ul, ol, li, section, article, tr, td, a, button, input, select, textarea, [tabindex], [role='button'], [role='link']")) continue;
      const text = element.textContent.replace(/\s+/g, " ").trim();
      if (!resolve(text)) continue;
      const cell = element.closest("td, th");
      if (cell) {
        if (isExamTableCell(cell) && element.querySelector("br")) continue;
        const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let child;
        while ((child = walker.nextNode()) && !resolve(child.nodeValue)) { /* find a complete code */ }
        if (child) continue;
      }
      element.textContent = text;
    }
  } catch { /* the page changed while it was read */ }

  try {
    for (const br of root.querySelectorAll("br")) {
      if (!br.parentNode || isInsideSkipped(br)) continue;
      let prev = br.previousSibling;
      let next = br.nextSibling;
      while (prev?.nodeType === Node.TEXT_NODE && !prev.nodeValue.trim()) prev = prev.previousSibling;
      while (next?.nodeType === Node.TEXT_NODE && !next.nodeValue.trim()) next = next.nextSibling;
      if (prev?.nodeType !== Node.TEXT_NODE || next?.nodeType !== Node.TEXT_NODE ||
          !/[a-zA-Z]{2,4}\s*-?\s*$/.test(prev.nodeValue) || !/^\s*\d{3,4}/.test(next.nodeValue)) continue;
      if (isExamTableCell(br.closest("td, th"))) {
        decorateSplitExamCode(prev, next);
        continue;
      }
      prev.nodeValue = prev.nodeValue.replace(/\s*$/, "") + " " + next.nodeValue.replace(/^\s*/, "");
      next.remove();
      br.remove();
    }
  } catch { /* the page changed while it was read */ }
}

/** Exam routines break codes over two lines on purpose; the line break stays inside the marker. */
function decorateSplitExamCode(first, last) {
  const matched = first.nodeValue.trim() + " " + last.nodeValue.trim();
  const course = resolve(matched);
  if (!course) return;
  const doc = first.ownerDocument;
  const parent = first.parentElement;
  const marker = doc.createElement("span");
  marker.setAttribute(PROCESSED_ATTR, "1");
  marker.setAttribute("data-cce-split-code", "1");
  marker.dataset.cceKey = course.key;
  marker.dataset.cceMatch = matched;
  marker.className = wrapClass(settings.mode);
  if (!parent.closest(INTERACTIVE)) marker.tabIndex = 0;
  const range = doc.createRange();
  range.setStartBefore(first);
  range.setEndAfter(last);
  range.surroundContents(marker);
}

/** Highcharts shortens long axis labels; the full text is in a <title> element. */
function chartLabelSource(textNode) {
  for (let element = textNode.parentElement; element && element !== element.ownerDocument.documentElement; element = element.parentElement) {
    const tag = element.tagName?.toUpperCase();
    if (tag === "SVG") break;
    if (tag === "TEXT" || tag === "G") {
      const title = element.querySelector(tag === "G" ? ":scope > title" : "title");
      if (title) {
        const text = textNode.nodeValue;
        const truncated = text.includes("…") || text.endsWith("...");
        return { title, text: truncated ? title.textContent : text, truncated };
      }
    }
  }
  return { title: null, text: textNode.nodeValue, truncated: false };
}

/** Builds the replacement for a text node with course codes, or returns null. */
export function processTextNode(textNode) {
  if (isInsideSkipped(textNode)) return null;
  const doc = textNode.ownerDocument;
  const text = textNode.nodeValue;
  const label = chartLabelSource(textNode);
  const source = label.text;
  if (![...source.matchAll(codeMatcher())].some(match => resolve(match[0]))) return null;

  const parent = textNode.parentElement;
  const inSvg = !!parent.closest("svg");
  const inChartTooltip = !!parent.closest(".highcharts-tooltip");
  // Chart labels keep their size, so the course name falls back to Highlight there.
  let mode = settings.mode;
  if (mode === "inline" && isSheetsHome(doc.location)) mode = "tooltip";
  else if (inSvg && !inChartTooltip && mode === "inline") mode = "highlight";
  else if (inChartTooltip) mode = "inline";
  parent.closest(".highcharts-container")?.setAttribute("data-cce-course-chart", "1");

  const fragment = doc.createDocumentFragment();
  const presentations = !inSvg && (mode === "inline" || /^(?:ucam|elms)\.uiu\.ac\.bd$/.test(doc.location?.hostname))
    ? coursePresentations(textNode) : new Map();
  const pattern = codeMatcher();
  let lastIndex = 0;
  let replaced = false;
  let match;

  while ((match = pattern.exec(source)) !== null) {
    const course = resolve(match[0]);
    if (!course) continue;
    replaced = true;
    const suffix = source.slice(match.index + match[0].length).match(SECTION_SUFFIX)?.[0];

    if (label.truncated) {
      // The visible label is cut short, so the whole label becomes the marker.
      fragment.append(svgMarker(doc, course, suffix, text, mode, false));
      lastIndex = text.length;
      break;
    }

    // Chart tooltip text stays as drawn; its marker only feeds the HTML card.
    if (!(inSvg && inChartTooltip) && match.index > lastIndex) fragment.append(text.slice(lastIndex, match.index));

    if (inSvg && inChartTooltip) {
      const wrap = doc.createElementNS(SVG_NS, "tspan");
      wrap.setAttribute(PROCESSED_ATTR, "1");
      Object.assign(wrap.dataset, {
        cceKey: course.key, cceMatch: match[0], cceOriginal: text,
        cceBefore: text.slice(lastIndex, match.index), cceAfter: text.slice(match.index + match[0].length)
      });
      if (suffix) wrap.dataset.cceSuffix = suffix;
      wrap.textContent = text;
      fragment.append(wrap);
      lastIndex = text.length;
      break;
    }

    if (inSvg) {
      fragment.append(svgMarker(doc, course, suffix, match[0], mode));
    } else {
      const wrap = doc.createElement("span");
      wrap.setAttribute(PROCESSED_ATTR, "1");
      wrap.dataset.cceKey = course.key;
      wrap.dataset.cceMatch = match[0];
      if (suffix) wrap.dataset.cceSuffix = suffix;
      const presentation = presentations.get(match.index);
      // An old code beside its new one ("CSE 315/CSE 3715") needs no explanation.
      if (course.old && !presentation?.alias) wrap.dataset.cceOld = "1";
      if (presentation?.aliasKey) wrap.dataset.cceAliasKey = presentation.aliasKey;
      if (presentation?.aliasSuffix) wrap.dataset.cceAliasSuffix = presentation.aliasSuffix;
      wrap.className = wrapClass(mode);
      if (mode === "inline") {
        if (suffix) wrap.dataset.cceOriginal = match[0] + suffix;
        buildNamed(wrap, match[0], course, namePlace(parent, course, presentation));
      } else {
        wrap.textContent = match[0];
      }
      if (!parent.closest(INTERACTIVE)) wrap.setAttribute("tabindex", "0");
      fragment.append(wrap);
    }

    lastIndex = match.index + match[0].length;
    // With course names, the section is inside the marker.
    if (!inSvg && mode === "inline" && suffix) {
      lastIndex += suffix.length;
      pattern.lastIndex = lastIndex;
    }
  }
  if (!replaced) return null;
  if (!(inSvg && inChartTooltip) && !label.truncated && lastIndex < text.length) fragment.append(text.slice(lastIndex));

  // The browser's own title tooltip would cover the course card.
  if (label.title) {
    const marker = fragment.querySelector("[data-cce-key]");
    if (marker) marker.dataset.cceOriginalTitle = label.title.textContent;
    label.title.remove();
  }
  for (let element = parent; element && element !== doc.documentElement; element = element.parentElement) {
    if (!element.hasAttribute("title")) continue;
    element.setAttribute(TITLE_ATTR, element.getAttribute("title"));
    element.removeAttribute("title");
  }
  return fragment;
}

function svgMarker(doc, course, suffix, text, mode, underline = true) {
  const wrap = doc.createElementNS(SVG_NS, "tspan");
  wrap.setAttribute(PROCESSED_ATTR, "1");
  wrap.dataset.cceKey = course.key;
  wrap.dataset.cceMatch = text;
  if (suffix) wrap.dataset.cceSuffix = suffix;
  wrap.style.cursor = "help";
  wrap.classList.add(mode === "tooltip" ? "cce-tooltip-wrap" : "cce-highlight");
  if (mode === "highlight" || (mode === "tooltip" && underline)) wrap.setAttribute("text-decoration", "underline");
  wrap.setAttribute("tabindex", "0");
  wrap.textContent = text;
  return wrap;
}

/** Decorates every course code under `root`. */
export function processNode(root) {
  if (!hasCourses() || !settings.enabled || isInsideSkipped(root)) return;
  const doc = root.ownerDocument || root;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        return shouldSkipElement(node) || node.hasAttribute?.(PROCESSED_ATTR) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      }
      return node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }
  });
  const replacements = [];
  for (let node; (node = walker.nextNode());) {
    const fragment = processTextNode(node);
    if (fragment) replacements.push([node, fragment]);
  }
  for (const [node, fragment] of replacements) node.parentNode?.replaceChild(fragment, node);
  const splitCode = !!root.querySelector?.("[data-cce-split-code]");
  // Chart tooltips are drawn again on every mouse move and hold no tags or names.
  if ((replacements.length || splitCode) && !root.closest?.(CHART)) {
    refreshTags(doc);
    if (settings.mode === "inline") refreshInlineTitles(root);
  }
}

/** Replaces one text node in place (used for live changes). */
export function processTextInPlace(node) {
  const fragment = processTextNode(node);
  if (!fragment || !node.parentNode) return null;
  const parent = node.parentNode;
  parent.replaceChild(fragment, node);
  if (!parent.closest(CHART)) refreshTags(parent.ownerDocument);
  return parent;
}

/** Updates the tags and notes on own courses after a setting changed (exams, my courses…). */
export function refreshDecorations(doc) {
  refreshTags(doc);
  if (settings.mode === "inline") refreshInlineTitles(doc);
}

/** Puts the page text back exactly as it was. */
export function undecorate(doc) {
  doc.dispatchEvent(new Event("cce-dismiss-tooltip"));
  doc.querySelectorAll(".cce-exam-names, .cce-class-note, .cce-tag").forEach(element => element.remove());
  for (const wrap of doc.querySelectorAll(`[${PROCESSED_ATTR}="1"]`)) {
    if (!wrap.parentNode) continue;
    if (wrap.hasAttribute("data-cce-split-code")) { wrap.replaceWith(...wrap.childNodes); continue; }
    if (wrap.dataset.cceOriginalTitle && !wrap.parentNode.querySelector("title")) {
      const title = doc.createElementNS(SVG_NS, "title");
      title.textContent = wrap.dataset.cceOriginalTitle;
      wrap.parentNode.append(title);
    }
    wrap.replaceWith(doc.createTextNode(wrap.dataset.cceOriginal || wrap.dataset.cceMatch));
  }
  for (const element of doc.querySelectorAll(`[${TITLE_ATTR}]`)) {
    if (!element.hasAttribute("title")) element.setAttribute("title", element.getAttribute(TITLE_ATTR));
    element.removeAttribute(TITLE_ATTR);
  }
  doc.querySelectorAll("[data-cce-course-chart]").forEach(chart => chart.removeAttribute("data-cce-course-chart"));
  try { (doc.body || doc.documentElement).normalize(); } catch { /* detached document */ }
}
