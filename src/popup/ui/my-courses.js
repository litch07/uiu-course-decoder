// Adding and removing courses in the two lists: this trimester's courses and the plan for the next one.
import { normalizeCourse } from "../../shared/catalog.js";
import { addToPlan, removeFromPlan } from "../../shared/course-plan.js";
import { recordLabel } from "../../shared/course-records.js";
import { examLabel as savedExamLabel, examOf, withoutExams } from "../../shared/exam-records.js";
import { courseLabel, examLabel, examOverlap, slotText } from "../../shared/plan.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { plural } from "../dom.js";
import { courseName, save, send, state } from "../store.js";
import { confirm } from "./dialogs.js";
import { showToast } from "./toast.js";

/** The lists by name. `remove` resolves with entries that `add` can put back. */
export const LISTS = {
  mine: {
    title: "My courses",
    codes: () => state.mine,
    add: entries => send({ type: MESSAGES.addRecords, entries }),
    remove: async codes => (await send({ type: MESSAGES.removeRecords, codes })).removed
  },
  draft: {
    title: "your plan",
    codes: () => state.draft,
    add: entries => save({ [KEYS.draftCourses]: addToPlan(state.plan, entries) }),
    remove: async codes => {
      const { plan, removed } = removeFromPlan(state.plan, codes);
      await save({ [KEYS.draftCourses]: plan });
      return removed;
    }
  }
};

let pending = false;

async function update(change) {
  pending = true;
  try { return await change(); }
  finally { pending = false; }
}

/** Adds a course, asking first when its exam is on the same day as another one in the list. */
export async function requestAdd(code, list = "mine") {
  const { codes, add, title } = LISTS[list];
  if (pending || !state.catalog[code] || codes().includes(code)) return;
  const overlap = examOverlap(code, codes(), state.catalog);
  if (overlap) {
    const { day, slot, others, conflicts } = overlap;
    const label = courseLabel(code, state.catalog);
    const ordered = [...conflicts, ...others.filter(other => !conflicts.includes(other))];
    const ok = await confirm({
      title: conflicts.length ? `Exam clash on ${day}` : `${others.length + 1} exams on ${day}`,
      desc: slot ? `${label} has its exam on ${examLabel(day, slot)}.` : `The catalog lists ${day} for ${label} without a slot.`,
      confirmLabel: "Add anyway",
      exams: ordered.map(other => {
        const clash = conflicts.includes(other);
        return { name: courseLabel(other, state.catalog), clash,
          detail: slotText(normalizeCourse(state.catalog[other]).examSlot) + (clash ? " · Same slot" : "") };
      })
    });
    if (!ok) return;
  }
  try {
    await update(() => add([{ code }]));
    showToast(`Added ${code} to ${title}`, "success");
  } catch {
    showToast(`Could not update ${title}. Try again.`, "error");
  }
}

/** What the student should know before a course leaves This trimester: its class details and saved exams go too. */
function removalWarning(targets, details, exams) {
  if (targets.length > 1) {
    const parts = [details.length && "class details of " + plural(details.length, "course"), exams.length && plural(exams.length, "saved exam")];
    const text = parts.filter(Boolean).join(" and ");
    return text && text[0].toUpperCase() + text.slice(1) + " are removed too.";
  }
  return [details.length && `Its class details (${details[0]}) are removed too.`,
    exams.length && `It has a saved exam, which is removed too: ${savedExamLabel(exams[0])}.`].filter(Boolean).join(" ");
}

/** Removes one course (or all, when code is empty), with Undo. Asks first when saved class details or an exam would go too. */
export async function requestRemove(code = "", list = "mine") {
  const { codes, add, remove, title } = LISTS[list];
  if (pending || !codes().length || (code && !codes().includes(code))) return;
  const targets = code ? [code] : codes();
  const details = list === "mine" ? targets.map(item => recordLabel(state.records.courses[item])).filter(Boolean) : [];
  const exams = list === "mine" ? targets.map(item => examOf(state.exams, item)).filter(Boolean) : [];
  if (!code || details.length || exams.length) {
    const ok = await confirm({
      title: code ? `Remove ${code} from ${title}?` : `Remove all courses from ${title}?`,
      desc: code ? `This removes ${courseName(code) || "this course"} from ${title}.` : `This removes ${plural(targets.length, "course")} from ${title}.`,
      warning: removalWarning(targets, details, exams),
      confirmLabel: code ? "Remove course" : "Remove all", tone: "danger"
    });
    if (!ok) return;
  }
  let removed;
  const examsBefore = state.exams;
  try {
    removed = await update(() => remove(targets));
    if (exams.length) await save({ [KEYS.examRecords]: withoutExams(examsBefore, targets) });
  } catch {
    showToast(`Could not update ${title}. Try again.`, "error");
    return;
  }
  showToast(code ? `Removed ${code} from ${title}` : `Removed all courses from ${title}`, "info", {
    label: "Undo",
    run: async () => {
      try {
        await update(() => add(removed));
        if (exams.length) await save({ [KEYS.examRecords]: examsBefore });
        showToast(code ? `${code} is back in ${title}` : `Your courses are back in ${title}`, "success");
      } catch { showToast("Could not restore. Try again.", "error"); }
    }
  });
}
