// Finds course codes in page text and wraps them for Highlight, Tooltip or Inline mode.
import { roomLabel } from "../shared/course-records.js";
import { roomOn } from "../shared/page-class.js";
import { parseTimeRange, parseWeekday } from "../shared/time.js";
import {
  INTERACTIVE, PROCESSED_ATTR, codeMatcher, courseDetails, hasCourses, isExamTableCell, isSheetContext,
  isSheetsEditor, isSheetsHome, ownCourse, resolve, sectionDetails, sectionFromSuffix, settings
} from "./state.js";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Keeps the title an element had while its codes are marked. */
const TITLE_ATTR = "data-cce-title";
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "CODE", "PRE",
  "KBD", "SAMP", "MATH", "CANVAS", "IFRAME", "OBJECT", "EMBED", "HEAD", "META", "LINK", "TITLE"]);
/** Labels this script adds beside codes. They are never decorated themselves. */
const LABELS = ".cce-global-tooltip, .cce-exam-names, .cce-class-note, .cce-alerts, .cce-alert-list";
const SUFFIX = /^\s*\([A-Z0-9]{1,5}\)/i;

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

/* ---------- Inline mode layout ---------- */

/** Course name, class and details shown in the card when Inline mode cannot show them in place. */
export function inlineCardDetails(details, fullDetails) {
  if (fullDetails) return details;
  return {
    own: details.own,
    newCode: null,
    credits: details.credits || null,
    status: details.status,
    prereq: details.inlinePrereq && details.prereq !== details.inlinePrereq ? details.prereq : null
  };
}

function updateInlineCardAccess(wrap, parent, details, fullDetails) {
  const extra = inlineCardDetails(details, fullDetails);
  if (fullDetails || extra.own || extra.credits || extra.prereq) {
    wrap.dataset.cceInlineDetails = "1";
    if (!parent.closest(INTERACTIVE)) wrap.setAttribute("tabindex", "0");
  } else {
    delete wrap.dataset.cceInlineDetails;
    wrap.removeAttribute("tabindex");
  }
}

/** Table cells get a compact one-line layout; the UCAM class routine keeps the full layout. */
function prepareInlineLayout(wrap, parent, details) {
  const cell = parent.closest("td, th");
  const gridCell = parent.closest("[role='cell'], [role='gridcell'], .grid-cell");
  const examTable = isExamTableCell(cell);
  const classRoutine = !!cell && !examTable && parent.ownerDocument.location.hostname === "ucam.uiu.ac.bd" &&
    (parent.closest(".panel")?.querySelector(".panel-heading")?.textContent.trim() === "Class Routine" ||
      Array.from(cell.closest("table")?.rows || []).some(row => row.cells.length === 1 && parseWeekday(row.cells[0].textContent)));
  const compact = !classRoutine && !!(cell || gridCell);
  wrap.toggleAttribute("data-cce-class-routine", classRoutine);
  wrap.toggleAttribute("data-cce-exam-table", examTable);
  if (compact) wrap.dataset.cceCompact = "1"; else delete wrap.dataset.cceCompact;
  if (cell && compact) wrap.dataset.cceTableInline = "1"; else delete wrap.dataset.cceTableInline;
  const fullDetails = compact || wrap.dataset.cceAlias === "1";
  updateInlineCardAccess(wrap, parent, { ...details, own: sectionDetails(wrap.dataset, parent.ownerDocument, cell) }, fullDetails);
}

function span(doc, className, text) {
  const element = doc.createElement("span");
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function buildInlineContent(matchText, details, wrap) {
  const doc = wrap.ownerDocument;
  wrap.removeAttribute("title");
  wrap.replaceChildren();
  const table = wrap.dataset.cceTableInline === "1";
  const showName = wrap.dataset.cceOmitName !== "1";
  const title = span(doc, "cce-inline-title");
  title.append(span(doc, "cce-inline-code", matchText));
  const name = span(doc, "cce-inline-name", "(" + details.name + ")");
  if (!table) {
    title.append(" ");
    if (showName) title.append(name);
  }
  wrap.append(title);
  if (wrap.dataset.cceSuffix) title.append(span(doc, "cce-inline-section", wrap.dataset.cceSuffix));
  if (table && showName && !wrap.hasAttribute("data-cce-exam-table")) wrap.append(name);
  if (wrap.dataset.cceCompact === "1" || wrap.dataset.cceAlias === "1") return;

  // UCAM's class schedule already lists the times, and the rooms go beside them (refreshClassNotes).
  const saved = sectionDetails(wrap.dataset, doc);
  const own = wrap.hasAttribute("data-cce-class-routine") ? null : saved;
  const classes = own?.classes.map(({ when, room }) => [when, room && roomLabel(room)].filter(Boolean).join(" · ")).join("\n");
  for (const [label, value] of [["New code", wrap.dataset.cceOld && wrap.dataset.cceKey], ["Section", !sectionFromSuffix(wrap.dataset.cceSuffix) && own?.section], ["Your section", own?.yourSection],
    ["Class", classes], ["Next", own?.soon && own.next], ["Exam", saved?.exam || details.exam], ["Prerequisites", details.inlinePrereq || details.prereq]]) {
    if (!value) continue;
    const row = span(doc, "cce-inline-row");
    row.append(span(doc, "cce-inline-label", label + ":"), span(doc, "cce-inline-value",
      value === "Prerequisites not listed" || value === "Schedule Pending / TBA" ? "Not listed in catalog" : value));
    wrap.append(row);
  }
}

/** Shows exam-table course names under their codes, once per cell. */
function refreshExamNames(area) {
  if (settings.mode !== "inline") return;
  const namesByCell = new Map();
  const comparable = text => text.toLowerCase().replace(/&/g, "and").replace(/[\s.]+/g, "");
  for (const marker of area.querySelectorAll("[data-cce-exam-table]")) {
    const cell = marker.closest("td, th");
    const course = resolve(marker.dataset.cceKey);
    if (!cell || !course?.name) continue;
    const nextCell = cell.nextElementSibling;
    // Some published routines already print the title beside the code.
    if (nextCell && !nextCell.querySelector("[data-cce-exam-table], .cce-exam-names")) {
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
    if (label.textContent !== text) label.textContent = text;
    if (cell.lastChild !== label) cell.append(label);
  }
}

/** The day heading above a row of UCAM's class schedule: "Sat" to "Fri", or "". */
function scheduleDay(row) {
  for (let above = row.previousElementSibling; above; above = above.previousElementSibling) {
    if (above.cells?.length === 1) return parseWeekday(above.cells[0].textContent);
  }
  return "";
}

/**
 * Short notes for the student's own courses in tables: the room beside each time on UCAM's class schedule,
 * section and room ("E · 328") at the end of the cell in other tables, and the saved exam in exam routines.
 */
function refreshClassNotes(area) {
  if (settings.mode !== "inline") return;
  const notes = new Map();
  for (const marker of area.querySelectorAll("[data-cce-class-routine], [data-cce-table-inline], [data-cce-exam-table]")) {
    const cell = marker.closest("td, th");
    const own = cell && sectionDetails(marker.dataset, cell.ownerDocument, cell);
    if (!own || own.yourSection) continue;
    if (marker.hasAttribute("data-cce-class-routine")) {
      const time = cell.nextElementSibling;
      const start = time && parseTimeRange([...time.childNodes].filter(node => !node.classList?.contains("cce-class-note"))
        .map(node => node.textContent).join("").trim())?.start;
      const room = roomOn(settings.records[marker.dataset.cceKey], scheduleDay(cell.parentElement), start);
      if (room && start !== undefined && start !== null) notes.set(time, [roomLabel(room)]);
    } else {
      const note = marker.hasAttribute("data-cce-exam-table") ? own.exam && "Exam: " + own.exam : own.chip;
      if (note) notes.set(cell, [...notes.get(cell) ?? [], note]);
    }
  }
  for (const note of area.querySelectorAll(".cce-class-note")) if (!notes.has(note.parentElement)) note.remove();
  for (const [cell, texts] of notes) {
    const text = [...new Set(texts)].join(", ");
    const note = cell.querySelector(":scope > .cce-class-note") || span(cell.ownerDocument, "cce-class-note");
    if (note.textContent !== text) note.textContent = text;
    if (cell.lastChild !== note) cell.append(note);
  }
}

/** Marks the student's own courses in every display mode, and more strongly beside their own section. Charts keep their look. */
function markOwnCourses(area) {
  for (const wrap of area.querySelectorAll(`[${PROCESSED_ATTR}="1"]`)) {
    if (wrap.ownerSVGElement) continue;
    const own = ownCourse(wrap.dataset, wrap.closest("td, th"));
    wrap.classList.toggle("cce-mine", !!own);
    wrap.classList.toggle("cce-my-section", own === "section");
  }
}

/** In table cells, a course name may use spare room to the right without widening the column. */
export function refreshInlineTitles(root) {
  const area = root.closest?.("table") || root;
  refreshExamNames(area);
  refreshClassNotes(area);
  const sizes = [];
  for (const wrap of area.querySelectorAll("[data-cce-table-inline]")) {
    const name = wrap.querySelector(".cce-inline-name");
    if (!name) continue;
    const cell = wrap.closest("td, th");
    let available = 0;
    if (cell) {
      const range = cell.ownerDocument.createRange();
      range.setStartAfter(wrap);
      const note = cell.querySelector(":scope > .cce-class-note");
      if (note) range.setEndBefore(note); else range.setEnd(cell, cell.childNodes.length);
      const rects = wrap.getClientRects();
      if (rects.length === 1 && !range.toString().trim() && !Array.from(range.getClientRects()).some(rect => rect.width > 1)) {
        const style = cell.ownerDocument.defaultView.getComputedStyle(cell);
        const box = cell.getBoundingClientRect();
        const scale = box.width / cell.offsetWidth || 1;
        const left = box.left + cell.clientLeft * scale;
        const room = style.direction === "rtl"
          ? (rects[0].left - left) / scale - parseFloat(style.paddingLeft)
          : cell.clientWidth - (rects[0].right - left) / scale - parseFloat(style.paddingRight);
        available = Math.floor(room - 4);
      }
    }
    sizes.push([name, available]);
  }
  for (const [name, available] of sizes) {
    name.style.display = available >= 48 ? "block" : "";
    name.style.maxInlineSize = available >= 48 ? available + "px" : "";
  }
}

/* ---------- Finding codes ---------- */

/**
 * For each code in a text node, how Inline mode should present it: as one of an alias pair
 * ("CSE 1111 / CSE 1112 (A)"), and whether the page already prints the course name.
 */
function coursePresentations(textNode) {
  const parent = textNode.parentElement;
  if (isSheetContext(parent)) return new Map();
  const root = parent.closest("h1, h2, h3, h4, h5, h6, td, th, p, li") || parent.closest("a") || parent;
  let original = "";
  let offset = 0;
  (function visit(node) {
    if (node === textNode) offset = original.length;
    if (node.nodeType === Node.TEXT_NODE) { original += node.nodeValue; return; }
    if (node.hasAttribute?.(PROCESSED_ATTR)) { original += node.dataset.cceOriginal || node.dataset.cceMatch || ""; return; }
    for (const child of node.childNodes || []) visit(child);
  })(root);
  const normalize = value => value.replace(/\s+/g, " ").trim().toLowerCase();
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
    const aliasSuffix = next ? original.slice(matches[i + 1].end).match(SUFFIX)?.[0]
      : legacyPair && !resolve(legacyPair[1]) ? legacyPair[2] : undefined;
    const escapedName = normalize(item.course.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const namePresent = new RegExp("(^|[^a-z0-9])" + escapedName + "($|[^a-z0-9])", "i").test(normalize(original));
    result.set(item.index - offset, {
      alias: !!(previous || next),
      omitName: !!next || namePresent,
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
  if (settings.mode === "inline") prepareInlineLayout(marker, parent, courseDetails(course, marker.dataset, parent.closest("td, th")));
  else if (!parent.closest(INTERACTIVE)) marker.tabIndex = 0;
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
  // Chart labels keep their size, so Inline mode falls back to Highlight there.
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
  let previousHadRows = false;
  let match;

  while ((match = pattern.exec(source)) !== null) {
    const course = resolve(match[0]);
    if (!course) continue;
    replaced = true;
    const suffix = source.slice(match.index + match[0].length).match(SUFFIX)?.[0];

    if (label.truncated) {
      // The visible label is cut short, so the whole label becomes the marker.
      fragment.append(svgMarker(doc, course, suffix, text, mode, false));
      lastIndex = text.length;
      break;
    }

    // Chart tooltip text stays as drawn; its marker only feeds the HTML card.
    if (!(inSvg && inChartTooltip) && match.index > lastIndex) {
      if (mode === "inline" && previousHadRows) {
        const lineBreak = doc.createElement("br");
        lineBreak.setAttribute("data-cce-break", "1");
        fragment.append(lineBreak);
      }
      fragment.append(text.slice(lastIndex, match.index));
    }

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
        if (presentation?.alias) wrap.dataset.cceAlias = "1";
        if (presentation?.omitName) wrap.dataset.cceOmitName = "1";
        if (suffix) wrap.dataset.cceOriginal = match[0] + suffix;
        const details = courseDetails(course, wrap.dataset, parent.closest("td, th"));
        prepareInlineLayout(wrap, parent, details);
        buildInlineContent(match[0], details, wrap);
        previousHadRows = !!wrap.querySelector(".cce-inline-row");
      } else {
        wrap.textContent = match[0];
        if (!parent.closest(INTERACTIVE)) wrap.setAttribute("tabindex", "0");
      }
      fragment.append(wrap);
    }

    lastIndex = match.index + match[0].length;
    // Inline mode shows the section inside the marker.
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
  if (mode === "highlight") wrap.setAttribute("fill", "#b96a30");
  else if (mode === "tooltip" && underline) wrap.setAttribute("text-decoration", "underline");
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
  if (root.querySelectorAll) markOwnCourses(root);
  if (replacements.length || (settings.mode === "inline" && root.querySelector?.("[data-cce-split-code]"))) refreshInlineTitles(root);
}

/** Replaces one text node in place (used for live changes). */
export function processTextInPlace(node) {
  const fragment = processTextNode(node);
  if (!fragment || !node.parentNode) return null;
  const parent = node.parentNode;
  parent.replaceChild(fragment, node);
  markOwnCourses(parent);
  return parent;
}

/** Rebuilds Inline mode content and the marks on own courses after a setting changed (exam, prerequisites, my courses…). */
export function refreshDecorations(doc) {
  for (const wrap of doc.querySelectorAll(`[${PROCESSED_ATTR}="1"]`)) {
    const course = wrap.dataset.cceKey && resolve(wrap.dataset.cceKey);
    if (!course || !wrap.classList.contains("cce-inline") || wrap.hasAttribute("data-cce-split-code")) continue;
    const details = courseDetails(course, wrap.dataset, wrap.closest("td, th"));
    prepareInlineLayout(wrap, wrap.parentElement, details);
    buildInlineContent(wrap.dataset.cceMatch, details, wrap);
  }
  markOwnCourses(doc);
  refreshInlineTitles(doc);
}

/** Puts the page text back exactly as it was. */
export function undecorate(doc) {
  doc.dispatchEvent(new Event("cce-dismiss-tooltip"));
  doc.querySelectorAll(".cce-exam-names, .cce-class-note, [data-cce-break]").forEach(element => element.remove());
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
