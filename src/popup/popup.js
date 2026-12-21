// Popup entry point: builds shared controls, registers the views and opens the first one.
import { PROGRAM_GROUPS } from "../shared/programs.js";
import { KEYS } from "../shared/storage.js";
import { $$, h } from "./dom.js";
import * as router from "./router.js";
import { load, state, subscribe } from "./store.js";
import { setupToast } from "./ui/toast.js";
import { add, setupAdd } from "./views/add.js";
import { catalog, setupCatalog } from "./views/catalog.js";
import { details, setupDetails } from "./views/details.js";
import { home, setupHome, welcome } from "./views/home.js";
import { plan, setupPlan } from "./views/plan.js";
import { roadmap } from "./views/roadmap.js";
import { applyTheme, settings, setupSettings } from "./views/settings.js";

function buildSelects() {
  for (const select of $$("[data-program-select]")) {
    select.replaceChildren(h("option", { value: "", text: select.dataset.emptyLabel }),
      ...PROGRAM_GROUPS.map(([group, programs]) =>
        h("optgroup", { label: group }, programs.map(([value, label]) => h("option", { value, text: label })))));
  }
  for (const select of $$("[data-slot-select]")) {
    select.replaceChildren(...[["", "Not set"], ["T1", "T1"], ["T2", "T2"], ["T3", "T3"]]
      .map(([value, text]) => h("option", { value, text })));
  }
}

function setupNavigation() {
  document.addEventListener("click", event => {
    const target = event.target.closest("[data-open], [data-back]");
    if (!target) return;
    if (target.matches("[data-back]")) router.back();
    else router.go(target.dataset.open);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (event.target.closest?.("#toast")) return;
    event.preventDefault();
    router.escape();
  });
}

async function start() {
  buildSelects();
  setupToast();
  setupNavigation();
  router.register("welcome", welcome);
  router.register("home", home);
  router.register("catalog", catalog);
  router.register("details", details);
  router.register("roadmap", roadmap);
  router.register("add", add);
  router.register("plan", plan);
  router.register("settings", settings);
  setupHome();
  setupCatalog();
  setupDetails();
  setupPlan();
  setupAdd();
  setupSettings();

  await load();
  applyTheme(state.theme);
  subscribe(keys => {
    if (keys.has(KEYS.theme)) applyTheme(state.theme);
    router.refresh(keys);
  });
  await router.go(state.welcomeDismissed ? "home" : "welcome", {}, { root: true });
}

start();
