import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { GUIDE, guideUrl } from "../src/shared/guide.js";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const filesIn = path => readdirSync(new URL(path, root), { recursive: true, withFileTypes: true }).filter(file => file.isFile() && /\.(js|html)$/.test(file.name))
  .map(file => readFileSync(`${file.parentPath ?? file.path}/${file.name}`, "utf8"));
const decode = text => text.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const pages = readdirSync(new URL("website/guide/", root)).filter(name => !name.startsWith("_")).map(name => name.replace(".html", ""));
const popup = read("src/popup/popup.html");

test("the guide has the ten pages of the plan", () => {
  assert.deepEqual(pages.sort(), ["calendar", "catalog", "classes", "exams", "plan", "results", "settings", "start", "web-pages", "week"]);
});

test("every info button has its text and a page in the guide", () => {
  // The page for the four imports sets its name when it opens.
  const imports = [...read("src/popup/views/from-ucam.js").matchAll(/ info: "([\w-]+)"/g)];
  assert.equal(imports.length, 4);
  const used = [...popup.matchAll(/data-info="([\w-]+)"/g), ...imports].map(match => match[1]);
  assert.deepEqual([...new Set(used)].sort(), Object.keys(GUIDE).sort());
  for (const [name, { title, text, page = name, part }] of Object.entries(GUIDE)) {
    assert.ok(title && text.length >= 1 && text.length <= 2, name);
    assert.ok(text.join(" ").length <= 260, `${name} is too long for a sheet`);
    assert.ok(existsSync(new URL(`website/guide/${page}.html`, root)), name);
    if (part) assert.match(read(`website/guide/${page}.html`), new RegExp(`id="${part}"`));
  }
  for (const [, name] of popup.matchAll(/data-guide-link="([\w-]+)"/g)) assert.ok(name === "index" || pages.includes(name), name);
});

// So that the copy can be reviewed without reading the code.
test("docs/INFO_COPY.md has every info text as it is in the extension", () => {
  const rows = read("docs/INFO_COPY.md").split(/\r?\n/).filter(line => line.startsWith("| `"));
  const copy = Object.fromEntries(rows.map(line => {
    const cells = line.split("|").map(cell => cell.trim());
    return [cells[1].replaceAll("`", ""), { title: cells[4], text: cells[5].split("<br>") }];
  }));
  assert.deepEqual(copy, Object.fromEntries(Object.entries(GUIDE).map(([name, { title, text }]) => [name, { title, text }])));
});

test("every text beside a form is one of the info sheets", () => {
  const used = [...popup.matchAll(/data-about="([\w-]+)"/g)].map(match => match[1]);
  assert.ok(used.length > 3);
  for (const name of used) assert.ok(GUIDE[name], name);
});

test("the links from UIU pages lead to a section of the guide", () => {
  for (const page of ["classes", "plan", "results", "exams"]) assert.match(read(`website/guide/${page}.html`), /<section id="problems">/);
  assert.match(read("website/guide/web-pages.html"), /<section id="alerts">/);
  assert.equal(guideUrl("classes", "problems"), "https://litch07.github.io/uiu-course-decoder/guide/classes.html#problems");
  assert.equal(guideUrl("index"), "https://litch07.github.io/uiu-course-decoder/guide/index.html");
});

// A name in <strong> is one of the extension. Names of other apps and websites stand in <b>.
test("every button and page the guide names exists in the extension", () => {
  // The published guide still uses these names for the import actions.
  const currentLabels = new Map([
    ["Save my classes", "Import classes"],
    ["Save my plan", "Import plan"],
    ["Save my results", "Import results"],
    ["Save my exams", "Import exams"],
    ["Paste my results", "Paste results"],
    ["Update from UCAM", "Import from UCAM"],
    ["Finish marking", "Done"],
    ["Revert to catalog", "Revert all overrides"],
    ["Use UCAM's slot", "Replace my slot with UCAM’s"]
  ]);
  const source = [...filesIn("src/popup/"), ...filesIn("src/shared/"), ...filesIn("src/content/"), ...filesIn("src/background/")]
    .filter(text => !text.includes("export const GUIDE")).join("\n").replace(/&amp;/g, "&");
  for (const page of pages) {
    for (const [, name] of read(`website/guide/${page}.html`).matchAll(/<strong>(.+?)<\/strong>/g)) {
      const text = (currentLabels.get(decode(name)) ?? decode(name)).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      assert.match(source, new RegExp(`[>"“\`]${text}`), `${page}: ${name}`);
    }
  }
});
