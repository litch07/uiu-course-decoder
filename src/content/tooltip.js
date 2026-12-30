// The course card shown on hover, focus or tap, including attendance charts and the
// UCAM exam routine, whose Google Sheet frame hands the card to the UCAM page.
// Keyboard: the card opens when a code gets the focus. Arrow Down goes into it, Escape or Arrow Up returns to the code.
import { roomLabel, sectionFromSuffix } from "../shared/course-records.js";
import { processNode, refreshInlineTitles } from "./decorate.js";
import {
  ROUTINE_ORIGIN, SHEET_ORIGIN, cardOf, hasClass, hasCourse, isPublishedSheet, isRoutineViewer, resolve,
  sectionDetails, sectionInRow, settings
} from "./state.js";

const TARGETS = ".cce-tooltip-wrap, .cce-highlight, .cce-inline";
/** Arrow keys already mean something in these. */
const ARROW_KEYS_USED = "input, select, textarea, [role=menu], [role=menubar], [role=listbox], [role=grid], [role=treegrid], [role=tree], " +
  "[role=tablist], [role=radiogroup], [role=toolbar]";
const CHART_POINT = ".highcharts-point, .highcharts-tracker, .highcharts-series";
const COURSE_CHART = ".highcharts-container[data-cce-course-chart]";
const BAR_SERIES = ".highcharts-column-series, .highcharts-bar-series";
const CARD_ID = "cce-course-tooltip";
const CARD_MARGIN = 12;
const CARD_GAP = 9;

function element(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A room that is copied when pressed. With the mouse the page keeps its focus, so the card stays open. */
function roomButton(doc, room) {
  const button = element(doc, "button", "cce-room", roomLabel(room));
  button.type = "button";
  button.tabIndex = -1;
  button.title = "Copy room";
  button.addEventListener("pointerdown", event => event.preventDefault());
  button.addEventListener("mousedown", event => event.preventDefault());
  button.addEventListener("click", async () => {
    try { await doc.defaultView.navigator.clipboard.writeText(room); } catch { return; } // the page may not allow copying
    // The text node stays the same one. Chrome does not notice the mouse leaving a node that was replaced under it.
    button.firstChild.data = "Copied";
    setTimeout(() => { button.firstChild.data = roomLabel(room); }, 1200);
  });
  const live = element(doc, "span");
  live.setAttribute("aria-live", "polite");
  live.append(button);
  return live;
}

/** Fills the card from courseCard. Returns the content element. */
function buildCard({ name, code, facts, rows }, container) {
  const doc = container.ownerDocument;
  const content = element(doc, "div", "cce-tooltip-content");
  content.id = CARD_ID + "-text";
  content.tabIndex = -1;
  const head = element(doc, "div", "cce-tooltip-head");
  const meta = element(doc, "div", "cce-tooltip-meta");
  meta.append(element(doc, "span", "cce-tooltip-code", code),
    ...facts.map(fact => element(doc, "span", "cce-tooltip-fact", fact)));
  head.append(element(doc, "div", "cce-tooltip-name", name), meta);
  content.append(head);
  for (const { label, items } of rows) {
    const row = element(doc, "div", "cce-detail-row");
    const list = element(doc, "div", "cce-detail-text");
    for (const { main, sub, room, online } of items) {
      const item = element(doc, "div", "cce-detail-item");
      const copy = element(doc, "div", "cce-detail-copy");
      if (main) copy.append(element(doc, "div", "", main.replace(/ (?=[AP]M\b)/g, "\u00a0")));
      if (sub) copy.append(element(doc, "div", "cce-detail-sub", sub));
      if (copy.firstChild) item.append(copy);
      if (room) item.append(roomButton(doc, room));
      if (online) item.append(element(doc, "span", "cce-online", "Online"));
      list.append(item);
    }
    row.append(element(doc, "span", "cce-detail-label", label), list);
    content.append(row);
  }
  container.append(content);
  return content;
}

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
function buildChartCard(nativeTooltip, marker, course, container) {
  const doc = container.ownerDocument;
  container.textContent = "";
  const details = cardOf(course, marker.dataset, doc);
  // The chart prints the section with the code.
  const content = buildCard({ ...details, facts: details.facts.filter(text => !text.startsWith("Section ")), code: (marker.dataset.cceBefore || "") + marker.dataset.cceMatch + (marker.dataset.cceAfter || "") }, container);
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

function chartTarget(node) {
  const point = node?.closest?.(CHART_POINT);
  const chart = point?.closest(COURSE_CHART);
  return chart ? { point, chart } : null;
}

/** Highcharts draws each series separately. Segments on the same category share a cross-axis center and width. */
function courseBar({ point, chart }) {
  const box = point.getBoundingClientRect();
  if (!point.matches(".highcharts-point") || !point.closest(BAR_SERIES)) return { rect: box, points: new Set([point]) };
  const axis = chart.querySelector(".highcharts-xaxis .highcharts-axis-line")?.getBoundingClientRect();
  const horizontal = axis && (axis.width || axis.height) ? axis.height > axis.width : !!point.closest(".highcharts-bar-series");
  const start = horizontal ? "top" : "left";
  const size = horizontal ? "height" : "width";
  const center = box[start] + box[size] / 2;
  const tolerance = Math.min(2, box[size] / 3);
  const points = new Set([point]);
  let { left, right, top, bottom } = box;
  for (const other of chart.querySelectorAll(".highcharts-point")) {
    if (other === point || !other.closest(BAR_SERIES)) continue;
    const rect = other.getBoundingClientRect();
    if (!rect.width || !rect.height || Math.abs(rect[size] - box[size]) > 2 ||
        Math.abs(rect[start] + rect[size] / 2 - center) > tolerance) continue;
    points.add(other);
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
    top = Math.min(top, rect.top);
    bottom = Math.max(bottom, rect.bottom);
  }
  return { rect: { left, right, top, bottom, width: right - left }, points, horizontal };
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
  const margin = CARD_MARGIN;
  const gap = CARD_GAP;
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

/** A horizontal stack has usable space at either end without covering the other rows. */
function chartPlacement(rect, { width, height }, viewport, horizontal) {
  const leftSpace = rect.left - viewport.left - CARD_GAP - CARD_MARGIN;
  const rightSpace = viewport.right - rect.right - CARD_GAP - CARD_MARGIN;
  if (!horizontal || Math.max(leftSpace, rightSpace) < width) return placement(rect, width, height, viewport);
  const onRight = rightSpace >= leftSpace;
  const center = (rect.top + rect.bottom) / 2;
  const top = Math.max(viewport.top + CARD_MARGIN, Math.min(center - height / 2, viewport.bottom - height - CARD_MARGIN));
  return {
    left: onRight ? rect.right + CARD_GAP : rect.left - width - CARD_GAP,
    top,
    placement: onRight ? "right" : "left",
    availableHeight: viewport.bottom - viewport.top - 2 * CARD_MARGIN,
    arrow: Math.max(CARD_MARGIN, Math.min(height - CARD_MARGIN, center - top))
  };
}

function describe(target) {
  const ids = new Set((target.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
  ids.add(CARD_ID + "-text");
  target.setAttribute("aria-describedby", [...ids].join(" "));
}

function undescribe(target) {
  const ids = (target.getAttribute("aria-describedby") || "").split(/\s+/).filter(id => id && id !== CARD_ID + "-text");
  if (ids.length) target.setAttribute("aria-describedby", ids.join(" "));
  else target.removeAttribute("aria-describedby");
}

/** Adds the course card and its listeners to a document (once). */
export function attachTooltip(doc, win) {
  if (!doc || doc.getElementById(CARD_ID)) return;
  const card = doc.createElement("div");
  card.className = "cce-global-tooltip";
  card.id = CARD_ID;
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
  let returning = false; // the focus goes back to a code whose card was closed on purpose
  let showTimer;
  let hideTimer;
  let cancelFrameRead;
  let routineRequest;
  let sheetCard;
  let chartVersion = 0;
  let chartPinned = false;
  let chartCard = null;
  let chartHover = null;
  let chartHoverFrame = 0;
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
    chartPinned = false;
    chartCard = null;
    chartHover = null;
    win.cancelAnimationFrame(chartHoverFrame);
    chartHoverFrame = 0;
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    card.classList.remove("cce-chart-popup", "cce-visible");
    card.setAttribute("aria-hidden", "true");
    if (card.hidePopover && card.matches(":popover-open")) card.hidePopover();
    if (describedTarget) undescribe(describedTarget);
    active = null;
    tapped = null;
    describedTarget = null;
  }

  function show(target) {
    hide();
    const course = resolve(target.dataset.cceKey);
    if (!settings.enabled || !target.isConnected || !course) return;
    const details = cardOf(course, target.dataset, doc, target.closest("td, th"));
    active = target;
    if (win.top !== win && win.IntersectionObserver) {
      cancelFrameRead = readVisibleFrame(doc, win, bounds => {
        cancelFrameRead = null;
        display(target, details, bounds);
      });
    } else {
      display(target, details);
    }
  }

  /** Asks the UCAM page to show the card over the Sheet frame. Falls back to this frame after 120 ms. */
  function handOff(target, details, frameBounds, rect, pageSection) {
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
        if (active === target) display(target, details, frameBounds, false);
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
      type: "cce-routine-tooltip-show", id, code: target.dataset.cceKey,
      sectionSuffix: pageSection ? `(${pageSection})` : undefined,
      left, top, width: rect.width, height: rect.height
    }, ROUTINE_ORIGIN);
  }

  function display(target, details, frameBounds, mayHandOff = true) {
    if (!target.isConnected) return;
    const rect = (target.querySelector(".cce-inline-code") || target).getBoundingClientRect();
    const viewport = viewportBounds(win, frameBounds);
    const pageSection = sectionFromSuffix(target.dataset.cceSuffix) || sectionFromSuffix(target.dataset.cceAliasSuffix) ||
      sectionInRow(target.closest("td, th"));
    const roomInRoutine = routineHost && settings.showSectionClassroom && (hasClass(target.dataset.cceKey) || pageSection ||
      sectionDetails(target.dataset, doc, target.closest("td, th")));
    const useRoutine = routineHost && mayHandOff && (roomInRoutine || focused !== target);
    const handoff = useRoutine ? () => handOff(target, details, frameBounds, rect, pageSection) : null;
    // Saved class details stay in the UCAM page, even when the Sheet has room for its own card.
    if (roomInRoutine && handoff) { handoff(); return; }
    if (!render(details, rect, viewport, handoff)) return;
    describedTarget = focused === target && focusOwner ? focusOwner : target;
    describe(describedTarget);
  }

  function render(details, rect, viewport, handoff) {
    if (viewport.right <= viewport.left || viewport.bottom <= viewport.top) return false;
    card.textContent = "";
    card.dataset.theme = settings.theme;
    card.style.maxWidth = Math.max(0, viewport.right - viewport.left - 24) + "px";
    const content = buildCard(details, card);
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
      hide();
      if (render(cardOf(course, data, doc), rect, viewport)) {
        sheetCard = { source: event.source, id: message.id, frame };
        event.source.postMessage({ type: "cce-routine-tooltip-ready", id: message.id }, SHEET_ORIGIN);
      }
    });
  }

  function scheduleHide() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    if (chartPinned || tapped) return;
    hideTimer = setTimeout(() => {
      if (chartCard) hide(true);
      else if (focused && focused !== active) show(focused);
      else if (!focused) hide(true);
    }, chartCard ? 220 : 140);
  }

  card.addEventListener("pointerenter", () => {
    chartHover = null;
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
  });
  card.addEventListener("pointerleave", event => {
    if (event.pointerType !== "touch" && !chartTarget(event.relatedTarget)) scheduleHide();
  });
  doc.addEventListener("pointerdown", event => { pointerType = event.pointerType; }, true);
  doc.addEventListener("pointerover", event => {
    if (event.pointerType === "touch") return;
    if (card.contains(event.target)) { clearTimeout(hideTimer); return; }
    if (chartPinned) return;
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
    const hit = chartTarget(event.target);
    if (hit?.point.contains(event.relatedTarget)) return;
    if (hit) chartHover = null;
    if (card.contains(event.relatedTarget)) { clearTimeout(showTimer); return; }
    if (hit && chartTarget(event.relatedTarget)) return;
    if (target || hit) scheduleHide();
  });
  doc.addEventListener("focusin", event => {
    if (card.contains(event.target)) { clearTimeout(hideTimer); return; }
    if (returning || chartPinned) return;
    focused = courseTarget(event.target) || event.target.querySelector?.(TARGETS) || null;
    focusOwner = focused ? event.target : null;
    if (focused && pointerType !== "touch") show(focused);
  });
  doc.addEventListener("focusout", event => {
    if (!focused || returning || card.contains(event.relatedTarget)) return;
    focused = null;
    focusOwner = null;
    if (hovered && !tapped) { if (hovered !== active) show(hovered); }
    else scheduleHide();
  });
  /** From the card back to the code it belongs to. The card stays open unless it is closed first. */
  function returnFocus() {
    returning = true;
    focusOwner?.focus({ preventScroll: true });
    returning = false;
  }

  /** What Arrow Down can reach in the open card: its rooms, or the text when it is longer than the card. */
  function cardStops() {
    const rooms = [...card.querySelectorAll("button")];
    const content = card.querySelector(".cce-tooltip-content");
    return rooms.length ? rooms : content?.scrollHeight > content?.clientHeight + 1 ? [content] : [];
  }

  doc.addEventListener("keydown", event => {
    pointerType = "";
    const inCard = card.contains(event.target);
    if (event.key === "Escape") {
      if (inCard) returnFocus();
      hide();
      return;
    }
    if (inCard && event.key === "Tab") { returnFocus(); return; } // the browser moves on from the code
    if (!["ArrowDown", "ArrowUp"].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!card.classList.contains("cce-visible") || !focused || focused !== active) return;
    const stops = cardStops();
    const at = stops.indexOf(event.target);
    if (inCard && stops[at] === card.querySelector(".cce-tooltip-content")) {
      if (event.key === "ArrowDown" || stops[at].scrollTop > 0) return; // scrolls the text
    } else if (!inCard && (event.key === "ArrowUp" || !stops.length || event.target.closest?.(ARROW_KEYS_USED))) return;
    event.preventDefault();
    const next = stops[at + (event.key === "ArrowDown" ? 1 : -1)];
    if (next) next.focus({ preventScroll: true });
    else if (event.key === "ArrowUp") returnFocus();
  }, true);
  doc.addEventListener("scroll", event => { if (!card.contains(event.target)) hide(); }, true);
  doc.addEventListener("cce-dismiss-tooltip", () => hide());
  win.addEventListener("resize", () => { hide(); refreshInlineTitles(doc); });
  win.addEventListener("blur", () => hide());

  function showChart(hit, pin) {
    const { point, chart } = hit;
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    if (chartCard?.points.has(point)) {
      if (pin) chartPinned = !chartPinned;
      return;
    }
    const nativeTooltip = chart.querySelector(".highcharts-tooltip");
    if (!nativeTooltip) return;
    processNode(nativeTooltip);
    const marker = nativeTooltip.querySelector("[data-cce-key]");
    const course = marker && resolve(marker.dataset.cceKey);
    if (!course) return;
    const key = course.key + "/" + (sectionFromSuffix(marker.dataset.cceSuffix) ?? "");
    if (chartCard?.chart === chart && chartCard.key === key) {
      if (pin) chartPinned = !chartPinned;
      return;
    }
    const { rect, points, horizontal } = courseBar(hit);
    hide();
    const built = buildChartCard(nativeTooltip, marker, course, card);
    chartCard = { chart, key, points };
    chartPinned = pin;
    card.classList.add("cce-chart-popup");
    card.dataset.theme = settings.theme;
    card.style.maxWidth = "";
    card.showPopover?.();
    const viewport = viewportBounds(win);
    const side = chartPlacement(rect, card.getBoundingClientRect(), viewport, horizontal).availableHeight;
    const available = side >= 120 ? side : viewport.bottom - viewport.top - 24;
    built.history.style.maxHeight = Math.floor(available * 0.35) + "px";
    const historyHeight = built.history.getBoundingClientRect().height;
    const frame = card.getBoundingClientRect().height - built.content.getBoundingClientRect().height - historyHeight;
    built.content.style.maxHeight = Math.max(0, Math.min(280, available - historyHeight - frame)) + "px";
    const size = card.getBoundingClientRect();
    place(chartPlacement(rect, size, viewport, horizontal));
    describedTarget = point;
    describe(point);
  }

  doc.addEventListener("mousemove", event => {
    if (event.sourceCapabilities?.firesTouchEvents) return;
    if (sheetCard && event.target !== sheetCard.frame && !card.contains(event.target)) hide();
    const hit = chartTarget(event.target);
    if (!settings.enabled || !hit || chartPinned) return;
    clearTimeout(hideTimer);
    if (chartCard?.points.has(hit.point)) { chartHover = null; return; }
    chartHover = hit;
    if (chartHoverFrame) return;
    chartHoverFrame = win.requestAnimationFrame(() => {
      chartHoverFrame = 0;
      if (settings.enabled && !chartPinned && chartHover?.point.isConnected) showChart(chartHover, false);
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
    const hit = chartTarget(event.target);
    if (!settings.enabled || !hit) { hide(); return; }
    chartHover = null;
    const version = chartVersion;
    setTimeout(() => {
      if (version === chartVersion && settings.enabled && hit.point.isConnected) showChart(hit, true);
    }, 0);
  }, true);
}
