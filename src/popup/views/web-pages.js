// Website settings: what else is shown beside a course code, and the list of websites. Home has the switch for the open website.
import { normalizeSiteInput, originPattern } from "../../shared/sites.js";
import { KEYS } from "../../shared/storage.js";
import { $, $$, h, plural } from "../dom.js";
import { save, state } from "../store.js";
import { clearErrors, fieldError } from "../ui/field-error.js";
import { showToast } from "../ui/toast.js";

let query = "";

/** The row of an entry of the list. */
const rowOf = entry => $$("#siteList .row").find(row => row.dataset.site === entry);

/* ---------- Websites ---------- */

function renderList() {
  const { sites } = state;
  $("#sitesCount").textContent = plural(sites.length, "website");
  $("#siteSearchRow").hidden = sites.length < 5;
  if (sites.length < 5) query = "";
  const visible = sites.filter(entry => entry.includes(query.toLowerCase()));
  $("#siteList").replaceChildren(...(visible.length ? visible.map(entry => h("div", { class: "row", tabIndex: -1, dataset: { site: entry } },
    h("span", { class: "row-copy", text: entry }),
    h("button", { type: "button", class: "btn btn-secondary btn-small is-danger", text: "Remove", "aria-label": "Remove " + entry, onclick: () => removeSite(entry) })))
    : sites.length ? [h("p", { class: "list-note", text: "No websites match your search." })] : []));
}

async function addSite(event) {
  event.preventDefault();
  const input = $("#siteInput");
  const entry = normalizeSiteInput(input.value);
  const fail = text => fieldError(input, text);
  clearErrors($("#siteForm"));
  if (!entry) return fail("Enter a website address like ucam.uiu.ac.bd or *.uiu.ac.bd.");
  if (state.sites.includes(entry)) return fail(entry + " is already in the list.");
  // The permission prompt must come straight from the click.
  const granted = await chrome.permissions.request({ origins: [originPattern(entry)] }).catch(() => false);
  if (!granted) return fail("The browser did not allow it, so " + entry + " was not added.");
  await save({ [KEYS.allowedSites]: [...new Set([...state.sites, entry])] });
  input.value = "";
  showToast("Added " + entry, "success");
}

async function removeSite(entry) {
  await save({ [KEYS.allowedSites]: state.sites.filter(item => item !== entry) });
  await chrome.permissions.remove({ origins: [originPattern(entry)] }).catch(() => {});
  showToast("Removed " + entry, "success");
}

/* ---------- Page ---------- */

function render() {
  renderList();
  for (const input of $$("[data-setting]")) input.checked = state[input.dataset.setting];
}

/** params: { site } to show an entry of the list */
export const webPages = {
  enter({ site }) {
    if (site) query = $("#siteSearch").value = "";
    clearErrors($("#siteForm"));
    render();
  },
  refresh: render,
  focus({ site }) {
    const row = site && rowOf(site);
    row?.scrollIntoView({ block: "center" });
    return row;
  }
};

export function setupWebPages() {
  for (const input of $$("[data-setting]")) input.addEventListener("change", () => save({ [KEYS[input.dataset.setting]]: input.checked }));
  $("#siteForm").addEventListener("submit", addSite);
  $("#siteSearch").addEventListener("input", event => { query = event.target.value.trim(); renderList(); });
}
