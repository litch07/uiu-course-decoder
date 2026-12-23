// The course card shown on hover, focus or tap, including attendance charts and the
// UCAM exam routine, whose Google Sheet frame hands the card to the UCAM page.
import { roomLabel, sectionFromSuffix } from "../shared/course-records.js";
import { inlineCardDetails, processNode, refreshInlineTitles } from "./decorate.js";
import {
  ROUTINE_ORIGIN, SHEET_ORIGIN, courseDetails, hasClass, hasCourse, isPublishedSheet, isRoutineViewer, recordStatus, resolve,
  sectionDetails, sectionInRow, settings
} from "./state.js";

const TARGETS = '.cce-tooltip-wrap, .cce-highlight, .cce-inline[data-cce-inline-details="1"]';
const CHART_POINT = ".highcharts-point, .highcharts-tracker, .highcharts-series";
const CARD_ID = "cce-course-tooltip";

function element(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A room that is copied when clicked. The page keeps its focus, so the card stays open. */
function roomButton(doc, room) {
  const button = element(doc, "button", "cce-room", roomLabel(room));
  button.type = "button";
  button.tabIndex = -1;
  button.title = "Copy room";
  button.addEventListener("pointerdown", event => event.preventDefault());
  button.addEventListener("mousedown", event => event.preventDefault());
  button.addEventListener("click", async () => {
    try { await doc.defaultView.navigator.clipboard.writeText(room); } catch { return; } // the page may not allow copying
    button.textContent = "Copied";
    setTimeout(() => { button.textContent = roomLabel(room); }, 1200);
  });
  return button;
}

/** One line for each class time, with the room to copy. */
function classLines(doc, classes) {
  return classes.map(({ when, room }) => {
    const line = element(doc, "div", "", when ? when + " · " : "");
    line.append(room ? roomButton(doc, room) : "Room not set");
    return line;
  });
}

/** Fills the card with a course's name and detail rows. Returns the content element. */
function buildCard(details, container) {
  const doc = container.ownerDocument;
  const content = element(doc, "div", "cce-tooltip-content");
  if (details.name) content.append(element(doc, "div", "cce-tooltip-name", details.name));
  const rows = [
    ["New code", details.newCode], ["Section", details.own?.section], ["Your section", details.own?.yourSection],
    ["Class", details.own?.classes.length && classLines(doc, details.own.classes)], ["Next class", details.own?.next],
    ["Credits", details.credits && String(details.credits) + " Cr"], ["Exam", details.own?.exam || details.exam], ["Prerequisites", details.prereq],
    ["For you", details.status]
  ].filter(([, value]) => value);
  if (rows.length) {
    const list = element(doc, "div", "cce-tooltip-details");
    for (const [label, value] of rows) {
      const row = element(doc, "div", "cce-detail-row");
      const text = element(doc, "span", "cce-detail-text");
      text.append(...[value].flat());
      row.append(element(doc, "span", "cce-detail-label", label + ":"), text);
      list.append(row);
    }
    content.append(list);
  }
  container.append(content);
  return content;
}

const hasAnything = details => ["name", "own", "credits", "exam", "prereq", "status"].some(key => details[key]);

/** Highcharts tooltip text, one entry per line. */
function chartLines(root) {
  const lines = [];
  let current = "";
  const flush = () => { if (current.trim()) lines.push(current.trim()); current = ""; };
  (function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) { current += node.nodeValue; return; }
    if (node.hasAttribute?.("data-cce-key")) return;
    if (node.hasAttribute?.("x") && node.hasAttribute("dy")) flush();
    for (const child of node.childNodes || []) visit(child);
  })(root);
  flush();
  return lines;
}

/** Attendance chart card: course details plus the chart's own attendance lines. */
function buildChartCard(nativeTooltip, container) {
  const marker = nativeTooltip.querySelector("[data-cce-key]");
  const course = marker && resolve(marker.dataset.cceKey);
  if (!course) return null;
  const doc = container.ownerDocument;
  container.textContent = "";
  const details = { ...courseDetails(course, marker.dataset), own: sectionDetails(marker.dataset, doc), status: recordStatus(course, doc) };
  const content = buildCard(details, container);
  content.prepend(element(doc, "div", "cce-tooltip-code",
    (marker.dataset.cceBefore || "") + marker.dataset.cceMatch + (marker.dataset.cceAfter || "")));
  const history = element(doc, "div", "cce-chart-history");
  for (const line of chartLines(nativeTooltip.querySelector("text") || nativeTooltip)) {
    const row = element(doc, "div", "cce-chart-history-row");
    row.dataset.status = line.match(/^(remaining|absent|present)\s*:/i)?.[1].toLowerCase() || "other";
    const colon = line.indexOf(":");
    row.append(element(doc, "span", "", colon < 0 ? line : line.slice(0, colon)));
    if (colon >= 0) row.append(element(doc, "strong", "", line.slice(colon + 1).trim()));
    history.append(row);
  }
  if (history.firstChild) container.append(history);
  return { content, history };
}

function viewportBounds(win, frameBounds) {
  const view = win.visualViewport;
  const left = view?.offsetLeft || 0;
  const top = view?.offsetTop || 0;
  const bounds = { left, top, right: left + (view?.width || win.innerWidth), bottom: top + (view?.height || win.innerHeight) };
  if (frameBounds) {
    bounds.left = Math.max(bounds.left, frameBounds.left);
    bounds.top = Math.max(bounds.top, frameBounds.top);
    bounds.right = Math.min(bounds.right, frameBounds.right);
    bounds.bottom = Math.min(bounds.bottom, frameBounds.bottom);
  }
  return bounds;
}

/** Measures the visible part of this frame, even when the embedding page is cross-origin. */
function readVisibleFrame(doc, win, callback) {
  const probe = doc.createElement("div");
  probe.style.cssText = "all:initial;position:fixed;inset:0;visibility:hidden;pointer-events:none";
  const observer = new win.IntersectionObserver(([entry]) => {
    if (!probe.isConnected) return;
    cancel();
    callback(entry.intersectionRect);
  });
  function cancel() { observer.disconnect(); probe.remove(); }
  (doc.documentElement || doc.body).append(probe);
  observer.observe(probe);
  return cancel;
}

/** Above or below the anchor, whichever has more room, kept inside the viewport. */
function placement(rect, width, height, viewport) {
  const margin = 12;
  const gap = 9;
  const center = rect.left + rect.width / 2;
  const left = Math.max(viewport.left + margin, Math.min(center - width / 2, viewport.right - width - margin));
  const spaceAbove = rect.top - viewport.top - gap - margin;
  const spaceBelow = viewport.bottom - rect.bottom - gap - margin;
  const above = spaceAbove >= spaceBelow;
  const top = Math.max(viewport.top + margin, Math.min(above ? rect.top - height - gap : rect.bottom + gap, viewport.bottom - height - margin));
  return {
    left, top, placement: above ? "above" : "below",
    availableHeight: Math.max(spaceAbove, spaceBelow),
    arrow: Math.max(12, Math.min(width - 12, center - left))
  };
}

function describe(target, card) {
  const ids = new Set((target.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
  ids.add(card.id);
  target.setAttribute("aria-describedby", [...ids].join(" "));
}

function undescribe(target, card) {
  const ids = (target.getAttribute("aria-describedby") || "").split(/\s+/).filter(id => id && id !== card.id);
  if (ids.length) target.setAttribute("aria-describedby", ids.join(" "));
  else target.removeAttribute("aria-describedby");
}

/** Adds the course card and its listeners to a document (once). */
export function attachTooltip(doc, win) {
  if (!doc || doc.getElementById(CARD_ID)) return;
  const card = doc.createElement("div");
  card.className = "cce-global-tooltip";
  card.id = CARD_ID;
  card.setAttribute("role", "tooltip");
  card.setAttribute("aria-hidden", "true");
  // A popover uses the viewport even when the page transforms its layout.
  if (card.showPopover) card.setAttribute("popover", "manual");
  (doc.documentElement || doc.body).append(card);

  const isRoutine = isRoutineViewer(win.location);
  // A published Sheet inside the UCAM routine viewer hands its cards to UCAM, so saved rooms stay in UCAM.
  let sheetRoot = win;
  if (isPublishedSheet(win.location)) {
    while (sheetRoot.frameElement && sheetRoot.parent.location.origin === SHEET_ORIGIN) sheetRoot = sheetRoot.parent;
  }
  const routineHost = isPublishedSheet(win.location) && sheetRoot.parent !== sheetRoot &&
    sheetRoot.document.referrer.startsWith(ROUTINE_ORIGIN + "/") ? sheetRoot.parent : null;

  let active = null;
  let tapped = null;
  let pointerType = "";
  let hovered = null;
  let focused = null;
  let focusOwner = null;
  let describedTarget = null;
  let showTimer;
  let hideTimer;
  let cancelFrameRead;
  let routineRequest;
  let sheetCard;
  let chartVersion = 0;
  let pinnedPoint = null;
  let chartPoint = null;
  let chartSource = "";
  const courseTarget = node => node?.closest?.(TARGETS) || null;

  function cancelRoutineRequest(keepHovered) {
    if (!routineRequest) return;
    clearTimeout(routineRequest.timer);
    window.removeEventListener("message", routineRequest.ready);
    routineHost.postMessage({ type: "cce-routine-tooltip-hide", id: routineRequest.id, keepHovered }, ROUTINE_ORIGIN);
    routineRequest = null;
  }

  function hide(keepHovered) {
    cancelFrameRead?.();
    cancelFrameRead = null;
    cancelRoutineRequest(keepHovered === true);
    sheetCard = null;
    chartVersion++;
    pinnedPoint = null;
    chartPoint = null;
    chartSource = "";
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    card.classList.remove("cce-chart-popup", "cce-visible");
    card.setAttribute("aria-hidden", "true");
    if (card.hidePopover && card.matches(":popover-open")) card.hidePopover();
    if (describedTarget) undescribe(describedTarget, card);
    active = null;
    tapped = null;
    describedTarget = null;
  }

  function show(target) {
    hide();
    const course = resolve(target.dataset.cceKey);
    if (!settings.enabled || !target.isConnected || !course) return;
    const cell = target.closest("td, th");
    const details = { ...courseDetails(course, target.dataset, cell), newCode: target.dataset.cceOld && course.key,
      own: sectionDetails(target.dataset, doc, cell), status: recordStatus(course, doc) };
    const fullDetails = target.dataset.cceCompact === "1" || target.dataset.cceAlias === "1";
    const cardDetails = target.classList.contains("cce-inline") ? inlineCardDetails(details, fullDetails) : details;
    if (!hasAnything(cardDetails)) return;
    active = target;
    if (win.top !== win && win.IntersectionObserver) {
      cancelFrameRead = readVisibleFrame(doc, win, bounds => {
        cancelFrameRead = null;
        display(target, cardDetails, bounds, fullDetails);
      });
    } else {
      display(target, cardDetails, undefined, fullDetails);
    }
  }

  /** Asks the UCAM page to show the card over the Sheet frame. Falls back to this frame after 120 ms. */
  function handOff(target, cardDetails, frameBounds, rect, fullDetails, pageSection) {
    const id = crypto.randomUUID();
    const ready = event => {
      if (routineRequest?.id === id && event.isTrusted && event.origin === ROUTINE_ORIGIN && event.source === routineHost &&
          event.data?.type === "cce-routine-tooltip-ready" && event.data.id === id) {
        clearTimeout(routineRequest.timer);
        window.removeEventListener("message", ready);
      }
    };
    // The reply goes to the window that posted the request: this script's own window, also for inner frames.
    window.addEventListener("message", ready);
    routineRequest = {
      id, ready, timer: setTimeout(() => {
        cancelRoutineRequest(false);
        if (active === target) display(target, cardDetails, frameBounds);
      }, 120)
    };
    let { left, top } = rect;
    for (let child = win; child !== sheetRoot; child = child.parent) {
      const frame = child.frameElement;
      if (!frame) return;
      const box = frame.getBoundingClientRect();
      left += box.left + frame.clientLeft;
      top += box.top + frame.clientTop;
    }
    routineHost.postMessage({
      type: "cce-routine-tooltip-show", id, code: target.dataset.cceKey, fullDetails,
      sectionSuffix: pageSection ? `(${pageSection})` : undefined,
      left, top, width: rect.width, height: rect.height
    }, ROUTINE_ORIGIN);
  }

  function display(target, cardDetails, frameBounds, fullDetails) {
    if (!target.isConnected) return;
    const rect = (target.querySelector(".cce-inline-code") || target).getBoundingClientRect();
    const viewport = viewportBounds(win, frameBounds);
    const pageSection = sectionFromSuffix(target.dataset.cceSuffix) || sectionFromSuffix(target.dataset.cceAliasSuffix) ||
      sectionInRow(target.closest("td, th"));
    const roomInRoutine = routineHost && settings.showSectionClassroom && (hasClass(target.dataset.cceKey) || pageSection || cardDetails.own);
    const useRoutine = routineHost && fullDetails !== undefined && (roomInRoutine || focused !== target);
    const handoff = useRoutine ? () => handOff(target, cardDetails, frameBounds, rect, fullDetails, pageSection) : null;
    // Saved class details stay in the UCAM page, even when the Sheet has room for its own card.
    if (roomInRoutine && handoff) { handoff(); return; }
    if (!render(cardDetails, rect, viewport, handoff)) return;
    describedTarget = focused === target && focusOwner ? focusOwner : target;
    describe(describedTarget, card);
  }

  function render(cardDetails, rect, viewport, handoff) {
    if (viewport.right <= viewport.left || viewport.bottom <= viewport.top) return false;
    card.textContent = "";
    card.dataset.theme = settings.theme;
    card.style.maxWidth = Math.min(300, Math.max(0, viewport.right - viewport.left - 24)) + "px";
    const content = buildCard(cardDetails, card);
    card.showPopover?.();
    const size = card.getBoundingClientRect();
    let position = placement(rect, size.width, size.height, viewport);
    if (size.height > position.availableHeight) {
      if (handoff) { card.hidePopover?.(); handoff(); return false; }
      const chrome = size.height - content.getBoundingClientRect().height;
      // Use the whole viewport if neither side can show even one line of details.
      const available = position.availableHeight >= chrome + 20 ? position.availableHeight : viewport.bottom - viewport.top - 24;
      content.style.maxHeight = Math.max(0, available - chrome) + "px";
      content.style.overflowY = "auto";
      const adjusted = card.getBoundingClientRect();
      position = placement(rect, adjusted.width, adjusted.height, viewport);
    }
    place(position);
    return true;
  }

  function place(position) {
    card.style.left = position.left + "px";
    card.style.top = position.top + "px";
    card.style.setProperty("--cce-arrow-left", position.arrow + "px");
    card.dataset.placement = position.placement;
    card.setAttribute("aria-hidden", "false");
    card.classList.add("cce-visible");
  }

  if (routineHost) win.addEventListener("pagehide", () => hide());

  // UCAM routine viewer: show cards requested by the embedded Sheet.
  if (isRoutine) {
    win.addEventListener("message", event => {
      const message = event.data;
      if (!event.isTrusted || event.origin !== SHEET_ORIGIN || !message || typeof message.id !== "string" || message.id.length !== 36) return;
      if (message.type === "cce-routine-tooltip-hide") {
        if (sheetCard?.source === event.source && sheetCard.id === message.id && !(message.keepHovered && card.matches(":hover"))) hide();
        return;
      }
      if (!settings.enabled || message.type !== "cce-routine-tooltip-show" || typeof message.code !== "string") return;
      let source = event.source;
      while (source && source.parent !== win && source.parent !== source) source = source.parent;
      const frame = [...doc.querySelectorAll("iframe")].find(item => item.contentWindow === source);
      if (!frame || !hasCourse(message.code)) return;
      const { left, top, width, height } = message;
      if (![left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0 || left < 0 || top < 0 ||
          left + width > frame.clientWidth + 1 || top + height > frame.clientHeight + 1) return;
      const box = frame.getBoundingClientRect();
      const x = box.left + frame.clientLeft + left;
      const y = box.top + frame.clientTop + top;
      const rect = { left: x, top: y, width, bottom: y + height };
      const viewport = viewportBounds(win);
      if (x + width <= viewport.left || x >= viewport.right || rect.bottom <= viewport.top || y >= viewport.bottom) return;
      const course = resolve(message.code);
      if (!course) return;
      const data = { cceKey: course.key, cceSuffix: message.sectionSuffix };
      const details = { ...courseDetails(course, data), own: sectionDetails(data, doc),
        status: recordStatus(course, doc) };
      hide();
      if (render(settings.mode === "inline" ? inlineCardDetails(details, message.fullDetails === true) : details, rect, viewport)) {
        sheetCard = { source: event.source, id: message.id, frame };
        event.source.postMessage({ type: "cce-routine-tooltip-ready", id: message.id }, SHEET_ORIGIN);
      }
    });
  }

  function scheduleHide() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    if (pinnedPoint || tapped) return;
    hideTimer = setTimeout(() => {
      if (focused && focused !== active) show(focused);
      else if (!focused) hide(true);
    }, 140);
  }

  doc.addEventListener("pointerdown", event => { pointerType = event.pointerType; }, true);
  doc.addEventListener("pointerover", event => {
    if (event.pointerType === "touch") return;
    if (card.contains(event.target)) { clearTimeout(hideTimer); return; }
    const target = courseTarget(event.target);
    if (!target || target.contains(event.relatedTarget)) return;
    hovered = target;
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    if (active === target) return;
    if (sheetCard || active) hide();
    showTimer = setTimeout(() => show(target), 220);
  });
  doc.addEventListener("pointerout", event => {
    if (event.pointerType === "touch") return;
    const target = courseTarget(event.target);
    if (target?.contains(event.relatedTarget)) return;
    if (target) hovered = null;
    if (card.contains(event.relatedTarget)) { clearTimeout(showTimer); return; }
    const point = event.target.closest?.(CHART_POINT);
    if (point?.contains(event.relatedTarget)) return;
    if (point && !pinnedPoint) chartVersion++;
    if (target || point || card.contains(event.target)) scheduleHide();
  });
  doc.addEventListener("focusin", event => {
    focused = courseTarget(event.target) || event.target.querySelector?.(TARGETS) || null;
    focusOwner = focused ? event.target : null;
    if (focused && pointerType !== "touch") show(focused);
  });
  doc.addEventListener("focusout", () => {
    if (!focused) return;
    focused = null;
    focusOwner = null;
    if (hovered && !tapped) { if (hovered !== active) show(hovered); }
    else scheduleHide();
  });
  doc.addEventListener("keydown", event => {
    pointerType = "";
    if (event.key === "Escape") hide();
  });
  doc.addEventListener("scroll", event => { if (!card.contains(event.target)) hide(); }, true);
  doc.addEventListener("cce-dismiss-tooltip", () => hide());
  win.addEventListener("resize", () => { hide(); refreshInlineTitles(doc); });
  win.addEventListener("blur", () => hide());

  function showChart(point, chart, pin) {
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    const nativeTooltip = chart.querySelector(".highcharts-tooltip");
    if (!nativeTooltip) return;
    if (chartPoint === point && chartSource === nativeTooltip.textContent && card.classList.contains("cce-visible")) {
      if (pin) pinnedPoint = point;
      return;
    }
    processNode(nativeTooltip);
    hide();
    const built = buildChartCard(nativeTooltip, card);
    if (!built) return;
    chartPoint = point;
    chartSource = nativeTooltip.textContent;
    if (pin) pinnedPoint = point;
    card.classList.add("cce-chart-popup");
    card.dataset.theme = settings.theme;
    card.style.maxWidth = "";
    card.showPopover?.();
    built.history.style.maxHeight = Math.max(40, Math.floor(win.innerHeight * 0.35)) + "px";
    const historyHeight = built.history.getBoundingClientRect().height;
    built.content.style.maxHeight = Math.max(40, Math.min(280, win.innerHeight - historyHeight - 64)) + "px";
    const size = card.getBoundingClientRect();
    place(placement(point.getBoundingClientRect(), size.width, size.height,
      { left: 0, top: 0, right: win.innerWidth, bottom: win.innerHeight }));
    describedTarget = point;
    describe(point, card);
  }

  let chartHoverQueued = false;
  doc.addEventListener("mousemove", event => {
    if (event.sourceCapabilities?.firesTouchEvents) return;
    if (sheetCard && event.target !== sheetCard.frame && !card.contains(event.target)) hide();
    const point = event.target.closest?.(CHART_POINT);
    const chart = point?.closest(".highcharts-container[data-cce-course-chart]");
    if (!settings.enabled || !chart || pinnedPoint || chartHoverQueued) return;
    clearTimeout(hideTimer);
    chartHoverQueued = true;
    const version = chartVersion;
    win.requestAnimationFrame(() => {
      chartHoverQueued = false;
      if (version === chartVersion && settings.enabled && !pinnedPoint && point.isConnected) showChart(point, chart, false);
    });
  }, { passive: true });

  doc.addEventListener("click", event => {
    if (card.contains(event.target)) return;
    const touch = event.detail > 0 && ((event.pointerType || pointerType) === "touch" || event.sourceCapabilities?.firesTouchEvents);
    const target = touch && settings.enabled ? courseTarget(event.target) : null;
    if (target) {
      if (tapped === target) { hide(); return; }
      hovered = null;
      focused = null;
      focusOwner = null;
      show(target);
      if (active === target) {
        // The first tap shows the course. A second tap follows the page's own link.
        tapped = target;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
    const point = event.target.closest?.(CHART_POINT);
    const chart = point?.closest(".highcharts-container[data-cce-course-chart]");
    if (point && pinnedPoint === point) { pinnedPoint = null; return; }
    if (!settings.enabled || !chart) { hide(); return; }
    const version = chartVersion;
    setTimeout(() => {
      if (version === chartVersion && settings.enabled && point.isConnected) showChart(point, chart, true);
    }, 0);
  }, true);
}
