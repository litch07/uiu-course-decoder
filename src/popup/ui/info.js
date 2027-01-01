// The info sheet: two or three sentences about a page and a link to its page in the guide.
// Every button with data-info="<name in GUIDE>" opens it. In a wide browser tab, a page with data-about shows the same text beside the form.
import { GUIDE, guideUrl } from "../../shared/guide.js";
import { $, $$, h, icon } from "../dom.js";
import { openDialog } from "./dialogs.js";

/** nodes: what the sheet says; page and part: of the guide it links to, see GUIDE */
export function showSheet(title, nodes, page, part) {
  $("#infoTitle").textContent = title;
  $("#infoText").replaceChildren(...nodes);
  $("#infoLink").href = guideUrl(page, part);
  openDialog($("#infoDialog"), $("#infoClose"));
}

function show(name) {
  const { title, text, page = name, part } = GUIDE[name];
  showSheet(title, text.map(line => h("p", { text: line })), page, part);
}

/** Fills the card beside a form with the text of the info sheet. */
export function showAbout(card, name) {
  const { title, text, page = name, part } = GUIDE[name];
  card.replaceChildren(h("h2", { text: title }), ...text.map(line => h("p", { class: "hint", text: line })),
    h("a", { class: "text-btn", href: guideUrl(page, part), target: "_blank", rel: "noopener noreferrer" }, "Open the guide", icon("external")));
}

export function setupInfo() {
  for (const card of $$("[data-about]")) showAbout(card, card.dataset.about);
  for (const link of $$("[data-guide-link]")) link.href = guideUrl(link.dataset.guideLink);
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-info]");
    if (button) show(button.dataset.info);
  });
}
