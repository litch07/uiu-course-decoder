// Course catalog, Trash, export and the "Improve catalog" dialog.
import { exportRecord, normalizeCourse, ORIGIN_LABELS, searchCatalog, searchRank } from "../../shared/catalog.js";
import { examClashes } from "../../shared/plan.js";
import { buildCourseReport, reportUrl } from "../../shared/report.js";
import { downloadFile } from "../../shared/download.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { MESSAGES } from "../../shared/storage.js";
import { termName } from "../../shared/term.js";
import { dateStamp } from "../../shared/time.js";
import { $, $$, announce, arrowKeys, h, highlight, icon, plural } from "../dom.js";
import { go, setParams } from "../router.js";
import { origin, send, state } from "../store.js";
import { confirm, openDialog } from "../ui/dialogs.js";
import { recordBadge } from "../ui/record-badge.js";
import { showToast } from "../ui/toast.js";
import { programCodes, programList } from "./program-list.js";

const EMPTY_FILTER = {
  custom: ["No custom courses", "Select Add courses to create a custom entry."],
  edited: ["No edited courses", "Catalog courses you customize will appear here."],
  catalog: ["No catalog courses", "Update the catalog in Settings or import courses to get started."],
  all: ["No courses available", "Import courses from JSON below or sync the catalog to get started."]
};

const DEFAULTS = { trash: false, query: "", filter: "all", browse: "all", program: "", offeredOnly: false, ticking: false };

let view = { ...DEFAULTS };
const section = () => $('[data-view="catalog"]');

/** The program whose courses are listed, or "" outside "By program" and until one is chosen. */
const listedProgram = () => view.browse === "program" && !view.trash && state.programs[view.program] ? view.program : "";

function visibleCourses() {
  if (listedProgram()) return [...programCodes(view)].filter(code => state.catalog[code]).map(code => [code, state.catalog[code]]);
  const matches = searchCatalog(state.catalog, view.query, [], state.aliases);
  return view.filter === "all" ? matches : matches.filter(([code]) => origin(code) === view.filter);
}

function trashCourses() {
  return state.layers.trash
    .map(code => [code, state.layers.user[code] ?? state.layers.shared[code]])
    .map(([code, course]) => [code, course, searchCatalog({ [code]: course ?? code }, view.query).length > 0])
    .filter(([, , match]) => match)
    .sort((a, b) => a[0].localeCompare(b[0]));
}

function emptyState(title, text, withClear) {
  return h("div", { class: "empty-state" },
    h("span", { class: "empty-icon" }, icon(withClear ? "search" : view.trash ? "trash" : "collection")),
    h("strong", { text: title }), h("p", { text }),
    withClear ? h("button", { type: "button", class: "btn btn-secondary btn-small", text: "Clear search", onclick: clearSearch }) : null);
}

/** A course in a list of search results. An old code that led to it is shown beside it. `marks` are more badges. */
export function courseRow(code, course, query, clashing = false, marks = []) {
  const old = query && searchRank(code, course, query) === Infinity
    ? Object.keys(state.aliases).find(item => state.aliases[item] === code && searchRank(item, "", query) < 2) : "";
  const name = normalizeCourse(course).name;
  const kind = origin(code);
  return h("button", { type: "button", class: "course-row", dataset: { code }, onclick: () => go("details", { code }) },
    h("span", {},
      h("span", { class: "course-row-meta" },
        h("span", { class: "course-row-code" }, highlight(code, query, { compact: true })),
        old ? h("span", { class: "origin-badge", text: "Was " + old }) : null,
        kind !== "catalog" ? h("span", { class: "origin-badge " + kind, text: ORIGIN_LABELS[kind] }) : null,
        clashing ? h("span", { class: "origin-badge clash", text: "Exam clash" }) : null, marks.filter(Boolean)),
      name ? h("span", { class: "course-row-name" }, highlight(name, query)) : null),
    icon("chevron-line", "chevron"));
}

async function markDone(code, done) {
  try { await send({ type: MESSAGES.markDone, code, done }); }
  catch { showToast("Could not save. Try again.", "error"); render(); }
}

/** A course to tick as done. Results loaded from UCAM decide for the courses they have. */
function tickRow(code) {
  const own = state.states[code];
  return h("label", { class: "course-row tick-row" },
    h("input", { type: "checkbox", checked: own?.state === "done", disabled: !!own && !own.marked, dataset: { tick: code },
      onchange: event => markDone(code, event.target.checked) }),
    h("span", {}, h("span", { class: "course-row-meta" }, h("span", { class: "course-row-code", text: code }), own && !own.marked ? recordBadge(code) : null),
      h("span", { class: "course-row-name", text: normalizeCourse(state.catalog[code]).name })));
}

function trashCard(code, course) {
  const name = normalizeCourse(course).name || code;
  const kind = origin(code);
  return h("article", { class: "card trash-card" },
    h("div", { class: "trash-card-top" },
      h("strong", {}, highlight(code, view.query, { compact: true })),
      h("span", { class: "origin-badge", text: ORIGIN_LABELS[kind] })),
    h("p", {}, highlight(name, view.query)),
    h("div", { class: "trash-card-actions" },
      h("button", { type: "button", class: "btn btn-success-soft", "aria-label": "Restore " + code + " — " + name + " to the catalog", onclick: () => restore([code]) },
        icon("restore"), "Restore"),
      h("button", { type: "button", class: "btn btn-danger-soft", "aria-label": "Permanently delete " + code + " — " + name, onclick: () => deleteForever([code], name) },
        icon("trash"), "Delete permanently")));
}

function renderTrashIndicator() {
  const count = state.layers.trash.length;
  const description = plural(count, "course") + " in Trash";
  $("#trashDot").hidden = !count;
  const toggle = $("#catalogMenu > summary");
  toggle.setAttribute("aria-label", count ? "More catalog options, " + description : "More catalog options");
  toggle.title = count ? description : "More catalog options";
  $("#trashCount").hidden = !count;
  $("#trashCount").textContent = count > 99 ? "99+" : String(count);
  $("#openTrashBtn").setAttribute("aria-label", count ? "Trash, " + plural(count, "course") : "Trash, empty");
  $("#restoreAllBtn").disabled = !count;
  $("#emptyTrashBtn").disabled = !count;
}

function render() {
  const root = section();
  const list = $("#courseList");
  root.classList.toggle("is-trash", view.trash);
  $("#catalogTitle").textContent = view.trash ? "Trash" : "Course catalog";
  for (const element of $$(".trash-only", root)) element.hidden = !view.trash;
  for (const element of $$(".catalog-only", root)) element.hidden = view.trash;
  const byProgram = view.browse === "program" && !view.trash;
  $("#catalogFilters").hidden = view.trash || byProgram;
  $("#programBar").hidden = !byProgram;
  if (byProgram) $("#openAddBtn").hidden = true;
  for (const tab of $$("#catalogTabs [data-browse]")) {
    const selected = tab.dataset.browse === view.browse;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  $("#exportCatalogBtn").hidden = view.trash;
  const search = $("#catalogSearch");
  search.placeholder = view.trash ? "Search Trash by code or name…" : "Search by code or name…";
  search.setAttribute("aria-label", view.trash ? "Search Trash by course code or name" : "Search courses by code or name");
  if (search.value !== view.query) search.value = view.query;
  $("#catalogSearchClear").hidden = !view.query;
  for (const button of $$(".filter-btn")) {
    const active = button.dataset.filter === view.filter;
    button.setAttribute("aria-checked", String(active));
    button.tabIndex = active ? 0 : -1;
  }
  renderTrashIndicator();
  const back = $("[data-back]", root);
  back.title = view.trash ? "Back to course catalog" : "Back";
  back.setAttribute("aria-label", back.title);

  if (view.trash) {
    const items = trashCourses();
    const total = state.layers.trash.length;
    $("#catalogSubtitle").textContent = view.query
      ? plural(items.length, "match", "matches") + " · " + total + " in Trash"
      : plural(total, "course") + " available to restore";
    $(".hint.trash-only", root).hidden = !(items.length && !view.query);
    list.replaceChildren(...(items.length ? items.map(([code, course]) => trashCard(code, course))
      : [view.query ? emptyState("No matching courses", "Try another course code or name, or clear your search.", true)
        : emptyState("Trash is empty", "Courses moved to Trash stay here until you restore or permanently delete them.", false)]));
    return;
  }

  const clashing = new Set(examClashes(state.mine, state.catalog).flatMap(clash => clash.courses));
  if (byProgram) return renderProgram(list, clashing);

  const items = visibleCourses();
  const subtitle = view.query ? plural(items.length, "matching course")
    : view.filter !== "all" ? plural(items.length, "course") + " in this filter"
    : Object.keys(state.catalog).length.toLocaleString() + " courses available";
  $("#catalogSubtitle").textContent = subtitle;
  if (!items.length) {
    const filterName = view.filter === "all" ? "" : " in " + ORIGIN_LABELS[view.filter];
    list.replaceChildren(view.query
      ? emptyState("No matching courses", `No results matching "${view.query}"${filterName}.`, true)
      : emptyState(...EMPTY_FILTER[view.filter], false));
    return;
  }
  list.replaceChildren(...items.map(([code, course]) => courseRow(code, course, view.query, clashing.has(code), [recordBadge(code, { own: !view.query })])));
}

function renderProgram(list, clashing) {
  $("#catalogProgram").value = view.program;
  $("#tickRow").hidden = !listedProgram();
  $("#tickDone").checked = view.ticking;
  const offering = state.offerings[view.program];
  $("#offeredRow").hidden = !offering;
  $("#offeredOnly").checked = view.offeredOnly;
  if (offering) $("#offeredText").textContent = `Only courses in the ${termName(offering.term)} list${offering.complete ? "" : " (partly published)"}`;
  if (!listedProgram()) {
    $("#catalogSubtitle").textContent = "Courses by trimester and category";
    list.replaceChildren(h("div", { class: "empty-state" }, h("span", { class: "empty-icon" }, icon("program")),
      h("strong", { text: "Choose a program" }), h("p", { text: "You see its courses by trimester, its electives, and what the department offers next." })));
    return;
  }
  const { count, label, nodes } = programList(view, (code, marks) => view.ticking ? tickRow(code)
    : courseRow(code, state.catalog[code], view.query, clashing.has(code), marks));
  $("#catalogSubtitle").textContent = plural(count, "course") + " in " + label;
  // Rebuilding the list after a change elsewhere keeps the opened categories open.
  const open = new Set($$("details[open]", list).map(item => item.dataset.category));
  const ticked = document.activeElement?.dataset?.tick;
  list.replaceChildren(...(count ? nodes : [emptyState("No matching courses", `No results in ${label}.`, !!view.query)]));
  for (const item of $$("details", list)) item.open ||= open.has(item.dataset.category);
  if (ticked) $(`[data-tick="${ticked}"]`, list)?.focus({ preventScroll: true });
}

function setView(change) {
  Object.assign(view, change);
  setParams(change);
  render();
  $("#courseList").scrollTop = 0;
}

function setQuery(query) {
  view.query = query;
  setParams({ query });
  render();
  $("#courseList").scrollTop = 0;
  clearTimeout(setQuery.timer);
  setQuery.timer = setTimeout(() => announce(view.query ? $("#catalogSubtitle").textContent : ""), 400);
}

function clearSearch() {
  setQuery("");
  $("#catalogSearch").focus();
}

async function restore(codes) {
  try {
    const result = await send({ type: MESSAGES.updateTrash, action: "restore", codes });
    if (result.count) showToast(codes.length === 1 ? codes[0] + " restored to the catalog" : plural(result.count, "course") + " restored", "success");
  } catch (error) { showToast(error.message, "error"); }
}

async function deleteForever(codes, name) {
  const one = codes.length === 1;
  const ok = await confirm(one
    ? { title: `Delete ${codes[0]} permanently?`, desc: `This deletes ${name} from Trash and clears any saved catalog edits for it.`,
        confirmLabel: "Delete permanently", tone: "danger", focusConfirm: true }
    : { title: "Empty Trash?", desc: `This permanently deletes ${plural(codes.length, "course")} and clears any saved catalog edits for ${codes.length === 1 ? "it" : "them"}.`,
        confirmLabel: "Delete permanently", tone: "danger", focusConfirm: true });
  if (!ok) return;
  try {
    const result = await send({ type: MESSAGES.updateTrash, action: "delete", codes });
    showToast(one ? codes[0] + " deleted permanently" : plural(result.count, "course") + " deleted permanently", "success");
  } catch (error) { showToast(error.message, "error"); }
}

/* Export */

function exportOptions() {
  const options = [];
  const stamp = dateStamp();
  const query = view.query.trim();
  const program = listedProgram();
  if (program) {
    options.push({ id: "view", title: PROGRAM_LABELS[program], entries: visibleCourses(), file: `uiu-courses-${program}-${stamp}.json`,
      desc: query || view.offeredOnly ? "The courses of this program that you see now." : "Every course of this program." });
  } else if (view.filter !== "all" || query) {
    const entries = visibleCourses();
    const label = query.length > 64 ? query.slice(0, 64) + "…" : query;
    const safe = query.toLowerCase().replace(/[^a-z0-9]/gi, "_").slice(0, 64);
    const filterName = ORIGIN_LABELS[view.filter];
    const [desc, part] = view.filter !== "all" && query ? [`Matches “${label}” in ${filterName}.`, view.filter + "-" + safe]
      : query ? [`Matches “${label}”.`, "search-" + safe]
      : [`${filterName} courses in your current filter.`, view.filter];
    options.push({ id: "view", title: "Current results", entries, file: `uiu-courses-${part}-${stamp}.json`,
      desc: entries.length ? desc : "No courses match the current search and filter." });
  }
  options.push({ id: "catalog", title: "Full catalog", entries: Object.entries(state.catalog).sort((a, b) => a[0].localeCompare(b[0])),
    file: `uiu-courses-catalog-${stamp}.json`, desc: "Includes your additions and edits. Courses in Trash are excluded." });
  const hidden = new Set([...state.layers.trash, ...state.layers.deleted]);
  const mine = Object.keys(state.layers.user).filter(code => !hidden.has(code)).sort().map(code => [code, state.catalog[code] ?? state.layers.user[code]]);
  options.push({ id: "custom", title: "My additions and edits", entries: mine, file: `uiu-custom-courses-${stamp}.json`,
    desc: mine.length ? "Courses you added or changed on this device." : "Add or edit a course to use this option." });
  return options;
}

async function openExport() {
  const options = exportOptions();
  const container = $("#exportOptions");
  let firstEnabled = true;
  container.replaceChildren(...options.map(option => {
    const disabled = !option.entries.length;
    const checked = !disabled && firstEnabled;
    if (checked) firstEnabled = false;
    return h("label", { class: "export-option" + (disabled ? " is-disabled" : "") },
      h("input", { type: "radio", name: "exportChoice", value: option.id, disabled, checked }),
      h("span", { class: "export-option-copy" },
        h("span", { class: "export-option-top" }, h("strong", { text: option.title }), h("span", { text: plural(option.entries.length, "course") })),
        h("span", { text: option.desc })));
  }));
  $("#exportDownloadBtn").disabled = firstEnabled;
  if ((await openDialog($("#exportDialog"), $('input[name="exportChoice"]:checked'))) !== "confirm") return;
  const chosen = options.find(option => option.id === $('input[name="exportChoice"]:checked')?.value);
  if (!chosen) return;
  const payload = Object.fromEntries(chosen.entries.map(([code, course]) => [code, exportRecord(course)]));
  downloadFile(chosen.file, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
  showToast("Download started: " + chosen.file, "success");
}

export const catalog = {
  enter(params) {
    view = { ...DEFAULTS, program: state.profile.program, ...params };
    render();
  },
  save: () => ({ ...view }),
  refresh() { render(); },
  escape() {
    const menu = $("#catalogMenu");
    if (menu.open) { menu.open = false; $("summary", menu).focus(); return true; }
    if (view.query) { clearSearch(); return true; }
    return false;
  }
};

export function openContribution() {
  return openDialog($("#contributeDialog"), $("#contributeDialog [data-contribute]"));
}

export function setupCatalog() {
  $("#catalogSearch").addEventListener("input", event => setQuery(event.target.value));
  $("#catalogSearchClear").addEventListener("click", clearSearch);
  const filters = $("#catalogFilters");
  const pick = button => setView({ filter: button.dataset.filter });
  filters.addEventListener("click", event => { const button = event.target.closest(".filter-btn"); if (button) pick(button); });
  arrowKeys(filters, ".filter-btn", pick);
  const tabs = $("#catalogTabs");
  const browse = tab => setView({ browse: tab.dataset.browse });
  for (const tab of $$("[data-browse]", tabs)) tab.addEventListener("click", () => browse(tab));
  arrowKeys(tabs, "[data-browse]", browse);
  $("#catalogProgram").addEventListener("change", event => setView({ program: event.target.value, offeredOnly: false }));
  $("#offeredOnly").addEventListener("change", event => setView({ offeredOnly: event.target.checked }));
  $("#tickDone").addEventListener("change", event => setView({ ticking: event.target.checked }));
  $("#openAddBtn").addEventListener("click", () => go("add"));
  $("#exportCatalogBtn").addEventListener("click", openExport);

  const menu = $("#catalogMenu");
  document.addEventListener("click", event => { if (menu.open && !menu.contains(event.target)) menu.open = false; });
  $("#openTrashBtn").addEventListener("click", () => { menu.open = false; go("catalog", { trash: true }); });
  $("#openContributeBtn").addEventListener("click", () => { menu.open = false; openContribution(); });
  menu.querySelector("[data-open]").addEventListener("click", () => { menu.open = false; });

  $("#restoreAllBtn").addEventListener("click", async () => {
    const count = state.layers.trash.length;
    if (!count || !(await confirm({ title: `Restore ${plural(count, "course")} from Trash?`,
      desc: "Restored courses will be available for course code lookups again.", confirmLabel: "Restore all" }))) return;
    restore([...state.layers.trash]);
  });
  $("#emptyTrashBtn").addEventListener("click", () => {
    if (state.layers.trash.length) deleteForever([...state.layers.trash]);
  });

  for (const button of $$("[data-contribute]")) {
    button.addEventListener("click", () => {
      $("#contributeDialog").close("cancel");
      chrome.tabs.create({ url: reportUrl(buildCourseReport(button.dataset.contribute)) });
    });
  }
}
