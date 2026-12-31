// Saves a page to print as a file: a web page that needs nothing else, or a picture of it.
import { downloadFile } from "../../shared/download.js";
import { lightOnly, toHtml } from "../../shared/export-page.js";
import { h } from "../dom.js";

/** Around the paper. The file has no menu or header, so it brings its own page. */
const PAGE_STYLE = `:root { color-scheme: light; }
body { margin: 0; padding: 16px; background: #f7f7f8; color: var(--text); font: var(--text-14)/1.4 var(--font); }
.paper { margin: 0 auto; }
.paper.is-landscape { max-width: 1120px; }
@media print { body { padding: 0; background: none; } }`;

/** The styles of the paper and what is on it, with the rules around them, such as @media. */
function stylesFor(paper, rules) {
  const isUsed = selector => {
    const plain = selector.replace(/(^|[\s,>+~])::[\w-]+/g, "$1*").replace(/::[\w-]+/g, "");
    try { return selector === ":root" || paper.matches(plain) || !!paper.querySelector(plain); } catch { return false; }
  };
  return [...rules].map(rule => {
    if (rule instanceof CSSPageRule) return rule.cssText;
    if (rule.selectorText) return isUsed(rule.selectorText) ? rule.cssText : "";
    const inside = rule.cssRules && stylesFor(paper, rule.cssRules);
    return inside && `${rule.cssText.slice(0, rule.cssText.indexOf("{"))}{\n${inside}\n}`;
  }).filter(Boolean).join("\n");
}

const asDataUrl = (type, text) => `data:${type},${encodeURIComponent(text)}`;

/** The paper with its styles and icon as a document of its own. */
async function pageOf(paper) {
  const doc = document.implementation.createHTMLDocument(paper.getAttribute("aria-label") || document.title);
  const copy = paper.cloneNode(true);
  copy.removeAttribute("id");
  for (const image of copy.querySelectorAll("img")) image.setAttribute("src", asDataUrl("image/svg+xml", await (await fetch(image.src)).text()));
  // The styles for printing look for the paper inside these.
  doc.body.append(h("main", { class: "is-printable" }, h("div", { class: "body" }, copy)));
  const styles = [...document.styleSheets].map(sheet => stylesFor(copy, sheet.cssRules)).filter(Boolean).join("\n");
  doc.documentElement.lang = "en";
  doc.head.prepend(h("meta", { charset: "utf-8" }), h("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }));
  doc.head.append(h("style", { text: lightOnly(styles) + "\n" + PAGE_STYLE }));
  return doc.documentElement;
}

const asFile = root => "<!DOCTYPE html>\n" + toHtml(root) + "\n";

/** Both give the name of the file. */
export async function downloadHtml(paper, name) {
  const file = name + ".html";
  downloadFile(file, asFile(await pageOf(paper)), "text/html;charset=utf-8");
  return file;
}

/** How high the file is at a width. It is opened out of sight, because the width of a window decides on the layout. */
async function heightOf(root, width) {
  const url = URL.createObjectURL(new Blob([asFile(root)], { type: "text/html;charset=utf-8" }));
  const frame = h("iframe", { src: url, "aria-hidden": "true", tabindex: "-1", style: `position: fixed; left: -9999px; width: ${width}px; height: 10px; border: 0;` });
  try {
    await new Promise((resolve, reject) => {
      frame.addEventListener("load", resolve);
      frame.addEventListener("error", reject);
      document.body.append(frame);
    });
    return Math.ceil(frame.contentDocument.body.getBoundingClientRect().height);
  } finally {
    frame.remove();
    URL.revokeObjectURL(url);
  }
}

const SHARP = 2;
/** Higher than this, browsers cannot draw a picture. */
const MOST = 16000;

/** Draws the same page on a canvas, twice as large so that small text stays sharp. */
export async function downloadPng(paper, name) {
  const root = await pageOf(paper);
  const width = paper.classList.contains("is-landscape") ? 1152 : 792; // the widest paper and what is around it
  const height = await heightOf(root, width);
  const scale = Math.min(SHARP, MOST / height);
  root.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  const picture = h("img", { alt: "" });
  picture.src = asDataUrl("image/svg+xml;charset=utf-8", `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">` +
    `<foreignObject width="${width}" height="${height}">${toHtml(root, true)}</foreignObject></svg>`);
  await picture.decode();
  const canvas = h("canvas", { width: width * scale, height: height * scale });
  canvas.getContext("2d").drawImage(picture, 0, 0);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The picture is empty.");
  const file = name + ".png";
  downloadFile(file, blob, "image/png");
  return file;
}
