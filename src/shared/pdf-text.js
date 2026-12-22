// Reads the text of simple PDFs, such as UCAM's registration PDF, with the position of every piece.
// It covers plain objects, Flate streams and single-byte fonts. Anything else gives no text, and the
// import view then offers copy and paste instead.

const LINE_TOLERANCE = 2;

/** Every byte becomes one character, so positions in the string are positions in the file. */
const latin = bytes => new TextDecoder("windows-1252").decode(bytes);

/** Object number -> { head, data }. `head` is the text before the stream, `data` the raw stream bytes or null. */
function readObjects(bytes) {
  const source = latin(bytes);
  const objects = new Map();
  const pattern = /(\d+)\s+\d+\s+obj\b/g;
  for (let match; (match = pattern.exec(source));) {
    const start = pattern.lastIndex;
    const end = source.indexOf("endobj", start);
    const keyword = source.slice(start, end < 0 ? undefined : end).search(/\bstream\r?\n/);
    if (keyword < 0) {
      objects.set(Number(match[1]), { head: source.slice(start, end < 0 ? undefined : end), data: null });
      continue;
    }
    const head = source.slice(start, start + keyword);
    const from = source.indexOf("\n", start + keyword) + 1;
    const length = Number(head.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)?.[1]);
    let to = from + length;
    if (!/^\s*endstream/.test(source.slice(to, to + 14))) to = source.indexOf("endstream", from);
    if (to < from) break;
    objects.set(Number(match[1]), { head, data: bytes.subarray(from, to) });
    pattern.lastIndex = to;
  }
  return objects;
}

/** The object numbers of the pages, in reading order. */
function pageNumbers(objects) {
  const pages = [];
  const seen = new Set();
  const visit = number => {
    const head = objects.get(number)?.head;
    if (!head || seen.has(number)) return;
    seen.add(number);
    if (/\/Type\s*\/Page\b/.test(head)) pages.push(number);
    else references(head.match(/\/Kids\s*\[([^\]]*)\]/)?.[1]).forEach(visit);
  };
  const catalog = [...objects.values()].find(object => /\/Type\s*\/Catalog\b/.test(object.head));
  references(catalog?.head.match(/\/Pages\s+(\d+\s+\d+\s+R)/)?.[1]).forEach(visit);
  return pages;
}

const references = text => [...(text ?? "").matchAll(/(\d+)\s+\d+\s+R/g)].map(match => Number(match[1]));

async function inflateRaw(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks = [];
  try {
    for (let part; !(part = await reader.read()).done;) chunks.push(part.value);
  } catch { /* extra bytes after the data end it with an error; the text before them is complete */ }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** The decoded stream, or null when it uses a filter other than Flate. */
async function streamText({ head, data }) {
  const filters = [...(head.match(/\/Filter\s*(\[[^\]]*\]|\/\w+)/)?.[1] ?? "").matchAll(/\/(\w+)/g)].map(match => match[1]);
  if (!filters.length) return latin(data);
  if (filters.length > 1 || filters[0] !== "FlateDecode") return null;
  // Two header bytes and a four byte checksum surround the raw data.
  return latin(await inflateRaw(data.subarray(2, -4)));
}

const ESCAPES = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" };

/** Reads "(text)" starting at `at`. Returns [text, end]. */
function readString(source, at) {
  let text = "";
  let depth = 1;
  let i = at + 1;
  for (; i < source.length; i++) {
    const char = source[i];
    if (char === "\\") {
      const octal = source.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0];
      if (octal) { text += latin(Uint8Array.of(parseInt(octal, 8) & 255)); i += octal.length; continue; }
      const next = source[++i];
      if (next === "\r" || next === "\n") { if (next === "\r" && source[i + 1] === "\n") i++; continue; }
      text += ESCAPES[next] ?? next ?? "";
      continue;
    }
    if (char === "(") depth++;
    if (char === ")" && !--depth) break;
    text += char;
  }
  return [text, i + 1];
}

/** Yields the operators of a content stream with their operands. */
function* operations(source) {
  const token = /[\s\0]+|%[^\r\n]*|\/[^\s()<>[\]{}/%]*|[-+.\d][-+.\deE]*|<<|>>|<([\da-fA-F\s]*)>|[[\]{}]|[A-Za-z'"][\w*'"]*|./gs;
  let operands = [];
  let array = null;
  const push = value => (array ?? operands).push(value);
  for (let match; (match = token.exec(source));) {
    const text = match[0];
    if (/^[\s\0%]/.test(text)) continue;
    if (text === "(") {
      const [value, end] = readString(source, match.index);
      push(value);
      token.lastIndex = end;
    } else if (match[1] !== undefined) {
      const hex = match[1].replace(/\s/g, "");
      push(latin(Uint8Array.from((hex + (hex.length % 2 ? "0" : "")).match(/../g) ?? [], pair => parseInt(pair, 16))));
    } else if (text === "[") array = [];
    else if (text === "]") { operands.push(array ?? []); array = null; }
    else if (/^[-+.\d]/.test(text)) push(Number(text) || 0);
    else if (/^[A-Za-z'"]/.test(text)) {
      yield [text, operands];
      operands = [];
      array = null;
      if (text === "ID") token.lastIndex = Math.max(token.lastIndex, source.indexOf("EI", token.lastIndex)); // picture data
    }
  }
}

const multiply = ([a, b, c, d, e, f], [g, h, i, j, k, l]) =>
  [a * g + b * i, a * h + b * j, c * g + d * i, c * h + d * j, e * g + f * i + k, e * h + f * j + l];

/** Every shown string: { x, y, width, text }. Widths are estimates, good enough to tell columns apart. */
function readItems(source) {
  const items = [];
  const stack = [];
  let state = { matrix: [1, 0, 0, 1, 0, 0], size: 1, leading: 0 };
  let line = [1, 0, 0, 1, 0, 0];
  let text = line;
  const move = (x, y) => { text = line = multiply([1, 0, 0, 1, x, y], line); };
  const show = value => {
    const [scale, , , , x, y] = multiply(text, state.matrix);
    const width = value.length * state.size * 0.5;
    if (value.trim()) items.push({ x, y, width: width * Math.abs(scale), text: value });
    text = multiply([1, 0, 0, 1, width, 0], text);
  };
  for (const [name, values] of operations(source)) {
    switch (name) {
      case "q": stack.push({ ...state }); break;
      case "Q": state = stack.pop() ?? state; break;
      case "cm": if (values.length === 6) state.matrix = multiply(values, state.matrix); break;
      case "BT": text = line = [1, 0, 0, 1, 0, 0]; break;
      case "Tf": state.size = values.at(-1) || state.size; break;
      case "TL": state.leading = values[0] || 0; break;
      case "Td": move(values[0], values[1]); break;
      case "TD": state.leading = -values[1]; move(values[0], values[1]); break;
      case "Tm": if (values.length === 6) text = line = values; break;
      case "T*": move(0, -state.leading); break;
      case "Tj": show(String(values[0] ?? "")); break;
      case "'": case '"': move(0, -state.leading); show(String(values.at(-1) ?? "")); break;
      // Numbers between the strings move them; a big gap is a space.
      case "TJ": show([values[0]].flat().map(value => typeof value === "string" ? value : value < -200 ? " " : "").join("")); break;
    }
  }
  return items;
}

/** Items on the same height, from top to bottom and left to right. */
function groupLines(items) {
  const lines = [];
  for (const item of items.slice().sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1);
    if (line && line[0].y - item.y <= LINE_TOLERANCE) line.push(item);
    else lines.push([item]);
  }
  for (const line of lines) line.sort((a, b) => a.x - b.x);
  return lines;
}

/** The lines of a PDF, page after page: [[{ x, y, width, text }]]. Empty when nothing could be read. */
export async function pdfLines(bytes) {
  if (!latin(bytes.subarray(0, 1024)).includes("%PDF-")) return [];
  const objects = readObjects(bytes);
  const lines = [];
  for (const number of pageNumbers(objects)) {
    const contents = objects.get(number).head.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/)?.[1];
    const parts = [];
    for (const reference of references(contents)) {
      const stream = objects.get(reference);
      if (stream?.data) parts.push(await streamText(stream) ?? "");
    }
    lines.push(...groupLines(readItems(parts.join("\n"))));
  }
  return lines;
}
