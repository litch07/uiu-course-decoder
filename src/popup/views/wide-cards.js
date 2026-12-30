// The numbers and cards that the wide pages share: Home, Plan and Results.
import { calendarMissing } from "../../shared/academic-calendar.js";
import { homeDates } from "../../shared/home.js";
import { h } from "../dom.js";
import { state } from "../store.js";
import { startSaving } from "./from-ucam.js";

/** A card with its name and the way to the page it is about. */
export const card = (title, link, view, ...body) => h("section", { class: "card", "aria-label": title },
  h("div", { class: "card-part section-toolbar" }, h("h2", { text: title }), link && h("button", { type: "button", class: "text-btn", dataset: { open: view }, text: link })), ...body);

/** The numbers in the coloured top: [{ value, text, warning }] */
export function showFigures(list, figures) {
  list.hidden = !figures.length;
  list.replaceChildren(...figures.map(({ value, text, warning }) => h("li", { class: warning ? "is-warning" : "" }, h("strong", { text: value }), h("span", { text }))));
}

/** UIU's next dates. kinds: only these, see homeDates */
export function datesCard(calendar, kinds) {
  const dates = homeDates(calendar, new Date(), kinds);
  return card("Academic calendar", "Open calendar", "dates", dates.length ? h("ul", { class: "rows", role: "list" }, dates.map(({ title, when }) =>
    h("li", { class: "row" }, h("span", { class: "row-copy", text: title }), h("span", { class: "date-when", text: when }))))
    : h("p", { class: "card-part hint", text: calendarMissing(calendar, state.profile.program) || "No dates ahead." }));
}

/** What to do as long as there are no results. */
export const noResultsCard = (title, text) => card(title, "", "", h("div", { class: "card-part" }, h("p", { text }),
  h("div", { class: "buttons" },
    h("button", { type: "button", class: "btn btn-secondary", text: "Import results from UCAM", onclick: () => startSaving("results") }),
    h("button", { type: "button", class: "text-btn", dataset: { open: "results" }, text: "Mark completed courses" }))));
