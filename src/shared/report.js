// GitHub issue drafts for catalog corrections and additions. Opening a draft submits nothing.
import { normalizeCatalog } from "./catalog.js";

export const REPOSITORY = "https://github.com/litch07/uiu-course-decoder";

// Keep course text on one Markdown line, so input cannot start new sections.
const clean = value => String(value ?? "").replace(/[\r\n]+/g, " ").replace(/([\\`*_{}[\]<>|])/g, "\\$1").trim();
const oneLine = value => String(value ?? "").replace(/[\r\n]+/g, " ").trim();

function examText(record) {
  const day = String(record.examDay || "").trim();
  const slot = String(record.examSlot || "").trim();
  if (/^in-class$/i.test(day)) return "In-class evaluation";
  if (!day && !slot) return "Not listed";
  const number = day.match(/^(?:day\s*|d)(\d+)$/i);
  return [number ? "Day " + number[1] : day, slot].filter(Boolean).join(" · ");
}

/** Comparable fields for an update draft. */
function reportFields(value) {
  const item = typeof value === "string" ? { name: value } : (value || {});
  const dayText = String(item.examDay || "").trim();
  const dayNumber = dayText.match(/^(?:day\s*|d)?(\d+)$/i);
  const inClass = /^in-class$/i.test(dayText);
  const codes = Array.isArray(item.prerequisites)
    ? [...new Set(item.prerequisites.map(v => String(v).trim().toUpperCase()).filter(Boolean))].sort() : [];
  const credits = Number(item.credits);
  return [
    ["Course name", String(item.name || "").trim()],
    ["Credits", Number.isFinite(credits) && credits > 0 ? String(credits) : ""],
    ["Exam day", dayNumber ? "Day " + Number(dayNumber[1]) : inClass ? "In-class evaluation" : dayText],
    ["Exam slot", inClass ? "" : String(item.examSlot || "").trim().toUpperCase()],
    ["Prerequisites", codes.length === 1 && codes[0] === "NONE" ? "No prerequisites" : codes.join(", ")],
    ["Prerequisite note", String(item.prerequisiteNote || "").trim()]
  ];
}

/**
 * kind: "correction" (catalog course), "update" (edited course, compared with `baseline`),
 * "addition" (course added on this device) or "missing" (blank missing-course form).
 */
export function buildCourseReport(kind, code = "", course = null, baseline = null) {
  const addition = kind === "addition" || kind === "missing";
  const record = typeof course === "string" ? { name: course } : (course || {});
  const title = kind === "missing" ? "[Missing course] Enter course code and name"
    : `[${addition ? "Course addition" : "Course correction"}] ${oneLine(code) || "Enter course code"}` +
      (oneLine(record.name) ? " — " + oneLine(record.name) : "");
  const lines = [];
  if (kind === "update") {
    const before = reportFields(baseline);
    const after = reportFields(record);
    const changes = after.filter((field, index) => baseline === null || field[1] !== before[index][1]);
    lines.push("## Course", "", "- **Course code:** " + (clean(code) || "Enter course code"),
      "- **Course name:** " + (clean(record.name) || "Not listed"), "", "## Proposed changes", "");
    if (baseline === null) lines.push("Current catalog details are not available for comparison.", "");
    if (changes.length) {
      lines.push("| Field | Current catalog | Your proposed change |", "| --- | --- | --- |");
      for (const [label, value] of changes) {
        const previous = before.find(field => field[0] === label)[1];
        lines.push("| " + label + " | " + (baseline === null ? "Not available" : clean(previous) || "Not listed") +
          " | " + (clean(value) || "Not listed") + " |");
      }
    } else {
      lines.push("Your saved details already match the current shared catalog. No field changes were found.");
    }
    lines.push("", "## Reason for change", "", "Explain why these changes are needed.");
  } else {
    const prereqs = Array.isArray(record.prerequisites) ? record.prerequisites.filter(Boolean) : [];
    lines.push("## Course details", "",
      "- **Course code:** " + (clean(code) || (kind === "missing" ? "Enter the full course code (format: `CSE 1110`)" : "Enter course code")),
      "- **Course name:** " + (clean(record.name) || "Enter course name"),
      "- **Credits:** " + (clean(record.credits) || "Not listed"),
      "- **Exam routine:** " + clean(examText(record)),
      "- **Prerequisites:** " + clean(prereqs.length ? prereqs.join(", ") : "Not listed"));
    if (record.prerequisiteNote) lines.push("- **Prerequisite note:** " + clean(record.prerequisiteNote));
    if (addition) lines.push("- **Department / program:** Enter department or program");
    else lines.push("", "## What needs changing?", "", "Describe the incorrect or missing information.",
      "", "## Proposed correction", "", "Enter the correct details, if known.");
  }
  lines.push("", "## Source", "", "Add an official syllabus, routine, or UCAM reference. For exam updates, include the trimester/year and routine date.",
    "", "Remove student IDs and other personal information from any screenshots before attaching them.",
    "", "---", "Prepared with UIU Course Code Decoder for the community-maintained catalog.");
  return { title, body: lines.join("\n"), labels: addition ? "course-addition" : "data-correction" };
}

export function reportUrl(report) {
  return REPOSITORY + "/issues/new?title=" + encodeURIComponent(report.title) +
    "&body=" + encodeURIComponent(report.body) + "&labels=" + encodeURIComponent(report.labels);
}

/** The shared catalog's version of a course (bundled, then remote), before local edits. */
export function sharedBaseline(code, bundled, remote) {
  const base = normalizeCatalog(bundled)[code];
  const update = normalizeCatalog(remote)[code];
  if (!base && !update) return null;
  const record = typeof base === "string" ? { name: base } : (base || {});
  return typeof update === "string" ? { ...record, name: update } : { ...record, ...(update || {}) };
}
