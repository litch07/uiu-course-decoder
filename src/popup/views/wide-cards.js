// The numbers and cards that the wide pages share: Home, Plan and Results.
import { calendarMissing } from "../../shared/academic-calendar.js";
import { homeDates } from "../../shared/home.js";
import { countParts } from "../../shared/progress-page.js";
import { h, icon } from "../dom.js";
import { state } from "../store.js";
import { startSaving } from "./from-ucam.js";

/** A card with its name and the way to the page it is about. */
export const card = (title, link, view, ...body) => h("section", { class: "card", "aria-label": title },
  h("div", { class: "card-part section-toolbar" }, h("h2", { text: title }), link && h("button", { type: "button", class: "text-btn", dataset: { open: view }, text: link })), ...body);

/** Facts with a number: [{ value: "17 courses remaining", text, warning }]. The number stands on a tile, a sign when there is none. */
export function showFigures(list, figures) {
  list.hidden = !figures.length;
  list.replaceChildren(...figures.map(({ value, text, warning }) => {
    const [, number, words] = value.match(/^(\d+) (.*)$/) ?? [null, "", value];
    return h("li", { class: warning ? "is-warning" : number ? "" : "is-done" }, h("strong", { class: "figure-tile" }, number || icon("check")),
      h("span", { class: "row-copy" }, h("strong", { text: words }), h("span", { text })));
  }));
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
    h("button", { type: "button", class: "btn btn-secondary", onclick: () => startSaving("results") }, icon("import"), "Import results"),
    h("button", { type: "button", class: "text-btn", dataset: { open: "results" }, text: "Mark completed courses" }))));

/** The bar below a count such as "2 of 5": one part for each course, see countParts. */
function countBar(value, more) {
  const parts = countParts(value, more);
  return parts && h("span", { class: "count-bar", "aria-hidden": "true" }, parts.map(({ kind, size }) => h("i", { class: "is-" + kind, style: `flex-grow: ${size}` })));
}

/**
 * What stands on the card of a count: its name on a band, the number with what it counts, the bar and more lines.
 * value: "2 of 5" or "6"; unit: "completed"; running and planned: how many more
 */
export function figureParts({ title, value, unit = "", running = 0, planned = 0, lines = [] }) {
  const [, number, total] = value.match(/^(\d+)( of \d+)?$/) ?? [null, value, ""];
  const more = [running && `${running} running`, planned && `${planned} planned`].filter(Boolean);
  return [h("span", { class: "figure-label", text: title }),
    h("span", { class: "figure-value" }, h("strong", { text: number }), h("span", { text: [total?.trim(), unit].filter(Boolean).join(" ") })),
    h("span", { class: "figure-foot" }, countBar(value, { running, planned }), more.length ? h("span", { class: "figure-more", text: more.join(" · ") }) : null,
      lines.map(text => h("span", { class: "figure-line", text })))];
}
