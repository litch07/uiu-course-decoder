// Home and the first-run welcome page.
import { banner } from "../../shared/data-feed.js";
import { creditSummary, examClashes, homeExamSummary, sameDayExams } from "../../shared/plan.js";
import { isHostEnabled, originPattern } from "../../shared/sites.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { $, $$, plural } from "../dom.js";
import { go } from "../router.js";
import { save, send, state } from "../store.js";
import { showUpdate } from "../ui/update.js";

const MODE_HINTS = {
  highlight: "Marks course codes with a colored background.",
  tooltip: "Shows details when you hover or tap a course code.",
  inline: "Shows course names alongside their codes."
};

let tab = { id: null, host: "" };

async function readTab() {
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  let host = "";
  try {
    const url = new URL(active?.url || "");
    if (url.protocol === "http:" || url.protocol === "https:") host = url.hostname;
  } catch { /* not a web page */ }
  tab = { id: active?.id ?? null, host };
}

/** True when the current site is in the list and its host permission is granted. */
async function siteEnabled() {
  if (!tab.host || !isHostEnabled(tab.host, state.sites)) return false;
  const patterns = [originPattern(tab.host), ...state.sites.filter(site => isHostEnabled(tab.host, [site])).map(originPattern)];
  for (const origins of patterns) {
    if (await chrome.permissions.contains({ origins: [origins] }).catch(() => false)) return true;
  }
  return false;
}

async function renderSite() {
  const toggle = $("#siteToggle");
  $("#currentSite").textContent = tab.host || "Decoding unavailable on this page";
  toggle.setAttribute("aria-label", tab.host ? "Enable course decoding on " + tab.host : "Course decoding unavailable on this page");
  const enabled = await siteEnabled();
  toggle.checked = enabled;
  toggle.disabled = !tab.host;
  $("#statusDot").classList.toggle("is-on", enabled);
  $("#statusText").textContent = !tab.host ? "Open a website to enable decoding." : enabled ? "Enabled on this website" : "Disabled on this website";
  $("#statusText").style.color = enabled ? "var(--success)" : "";
}

async function toggleSite(event) {
  const toggle = event.target;
  if (!tab.host) { toggle.checked = false; return; }
  if (toggle.checked) {
    // Ask first: the permission prompt needs the click that started it.
    const granted = await chrome.permissions.request({ origins: [originPattern(tab.host)] }).catch(() => false);
    if (!granted) { toggle.checked = false; return renderSite(); }
    if (!state.sites.includes(tab.host)) await save({ [KEYS.allowedSites]: [...state.sites, tab.host] });
    if (tab.id != null) await chrome.runtime.sendMessage({ type: MESSAGES.enableTab, tabId: tab.id }).catch(() => {});
  } else {
    await save({ [KEYS.allowedSites]: state.sites.filter(site => site !== tab.host) });
  }
  await renderSite();
}

const answerBanner = action => send({ type: MESSAGES.answerBanner, action }).catch(() => {});

function renderBanner() {
  const shown = banner(state.notice);
  const box = $("#homeBanner");
  box.hidden = !shown;
  if (!shown) return;
  box.classList.toggle("is-mine", shown.kind === "mine");
  $("#bannerText").textContent = shown.text;
  $("#bannerDetails").hidden = shown.kind === "announcement" || !state.backup;
  if (shown.unseen) answerBanner("seen");
}

async function openBannerDetails() {
  await showUpdate();
  // Undo in the dialog already cleared the message.
  if (state.notice.update) await answerBanner("dismiss");
}

function renderPlanCard() {
  const count = state.plan.length;
  const credits = creditSummary(state.plan, state.catalog);
  $("#homePlanCount").textContent = String(count);
  $("#homePlanCredits").textContent = count ? credits.label : "Add courses to plan your exams";
  $("#homePlanHint").textContent = count ? plural(count, "course") + " selected" : "Plan your exams";
  const summary = homeExamSummary(examClashes(state.plan, state.catalog, state.slotTimes), sameDayExams(state.plan, state.catalog));
  for (const [id, part] of [["#homeClashBadge", summary.conflicts], ["#homeSameDayBadge", summary.sameDay]]) {
    const badge = $(id);
    badge.hidden = !part;
    badge.textContent = part?.label || "";
    badge.title = part?.full || "";
  }
  $("#homeExamSummary").hidden = !summary.conflicts && !summary.sameDay;
}

function renderDisplay() {
  for (const radio of $$('input[name="mode"]')) radio.checked = radio.value === state.mode;
  $("#displayModeHint").textContent = MODE_HINTS[state.mode];
  for (const input of $$("[data-setting]")) input.checked = state[input.dataset.setting];
}

function render() {
  $("#courseCount").textContent = Object.keys(state.catalog).length.toLocaleString();
  renderBanner();
  renderPlanCard();
  renderDisplay();
}

export const home = {
  async enter() {
    render();
    await readTab();
    await renderSite();
  },
  refresh(keys) {
    render();
    if (keys.has(KEYS.allowedSites)) renderSite();
  }
};

export const welcome = {
  enter() {
    $("#welcomeProgramSelect").value = state.profile.program;
  },
  refresh() {
    $("#welcomeProgramSelect").value = state.profile.program;
  }
};

async function leaveWelcome(thenCatalog) {
  await save({ [KEYS.welcomeDismissed]: true });
  await go("home", {}, { root: true });
  if (thenCatalog) await go("catalog");
}

export function setupHome() {
  $("#openCatalogBtn").addEventListener("click", () => go("catalog"));
  $("#homePlanCard").addEventListener("click", () => go("plan"));
  $("#bannerDetails").addEventListener("click", openBannerDetails);
  $("#bannerClose").addEventListener("click", () => answerBanner("dismiss"));
  $("#siteToggle").addEventListener("change", toggleSite);
  for (const radio of $$('input[name="mode"]')) {
    radio.addEventListener("change", () => {
      $("#displayModeHint").textContent = MODE_HINTS[radio.value];
      save({ [KEYS.mode]: radio.value });
    });
  }
  for (const input of $$("[data-setting]")) {
    input.addEventListener("change", () => save({ [KEYS[input.dataset.setting]]: input.checked }));
  }
  $("#welcomeHomeBtn").addEventListener("click", () => leaveWelcome(false));
  $("#welcomeCatalogBtn").addEventListener("click", () => leaveWelcome(true));
}
