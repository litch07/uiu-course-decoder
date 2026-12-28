// Website settings: what else is shown beside a course code, and the list of websites. Home has the switch for the open website.
import { normalizeSiteInput, originPattern } from "../../shared/sites.js";
import { KEYS } from "../../shared/storage.js";
import { $, $$, h, icon, plural } from "../dom.js";
import { save, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { clearErrors, fieldError } from "../ui/field-error.js";
import { showToast } from "../ui/toast.js";

let query = "";
const selected = new Set();

/** The checkbox of an entry of the list. */
const checkboxOf = entry => $$("#siteList .row").find(row => row.dataset.site === entry)?.querySelector("input");

/* ---------- Websites ---------- */

function renderList() {
  const { sites } = state;
  for (const entry of [...selected]) if (!sites.includes(entry)) selected.delete(entry);
  $("#sitesCount").textContent = plural(sites.length, "website");
  $("#siteSearchRow").hidden = sites.length < 5;
  if (sites.length < 5) query = "";
  const visible = sites.filter(entry => entry.includes(query.toLowerCase()));
  $("#siteToolbar").hidden = !sites.length;
  const all = $("#siteSelectAll");
  const chosen = visible.filter(entry => selected.has(entry)).length;
  all.checked = !!visible.length && chosen === visible.length;
  all.indeterminate = chosen > 0 && chosen < visible.length;
  $("#siteSelectAllText").textContent = selected.size ? selected.size + " selected" : "Select all";
  $("#removeSitesBtn").disabled = !selected.size;
  $("#siteList").replaceChildren(...(visible.length ? visible.map(entry => h("div", { class: "row", dataset: { site: entry } },
    h("label", { class: "check" }, h("input", { type: "checkbox", checked: selected.has(entry), "aria-label": "Select " + entry,
      onchange: event => { event.target.checked ? selected.add(entry) : selected.delete(entry); renderList(); refocus(entry); } }),
      h("span", { text: entry, title: entry })),
    h("button", { type: "button", class: "icon-btn", title: "Remove " + entry, "aria-label": "Remove " + entry,
      onclick: () => removeSites([entry]) }, icon("x"))))
    : sites.length ? [h("p", { class: "list-note", text: "No websites match your search." })] : []));
}

/** The list is drawn again after a tick, so the focus goes back to the same website. */
const refocus = entry => checkboxOf(entry)?.focus();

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

async function removeSites(entries) {
  if (entries.length > 1 && !(await confirm({
    title: `Remove ${plural(entries.length, "website")}?`,
    desc: "Course codes are then no longer decoded there. You can add them again later.",
    confirmLabel: "Remove", tone: "danger"
  }))) return;
  const before = state.sites;
  await save({ [KEYS.allowedSites]: before.filter(entry => !entries.includes(entry)) });
  await chrome.permissions.remove({ origins: entries.map(originPattern) }).catch(() => {});
  showToast(entries.length === 1 ? "Removed " + entries[0] : plural(entries.length, "website") + " removed", "success");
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
    const checkbox = site && checkboxOf(site);
    checkbox?.scrollIntoView({ block: "center" });
    return checkbox;
  }
};

export function setupWebPages() {
  for (const input of $$("[data-setting]")) input.addEventListener("change", () => save({ [KEYS[input.dataset.setting]]: input.checked }));
  $("#siteForm").addEventListener("submit", addSite);
  $("#siteSearch").addEventListener("input", event => { query = event.target.value.trim(); renderList(); });
  $("#siteSelectAll").addEventListener("change", event => {
    for (const entry of state.sites.filter(item => item.includes(query.toLowerCase()))) event.target.checked ? selected.add(entry) : selected.delete(entry);
    renderList();
  });
  $("#removeSitesBtn").addEventListener("click", () => selected.size && removeSites([...selected]));
}
