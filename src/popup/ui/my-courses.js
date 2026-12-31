// Adding and removing courses in the two lists: this trimester's courses and the plan for the next one.
import { addToPlan, removeFromPlan } from "../../shared/course-plan.js";
import { examTotal, withoutExams } from "../../shared/exam-records.js";
import { courseLabel, examLabel, examOverlap, sameDayText } from "../../shared/plan.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { joined, plural } from "../../shared/words.js";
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
    title: "My plan",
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

/** Adds a course, and resolves with true when it did. One in the same usual exam slot asks first; one on the same day only says so afterwards. */
export async function requestAdd(code, list = "mine") {
  const { codes, add, remove, title } = LISTS[list];
  if (pending || !state.catalog[code] || codes().includes(code)) return;
  const overlap = examOverlap(code, codes(), state.catalog);
  if (overlap?.conflicts.length) {
    const { day, slot, conflicts } = overlap;
    const ok = await confirm({
      title: "Exam clash",
      desc: `The tentative exam of ${courseLabel(code, state.catalog)} is on ${examLabel(day, slot)}.`,
      confirmLabel: "Add anyway",
      coursesTitle: `Already in ${title}`,
      courses: conflicts.map(other => ({ code: other, name: courseName(other) }))
    });
    if (!ok) return;
  }
  try {
    await update(() => add([{ code }]));
    showToast([`Added ${code} to ${title}.`, !overlap?.conflicts.length && sameDayText(overlap)].filter(Boolean).join(" "), "success", {
      label: "Undo",
      run: () => update(() => remove([code])).catch(() => showToast("Could not undo. Try again.", "error"))
    });
    return true;
  } catch {
    showToast(`Could not change ${title}. Try again.`, "error");
  }
}

/** Removes one course at once, or all of them after a question, when code is empty. Class details and saved exams go too, and Undo brings them back. */
export async function requestRemove(code = "", list = "mine") {
  const { codes, add, remove, title } = LISTS[list];
  if (pending || !codes().length || (code && !codes().includes(code))) return;
  const targets = code ? [code] : codes();
  const examsBefore = state.exams;
  const examsAfter = withoutExams(examsBefore, targets);
  const exams = list === "mine" ? examTotal(examsBefore) - examTotal(examsAfter) : 0;
  if (!code && !(await confirm({
    title: `Remove all courses from ${title}?`,
    desc: `This removes ${plural(targets.length, "course")}` + (list === "mine" ? " with their class times and rooms." : "."),
    warning: exams ? `${plural(exams, "saved exam")} ${exams === 1 ? "is" : "are"} removed too.` : "",
    confirmLabel: "Remove all", tone: "danger"
  }))) return;
  let removed;
  try {
    removed = await update(() => remove(targets));
    if (exams) await save({ [KEYS.examRecords]: examsAfter });
  } catch {
    showToast(`Could not change ${title}. Try again.`, "error");
    return;
  }
  const what = code ? `Removed ${code}${exams ? ` and its saved ${exams === 1 ? "exam" : "exams"}` : ""}` : `Removed all courses${exams ? " and their saved exams" : ""}`;
  showToast(`${what} from ${title}.`, "info", {
    label: "Undo",
    run: async () => {
      try {
        await update(() => add(removed));
        if (exams) await save({ [KEYS.examRecords]: examsBefore });
        showToast(code ? `${code} is back in ${title}.` : `Your courses are back in ${title}.`, "success");
      } catch { showToast("Could not undo. Try again.", "error"); }
    }
  });
}
