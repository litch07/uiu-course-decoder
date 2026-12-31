import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { createCatalogService } from "../src/background/catalog-service.js";
import { createDataUpdates } from "../src/background/data-updates.js";
import { sha256 } from "../src/shared/data-feed.js";
import { readCalendarText } from "../scripts/calendar-text.js";

export const fixture = name => readFileSync(new URL("fixtures/" + name, import.meta.url), "utf8");

/** UIU's Fall 2026 undergraduate calendar. Kept here because the calendars in data/ are deleted when they are over. */
export const fallCalendar = () => readCalendarText(fixture("calendar-263-ug.txt"), { term: "263", audience: "ug", source: "x" }).calendar;

/** In-memory chrome.storage.local. Returns the storage, its state and every write. */
export function testStorage(initial = {}) {
  const state = structuredClone(initial);
  const writes = [];
  const storage = {
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      return structuredClone(Object.fromEntries(list.filter(key => key in state).map(key => [key, state[key]])));
    },
    async set(values) { writes.push(structuredClone(values)); Object.assign(state, structuredClone(values)); },
    async remove(keys) { for (const key of [].concat(keys)) delete state[key]; }
  };
  return { storage, state, writes };
}

/** Stands in for GitHub: publish() makes a catalog, calendars by path and their data list available, files can be changed directly. */
export function testRemote() {
  const files = {};
  const requests = [];
  return {
    files, requests,
    async publish(catalog, { announcement = null, calendars = {}, ...more } = {}) {
      const listed = {};
      for (const [path, value] of Object.entries({ "courses.json": catalog, ...calendars })) {
        files[path] = JSON.stringify(value);
        const bytes = new TextEncoder().encode(files[path]);
        listed[path] = { sha256: await sha256(bytes), bytes: bytes.length };
      }
      files["data/meta.json"] = JSON.stringify({
        schema: 1, updated: "2027-01-10", term: "271", announcement,
        files: listed, ...more
      });
    },
    async fetchBytes(path) {
      requests.push(path);
      if (!(path in files)) throw new Error("HTTP 404");
      return new TextEncoder().encode(files[path]);
    }
  };
}

/** The catalog and update services on in-memory storage. packaged: the data files shipped with the extension, by path. */
export function testService(initial = {}, { bundled = {}, packaged = {}, aliases = {}, now = () => 1000 } = {}) {
  const { storage, state, writes } = testStorage(initial);
  const remote = testRemote();
  const files = { "data/meta.json": JSON.stringify({ schema: 1, updated: "2026-01-01", term: "263", files: {} }), ...packaged };
  const session = testStorage();
  const service = createCatalogService({ storage, session: session.storage, loadBundled: async () => structuredClone(bundled), loadAliases: async () => aliases, now, log: {} });
  const updates = createDataUpdates({ storage, catalog: service, loadPackaged: async path => files[path], fetchBytes: remote.fetchBytes, now, log: {} });
  const send = message => [service, updates].find(item => item.handles(message.type)).handle(message);
  return { service, updates, remote, state, session: session.state, writes, send };
}

/**
 * A page from a fixture with the few DOM parts the readers use. `read` collects the text of every cell and label that was looked at.
 */
export function fakePage(html, href = "https://ucam.uiu.ac.bd/") {
  const read = [];
  const text = value => ({ nodeType: 3, nodeName: "#text", get nodeValue() { read.push(value); return value; } });
  const cell = ([, tag, inner]) => ({ nodeType: 1, nodeName: tag.toUpperCase(), tagName: tag.toUpperCase(), dataset: {},
    childNodes: inner.split(/(<br>)/).map(part => part === "<br>" ? { nodeType: 1, nodeName: "BR" } : text(part.replace(/<[^>]+>/g, ""))) });
  const row = ([, attributes, inner]) => ({ title: attributes.match(/title="(.*?)"/)?.[1] ?? "", parentElement: { tagName: "TBODY" },
    cells: [...inner.matchAll(/<(t[hd])\b[^>]*>([\s\S]*?)<\/\1>/g)].map(cell) });
  const tables = [...html.matchAll(/<table([^>]*)>([\s\S]*?)<\/table>/g)].map(([, attributes, inner]) => ({
    id: attributes.match(/\bid="(.*?)"/)?.[1] ?? "", querySelector: () => null, rows: [...inner.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/g)].map(row) }));
  const labels = [...html.matchAll(/<(span|p)\b([^>]*)>(.*?)<\/\1>/g)].map(([, , attributes, inner]) =>
    ({ id: attributes.match(/\bid="(.*?)"/)?.[1] ?? "", get textContent() { read.push(inner); return inner; } }));
  // The value of a box is looked at like the text of a label. What the box is for is not.
  const inputs = [...html.matchAll(/<input\b[^>]*>/g)].map(([tag]) =>
    ({ id: tag.match(/\bid="(.*?)"/)?.[1] ?? "", get value() { const value = tag.match(/value="(.*?)"/)?.[1] ?? ""; read.push(value); return value; } }));
  return {
    read,
    doc: {
      location: { href }, querySelector: () => null, querySelectorAll: selector => selector === "table" ? tables : labels,
      getElementById: id => [...tables, ...labels, ...inputs].find(item => item.id === id) ?? null
    }
  };
}

const COLUMNS = { head: 17, code: 89, title: 144, credits: 281, section: 302, day: 322, time: 377, room: 448, amount: 499, discount: 536 };
const HEADERS = { head: "Head", code: "CourseID", title: "Course Title", credits: "Cr.", section: "Sec.", day: "Day", time: "Time",
  room: "Room", amount: "Amount", discount: "Discount" };
const ROWS = [
  { head: "Tuition Fee", code: "CSE 1111", title: "Structured Programming Language", credits: "3.00", section: "A", day: "Sat", time: "08:30:AM - 09:50:AM", room: "305", amount: "10,500", discount: " " },
  { day: "Tue", time: "08:30:AM - 09:50:AM", room: "305" },
  { day: "Wed", time: "08:30:AM - 09:50:AM", room: "0410 (Lab)" },
  { head: "Tuition Fee", code: "MATH 1151", title: "Fundamental Calculus", credits: "3.00", section: "C", day: "Sat", time: "11:11:AM - 12:30:PM", room: "602", amount: "10,500", discount: "-5,250" },
  { day: "Tue", time: "11:11:AM - 12:30:PM", room: "602" },
  { head: "Tuition Fee", code: "CSE 4000A", title: "Final Year Design Project I", credits: "2.00", section: "X", amount: "7,000" },
  { head: "Trimester Fee/" }, { head: "Semester Fee", amount: "6,500" }, { head: "Late Registration Fee", amount: "500" },
  { time: "Total :", amount: "29,250" }, { time: "Grand Total :", amount: "29,250" }
];

/**
 * A made-up registration PDF with the layout UCAM uses: positioned text in a compressed page.
 * `columns` moves columns, `rows` replaces the table.
 */
export function registrationPdf({ columns = {}, rows = ROWS, title = "Registration of Fall 2026" } = {}) {
  const at = { ...COLUMNS, ...columns };
  // Data sits a little off its header, as in the real file.
  const offset = { credits: -2, section: 5, time: -32, room: 5 };
  const escape = text => text.replace(/[\\()]/g, "\\$&");
  const show = (x, y, text) => `q 0 0 595 842 re W n BT /F1 9.999 Tf 0 0 0 rg 400 TL ${x} ${y} Td (${escape(text)}) Tj T* ET Q\n`;
  let page = "q 60 0 0 60 20 740 cm /I1 Do Q\n" + show(200, 700, title);
  for (const [key, text] of Object.entries(HEADERS)) page += show(at[key], 459, text);
  rows.forEach((row, index) => {
    for (const [key, text] of Object.entries(row)) page += show(at[key] + (offset[key] ?? 0), 440 - index * 13.5, text);
  });
  const stream = deflateSync(page);
  const head = `%PDF-1.3
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>
endobj
4 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>
endobj
5 0 obj
<< /Length ${stream.length} /Filter /FlateDecode >>
stream
`;
  return new Uint8Array(Buffer.concat([Buffer.from(head, "latin1"), stream, Buffer.from("\nendstream\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n")]));
}
