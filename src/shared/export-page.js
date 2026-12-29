// The pages to print as a file of their own. Pure functions; ui/export-page.js builds the page.
const escape = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const VOID = new Set(["img", "meta", "br"]);

/**
 * An element as HTML text. Every text and attribute is escaped, so what a student typed stays text.
 * The text of a <style> is written as it is in a file, and escaped with isXml, for the picture: there the same text is read as XML.
 */
export function toHtml(node, isXml = false) {
  if (node.nodeType === 3) return escape(node.data);
  if (node.nodeType !== 1) return "";
  const name = node.localName;
  const attributes = [...node.attributes].map(({ name: key, value }) => ` ${key}="${escape(value).replace(/"/g, "&quot;")}"`).join("");
  if (VOID.has(name)) return `<${name}${attributes} />`;
  const inside = name === "style" && !isXml ? node.textContent.replace(/<\/style/gi, "") : [...node.childNodes].map(child => toHtml(child, isXml)).join("");
  return `<${name}${attributes}>${inside}</${name}>`;
}

/** Styles with the light one of every light-dark(light, dark), so a file is light everywhere, also in browsers that do not know it. */
export function lightOnly(css) {
  const START = "light-dark(";
  let out = "";
  for (let at = 0; ;) {
    const start = css.indexOf(START, at);
    if (start < 0) return out + css.slice(at);
    let depth = 1, comma = 0, end = start + START.length;
    for (; depth && end < css.length; end++) {
      if (css[end] === "(") depth++;
      else if (css[end] === ")") depth--;
      else if (css[end] === "," && depth === 1 && !comma) comma = end;
    }
    out += css.slice(at, start) + css.slice(start + START.length, comma || end - 1).trim();
    at = end;
  }
}

/** "uiu-week-2026-12-29", "uiu-routine-fall-2026", "uiu-exams-midterm-fall-2026", "uiu-calendar-fall-2026" or "uiu-advising-sheet-spring-2027". page: "print-week"; term: "Fall 2026"; kind: of the exams */
export function exportName(page, { date = "", term = "", kind = "" }) {
  const about = page === "print-week" ? [date] : [kind === "exam" ? "" : kind, term.toLowerCase()];
  return ["uiu", page.replace("print-", ""), ...about].filter(Boolean).join("-").replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""); // a typed trimester can end in a sign
}
