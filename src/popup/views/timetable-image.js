// Saves the weekly timetable as a picture for a phone's lock screen or to share.
import { roomLabel } from "../../shared/course-records.js";
import { downloadFile } from "../../shared/download.js";
import { termName } from "../../shared/term.js";
import { formatTime } from "../../shared/time.js";
import { IMAGE_SHAPES, imageLayout } from "../../shared/timetable-image.js";
import { withoutClassTime } from "../../shared/timetable.js";
import { $, $$, plural } from "../dom.js";
import { courseName, state } from "../store.js";

const FONT = '"Segoe UI", system-ui, sans-serif';
/** Fill, edge and text for each course, in light and dark. */
const THEMES = {
  light: { page: "#fbf9f4", text: "#24221e", muted: "#6b665b", line: "#e3dfd4",
    courses: [["#fbe4da", "#b4502f"], ["#dcebfa", "#2d6cab"], ["#dff1e3", "#2f7d4a"], ["#f8ecc9", "#93700f"], ["#ece2f8", "#7650ad"], ["#d9f0f0", "#207c7d"], ["#fbdfe8", "#b03a63"], ["#e6e8d5", "#69721f"]] },
  dark: { page: "#171717", text: "#f1f1f1", muted: "#b0aca4", line: "#343434",
    courses: [["#43281e", "#e59270"], ["#1c3148", "#7db4ec"], ["#1c3725", "#7fcf98"], ["#3c3215", "#e0bd57"], ["#32264a", "#b99bec"], ["#163737", "#6fc9c9"], ["#44212e", "#ee8eb0"], ["#2f3218", "#c0c873"]] }
};

const picked = name => $(`input[name="${name}"]:checked`).value;

/** Draws text at the largest size up to `size` that fits. */
function fitText(context, text, x, y, width, size, weight, least = 14) {
  let now = size;
  do { context.font = `${weight} ${now}px ${FONT}`; } while (context.measureText(text).width > width && --now >= least);
  context.fillText(text, x, y, width);
}

function drawBlock(context, theme, { code, section, room, start, end, color, x, y, width, height }, big) {
  const [fill, edge] = theme.courses[color % theme.courses.length];
  const box = { x: x + 4, y: y + 3, width: width - 8, height: height - 6 };
  context.fillStyle = fill;
  context.beginPath();
  context.roundRect(box.x, box.y, box.width, box.height, 12);
  context.fill();
  context.fillStyle = edge;
  context.fillRect(box.x, box.y + 12, 6, box.height - 24);
  // The hours on the left say whether it is morning or afternoon.
  const time = [start, end].map(value => formatTime(value).replace(/ [AP]M$/, "")).join("–");
  const place = room ? roomLabel(room) : "";
  const lines = [
    [code + (section && big ? ` (${section})` : ""), 32, 700, theme.text],
    ...(big ? [[[place, time].filter(Boolean).join(" · "), 27, 600, edge], [courseName(code), 23, 400, theme.muted]]
      : [[place, 28, 600, edge], [time, 25, 500, theme.text], [section ? "Sec " + section : "", 24, 400, theme.muted]])
  ].filter(([text]) => text);
  let top = box.y + Math.min(16, box.height * 0.09);
  for (const [text, size, weight, style] of lines) {
    if (top + size * 1.2 > box.y + box.height) break;
    context.fillStyle = style;
    fitText(context, text, box.x + 16, top, box.width - 24, size, weight);
    top += size * 1.28;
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
  fitText(context, ["My classes", termName(state.records.term)].filter(Boolean).join(", "), size.side, size.top - 74, size.width - 2 * size.side, 44, 700);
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
  fitText(context, "UIU Course Decoder", size.width / 2, grid.y + grid.height + 22, size.width, 24, 400);
}

async function download() {
  const canvas = $("#imageCanvas");
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  const term = termName(state.records.term).toLowerCase().replace(/\s+/g, "-");
  downloadFile(["uiu-timetable", term].filter(Boolean).join("-") + ".png", blob, "image/png");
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
}
