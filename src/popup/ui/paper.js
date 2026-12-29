// What the pages to print and the advising sheet share: the header and footer of the white page, its downloads, and its name as a PDF.
import { fullDate } from "../../shared/academic-calendar.js";
import { dateStamp } from "../../shared/time.js";
import { $, h } from "../dom.js";
import { downloadHtml, downloadPng } from "./export-page.js";
import { showToast } from "./toast.js";

const NAME = "UIU Course Code Decoder";

/** details: the student's own, [["Name", "…"], ["Student ID", "…"]] */
export const paperHead = (title, about, details = []) => h("header", { class: "paper-head" },
  h("div", { class: "paper-title" }, h("h2", { text: title }), h("p", { text: about })),
  details.length > 0 && h("div", { class: "paper-details" }, details.map(([label, value]) => h("p", {}, label + ": ", h("strong", { text: value })))),
  h("div", { class: "paper-brand" }, h("img", { src: "../../icons/icon.svg", alt: "", width: "22", height: "22" }), h("span", { text: NAME })));

/** note: a second line, or "" */
export const paperFoot = note => h("footer", { class: "paper-foot" }, h("p", { text: `Generated with ${NAME} · ${fullDate(dateStamp())}` }), note && h("p", { text: note }));

/** file: the name of the downloads of the open page, or "" while no page with a paper is open */
let file = "";
let usualTitle = "";

/**
 * While a page with a paper is open: the size and direction of the paper, the title, and the name of its file.
 * size: of @page, such as "A4 portrait"; margins: "10mm", or "" for those of views.css
 */
export function openPaper({ size, margins = "", title, name }) {
  usualTitle ||= document.title;
  $("#paperSize").textContent = `@page { size: ${size};${margins && ` margin: ${margins};`} }`;
  document.title = title;
  file = name;
}

export function closePaper() {
  $("#paperSize").textContent = "";
  if (usualTitle) document.title = usualTitle;
  file = "";
}

/** A browser suggests the title of a page as the name of its PDF, so while printing the title is the name of the downloads. */
export function setupPaper() {
  let title = "";
  addEventListener("beforeprint", () => {
    if (!file) return;
    title = document.title;
    document.title = file;
  });
  addEventListener("afterprint", () => {
    if (title) document.title = title;
    title = "";
  });
}

async function download(button, save, paper, problem) {
  button.disabled = true;
  try {
    showToast("Download started: " + await save(paper, file));
  } catch { showToast(problem, "error"); }
  button.disabled = false;
}

/** The buttons Print, Download PNG and Download HTML for a paper. */
export function setupPaperButtons({ print: printButton, png, html }, paper) {
  $(printButton).addEventListener("click", () => print());
  $(png).addEventListener("click", event => download(event.currentTarget, downloadPng, $(paper), "This browser cannot make the picture. Press Download HTML."));
  $(html).addEventListener("click", event => download(event.currentTarget, downloadHtml, $(paper), "Could not make the file. Try again."));
}
