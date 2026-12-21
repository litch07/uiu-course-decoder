// Exam slot times (T1, T2, T3). Students can adjust them in Settings.

export const DEFAULT_EXAM_SLOT_TIMES = Object.freeze({
  T1: Object.freeze({ start: "09:00", end: "11:00" }),
  T2: Object.freeze({ start: "11:30", end: "13:30" }),
  T3: Object.freeze({ start: "14:00", end: "16:00" })
});

const TIME = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

export function isValidSlotRange(range) {
  return typeof range?.start === "string" && typeof range.end === "string" &&
    TIME.test(range.start) && TIME.test(range.end) && range.start < range.end;
}

/** Saved times with any missing or invalid slot replaced by its default. */
export function normalizeSlotTimes(times) {
  return Object.fromEntries(Object.entries(DEFAULT_EXAM_SLOT_TIMES).map(([slot, fallback]) => {
    const { start, end } = isValidSlotRange(times?.[slot]) ? times[slot] : fallback;
    return [slot, { start, end }];
  }));
}

function clock(time) {
  const [hours, minutes] = time.split(":");
  return String(Number(hours) % 12 || 12).padStart(2, "0") + ":" + minutes + (Number(hours) < 12 ? " AM" : " PM");
}

/** {start:"14:00", end:"16:00"} -> "02:00 PM – 04:00 PM" */
export function formatSlotRange({ start, end }) {
  return clock(start) + " – " + clock(end);
}

/** Touching ranges (one ends when the other starts) do not overlap. */
export function slotRangesOverlap(a, b) {
  return !!a && !!b && a.start < b.end && b.start < a.end;
}
