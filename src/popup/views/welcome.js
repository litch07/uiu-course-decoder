// The first visit: the card on Home that asks for the program, with two ways to look around right away.
import { showsStart } from "../../shared/home.js";
import { KEYS } from "../../shared/storage.js";
import { UCAM_HOME } from "../../shared/ucam-page.js";
import { $ } from "../dom.js";
import { save, state } from "../store.js";

/** Draws the card and returns whether it is shown. */
export function renderStart() {
  const shown = showsStart({ courses: state.records.courses, closed: state.startClosed });
  $("#startCard").hidden = !shown;
  if (shown) $("#startProgram").value = state.profile.program;
  return shown;
}

async function leave() {
  await save({ [KEYS.welcomeDismissed]: true });
  $("#homeSearch").focus({ preventScroll: true });
}

export function setupStart() {
  const select = $("#startProgram");
  const say = text => {
    $("#startError").textContent = text;
    select.setAttribute("aria-invalid", String(!!text));
  };
  $("#startUcam").href = UCAM_HOME;
  select.addEventListener("change", () => say(""));
  $("#startSkip").addEventListener("click", leave);
  $("#startBtn").addEventListener("click", () => {
    if (select.value) return leave();
    say("Choose your program, or skip this for now.");
    select.focus();
  });
}
