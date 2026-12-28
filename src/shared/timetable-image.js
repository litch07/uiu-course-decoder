// Where everything goes on the timetable image: a week as a grid, days across and hours down. Pure functions.
import { formatTime, WEEKDAYS } from "./time.js";
import { withLanes } from "./timetable.js";

/** Lock screens show the clock at the top and buttons at the bottom, so a phone image keeps those free. */
export const IMAGE_SHAPES = Object.freeze({
  phone: { width: 1080, height: 2340, top: 640, bottom: 210, side: 36, hours: 84, head: 74 },
  wide: { width: 1920, height: 1080, top: 130, bottom: 70, side: 48, hours: 100, head: 64 }
});

/**
 * { days: [{ day, x, width }], hours: [{ label, y }], blocks: [{ code, section, room, start, end, x, y, width, height }], grid }
 * Only days with classes get a column. Overlapping classes share its width. Null while no class times are known.
 */
export function imageLayout(courses, { width, height, top, bottom, side, hours, head }) {
  const meetings = Object.entries(courses).flatMap(([code, record]) => record.meetings
    .filter(meeting => meeting.day && meeting.start !== null).map(meeting => ({ code, section: record.section, ...meeting })));
  if (!meetings.length) return null;
  const from = Math.floor(Math.min(...meetings.map(({ start }) => start)) / 60) * 60;
  const until = Math.ceil(Math.max(...meetings.map(({ end }) => end)) / 60) * 60;
  const grid = { x: side + hours, y: top + head, width: width - 2 * side - hours, height: height - top - head - bottom };
  const y = minutes => grid.y + (minutes - from) / (until - from) * grid.height;
  const used = WEEKDAYS.filter(day => meetings.some(meeting => meeting.day === day));
  const column = grid.width / used.length;
  return {
    grid,
    days: used.map((day, index) => ({ day, x: grid.x + index * column, width: column })),
    hours: Array.from({ length: (until - from) / 60 }, (_, index) => ({ label: formatTime(from + index * 60).replace(":00", ""), y: y(from + index * 60) })),
    blocks: used.flatMap((day, index) => withLanes(meetings.filter(meeting => meeting.day === day).sort((a, b) => a.start - b.start || a.end - b.end))
      .map(({ lane, lanes, ...item }) => ({ ...item, x: grid.x + (index + lane / lanes) * column, y: y(item.start), width: column / lanes, height: y(item.end) - y(item.start) })))
  };
}

/**
 * A name on up to `most` lines no wider than `width`; `measure(text)` gives the width of a text. What does not fit ends with "…".
 * A single word that is too wide keeps its own line, and the drawing makes it smaller.
 */
export function wrapLines(text, measure, width, most) {
  const lines = [];
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const longer = lines.length ? lines.at(-1) + " " + word : word;
    if (lines.length && measure(longer) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  if (lines.length <= most) return lines;
  let last = lines[most - 1];
  while (last && measure(last + "…") > width) last = last.slice(0, -1);
  return most ? [...lines.slice(0, most - 1), last.trimEnd() + "…"] : [];
}
