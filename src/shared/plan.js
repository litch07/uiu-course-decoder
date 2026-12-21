// My courses & exams: exam clashes, credits and the Markdown routine export. Pure functions.
import { normalizeCourse } from "./catalog.js";
import { formatSlotRange, slotRangesOverlap } from "./exam-slots.js";

/** Room up to 60 characters on one line; section like "A", "B2", "AA123" or "12345". Returns null when invalid. */
export function normalizeClassroom(room, section) {
  if (typeof room !== "string" || typeof section !== "string") return null;
  const cleanRoom = room.trim();
  const cleanSection = section.trim().toUpperCase();
  if (cleanRoom.length > 60 || /[\r\n]/.test(cleanRoom)) return null;
  if (cleanSection && !/^(?:[A-Z]{1,2}[0-9]{0,3}|[0-9]{1,5})$/.test(cleanSection)) return null;
  return { room: cleanRoom, section: cleanSection };
}

/** "Section A · Room 604" */
export function classroomLabel(classroom) {
  const room = classroom?.room;
  const roomText = room && (/^(?:room|lab)\b/i.test(room) ? room : "Room " + room);
  return [classroom?.section && "Section " + classroom.section, roomText].filter(Boolean).join(" · ");
}

export function slotTime(slot, times) {
  return Object.hasOwn(times, slot || "") ? formatSlotRange(times[slot]) : "";
}

/** "T2 (11:30 AM – 01:30 PM)", or "time not listed". */
export function slotLabel(slot, times) {
  const value = (slot || "").trim();
  if (!value || /^(n\/a|none|tba)$/i.test(value)) return "time not listed";
  const time = slotTime(value, times);
  return value + (time ? " (" + time + ")" : "");
}

/** "Data Structure (CSE 2215)" */
export function courseLabel(code, catalog) {
  const name = normalizeCourse(catalog[code]).name;
  return name ? name + " (" + code + ")" : code;
}

/** Days with more than one central exam: [{day, count, courses:[{code, slot, name}]}]. */
export function sameDayExams(plan, catalog) {
  const days = new Map();
  for (const code of new Set(plan)) {
    if (!Object.hasOwn(catalog, code)) continue;
    const { examDay, examSlot, name } = normalizeCourse(catalog[code]);
    if (!examDay || examDay === "In-Class") continue;
    if (!days.has(examDay)) days.set(examDay, []);
    days.get(examDay).push({ code, slot: examSlot || "TBA", name });
  }
  return [...days].filter(([, courses]) => courses.length > 1)
    .map(([day, courses]) => ({ day, count: courses.length, courses }));
}

/** Exams whose times overlap: [{day, slots:[...], courses:[...]}]. */
export function examClashes(plan, catalog, times) {
  const clashes = [];
  for (const { day, courses } of sameDayExams(plan, catalog)) {
    const bySlot = new Map();
    for (const { code, slot } of courses) {
      if (!Object.hasOwn(times, slot)) continue;
      if (!bySlot.has(slot)) bySlot.set(slot, []);
      bySlot.get(slot).push(code);
    }
    const slots = [...bySlot.keys()].sort();
    slots.forEach((slot, index) => {
      const codes = bySlot.get(slot);
      if (codes.length > 1) clashes.push({ day, slots: [slot], courses: codes });
      for (const other of slots.slice(index + 1)) {
        if (slotRangesOverlap(times[slot], times[other])) {
          clashes.push({ day, slots: [slot, other], courses: [...codes, ...bySlot.get(other)] });
        }
      }
    });
  }
  return clashes;
}

/** Other planned exams on the same day as `code`, and which of them overlap in time. */
export function examOverlap(code, plan, catalog, times) {
  const { examDay: day, examSlot: slot } = normalizeCourse(catalog[code]);
  if (!day || day === "In-Class") return null;
  const others = [...new Set(plan)].filter(other => other !== code && normalizeCourse(catalog[other]).examDay === day);
  if (!others.length) return null;
  const conflicts = others.filter(other => slotRangesOverlap(times[slot], times[normalizeCourse(catalog[other]).examSlot]));
  return { day, slot, others, conflicts };
}

/** Notice shown on a planned course's details page, or null. */
export function examNotice(code, plan, catalog, times) {
  const overlap = examOverlap(code, plan, catalog, times);
  if (!overlap) return null;
  const { day, slot, others, conflicts } = overlap;
  if (conflicts.length) {
    return {
      kind: "danger",
      text: "Exam time conflict on " + day + ", " + slotLabel(slot, times) + ". This exam overlaps with " +
        conflicts.map(other => courseLabel(other, catalog)).join("; ") +
        ". Remove or replace conflicting courses in My Courses, then check your plan again."
    };
  }
  const exams = others.map(other => courseLabel(other, catalog) + " — " + slotLabel(normalizeCourse(catalog[other]).examSlot, times));
  return {
    kind: "warning",
    text: "You have " + (others.length + 1) + " exams on " + day + ". " +
      (others.length === 1 ? "Other exam: " : "Other exams: ") + exams.join("; ") + ". Plan your preparation for this day."
  };
}

/** {total, missing, label} where label reads "13.0 credits" or "10.0 known credits · 1 missing". */
export function creditSummary(plan, catalog) {
  const codes = [...new Set(plan)];
  const credits = codes.map(code => normalizeCourse(catalog[code]).credits);
  const total = credits.reduce((sum, value) => sum + (value ?? 0), 0);
  const missing = credits.filter(value => value === null).length;
  return { total, missing, label: total.toFixed(1) + (missing ? " known credits · " + missing + " missing" : " credits") };
}

const compareDays = (a, b) => a.localeCompare(b, undefined, { numeric: true });

/** Short and full text for the Home card badges. */
export function homeExamSummary(clashes, sameDay) {
  const slotsByDay = new Map();
  for (const clash of clashes) {
    if (!slotsByDay.has(clash.day)) slotsByDay.set(clash.day, new Set());
    clash.slots.forEach(slot => slotsByDay.get(clash.day).add(slot));
  }
  const conflictParts = [...slotsByDay].sort((a, b) => compareDays(a[0], b[0]))
    .map(([day, slots]) => day + " (" + [...slots].sort(compareDays).join(", ") + ")");
  const dayParts = sameDay.slice().sort((a, b) => compareDays(a.day, b.day)).map(day => day.count + " exams on " + day.day);
  const compact = (parts, prefix) => parts.length ? {
    label: prefix + parts.slice(0, 2).join("; ") +
      (parts.length > 2 ? " · +" + (parts.length - 2) + (parts.length === 3 ? " more day" : " more days") : ""),
    full: prefix + parts.join("; ")
  } : null;
  return {
    conflicts: compact(conflictParts, clashes.length === 1 ? "Time conflict: " : "Time conflicts: "),
    sameDay: compact(dayParts, "")
  };
}

const dayOrder = day => day.startsWith("Day ") ? Number(day.slice(4))
  : day === "In-Class" ? Number.MAX_SAFE_INTEGER - 1 : Number.MAX_SAFE_INTEGER;

/** Planned courses grouped by exam day, in routine order. */
export function routineGroups(plan, catalog) {
  const rows = plan.map(code => ({ code, ...normalizeCourse(catalog[code]) }))
    .sort((a, b) => dayOrder(a.examDay) - dayOrder(b.examDay) ||
      (a.examSlot || "Z").localeCompare(b.examSlot || "Z") || a.code.localeCompare(b.code, undefined, { numeric: true }));
  const groups = [];
  for (const row of rows) {
    if (groups.at(-1)?.day !== row.examDay) groups.push({ day: row.examDay, courses: [] });
    groups.at(-1).courses.push(row);
  }
  return groups;
}

export const dateStamp = (date = new Date()) =>
  date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");

/** The exam routine as a Markdown document. */
export function routineMarkdown(plan, catalog, times, now = new Date()) {
  const clashes = examClashes(plan, catalog, times);
  const sameDay = sameDayExams(plan, catalog);
  const status = clashes.length ? clashes.length + " exam time conflict" + (clashes.length > 1 ? "s" : "") + " detected"
    : sameDay.length ? sameDay.length + " day" + (sameDay.length > 1 ? "s" : "") + " with multiple exams"
      : "No time conflicts found in the available routine";
  const time = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  const lines = [
    "# UIU Course Schedule & Exam Routine", "",
    "> **Generated:** " + dateStamp(now) + " at " + time,
    "> **Summary:** " + plan.length + " selected course" + (plan.length !== 1 ? "s" : "") + " • " + creditSummary(plan, catalog).label,
    "> **Exam Status:** " + status,
    "> Recheck the latest exam dates and times in UCAM before finalizing your plan. Your selections are saved only on this device. You can remove or replace courses here without changing your UCAM registration.",
    "", "---", "", "## My courses", "",
    "| Course Code | Course Title | Credits | Exam Day | Exam Slot | Scheduled Time | Prerequisites |",
    "|:---|:---|:---:|:---:|:---:|:---|:---|"
  ];
  if (!plan.length) lines.push("| — | No courses added | — | — | — | — | — |");
  for (const code of plan) {
    const course = normalizeCourse(catalog[code]);
    const inClass = course.examDay === "In-Class";
    const timeText = inClass ? "In-Class Evaluation" : course.examSlot ? slotTime(course.examSlot, times) || course.examSlot : "Pending / TBA";
    lines.push("| **" + code + "** | " + (course.name || "Course").replace(/\|/g, "\\|") + " | " +
      (course.credits !== null ? course.credits.toFixed(1) + " Cr" : "Not listed") + " | " +
      (inClass ? "In-Class" : course.examDay || "TBA") + " | " + (inClass ? "N/A" : course.examSlot || "TBA") + " | " +
      timeText + " | " + (course.prerequisites.length ? course.prerequisites.join(", ") : "Not listed") + " |");
  }
  lines.push("", "---", "", "## Exam slot times", "", "Times use the exam slot settings on this device.", "",
    "| Slot | Time |", "|:---|:---|");
  for (const slot of Object.keys(times)) lines.push("| **" + slot + "** | " + slotTime(slot, times) + " |");
  lines.push("", "---", "", "## ⚠️ Exam Conflict & Schedule Analysis", "");
  if (!clashes.length && !sameDay.length) {
    lines.push("- **Direct Clashes:** None detected.", "- **Same-Day Exams:** None detected.", "",
      "No conflicts were found in the available exam routine. Exams with missing times or in-class evaluations are not checked for time conflicts.");
  } else {
    if (clashes.length) {
      lines.push("### Exam time conflicts");
      for (const clash of clashes) {
        lines.push("- **" + clash.day + " (" + clash.slots.map(slot => slotLabel(slot, times)).join(" / ") + "):** " +
          clash.courses.map(code => courseLabel(code, catalog)).join("; "));
      }
      lines.push("", "> **Planning suggestion:** Remove or replace conflicting courses in My Courses, then check your plan again.", "");
    }
    if (sameDay.length) {
      lines.push("### ⚠️ Multiple Exams on the Same Day");
      for (const day of sameDay) {
        lines.push("- **" + day.day + ":** " + day.count + " exams scheduled (" +
          day.courses.map(c => "**" + courseLabel(c.code, catalog) + "** · " + slotLabel(c.slot, times)).join(", ") + ")");
      }
      lines.push("");
    }
  }
  lines.push("", "---", "*Exported via [UIU Course Code Decoder](https://github.com/litch07/uiu-course-decoder)*", "");
  return lines.join("\n");
}
