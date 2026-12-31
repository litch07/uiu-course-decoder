// Home in a browser tab and on a phone: the next class as an enlarged course row, the classes and exams after it, two facts about the degree,
// and the websites with their switches behind one line. In the popup of a computer, home.js has all there is.
import { decodeText, homeDay, homeFacts, siteSwitches } from "../../shared/home.js";
import { DAY_NAMES } from "../../shared/academic-calendar.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { dateStamp, longDate, weekdayOf } from "../../shared/time.js";
import { termName, guessTerm } from "../../shared/term.js";
import { datesCard } from "./wide-cards.js";
import { $, h, icon, plural } from "../dom.js";
import { dayData, state } from "../store.js";
import { openItem } from "../ui/class-rows.js";
import { courseOf, nextStrip, rowParts } from "../ui/next-strip.js";
import { switchSite } from "../ui/site.js";
import { hasDay } from "../ui/today-parts.js";

const compact = matchMedia("(width < 760px)");

export function placeWebsiteControls() {
  const home = $("#homePage");
  const controls = $("#homeDecode");
  if (home.hidden) {
    if (home.nextElementSibling !== controls) home.after(controls);
  } else if (compact.matches) {
    // The next class and the day come first.
    const agenda = $(".agenda", home);
    if (agenda.nextElementSibling !== controls) agenda.after(controls);
  } else {
    const sidebar = $(".overview", home);
    if (controls.parentElement !== sidebar) sidebar.append(controls);
  }
}

export function setupWebsiteControls() {
  compact.addEventListener("change", placeWebsiteControls);
}

const dayRow = ({ item, day, time, name, line, place, past }) =>
  h("button", { type: "button", class: "day-row" + (past ? " is-past" : ""), onclick: () => openItem(item) }, rowParts(day, time, name, line, place));

/* ---------- The websites ---------- */

function renderSites(lost, changed) {
  const { rows, more } = siteSwitches({ sites: state.sites, lost });
  const focused = document.activeElement.id; // a switch keeps the focus when the list is drawn again
  $("#siteTitle").textContent = "Websites";
  $("#siteSwitches").replaceChildren(...rows.map(({ entry, name, on, text, locked }) => {
    const toggle = h("input", { type: "checkbox", id: "site-" + entry, checked: on, disabled: locked, "aria-label": "Decode course codes on " + name,
      onchange: async () => { await switchSite(toggle.checked, entry); await changed(); } });
    return h("label", { class: "row" }, h("span", { class: "row-copy" }, h("strong", { text: name }), text && h("span", { text })), h("span", { class: "switch" }, toggle, h("span", { class: "switch-track" })));
  }), ...(more ? [h("button", { type: "button", class: "row", dataset: { open: "web-pages" } },
    h("span", { class: "row-copy" }, h("strong", { text: plural(more, "more website") })), icon("chevron-line", "chevron"))] : []));
  if (focused.startsWith("site-")) document.getElementById(focused)?.focus();
}

/* ---------- The page ---------- */

/** lost: websites without access; changed(): called after a switch; start: the card of the first visit is shown */
export function renderPage({ lost, changed, start }) {
  const now = new Date();
  const today = dateStamp(now);
  $("#homeTerm").textContent = termName(state.records.term || guessTerm()) + " · Overview";
  $("#homeTitle").textContent = start ? "Welcome" : `${DAY_NAMES[weekdayOf(today)]}, ${longDate(today)}`;
  $("#decodeText").textContent = decodeText({ mode: state.mode, sites: state.sites, lost });
  renderSites(lost, changed);
  $("#homePage").hidden = start;
  placeWebsiteControls();
  if (start) return;

  const data = dayData();
  $("#homeDates").replaceChildren(datesCard(data.calendar));
  const known = hasDay(data, state.mine);
  $("#homeSave").hidden = known;
  $("#homeDay").hidden = !known;
  const { next, texts, rows } = homeDay({ data, course: courseOf }, now);
  $("#homeNext").replaceChildren(...(next ? [nextStrip(next)] : []));
  $("#homeTexts").replaceChildren(...texts.map(text => h("p", { class: "line is-warning", text })));
  $("#homeDayRows").replaceChildren(...rows.map(dayRow));
  if (!rows.length) $("#homeDayRows").append(h("p", { class: "hint", text: next ? "Nothing else in the next two weeks." : "No classes or exams ahead." }));

  const { profile, programs, record, states, completed, draft, plan } = state;
  $("#homeFacts").replaceChildren(...homeFacts({ program: PROGRAM_LABELS[profile.program], results: { record, states, completed, program: programs[profile.program] }, planned: draft.length, planTerm: plan.term }, now)
    .map(({ view, title, text }) => h("button", { type: "button", dataset: { open: view } }, icon(view === "plan" ? "plan" : "success"), h("strong", { text: title }), h("span", { text }))));
}
