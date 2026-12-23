// The text of table cells as the website wrote it, without the names and marks this extension adds.

function readText(node) {
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeName === "BR") return "\n";
  if (node.hasAttribute?.("data-cce-done")) return node.dataset.cceOriginal || node.dataset.cceMatch || "";
  if (node.className?.toString().startsWith("cce-")) return "";
  return [...node.childNodes].map(readText).join("");
}

/** The cell's text on one line. */
export const cellText = cell => readText(cell).replace(/\s+/g, " ").trim();

/** The cell's lines, split where the page has a line break. */
export const cellLines = cell => [...cell.childNodes].map(node => node.nodeName === "BR" ? "\n" : readText(node).replace(/[^\S\n]+/g, " "))
  .join("").split("\n").map(line => line.trim()).filter(Boolean);
