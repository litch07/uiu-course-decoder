// What the pages to print and the advising sheet share: the header and footer of the white page, its buttons Print and Download, and its name as a PDF.
import { fullDate } from "../../shared/academic-calendar.js";
import { dateStamp } from "../../shared/time.js";
import { $, h, icon } from "../dom.js";
import { go } from "../router.js";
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

let isBusy = false;

async function download(save, paper, problem) {
  if (isBusy) return;
  isBusy = true;
  try {
    showToast("Download started: " + await save(paper, file));
  } catch { showToast(problem, "error"); }
  isBusy = false;
}

/** action: "print", "pdf", "png" or "html", for the paper of the open page. A PDF is made by the print window of the browser. */
export function usePaper(paper, action) {
  if (action === "png") download(downloadPng, paper, "This browser cannot make the picture. Choose Download HTML.");
  else if (action === "html") download(downloadHtml, paper, "Could not make the file. Try again.");
  else window.print();
}

/** Print and Download for the header of a page. what: "my week", for screen readers; run(action): see usePaper */
export function paperButtons(holder, what, run, { pngLabelId, primary = true,
  formats = [["png", "image", "Download PNG"], ["html", "file", "Download HTML"]] } = {}) {
  const id = holder.slice(1) + "Menu";
  const item = (action, symbol, text, hint) => h("button", { type: "button", class: "row", title: action === "pdf" ? "Download PDF" : text, onclick: () => run(action) }, icon(symbol),
    h("span", { class: "row-copy" }, h("span", { class: "title-row", id: action === "png" ? pngLabelId : undefined, text }), hint && h("span", { text: hint })));
  $(holder).replaceChildren(
    h("button", { type: "button", class: "btn " + (primary ? "btn-primary" : "btn-secondary"), "aria-label": "Print " + what, onclick: () => run("print") }, icon("print"), "Print"),
    h("div", { class: "download-menu" },
      h("button", { type: "button", class: "btn btn-secondary", "aria-label": "Download " + what, "aria-expanded": "false", "aria-controls": id }, icon("download"), "Download", icon("expand")),
      h("div", { class: "menu-list card rows", id, hidden: true },
        item("pdf", "print", "Save as PDF", "Choose Save as PDF in the print dialog"),
        ...formats.map(format => item(...format)))));
}

/** The same buttons on a page that has no paper itself. They open its page to print, and a choice of Download starts there. code: a day of the week to print */
export const previewButtons = (holder, what, page, code = () => "") => paperButtons(holder, what, action => go(page, { code: code(), action: action === "print" ? "" : action }));
