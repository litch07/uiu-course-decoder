// Settings: theme, program, enabled websites, course data and About.
import { calendarVersion } from "../../shared/academic-calendar.js";
import { CATALOG_FILE } from "../../shared/data-feed.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { hasRecord } from "../../shared/record.js";
import { resetPlan } from "../../shared/review.js";
import { normalizeSiteInput, originPattern } from "../../shared/sites.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { changedReminder } from "../../shared/tomorrow.js";
import { $, $$, arrowKeys, h, icon, plural } from "../dom.js";
import { go } from "../router.js";
import { save, send, state } from "../store.js";
import { closeBackup, renderBackup, setupBackup } from "../ui/backup.js";
import { confirm, review } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";
import { showUpdate, undoUpdate } from "../ui/update.js";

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

/* Evening reminder */

function renderReminder() {
  const { on, time } = state.reminder;
  $("#reminderToggle").checked = on;
  $("#reminderTimeRow").hidden = !on;
  $("#reminderTime").value = String(Math.floor(time / 60)).padStart(2, "0") + ":" + String(time % 60).padStart(2, "0");
}

const saveReminder = change => save({ [KEYS.eveningReminder]: changedReminder({ ...state.reminder, ...change }) });

async function toggleReminder({ target }) {
  const message = $("#reminderMsg");
  message.hidden = true;
  if (target.checked) {
    // The permission prompt must come straight from the click.
    const granted = await chrome.permissions.request({ permissions: ["notifications"] }).catch(() => false);
    if (!granted) {
      message.hidden = false;
      return renderReminder();
    }
  }
  await saveReminder({ on: target.checked });
}

function changeReminderTime({ target }) {
  const [hours, minutes] = target.value.split(":").map(Number);
  if (target.value) saveReminder({ time: hours * 60 + minutes });
}

/* My record */

function renderRecord() {
  const { attempts, marked, loadedAt } = state.record;
  $("#recordInfo").textContent = !hasRecord(state.record) ? "Nothing is saved."
    : [attempts.length && `Results loaded ${relativeTime(loadedAt).toLowerCase()}.`, marked.length && plural(marked.length, "course") + " marked as done by you."].filter(Boolean).join(" ");
  $("#forgetRecordBtn").disabled = !hasRecord(state.record);
}

async function forgetRecord() {
  if (!(await confirm({ title: "Forget my record?", desc: "This deletes your results and the courses you marked as done from this device. UCAM is not changed.",
    confirmLabel: "Forget my record", tone: "danger" }))) return;
  await save({ [KEYS.academicRecord]: null });
  showToast("Your record is deleted from this device", "success");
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

/* Course data */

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

function row({ label, codes, details }) {
  const chip = code => h("button", { type: "button", class: "code-chip", text: code, title: (details?.[code]?.join(" & ") || "") + (details?.[code] ? " · " : "") + "View " + code,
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

function renderUpdates() {
  const { checkedAt, error, undone } = state.feed;
  if (!checking) $("#updateTime").textContent = checkedAt ? (error ? "Last successful check: " : "Last checked: ") + relativeTime(checkedAt).toLowerCase() : "Not checked yet";
  $("#calendarInfo").textContent = calendarVersion(state.calendar, state.profile.program);
  $("#updateError").textContent = error;
  $("#updateError").hidden = !error || checking;
  const last = state.backup;
  $("#lastUpdate").hidden = !last;
  $("#undoneHint").hidden = !!last || !undone[CATALOG_FILE];
  if (!last) return;
  $("#lastUpdateTime").textContent = relativeTime(last.appliedAt);
  $("#lastUpdateCounts").replaceChildren(...[["add", last.added, "new"], ["update", last.updated, "changed"], ["remove", last.removed, "removed"]]
    .filter(([, count]) => count).map(([kind, count, label]) => h("span", { class: "metric " + kind, text: count + " " + label })));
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
  const button = $("#updateBtn");
  button.disabled = true;
  button.classList.add("is-busy");
  $("#updateTime").textContent = "Checking…";
  $("#updateError").hidden = true;
  try {
    const { changed, calendar } = await send({ type: MESSAGES.checkForUpdates });
    const news = [changed && "Course data updated: " + plural(changed, "course") + " changed", calendar && "Academic calendar updated"].filter(Boolean);
    showToast(news.join(". ") || "Your course data and calendar are up to date", "success");
  } catch {
    // renderUpdates shows the stored reason.
  } finally {
    checking = false;
    button.disabled = false;
    button.classList.remove("is-busy");
    renderUpdates();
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
  renderReminder();
  renderRecord();
  renderBackup();
  $("#programSelect").value = state.profile.program;
  renderSites();
  renderUpdates();
  renderReset();
}

export const settings = {
  enter(params) {
    closeBackup();
    render();
    if (params.tab === "backup") requestAnimationFrame(() => $("#backupTitle").scrollIntoView());
    $("#version").textContent = "v" + chrome.runtime.getManifest().version;
  },
  refresh: render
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

  $("#reminderToggle").addEventListener("change", toggleReminder);
  $("#reminderTime").addEventListener("change", changeReminderTime);

  $("#forgetRecordBtn").addEventListener("click", forgetRecord);
  setupBackup();

  $("#siteForm").addEventListener("submit", addSite);
  $("#siteSearch").addEventListener("input", event => { siteQuery = event.target.value.trim(); renderSites(); });
  $("#siteSelectAll").addEventListener("change", event => {
    const visible = state.sites.filter(site => site.includes(siteQuery.toLowerCase()));
    for (const site of visible) event.target.checked ? selectedSites.add(site) : selectedSites.delete(site);
    renderSites();
  });
  $("#removeSitesBtn").addEventListener("click", () => selectedSites.size && removeSites([...selectedSites]));

  $("#updateBtn").addEventListener("click", checkForUpdates);
  $("#showUpdateBtn").addEventListener("click", showUpdate);
  $("#undoUpdateBtn").addEventListener("click", undoUpdate);
  $("#resetBtn").addEventListener("click", reviewReset);
}
