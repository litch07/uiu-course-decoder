// Home and the first-run welcome page.
import { searchCatalog } from "../../shared/catalog.js";
import { banner } from "../../shared/data-feed.js";
import { creditSummary, examClashes, homeExamSummary, sameDayExams } from "../../shared/plan.js";
import { isHostEnabled, originPattern } from "../../shared/sites.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { $, $$, announce, h, plural } from "../dom.js";
import { go } from "../router.js";
import { formatDate } from "../../shared/time.js";
import { comingUp, save, send, state, tomorrow } from "../store.js";
import { recordBadge } from "../ui/record-badge.js";
import { showToast } from "../ui/toast.js";
import { showUpdate } from "../ui/update.js";
import { courseRow } from "./catalog.js";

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
  // An entry such as *.uiu.ac.bd covers more than this website, so it is only changed in Settings.
  const wider = state.sites.find(site => site !== tab.host && isHostEnabled(tab.host, [site]));
  if (!toggle.checked && wider) {
    toggle.checked = true;
    return showToast(`${tab.host} is on because ${wider} is in your enabled websites.`, "info", { label: "Open Settings", run: () => go("settings") });
  }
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
  box.classList.toggle("is-mine", shown.kind === "mine" || shown.kind === "calendar");
  $("#bannerText").textContent = shown.text;
  $("#bannerDetails").hidden = shown.kind === "announcement" || (shown.kind !== "calendar" && !state.backup);
  if (shown.unseen) answerBanner("seen");
}

async function openBannerDetails() {
  if (banner(state.notice)?.kind === "calendar") {
    await answerBanner("dismiss");
    return go("timetable");
  }
  await showUpdate();
  // Undo in the dialog already cleared the message.
  if (state.notice.update) await answerBanner("dismiss");
}

function renderPlanCard() {
  const count = state.mine.length;
  const credits = creditSummary(state.mine, state.catalog, state.records.courses);
  $("#homePlanCount").textContent = String(count);
  $("#homePlanCredits").textContent = count ? credits.label : "Add your classes and exams";
  $("#homePlanHint").textContent = count ? plural(count, "course") + " selected" : "This trimester";
  // What comes tomorrow is on the Tomorrow card.
  const next = [comingUp()].find(item => item?.days === 0);
  $("#homeNextClass").hidden = !next;
  $("#homeNextClass").textContent = next?.text ?? "";
  const summary = homeExamSummary(examClashes(state.mine, state.catalog), sameDayExams(state.mine, state.catalog));
  for (const [id, part] of [["#homeClashBadge", summary.conflicts], ["#homeSameDayBadge", summary.sameDay]]) {
    const badge = $(id);
    badge.hidden = !part;
    badge.textContent = part?.label || "";
    badge.title = part?.full || "";
  }
  $("#homeExamSummary").hidden = !summary.conflicts && !summary.sameDay;
}

function renderTomorrow() {
  const brief = tomorrow();
  const card = $("#homeTomorrow");
  card.hidden = !brief;
  if (!brief) return;
  const checkRooms = !state.exams.exams.length && brief.lines.some(({ kind }) => kind === "exam-week");
  card.onclick = () => checkRooms ? go("courses", { tab: "exams" }) : go("timetable", { date: brief.date });
  $("#homeTomorrowTitle").textContent = "Tomorrow, " + formatDate(brief.date);
  $("#homeTomorrowLines").replaceChildren(...brief.lines.map(({ kind, text }) => h("span", { class: "tomorrow-line is-" + kind, text })));
}

function renderDisplay() {
  for (const radio of $$('input[name="mode"]')) radio.checked = radio.value === state.mode;
  $("#displayModeHint").textContent = MODE_HINTS[state.mode];
  for (const input of $$("[data-setting]")) input.checked = state[input.dataset.setting];
}

/* ---------- Search ---------- */

const RESULTS = 6;

/** Results take the place of the cards while there is something in the search box. */
function renderSearch() {
  const query = $("#homeSearch").value.trim();
  $("#homeSearchClear").hidden = !query;
  $("#homeMain").hidden = !!query;
  $("#homeResults").hidden = !query;
  if (!query) { $("#homeResults").replaceChildren(); return; }
  const matches = searchCatalog(state.catalog, query, [], state.aliases);
  const summary = matches.length ? plural(matches.length, "matching course") : "No matching courses";
  $("#homeResults").replaceChildren(
    h("p", { class: "suggestions-summary", text: matches.length ? summary : `No course matches "${query}". Check the code, or search by name.` }),
    ...matches.slice(0, RESULTS).map(([code, course]) => courseRow(code, course, query, false, [recordBadge(code)])),
    ...(matches.length > RESULTS
      ? [h("button", { type: "button", class: "btn btn-secondary btn-small", text: "Show all in the catalog", onclick: () => go("catalog", { query }) })] : []));
  clearTimeout(renderSearch.timer);
  renderSearch.timer = setTimeout(() => announce(summary), 400);
}

function setSearch(query) {
  $("#homeSearch").value = query;
  renderSearch();
}

function render() {
  if ($("#homeSearch").value) renderSearch();
  $("#courseCount").textContent = Object.keys(state.catalog).length.toLocaleString();
  renderBanner();
  renderTomorrow();
  renderPlanCard();
  renderDisplay();
}

export const home = {
  async enter(params, saved) {
    setSearch(saved?.query ?? params.query ?? "");
    render();
    // Ready to type, for example after opening the popup with the keyboard shortcut.
    $("#homeSearch").focus({ preventScroll: true });
    await readTab();
    await renderSite();
  },
  save: () => ({ query: $("#homeSearch").value }),
  refresh(keys) {
    render();
    if (keys.has(KEYS.allowedSites)) renderSite();
  },
  escape() {
    if (!$("#homeSearch").value) return false;
    setSearch("");
    return true;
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
  $("#homeSearch").addEventListener("input", renderSearch);
  $("#homeSearch").addEventListener("keydown", event => {
    const first = $("#homeResults .course-row");
    if (event.key === "Enter" && first) { event.preventDefault(); first.click(); }
  });
  $("#homeSearchClear").addEventListener("click", () => { setSearch(""); $("#homeSearch").focus(); });
  $("#openCatalogBtn").addEventListener("click", () => go("catalog"));
  $("#homePlanCard").addEventListener("click", () => go("courses"));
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
