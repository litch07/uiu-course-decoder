// Saves the weekly timetable as a picture for a phone's lock screen or to share.
import { roomLabel } from "../../shared/course-records.js";
import { downloadFile } from "../../shared/download.js";
import { termName } from "../../shared/term.js";
import { clockRange } from "../../shared/time.js";
import { IMAGE_SHAPES, imageLayout, wrapLines } from "../../shared/timetable-image.js";
import { withoutClassTime } from "../../shared/timetable.js";
import { $, $$, plural } from "../dom.js";
import { goOnce } from "../router.js";
import { courseName, state } from "../store.js";

const FONT = '"Segoe UI", system-ui, sans-serif';
/** The colours of the extension, see tokens.css. Every class looks the same; its name tells which it is. */
const THEMES = {
  light: { page: "#faf9f5", text: "#24221e", muted: "#68645a", line: "#e3dfd4", fill: "#f7e7df", edge: "#a8492c" },
  dark: { page: "#191919", text: "#efefef", muted: "#b7b7b7", line: "#363636", fill: "#302621", edge: "#dc8966" }
};

const picked = name => $(`input[name="${name}"]:checked`).value;

/** Draws text at the largest size up to `size` that fits. */
function fitText(context, text, x, y, width, size, weight, least = 14) {
  let now = size;
  do { context.font = `${weight} ${now}px ${FONT}`; } while (context.measureText(text).width > width && --now >= least);
  context.fillText(text, x, y, width);
}

/** The name of the course first, on as many lines as the box has room for, then its code, room and time. */
function drawBlock(context, theme, { code, section, room, start, end, x, y, width, height }, big) {
  const box = { x: x + 4, y: y + 3, width: width - 8, height: height - 6 };
  context.fillStyle = theme.fill;
  context.beginPath();
  context.roundRect(box.x, box.y, box.width, box.height, 12);
  context.fill();
  context.fillStyle = theme.edge;
  context.fillRect(box.x, box.y + 12, 6, box.height - 24);
  const time = clockRange(start, end);
  const place = room ? roomLabel(room) : "";
  const facts = (big ? [[[code, section && "Sec " + section].filter(Boolean).join(" · "), 20, 400, theme.muted], [[place, time].filter(Boolean).join(" · "), 22, 600, theme.text]]
    : [[code, 24, 400, theme.muted], [place, 27, 600, theme.text], [time, 23, 400, theme.text], [section ? "Sec " + section : "", 22, 400, theme.muted]])
    .filter(([text]) => text);
  const step = big ? 1.2 : 1.22, textWidth = box.width - 24;
  let top = box.y + Math.min(14, box.height * 0.08);
  const bottom = box.y + box.height;
  // The name leaves room for the code and the room below it. A smaller size is used when it would be cut short.
  const below = facts.slice(0, 2).reduce((sum, [, factSize], index) => sum + factSize * (index ? 1 : step), 0);
  const name = courseName(code);
  let size, names = [];
  for (size of big ? [28, 24] : [27, 23]) {
    if (!name) break;
    context.font = `700 ${size}px ${FONT}`;
    const fit = Math.floor((bottom - top - below) / (size * step));
    names = wrapLines(name, text => context.measureText(text).width, textWidth, Math.min(Math.max(fit, 1), 4));
    if (!names.at(-1)?.endsWith("…")) break;
  }
  const lines = [...names.map(text => [text, size, 700, theme.text]), ...facts];
  for (const [text, lineSize, weight, style] of lines) {
    if (top + lineSize > bottom) break;
    context.fillStyle = style;
    fitText(context, text, box.x + 16, top, textWidth, lineSize, weight);
    top += lineSize * step;
  }
}

function draw() {
  const shape = picked("imageShape");
  const size = IMAGE_SHAPES[shape];
  const theme = THEMES[picked("imageTheme")];
  const layout = imageLayout(state.records.courses, size);
  const left = withoutClassTime(state.records.courses).length;
  $("#imageHint").textContent = [shape === "phone" && "The space at the top is for the lock screen clock.",
    left && `${plural(left, "course")} without a class time ${left === 1 ? "is" : "are"} not in it.`].filter(Boolean).join(" ");
  $("#imageEmpty").hidden = !!layout;
  $("#imageReady").hidden = !layout;
  if (!layout) return;
  const canvas = $("#imageCanvas");
  Object.assign(canvas, { width: size.width, height: size.height });
  canvas.dataset.shape = shape;
  const context = canvas.getContext("2d");
  context.textBaseline = "top";
  context.fillStyle = theme.page;
  context.fillRect(0, 0, size.width, size.height);

  context.fillStyle = theme.text;
  fitText(context, ["Class routine", termName(state.records.term)].filter(Boolean).join(", "), size.side, size.top - 74, size.width - 2 * size.side, 44, 700);
  const { grid } = layout;
  context.strokeStyle = theme.line;
  context.lineWidth = 2;
  for (const { label, y } of layout.hours) {
    context.beginPath();
    context.moveTo(grid.x, y);
    context.lineTo(grid.x + grid.width, y);
    context.stroke();
    context.fillStyle = theme.muted;
    fitText(context, label, size.side, y - 13, size.hours - 12, 24, 500);
  }
  context.textAlign = "center";
  context.fillStyle = theme.text;
  for (const { day, x, width } of layout.days) fitText(context, day, x + width / 2, grid.y - 48, width, 32, 700);
  context.textAlign = "left";
  for (const block of layout.blocks) drawBlock(context, theme, block, shape === "wide");

  context.textAlign = "center";
  context.fillStyle = theme.muted;
  fitText(context, "UIU Course Code Decoder", size.width / 2, grid.y + grid.height + 22, size.width, 24, 400);
}

async function download() {
  const canvas = $("#imageCanvas");
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  const term = termName(state.records.term).toLowerCase().replace(/\s+/g, "-");
  downloadFile(["uiu-routine-image", term].filter(Boolean).join("-") + ".png", blob, "image/png");
}

export const timetableImage = {
  enter() {
    const dark = state.theme === "dark" || (state.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    $(`input[name="imageTheme"][value="${dark ? "dark" : "light"}"]`).checked = true;
    draw();
  },
  refresh() { draw(); }
};

export function setupTimetableImage() {
  for (const input of $$('input[name="imageShape"], input[name="imageTheme"]')) input.addEventListener("change", draw);
  $("#imageDownload").addEventListener("click", download);
  $("#imagePrint").addEventListener("click", () => goOnce("print-routine"));
}
