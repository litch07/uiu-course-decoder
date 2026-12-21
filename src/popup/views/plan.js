// My courses & exams: quick add, exam routine grouped by day, clash checks and Markdown export.
import { normalizeCourse, searchCatalog } from "../../shared/catalog.js";
import {
  classroomLabel, courseLabel, creditSummary, dateStamp, examClashes, examOverlap, routineGroups, routineMarkdown,
  sameDayExams, slotLabel, slotTime
} from "../../shared/plan.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, announce, creditText, downloadFile, h, highlight, icon, plural } from "../dom.js";
import { go } from "../router.js";
import { send, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { showToast } from "../ui/toast.js";

let pending = false;

async function updatePlan(change) {
  pending = true;
  try { return await send({ type: MESSAGES.updatePlan, ...change }); }
  finally { pending = false; }
}

/** Adds a course, asking first when it shares an exam day with planned courses. */
export async function requestAdd(code) {
  if (pending || !state.catalog[code] || state.plan.includes(code)) return;
  const overlap = examOverlap(code, state.plan, state.catalog, state.slotTimes);
  if (overlap) {
    const { day, slot, others, conflicts } = overlap;
    const label = courseLabel(code, state.catalog);
    const ordered = [...conflicts, ...others.filter(other => !conflicts.includes(other))];
    const ok = await confirm({
      title: conflicts.length ? `Exam clash on ${day}` : `${others.length + 1} exams on ${day}`,
      desc: slot ? `${label} has an exam in slot ${slotLabel(slot, state.slotTimes)}.` : `The catalog lists ${day} for ${label} without an exam time.`,
      confirmLabel: "Add anyway",
      exams: ordered.map(other => {
        const otherSlot = normalizeCourse(state.catalog[other]).examSlot;
        const clash = conflicts.includes(other);
        return { name: courseLabel(other, state.catalog), clash,
          detail: slotLabel(otherSlot, state.slotTimes) + (clash ? (slot === otherSlot ? " · Same time" : " · Times overlap") : "") };
      })
    });
    if (!ok) return;
  }
  try {
    await updatePlan({ code, enrolled: true });
    showToast(`Added ${code} to My Courses`, "success");
  } catch {
    showToast("Could not update My Courses. Try again.", "error");
  }
}

/** Removes one course (or all, when code is empty) after confirming, with Undo. */
export async function requestRemove(code = "") {
  if (pending || !state.plan.length || (code && !state.plan.includes(code))) return;
  const codes = code ? [code] : state.plan;
  const expectedRemoval = codes.map(item => ({ code: item, classroom: state.classrooms[item] ?? null }));
  const name = code ? normalizeCourse(state.catalog[code]).name : "";
  const withDetails = expectedRemoval.filter(entry => classroomLabel(entry.classroom));
  const warning = code
    ? (withDetails.length ? `Removing this course also deletes its saved class details (${classroomLabel(withDetails[0].classroom)}).` : "")
    : (withDetails.length ? `Removal also deletes saved class details for ${plural(withDetails.length, "course")}.` : "");
  const ok = await confirm({
    title: code ? `Remove ${code} from My Courses?` : "Clear your course plan?",
    desc: code ? `This removes ${name || "this course"} from your plan.` : `This removes ${plural(codes.length, "course")} from your plan.`,
    warning, confirmLabel: code ? "Remove course" : "Remove all", tone: "danger"
  });
  if (!ok) return;
  let result;
  try {
    result = await updatePlan({ ...(code ? { code, enrolled: false } : { clear: true }), expectedRemoval });
  } catch {
    return showToast("Could not remove courses from My Courses. Try again.", "error");
  }
  if (result.planChanged) return showToast("My Courses changed. Review the removal again.", "error");
  const removed = result.removed;
  showToast(code ? `Removed ${code} from My Courses` : "All courses removed from My Courses", "info", {
    label: "Undo",
    run: async () => {
      try {
        await updatePlan({ restore: removed });
        showToast(code ? `Restored ${code} to My Courses` : "Courses restored to My Courses", "success");
      } catch { showToast("Could not restore. Try again.", "error"); }
    }
  });
}

function renderSuggestions() {
  const query = $("#planSearch").value.trim();
  const list = $("#planSuggestions");
  $("#planSearchClear").hidden = !query;
  if (!query) { list.hidden = true; list.replaceChildren(); return; }
  const matches = searchCatalog(state.catalog, query, state.plan);
  const summary = !matches.length ? "No courses available to add"
    : plural(matches.length, "course") + " available to add" + (matches.length > 5 ? " · Showing first 5" : "");
  list.replaceChildren(h("p", { class: "suggestions-summary", text: summary }), ...matches.slice(0, 5).map(([code, course]) => {
    const data = normalizeCourse(course);
    const exam = [data.examDay, data.examSlot].filter(Boolean).join(" ");
    return h("div", { class: "suggestion" },
      h("div", { class: "suggestion-info" },
        h("div", { class: "suggestion-code" }, h("span", {}, highlight(code, query, { compact: true })), exam ? h("small", { text: exam }) : null),
        h("div", { class: "suggestion-name", title: data.name }, highlight(data.name, query))),
      h("div", { class: "suggestion-side" },
        h("span", { class: "credit-chip", text: creditText(data.credits, "Credits not listed") }),
        h("button", { type: "button", class: "btn-chip accent", "aria-label": "Add " + code + " to My Courses", text: "Add",
          onclick: () => requestAdd(code) })));
  }));
  list.hidden = false;
  clearTimeout(renderSuggestions.timer);
  renderSuggestions.timer = setTimeout(() => announce(summary), 400);
}

function routineCard(row, clashing) {
  const { code, name, credits, examDay, examSlot } = row;
  const classroom = classroomLabel(state.classrooms[code]);
  const open = () => go("details", { code });
  return h("article", { class: "card routine-card" + (clashing.has(code) ? " is-clash" : "") },
    h("div", { class: "routine-card-top" },
      h("span", {}, h("strong", { text: code }), h("span", { class: "credit-chip", text: creditText(credits, "Credits not listed") })),
      h("button", { type: "button", class: "btn-chip danger", title: "Remove " + code + " from My Courses", "aria-label": "Remove " + code,
        onclick: () => requestRemove(code) }, icon("x"), "Remove")),
    h("div", { class: "routine-card-name", title: name, text: name || "Course details unavailable" }),
    examDay !== "In-Class" && (examDay || examSlot) ? h("div", { class: "routine-time-row" },
      examSlot ? h("span", { class: "chip", text: examSlot }) : null,
      h("span", { text: slotTime(examSlot, state.slotTimes) || "Exam time pending" }),
      clashing.has(code) ? h("span", { class: "routine-overlap", text: "Time overlap" }) : null) : null,
    classroom ? h("div", { class: "routine-classroom", text: classroom })
      : h("button", { type: "button", class: "link-btn", "aria-label": "Add section or room for " + code, text: "Add section or room",
        onclick: () => go("details", { code, classroom: true }) }),
    h("div", { class: "routine-card-foot" }, h("button", { type: "button", class: "link-btn", text: "View course details", onclick: open })));
}

function render() {
  const count = state.plan.length;
  $("#planSubtitle").textContent = plural(count, "course") + " · " + creditSummary(state.plan, state.catalog).label;
  $("#routineHead").hidden = !count;
  $("#planEmpty").hidden = !!count;
  const list = $("#routineList");
  list.hidden = !count;
  $("#exportRoutineBtn").disabled = !count;
  const days = new Map(sameDayExams(state.plan, state.catalog).map(day => [day.day, day.count]));
  const clashes = examClashes(state.plan, state.catalog, state.slotTimes);
  const clashDays = new Set(clashes.map(clash => clash.day));
  const clashing = new Set(clashes.flatMap(clash => clash.courses));
  list.replaceChildren(...routineGroups(state.plan, state.catalog).map(group => {
    const heading = group.day === "In-Class" ? "In-class assessments" : group.day || "Exam dates pending";
    const exams = days.get(group.day);
    const tone = exams ? (clashDays.has(group.day) ? " is-clash" : " is-warning") : "";
    return h("section", { class: "routine-group", "aria-label": heading },
      h("div", { class: "routine-group-head" + tone }, h("h3", { text: heading }),
        exams ? h("span", { text: exams + " exams" + (clashDays.has(group.day) ? " · Exam clash" : "") }) : null),
      group.courses.map(row => routineCard(row, clashing)));
  }));
  if ($("#planSearch").value.trim()) renderSuggestions();
}

export const plan = {
  enter(params, restored) {
    $("#planSearch").value = restored?.query ?? "";
    render();
    renderSuggestions();
  },
  save: () => ({ query: $("#planSearch").value }),
  refresh() { render(); },
  escape() {
    if ($("#planSearch").value) { $("#planSearch").value = ""; renderSuggestions(); return true; }
    return false;
  }
};

export function setupPlan() {
  $("#planSearch").addEventListener("input", renderSuggestions);
  $("#planSearch").addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    const first = $("#planSuggestions .btn-chip");
    if (first) { event.preventDefault(); first.click(); }
  });
  $("#planSearchClear").addEventListener("click", () => { $("#planSearch").value = ""; renderSuggestions(); $("#planSearch").focus(); });
  $("#removeAllBtn").addEventListener("click", () => requestRemove());
  $("#planBrowseBtn").addEventListener("click", () => go("catalog"));
  $("#exportRoutineBtn").addEventListener("click", () => {
    if (!state.plan.length) return;
    const file = `uiu-course-routine-${dateStamp()}.md`;
    downloadFile(file, routineMarkdown(state.plan, state.catalog, state.slotTimes), "text/markdown;charset=utf-8");
    showToast("Download started: " + file, "success");
  });
}

