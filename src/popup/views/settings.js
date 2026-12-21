// Settings: theme, program, enabled websites, exam slot times, catalog maintenance and About.
import { DEFAULT_EXAM_SLOT_TIMES, isValidSlotRange } from "../../shared/exam-slots.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { resetPlan, updateDiff } from "../../shared/review.js";
import { normalizeSiteInput, originPattern } from "../../shared/sites.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { $, $$, arrowKeys, h, icon, plural } from "../dom.js";
import { go } from "../router.js";
import { save, send, state } from "../store.js";
import { confirm, review } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";
import { overdueDays } from "./home.js";

const SLOTS = ["T1", "T2", "T3"];
let siteQuery = "";
const selectedSites = new Set();
let resetResult = null;
let checking = false;

/* Formatting */

export function relativeTime(timestamp) {
  if (!timestamp) return "Never";
  const minutes = Math.floor((Date.now() - timestamp) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return plural(minutes, "min") + " ago";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return plural(hours, "hour") + " ago";
  const days = Math.floor(hours / 24);
  if (days < 30) return plural(days, "day") + " ago";
  return plural(Math.floor(days / 30), "month") + " ago";
}

const timeAgo = timestamp => !timestamp ? "Not updated yet" : relativeTime(timestamp) === "Just now" ? "Just now" : "Last updated: " + relativeTime(timestamp);

/* Theme */

export function applyTheme(preference) {
  if (preference === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = preference;
  localStorage.setItem("theme", preference);
}

function renderTheme() {
  for (const button of $$("[data-theme-value]")) {
    const active = button.dataset.themeValue === state.theme;
    button.setAttribute("aria-checked", String(active));
    button.tabIndex = active ? 0 : -1;
  }
  const hint = $("#themeHint");
  hint.hidden = state.theme !== "system";
  hint.textContent = "Follows your device: " + (matchMedia("(prefers-color-scheme: dark)").matches ? "Dark" : "Light") + ".";
}

/* Websites */

function renderSites() {
  const sites = state.sites;
  for (const site of [...selectedSites]) if (!sites.includes(site)) selectedSites.delete(site);
  $("#sitesCount").textContent = plural(sites.length, "website");
  $("#siteSearchRow").hidden = sites.length < 5;
  if (sites.length < 5) siteQuery = "";
  const visible = sites.filter(site => site.includes(siteQuery.toLowerCase()));
  $("#siteToolbar").hidden = !sites.length;
  const all = $("#siteSelectAll");
  const selectedVisible = visible.filter(site => selectedSites.has(site)).length;
  all.checked = !!visible.length && selectedVisible === visible.length;
  all.indeterminate = selectedVisible > 0 && selectedVisible < visible.length;
  $("#siteSelectAllText").textContent = selectedSites.size ? selectedSites.size + " selected" : "Select all";
  $("#removeSitesBtn").disabled = !selectedSites.size;
  $("#siteList").replaceChildren(...(visible.length ? visible.map(site => h("div", { class: "site-row" },
    h("label", {}, h("input", { type: "checkbox", checked: selectedSites.has(site), "aria-label": "Select " + site,
      onchange: event => { event.target.checked ? selectedSites.add(site) : selectedSites.delete(site); renderSites(); } }),
      h("span", { text: site, title: site })),
    h("button", { type: "button", class: "search-clear", title: "Remove " + site, "aria-label": "Remove " + site,
      onclick: () => removeSites([site]) }, icon("x"))))
    : sites.length ? [h("p", { class: "site-empty", text: "No websites match your search." })] : []));
}

async function addSite(event) {
  event.preventDefault();
  const input = $("#siteInput");
  const msg = $("#siteMsg");
  const site = normalizeSiteInput(input.value);
  const fail = text => { msg.textContent = text; msg.className = "form-msg error"; msg.hidden = false; input.focus(); };
  if (!site) return fail("Enter a website address like ucam.uiu.ac.bd or *.uiu.ac.bd.");
  if (state.sites.includes(site)) return fail(site + " is already enabled.");
  msg.hidden = true;
  // The permission prompt must come straight from the click.
  const granted = await chrome.permissions.request({ origins: [originPattern(site)] }).catch(() => false);
  if (!granted) return fail("Permission was not granted, so " + site + " was not enabled.");
  await save({ [KEYS.allowedSites]: [...new Set([...state.sites, site])] });
  input.value = "";
  showToast("Enabled on " + site, "success");
}

async function removeSites(sites) {
  if (sites.length > 1 && !(await confirm({
    title: `Remove ${plural(sites.length, "website")} from the enabled list?`,
    desc: `This turns off course decoding on the selected websites. You can enable them again later.`,
    confirmLabel: "Remove selected", tone: "danger"
  }))) return;
  await save({ [KEYS.allowedSites]: state.sites.filter(site => !sites.includes(site)) });
  for (const site of sites) selectedSites.delete(site);
  await chrome.permissions.remove({ origins: sites.map(originPattern) }).catch(() => {});
  showToast(sites.length === 1 ? "Removed " + sites[0] : plural(sites.length, "website") + " removed", "success");
}

/* Exam slot times */

function readSlots() {
  return Object.fromEntries(SLOTS.map(slot => [slot, {
    start: $(`[name="${slot}-start"]`).value, end: $(`[name="${slot}-end"]`).value
  }]));
}

function fillSlots(times) {
  for (const slot of SLOTS) {
    $(`[name="${slot}-start"]`).value = times[slot].start;
    $(`[name="${slot}-end"]`).value = times[slot].end;
  }
  updateSlotSave();
}

function updateSlotSave() {
  $("#saveSlotsBtn").disabled = JSON.stringify(readSlots()) === JSON.stringify(state.slotTimes);
}

function slotMessage(type, text) {
  const msg = $("#slotMsg");
  msg.className = "form-msg " + type;
  msg.textContent = text;
  msg.hidden = !text;
}

async function saveSlots(event) {
  event.preventDefault();
  if ($("#saveSlotsBtn").disabled) return;
  const next = readSlots();
  const invalid = SLOTS.find(slot => !isValidSlotRange(next[slot]));
  if (invalid) return slotMessage("error", invalid + " needs a start time before its end time.");
  try {
    await save({ [KEYS.examSlotTimes]: next });
    slotMessage("success", "Exam slot times saved.");
  } catch {
    slotMessage("error", "Could not save the exam slot times. Try again.");
  }
}

/* Catalog maintenance */

function resultCard(container, { title, time, timeLabel, desc, tone, metrics, rows, onDismiss }) {
  const chips = h("div", { class: "result-chips" }, metrics.map(([kind, text]) => h("span", { class: "metric " + kind, text })));
  container.replaceChildren(
    h("div", { class: "result-head" },
      h("span", { class: "result-title", text: title }),
      h("span", { class: "result-time" }, timeLabel + " · " + time),
      h("button", { type: "button", class: "search-clear", title: "Dismiss summary", "aria-label": "Dismiss summary", onclick: onDismiss }, icon("x"))),
    h("p", { class: "result-desc", text: desc }),
    metrics.length ? chips : null,
    rows.length ? h("div", { class: "result-rows" }, rows.map(row)) : null);
  container.className = "result-card " + (tone || "");
  container.hidden = false;
}

function row({ label, codes, details, removed }) {
  const chip = code => removed
    ? h("span", { class: "code-chip", title: "Course removed from catalog", text: code })
    : h("button", { type: "button", class: "code-chip", text: code, title: (details?.[code]?.join(" & ") || "") + (details?.[code] ? " · " : "") + "View " + code,
      onclick: () => state.catalog[code] && go("details", { code }) });
  const list = h("div", {}, codes.slice(0, 6).map(chip));
  if (codes.length > 6) {
    const more = h("button", { type: "button", class: "link-btn", text: `+${codes.length - 6} more`, "aria-expanded": "false" });
    more.addEventListener("click", () => {
      const expanded = more.getAttribute("aria-expanded") === "true";
      list.replaceChildren(...(expanded ? codes.slice(0, 6) : codes).map(chip), more);
      more.textContent = expanded ? `+${codes.length - 6} more` : "Show less";
      more.setAttribute("aria-expanded", String(!expanded));
    });
    list.append(more);
  }
  return h("div", { class: "result-row" }, h("h4", { text: label }), list);
}

function renderSync() {
  const days = overdueDays();
  $("#syncReminder").hidden = !days;
  if (!checking) $("#syncTime").textContent = timeAgo(state.lastSyncedAt);
  const result = state.lastSyncResult;
  const box = $("#syncResult");
  if (!result) { box.hidden = true; return; }
  const { added = 0, updated = 0, removed = 0, addedCodes = [], updatedCodes = [], removedCodes = [], updatedDetails = {} } = result;
  const changed = added + updated + removed > 0;
  resultCard(box, {
    title: changed ? "Catalog updated" : "Catalog is up to date",
    timeLabel: "Last updated", time: relativeTime(result.timestamp || state.lastSyncedAt),
    desc: changed ? "Changes applied to your local catalog:" : "Your catalog matches the latest downloaded catalog. This does not verify the current exam routine.",
    tone: changed ? "has-changes" : "",
    metrics: [added && ["add", `+${added} new`], updated && ["update", `${updated} updated`], removed && ["remove", `${removed} removed`]].filter(Boolean),
    rows: [
      addedCodes.length && { label: "Added", codes: addedCodes },
      updatedCodes.length && { label: "Updated", codes: updatedCodes, details: updatedDetails },
      removedCodes.length && { label: "Removed", codes: removedCodes, removed: true }
    ].filter(Boolean),
    onDismiss: () => send({ type: MESSAGES.dismissSyncResult, result }).catch(() => {})
  });
}

function renderReset() {
  const plan = resetPlan(state.layers);
  $("#resetBtn").disabled = !plan.count;
  $("#resetBtn").title = plan.count ? "Review courses and edits affected by reset" : "No catalog changes to reset";
  $("#resetHint").hidden = !!plan.count;
  const box = $("#resetResult");
  if (!resetResult) { box.hidden = true; return; }
  const { restoredCodes, revertedCodes, revertedDetails, timestamp } = resetResult;
  resultCard(box, {
    title: "Catalog Reset Complete", timeLabel: "Status", time: relativeTime(timestamp),
    desc: "Catalog courses restored and local changes removed:", tone: "has-changes",
    metrics: [restoredCodes.length && ["add", `+${restoredCodes.length} restored`], revertedCodes.length && ["update", `${revertedCodes.length} reverted`]].filter(Boolean),
    rows: [restoredCodes.length && { label: "Restored", codes: restoredCodes },
      revertedCodes.length && { label: "Reverted", codes: revertedCodes, details: revertedDetails }].filter(Boolean),
    onDismiss: () => { resetResult = null; renderReset(); }
  });
}

async function checkForUpdates() {
  if (checking) return;
  checking = true;
  const button = $("#syncBtn");
  const label = $("span", button);
  button.disabled = true;
  button.classList.add("is-busy");
  label.textContent = "Checking…";
  $("#syncTime").textContent = "Fetching latest course data…";
  let failed = false;
  try {
    const response = await send({ type: MESSAGES.checkForUpdates });
    const diff = updateDiff(state.layers.bundled, state.layers.remote, response.catalog, response.stats?.warnings || []);
    if (!diff.toAdd.length && !diff.toUpdate.length && !diff.toRemove.length) {
      showToast("Your catalog is up to date", "success");
    } else {
      checking = false;
      renderSync();
      await review(diff, "update", async () => {
        await send({ type: MESSAGES.applyUpdate, catalog: response.catalog, baselineRevision: response.baselineRevision });
        showToast("Catalog update applied", "success");
      });
    }
  } catch (error) {
    failed = true;
    label.textContent = "Update failed";
    $("#syncTime").textContent = "Check your connection and try again.";
    showToast(error.message || "Could not check for updates.", "error");
  } finally {
    checking = false;
    button.disabled = false;
    button.classList.remove("is-busy");
    if (failed) setTimeout(() => { label.textContent = "Try again"; }, 1500);
    else { label.textContent = "Check for updates"; renderSync(); }
  }
}

async function reviewReset() {
  const plan = resetPlan(state.layers);
  if (!plan.count) return renderReset();
  await review(plan.diff, "reset", async () => {
    await send({ type: MESSAGES.resetCatalog, revision: plan.revision, revertedCodes: plan.revertedCodes });
    resetResult = { ...plan, timestamp: Date.now() };
    showToast("Catalog changes reset", "success");
  });
  renderReset();
}

function render() {
  renderTheme();
  $("#programSelect").value = state.profile.program;
  renderSites();
  if (document.activeElement?.closest("#slotForm") == null) fillSlots(state.slotTimes);
  renderSync();
  renderReset();
}

export const settings = {
  enter(params) {
    render();
    $("#version").textContent = "v" + chrome.runtime.getManifest().version;
    if (params.section === "maintenance") {
      requestAnimationFrame(() => $("#maintenanceCard").scrollIntoView({ block: "start" }));
    }
  },
  refresh(keys) {
    renderTheme();
    $("#programSelect").value = state.profile.program;
    renderSites();
    if (keys.has(KEYS.examSlotTimes)) fillSlots(state.slotTimes);
    renderSync();
    renderReset();
  }
};

export function setupSettings() {
  const themes = $(".theme-options");
  const pickTheme = button => {
    save({ [KEYS.theme]: button.dataset.themeValue });
    applyTheme(button.dataset.themeValue);
  };
  themes.addEventListener("click", event => { const button = event.target.closest("[data-theme-value]"); if (button) pickTheme(button); });
  arrowKeys(themes, "[data-theme-value]", pickTheme);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", renderTheme);

  for (const select of $$("[data-program-select]")) {
    select.addEventListener("change", async () => {
      await save({ [KEYS.studentProfile]: { ...state.profile, program: select.value } });
      if (select.id === "programSelect") {
        showToast(select.value ? "Roadmaps now use " + PROGRAM_LABELS[select.value] : "Roadmaps now guess the program from each course", "success");
      }
    });
  }

  $("#siteForm").addEventListener("submit", addSite);
  $("#siteSearch").addEventListener("input", event => { siteQuery = event.target.value.trim(); renderSites(); });
  $("#siteSelectAll").addEventListener("change", event => {
    const visible = state.sites.filter(site => site.includes(siteQuery.toLowerCase()));
    for (const site of visible) event.target.checked ? selectedSites.add(site) : selectedSites.delete(site);
    renderSites();
  });
  $("#removeSitesBtn").addEventListener("click", () => selectedSites.size && removeSites([...selectedSites]));

  $("#slotForm").addEventListener("input", () => { updateSlotSave(); slotMessage("", ""); });
  $("#slotForm").addEventListener("submit", saveSlots);
  $("#defaultSlotsBtn").addEventListener("click", () => {
    fillSlots(DEFAULT_EXAM_SLOT_TIMES);
    slotMessage("", $("#saveSlotsBtn").disabled ? "Default times are already saved." : "Default times loaded. Select Save times to apply.");
  });

  $("#syncBtn").addEventListener("click", checkForUpdates);
  $("#resetBtn").addEventListener("click", reviewReset);
}
