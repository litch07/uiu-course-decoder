// Settings: my program, web pages, the evening reminder, appearance, and the way to course data, backup and the guide.
import { majorOf } from "../../shared/curriculum.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { KEYS } from "../../shared/storage.js";
import { changedReminder } from "../../shared/tomorrow.js";
import { $, $$, arrowKeys, plural } from "../dom.js";
import { save, state } from "../store.js";
import { renderChecks } from "../ui/update.js";

/* Appearance */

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

/* Page */

function render() {
  const { program } = state.profile;
  const majors = state.programs[program]?.majors;
  const major = majorOf(state.programs[program], state.major);
  $("#programText").textContent = [PROGRAM_LABELS[program] ?? "Not chosen", major && majors.items[major]].filter(Boolean).join(", ");
  $("#webPagesText").textContent = plural(state.sites.length, "website") + ", and what shows beside a code";
  renderTheme();
  renderReminder();
  renderChecks();
}

export const settings = {
  enter() {
    $("#reminderMsg").hidden = true;
    $("#version").textContent = chrome.runtime.getManifest().version;
    render();
  },
  refresh: render
};

export function setupSettings() {
  const themes = $("#themeOptions");
  const pickTheme = button => {
    save({ [KEYS.theme]: button.dataset.themeValue });
    applyTheme(button.dataset.themeValue);
  };
  themes.addEventListener("click", event => { const button = event.target.closest("[data-theme-value]"); if (button) pickTheme(button); });
  arrowKeys(themes, "[data-theme-value]", pickTheme);
  $("#reminderToggle").addEventListener("change", toggleReminder);
  $("#reminderTime").addEventListener("change", changeReminderTime);
}
