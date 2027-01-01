// Home, the first page. In the popup of a computer: search, the website in the open tab with its switch and the display mode, and the student at a glance.
// In a browser tab and on a phone, home-wide.js draws the day, and the websites open from one line at the end.
import { banner } from "../../shared/data-feed.js";
import { homeLine, homeRows, siteCard } from "../../shared/home.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { hasRecord } from "../../shared/record.js";
import { originPattern } from "../../shared/sites.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { isTabPage } from "../../shared/tab-pages.js";
import { $, $$, h, icon } from "../dom.js";
import { current, go, isPage, refresh } from "../router.js";
import { dayData, save, send, state } from "../store.js";
import { courseFinder } from "../ui/find-courses.js";
import { showLine } from "../ui/line.js";
import { checkSite, coveredBy, site, sitesWithoutAccess, switchSite } from "../ui/site.js";
import { showUpdate } from "../ui/update.js";
import { courseOf } from "../ui/next-strip.js";
import { startSaving } from "./from-ucam.js";
import { renderPage, setupWebsiteControls } from "./home-wide.js";
import { closeDayLine, dayLine } from "./today.js";
import { renderStart, setupStart } from "./welcome.js";

let finder;

/* ---------- The one line ---------- */

let blocked = []; // websites the browser gives no access to
let lost = []; // those of them whose line was not closed

async function readAccess() {
  const missing = await sitesWithoutAccess();
  // A closed line comes back when access is lost again later.
  const dismissed = state.accessDismissed.filter(entry => missing.includes(entry));
  if (dismissed.length < state.accessDismissed.length) save({ [KEYS.accessDismissed]: dismissed });
  lost = missing.filter(entry => !dismissed.includes(entry));
  blocked = missing;
  renderLine();
}

/** Reads again which websites work and shows it. refresh() keeps the focus where it was. */
async function readSites() {
  await Promise.all([readAccess(), checkSite()]);
  if (current()?.name === "home") refresh(new Set());
}

const answer = action => send({ type: MESSAGES.answerBanner, action }).catch(() => {});

/** What the button of a line does, and how it is closed. */
const KINDS = {
  access: {
    async run() {
      await chrome.permissions.request({ origins: lost.map(originPattern) }).catch(() => false);
      await readSites();
    },
    close: () => save({ [KEYS.accessDismissed]: [...state.accessDismissed, ...lost] }).then(readAccess)
  },
  waiting: { run: ({ view }) => go(view), close: () => save({ [KEYS.pendingImport]: null }) },
  news: {
    async run() {
      const { kind } = banner(state.notice);
      // It stays until the student has chosen there.
      if (kind === "slots") return go("course-data", { at: "#slotReview" });
      if (kind === "mine") await showUpdate();
      // Undo in the dialog already cleared the message.
      if (kind !== "mine" || state.notice.update) await answer("dismiss");
      if (kind === "calendar") go("dates");
    },
    close: () => answer("dismiss")
  },
  // What Today says in the popup: a wide tab has no page Today.
  day: { run: ({ view }) => go(view), close: closeDayLine }
};

function renderLine() {
  const news = banner(state.notice);
  const line = homeLine({ lost, waiting: state.capture ? state.capture.kind ?? "classes" : "", news })
    ?? (isPage() && dayLine() ? { kind: "day", ...dayLine() } : null);
  // Without the copy from before the update, there is nothing to compare with.
  if (line?.kind === "news" && news.kind === "mine" && !state.backup) line.button = "";
  showLine("home", line, () => KINDS[line.kind].run(line), () => KINDS[line.kind].close(line));
  if (line?.kind === "news" && news.unseen) answer("seen");
}

/* ---------- The website ---------- */

function renderSite() {
  const { title, name, text, on, locked, wider } = siteCard({ ...site, wider: coveredBy(), sites: state.sites });
  $("#siteTitle").textContent = title;
  $("#siteName").textContent = name;
  $("#siteStatus").textContent = text;
  $("#siteSwitch").hidden = !site.host;
  const toggle = $("#siteToggle");
  toggle.checked = on;
  toggle.disabled = locked || !site.host;
  toggle.setAttribute("aria-label", "Decode course codes on " + name);
  $("#siteWider").hidden = !wider;
  $("#siteWiderText").textContent = "Part of " + wider;
  for (const radio of $$('input[name="mode"]')) radio.checked = radio.value === state.mode;
  $("#modeSample").className = "sample is-" + state.mode;
}

async function toggleSite({ target }) {
  const allowed = await switchSite(target.checked);
  await checkSite();
  renderSite();
  if (!allowed) $("#siteStatus").textContent = "The browser did not allow it";
}

/* ---------- The student ---------- */

const ICONS = { program: "cap", today: "calendar", results: "success" };

function renderRows() {
  const { profile, major, programs, record, records, states, completed } = state;
  const program = programs[profile.program];
  const rows = homeRows({
    program: PROGRAM_LABELS[profile.program], major: program?.majors?.items[major], batch: record.batch || profile.batch, term: records.term,
    data: dayData(), course: courseOf, results: { record, states, completed, program }
  });
  $("#homeRows").replaceChildren(...rows.map(({ view, title, text, place, when }) => h("button", { type: "button", class: "row", dataset: { open: view } },
    icon(ICONS[view], "lead"),
    h("span", { class: "row-copy" }, h("strong", { text: title }), h("span", { text })),
    place ? h("span", { class: "row-end" }, h("strong", { text: place }), h("span", { text: when })) : icon(isTabPage(view) ? "external" : "chevron-line", "chevron"))));
}

function render() {
  renderLine();
  const start = renderStart();
  renderSite();
  // The rows about the student would only say that nothing is saved yet.
  $("#homeRows").hidden = start && !hasRecord(state.record);
  if (isPage()) renderPage({ lost: blocked, changed: readSites, start });
  else {
    renderRows();
    $("#popupSections").hidden = $("#homeRows").hidden;
  }
  finder.render();
}

/** params: { query } to search at once */
export const home = {
  enter(params, saved) {
    finder.set(saved?.query ?? params.query ?? "");
    render();
    readSites();
  },
  save: () => ({ query: finder.query() }),
  refresh(keys) {
    render();
    if (keys.has(KEYS.allowedSites)) readSites();
  },
  escape: () => finder.escape(),
  focus: ({ query }) => query && $("#homeSearch")
};

/** In a full page, website controls expand in the layout beside or above the schedule. */
function setupPage() {
  $('[data-view="home"] > .header').append($("#homeSearch").parentElement);
  $("#siteRow").hidden = true;
  setupWebsiteControls();
  const panel = $("#homeSite");
  panel.hidden = true;
  $("#decodeBtn").addEventListener("click", event => {
    panel.hidden = !panel.hidden;
    event.currentTarget.setAttribute("aria-expanded", String(!panel.hidden));
  });
  $("#siteTitle").classList.add("sr-only");
  // The display mode stands first, and the way to the settings last.
  $(".rows", panel).prepend($(".card-part", panel));
  panel.append($(".section-toolbar", panel));
}

export function setupHome() {
  if (isPage()) setupPage();
  else {
    const sections = $$("#popupSections button");
    for (const button of sections) button.addEventListener("click", () => {
      for (const item of sections) item.setAttribute("aria-pressed", String(item === button));
    });
  }
  finder = courseFinder("home");
  setupStart();
  $("#homeSaveBtn").addEventListener("click", () => startSaving("classes"));
  $("#siteToggle").addEventListener("change", toggleSite);
  // The entry that covers this website covers others too, so it is changed in the list, where it stands with them.
  $("#siteWider").addEventListener("click", () => go("web-pages", { site: coveredBy() }));
  for (const radio of $$('input[name="mode"]')) radio.addEventListener("change", () => save({ [KEYS.mode]: radio.value }));
}
