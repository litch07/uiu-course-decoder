// Shared full-code identity, catalog validation, merge and prerequisite graph. Offline and DOM-free.
(function (root) {
  "use strict";
  const codePattern = /^[A-Z]+ [0-9]+[A-Z]*$/;
  const defaultExamSlotTimes = Object.freeze({
    T1: Object.freeze({ start: "09:00", end: "11:00" }),
    T2: Object.freeze({ start: "11:30", end: "13:30" }),
    T3: Object.freeze({ start: "14:00", end: "16:00" })
  });
  const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

  function isValidExamSlotRange(range) {
    return typeof range?.start === "string" && typeof range.end === "string" &&
      timePattern.test(range.start) && timePattern.test(range.end) && range.start < range.end;
  }

  function normalizeExamSlotTimes(times) {
    return Object.fromEntries(Object.entries(defaultExamSlotTimes).map(([slot, defaults]) => {
      const range = times?.[slot];
      const { start, end } = isValidExamSlotRange(range) ? range : defaults;
      return [slot, { start, end }];
    }));
  }

  function formatExamSlotRange({ start, end }) {
    function format(time) {
      const [hours, minutes] = time.split(":");
      const hour = String(Number(hours) % 12 || 12).padStart(2, "0");
      return hour + ":" + minutes + (Number(hours) < 12 ? " AM" : " PM");
    }
    return format(start) + " – " + format(end);
  }

  function examSlotRangesOverlap(first, second) {
    return !!first && !!second && first.start < second.end && second.start < first.end;
  }
  function code(value) { return String(value).trim().toUpperCase().replace(/\s+/g, " ").replace(/^([A-Z]+)\s*([0-9]+)\s*([A-Z]*)$/, "$1 $2$3"); }
  function normalizeCourseData(val) {
    if (!val) return { name: "", examDay: "", examSlot: "", prerequisites: [], prerequisiteNote: "", credits: null };
    if (typeof val === "string") {
      return { name: val.trim(), examDay: "", examSlot: "", prerequisites: [], prerequisiteNote: "", credits: null };
    }
    const name = typeof val.name === "string" ? val.name.trim() : "";
    let examDay = typeof val.examDay === "string" ? val.examDay.trim() : "";
    const dayMatch = examDay.match(/^(?:day\s*|d)?([1-9]\d*)$/i);
    examDay = dayMatch ? "Day " + Number(dayMatch[1]) : /^in-class$/i.test(examDay) ? "In-Class" : "";
    const rawSlot = typeof val.examSlot === "string" ? val.examSlot.trim().toUpperCase() : "";
    const examSlot = /^T[123]$/.test(rawSlot) && examDay !== "In-Class" ? rawSlot : "";
    const prerequisiteNote = typeof val.prerequisiteNote === "string" ? val.prerequisiteNote.trim() : "";
    const prerequisites = Array.isArray(val.prerequisites)
      ? [...new Set(val.prerequisites.filter(p => typeof p === "string").map(p => /^none$/i.test(p.trim()) ? "None" : code(p)).filter(Boolean))].sort()
      : [];
    let credits = null;
    if (val.credits !== undefined && val.credits !== null && val.credits !== "") {
      const parsed = Number(val.credits);
      if (typeof val.credits !== "boolean" && Number.isFinite(parsed) && parsed > 0) credits = parsed;
    }
    return { name, examDay, examSlot, prerequisites, prerequisiteNote, credits };
  }
  function validate(key, value) {
    if (!codePattern.test(code(key))) return "Invalid course code";
    if (typeof value === "string") return value.trim() ? null : "Course name is required";
    if (!value || typeof value !== "object" || Array.isArray(value) || typeof value.name !== "string" || !value.name.trim()) return "Course name is required";
    for (const field of ["examDay", "examSlot", "prerequisiteNote"]) if (value[field] != null && typeof value[field] !== "string") return field + " must be text";
    if (value.credits != null && (typeof value.credits !== "number" || !Number.isFinite(value.credits) || value.credits <= 0)) return "Credits must be a finite positive number";
    const day = (value.examDay || "").trim();
    if (day && !/^(?:day\s*|d)?[1-9]\d*$/i.test(day) && !/^in-class$/i.test(day)) return "Invalid exam day";
    const slot = (value.examSlot || "").trim();
    if (slot && !/^T[123]$/i.test(slot)) return "Invalid exam slot";
    if (/^in-class$/i.test(day) && slot) return "In-class evaluation cannot have an exam slot";
    if (value.prerequisites != null) {
      if (!Array.isArray(value.prerequisites)) return "Prerequisites must be an array";
      const deps = value.prerequisites;
      if (deps.some(p => typeof p !== "string" || (!/^none$/i.test(p.trim()) && !codePattern.test(code(p))))) return "Invalid prerequisite code";
      if (deps.some(p => /^none$/i.test(p.trim())) && deps.length !== 1) return "None cannot be combined with prerequisites";
      if (deps.some(p => code(p) === code(key))) return "A course cannot require itself";
      if (new Set(deps.map(code)).size !== deps.length) return "Duplicate prerequisite";
    }
    if (value.prerequisiteVariants != null) {
      if (typeof value.prerequisiteVariants !== "object" || Array.isArray(value.prerequisiteVariants)) return "Invalid prerequisite variants";
      for (const variant of Object.values(value.prerequisiteVariants)) {
        if (!variant || !Array.isArray(variant.prerequisites) || typeof variant.source !== "string" || !variant.source.trim()) return "Curriculum prerequisites require a source";
        const error = validate(key, { name: value.name, prerequisites: variant.prerequisites });
        if (error) return error;
      }
    }
    return null;
  }
  function normalizeMap(catalog) {
    const result = Object.create(null);
    for (const [raw, value] of Object.entries(catalog || {})) {
      const key = code(raw);
      if (Object.hasOwn(result, key)) throw new Error("Duplicate normalized course code: " + key);
      result[key] = value && typeof value === "object" ? {
        ...value,
        ...(Object.hasOwn(value, "prerequisites") ? { prerequisites: Array.isArray(value.prerequisites) ? value.prerequisites.map(p => /^none$/i.test(String(p).trim()) ? "None" : code(p)) : value.prerequisites } : {})
      } : value;
    }
    return result;
  }
  function graph(catalog, options = {}) {
    const records = normalizeMap(catalog);
    const forward = new Map(), reverse = new Map();
    for (const [key, entry] of Object.entries(records)) {
      const variant = entry?.prerequisiteVariants?.[options.curriculum];
      if (variant && Array.isArray(variant.prerequisites)) records[key] = { ...entry, prerequisites: variant.prerequisites.map(code) };
      const deps = Array.isArray(records[key]?.prerequisites) ? records[key].prerequisites : [];
      forward.set(key, [...new Set(deps.filter(p => !/^none$/i.test(p)))]);
    }
    for (const [key, deps] of forward) for (const dependency of deps) {
      if (!reverse.has(dependency)) reverse.set(dependency, []);
      reverse.get(dependency).push(key);
    }
    function chain(raw) {
      const root = code(raw), directCodes = (forward.get(root) || []).slice();
      const visited = new Set([root]), levels = [];
      let current = directCodes.filter(p => { if (visited.has(p)) return false; visited.add(p); return true; });
      while (current.length) {
        levels.push({ codes: current.slice(), depth: levels.length + 1 });
        const next = [];
        for (const key of current) for (const p of forward.get(key) || []) {
          if (!visited.has(p)) { visited.add(p); next.push(p); }
        }
        current = next;
      }
      return { directCodes, levels };
    }
    return {
      catalog: records, forward, reverse, chain, curriculum: options.curriculum || "BSCSE-current",
      unlocks: raw => (reverse.get(code(raw)) || []).slice().sort()
    };
  }
  function cycle(catalog, options = {}) {
    const { forward } = graph(catalog, options), state = new Map();
    function visit(key) {
      if (state.get(key) === 1) return key;
      if (state.get(key) === 2) return null;
      state.set(key, 1);
      for (const dependency of forward.get(key) || []) {
        if (forward.has(dependency)) { const found = visit(dependency); if (found) return found; }
      }
      state.set(key, 2); return null;
    }
    for (const key of forward.keys()) { const found = visit(key); if (found) return found; }
    return null;
  }
  function audit(catalog, options = {}) {
    const records = normalizeMap(catalog), issues = [];
    for (const [key, value] of Object.entries(records)) {
      const error = validate(key, value);
      if (error) issues.push({ type: "invalid-record", severity: "error", code: key, message: key + ": " + error });
    }
    const curricula = new Set([options.curriculum || ""]);
    if (!options.curriculum) for (const value of Object.values(records)) {
      for (const name of Object.keys(value?.prerequisiteVariants || {})) curricula.add(name);
    }
    for (const curriculum of curricula) {
      const selected = graph(records, { curriculum }).catalog;
      for (const [key, value] of Object.entries(selected)) {
        if (!options.curriculum && curriculum && !records[key]?.prerequisiteVariants?.[curriculum]) continue;
        const seen = new Set();
        for (const dependency of Array.isArray(value?.prerequisites) ? value.prerequisites : []) {
          if (/^none$/i.test(dependency)) continue;
          let type, severity = "error";
          if (dependency === key) type = "self-dependency";
          else if (seen.has(dependency)) type = "duplicate-edge";
          else if (!Object.hasOwn(selected, dependency)) type = "missing-reference";
          else if (/^(?:CSE|DS) /.test(key) && /^(?:CSE|DS) /.test(dependency) && key.split(" ")[0] !== dependency.split(" ")[0]) {
            type = "cross-program"; severity = "warning";
          }
          if (type) issues.push({
            type, severity, code: key, prerequisite: dependency, curriculum,
            message: key + " requires " + dependency + (curriculum ? " [" + curriculum + "]" : "") + ": " +
              ({ "self-dependency": "self-dependency", "duplicate-edge": "duplicate prerequisite", "missing-reference": "not in catalog", "cross-program": "cross-program prerequisite; verify curriculum" })[type]
          });
          seen.add(dependency);
        }
      }
      const found = cycle(records, { curriculum });
      if (found) issues.push({ type: "cycle", severity: "error", code: found, curriculum, message: "Prerequisite cycle at " + found + (curriculum ? " [" + curriculum + "]" : "") });
    }
    return issues;
  }
  function validateCatalog(catalog, options = {}) {
    if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) throw new Error("Catalog must be a JSON object");
    const normalized = normalizeMap(catalog);
    for (const [key, value] of Object.entries(catalog)) {
      const error = validate(key, value);
      if (error) throw new Error(key + ": " + error);
    }
    const error = audit(normalized).find(issue => issue.severity === "error" && !(options.allowMissing && issue.type === "missing-reference"));
    if (error) throw new Error(error.type === "cycle" ? "Prerequisite cycle detected" : error.message);
    return normalized;
  }
  function variantSignature(value) {
    return JSON.stringify(Object.entries(value?.prerequisiteVariants || {}).sort(([a], [b]) => a.localeCompare(b))
      .map(([name, entry]) => [name, (Array.isArray(entry?.prerequisites) ? entry.prerequisites : []).map(code).sort(), String(entry?.source || "").trim()]));
  }
  function describeChanges(before, after) {
    const old = normalizeCourseData(before);
    const next = normalizeCourseData(after);
    const routine = value => value.examDay === "In-Class" ? "In-class / lab viva" :
      [value.examDay, value.examSlot].filter(Boolean).join(" · ") || "Not listed";
    const prerequisites = values => values.some(value => /^none$/i.test(value)) ?
      "No prerequisites" : values.join(", ") || "Not listed";
    const changes = [];
    const add = (field, oldVal, newVal) => {
      if (oldVal !== newVal) changes.push({ field, oldVal, newVal });
    };

    add("Course title", old.name, next.name);
    add("Credits", String(old.credits ?? "Not listed"), String(next.credits ?? "Not listed"));
    add("Exam routine", routine(old), routine(next));
    add("Prerequisites", prerequisites(old.prerequisites), prerequisites(next.prerequisites));
    add("Prerequisite note", old.prerequisiteNote || "None", next.prerequisiteNote || "None");

    const variants = value => new Map(JSON.parse(variantSignature(value)).map(([name, codes, source]) =>
      [name, prerequisites(codes) + (source ? "\nSource: " + source : "")]));
    const oldVariants = variants(before);
    const newVariants = variants(after);
    for (const name of new Set([...oldVariants.keys(), ...newVariants.keys()])) {
      add("Prerequisites · " + name, oldVariants.get(name) || "No separate rule", newVariants.get(name) || "No separate rule");
    }
    return changes;
  }
  function mergeEntry(base, override) {
    const inherited = typeof base === "string" ? { name: base } : (base || {});
    if (typeof override === "string") return { ...inherited, name: override };
    const result = { ...inherited, ...(override || {}) };
    // Explicit local/remote prerequisites must not silently inherit another curriculum's variants.
    if (override && Object.hasOwn(override, "prerequisites") && !Object.hasOwn(override, "prerequisiteVariants") &&
      JSON.stringify((Array.isArray(override.prerequisites) ? override.prerequisites : []).map(code).sort()) !== JSON.stringify((Array.isArray(inherited.prerequisites) ? inherited.prerequisites : []).map(code).sort())) delete result.prerequisiteVariants;
    return result;
  }
  function mergeCatalog(bundled, remote = {}, user = {}, soft = [], hard = []) {
    const merged = normalizeMap(bundled);
    for (const layer of [normalizeMap(remote), normalizeMap(user)]) for (const [key, value] of Object.entries(layer)) {
      merged[key] = mergeEntry(merged[key], value);
    }
    for (const raw of [...soft, ...hard]) delete merged[code(raw)];
    return merged;
  }
  function overrideIssues(bundled, remote = {}, user = {}) {
    const base = normalizeMap(bundled), official = mergeCatalog(base, remote), issues = [];
    for (const [source, layer, baseline] of [["remoteCourses", remote, base], ["userCourses", user, official]]) {
      for (const [key, value] of Object.entries(normalizeMap(layer))) {
        if (!value || typeof value !== "object" || (!Object.hasOwn(value, "prerequisites") && !Object.hasOwn(value, "prerequisiteVariants")) || !baseline[key]) continue;
        const list = item => JSON.stringify((Array.isArray(item?.prerequisites) ? item.prerequisites : []).map(code).sort());
        if (list(mergeEntry(baseline[key], value)) !== list(baseline[key]) || variantSignature(mergeEntry(baseline[key], value)) !== variantSignature(baseline[key])) issues.push({
          type: "prerequisite-override", severity: "warning", code: key, source,
          message: key + ": " + source + " prerequisites differ from the catalog; review saved details (they may be intentional)."
        });
      }
    }
    return issues;
  }
  function parse(text) {
    const data = JSON.parse(text);
    const frames = [];
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "{") frames.push(new Set());
      else if (text[i] === "}") frames.pop();
      else if (text[i] === '"') {
        const start = i++;
        for (; i < text.length; i++) { if (text[i] === "\\") { i++; continue; } if (text[i] === '"') break; }
        let next = i + 1;
        while (/\s/.test(text[next] || "x")) next++;
        if (text[next] === ":" && frames.length) {
          const key = JSON.parse(text.slice(start, i + 1));
          if (frames.at(-1).has(key)) throw new Error("Duplicate JSON key: " + key);
          frames.at(-1).add(key);
        }
      }
    }
    return data;
  }
  function buildCourseReport(kind, code = "", course = null, baseline = null) {
    const addition = kind === "addition" || kind === "missing";
    const proposed = kind === "update";
    const record = typeof course === "string" ? { name: course } : (course || {});
    // Keep course text on one Markdown line; do not let user input create sections.
    const clean = value => String(value ?? "").replace(/[\r\n]+/g, " ")
      .replace(/([\\`*_{}\[\]<>|])/g, "\\$1").trim();
    const titleCode = String(code).replace(/[\r\n]+/g, " ").trim();
    const titleName = String(record.name || "").replace(/[\r\n]+/g, " ").trim();
    const prefix = addition ? "Course addition" : "Course correction";
    const title = kind === "missing" ? "[Missing course] Enter course code and name"
      : `[${prefix}] ${titleCode || "Enter course code"}${titleName ? " — " + titleName : ""}`;
    let routine = "Not listed";
    const day = String(record.examDay || "").trim();
    const slot = String(record.examSlot || "").trim();
    if (/^in-class$/i.test(day)) routine = "In-class evaluation";
    else if (day || slot) {
      const dayNumber = day.match(/^(?:day\s*|d)(\d+)$/i);
      routine = [dayNumber ? "Day " + dayNumber[1] : day, slot].filter(Boolean).join(" · ");
    }
    const prereqs = Array.isArray(record.prerequisites) ? record.prerequisites.filter(Boolean) : [];
    const prerequisiteText = prereqs.length ? prereqs.join(", ") : "Not listed";
    const lines = [];
    if (proposed) {
      const asRecord = value => typeof value === "string" ? { name: value } : (value || {});
      const fields = value => {
        const item = asRecord(value);
        const dayText = String(item.examDay || "").trim();
        const dayMatch = dayText.match(/^(?:day\s*|d)?(\d+)$/i);
        const dayValue = dayMatch ? "Day " + Number(dayMatch[1]) : /^in-class$/i.test(dayText) ? "In-class evaluation" : dayText;
        const codes = Array.isArray(item.prerequisites) ? [...new Set(item.prerequisites.map(v => String(v).trim().toUpperCase()).filter(Boolean))].sort() : [];
        const credits = Number(item.credits);
        return [
          ["Course name", String(item.name || "").trim()],
          ["Credits", Number.isFinite(credits) && credits > 0 ? String(credits) : ""],
          ["Exam day", dayValue],
          ["Exam slot", /^in-class$/i.test(dayText) ? "" : String(item.examSlot || "").trim().toUpperCase()],
          ["Prerequisites", codes.length === 1 && codes[0] === "NONE" ? "No prerequisites" : codes.join(", ")],
          ["Prerequisite note", String(item.prerequisiteNote || "").trim()]
        ];
      };
      const before = fields(baseline);
      const after = fields(record);
      const changes = after.filter((field, index) => baseline === null || field[1] !== before[index][1]);
      lines.push("## Course", "", "- **Course code:** " + (clean(code) || "Enter course code"),
        "- **Course name:** " + (clean(record.name) || "Not listed"), "", "## Proposed changes", "");
      if (baseline === null) lines.push("Current catalog details are not available for comparison.", "");
      if (changes.length) {
        lines.push("| Field | Current catalog | Your proposed change |", "| --- | --- | --- |");
        for (const [label, value] of changes) {
          const previous = before.find(field => field[0] === label)[1];
          lines.push("| " + label + " | " + (baseline === null ? "Not available" : clean(previous) || "Not listed")
            + " | " + (clean(value) || "Not listed") + " |");
        }
      } else {
        lines.push("Your saved details already match the current shared catalog. No field changes were found.");
      }
      lines.push("", "## Reason for change", "", "Explain why these changes are needed.");
    } else {
      lines.push("## Course details", "",
        "- **Course code:** " + (clean(code) || (kind === "missing" ? "Enter the full course code (format: `CSE 1110`)" : "Enter course code")),
        "- **Course name:** " + (clean(record.name) || "Enter course name"),
        "- **Credits:** " + (clean(record.credits) || "Not listed"),
        "- **Exam routine:** " + clean(routine),
        "- **Prerequisites:** " + clean(prerequisiteText));
      if (record.prerequisiteNote) lines.push("- **Prerequisite note:** " + clean(record.prerequisiteNote));
      if (addition) lines.push("- **Department / program:** Enter department or program");
      if (!addition) lines.push("", "## What needs changing?", "", "Describe the incorrect or missing information.",
        "", "## Proposed correction", "", "Enter the correct details, if known.");
    }
    lines.push("", "## Source", "", "Add an official syllabus, routine, or UCAM reference. For exam updates, include the trimester/year and routine date.",
      "", "Remove student IDs and other personal information from any screenshots before attaching them.",
      "", "---", "Prepared with UIU Course Code Decoder for the community-maintained catalog.");
    return { title, body: lines.join("\n"), labels: addition ? "course-addition" : "data-correction" };
  }
  const api = {
    code, normalizeCourseData, buildCourseReport, validate, normalizeMap, graph, audit, cycle, validateCatalog,
    mergeEntry, mergeCatalog, overrideIssues, variantSignature, describeChanges, parse,
    defaultExamSlotTimes, isValidExamSlotRange, normalizeExamSlotTimes, formatExamSlotRange, examSlotRangesOverlap
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CourseData = api;
})(globalThis);
