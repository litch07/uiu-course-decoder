// Adding and removing courses in the two lists: this trimester's courses and the plan for the next one.
import { courseSource, removalFacts } from "../../shared/course-records.js";
import { addToPlan, planSource, removeFromPlan } from "../../shared/course-plan.js";
import { examsOf, examTotal } from "../../shared/exam-records.js";
import { courseLabel, examLabel, examOverlap, sameDayText } from "../../shared/plan.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { joined, plural } from "../../shared/words.js";
import { h, icon } from "../dom.js";
import { courseName, save, send, state } from "../store.js";
import { confirm } from "./dialogs.js";
import { showToast } from "./toast.js";

/** The lists by name. `remove` resolves with { removed, exams? }, which `add` can put back. */
export const LISTS = {
  mine: {
    title: "My courses",
    codes: () => state.mine,
    add: (entries, exams) => send({ type: MESSAGES.addRecords, entries, exams }),
    remove: codes => send({ type: MESSAGES.removeRecords, codes })
  },
  draft: {
    title: "My plan",
    codes: () => state.draft,
    add: entries => save({ [KEYS.draftCourses]: addToPlan(state.plan, entries) }),
    remove: async codes => {
      const { plan, removed } = removeFromPlan(state.plan, codes);
      await save({ [KEYS.draftCourses]: plan });
      return { removed };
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

/** The button at the end of a course row in My courses, here and in the course catalog. On a narrow page only its icon shows. */
export const removeButton = code => h("button", { type: "button", class: "btn remove-btn", title: `Remove ${code} from My courses`, "aria-label": `Remove ${code} from My courses`,
  onclick: () => requestRemove(code) }, icon("trash"), h("span", { text: "Remove" }));

/**
 * Removes one course, or all of them when code is empty. Class details and saved exams go too, and Undo brings them back.
 * A question comes first that says where the course came from and what happens. The course catalog never changes here.
 */
export async function requestRemove(code = "", list = "mine") {
  const { codes, add, remove, title } = LISTS[list];
  if (pending || !codes().length || (code && !codes().includes(code))) return;
  const targets = code ? [code] : codes();
  const exams = list === "mine" ? examTotal(examsOf(state.exams, targets)) : 0;
  const records = list === "mine" ? state.records.courses : {};
  const facts = removalFacts({ list: title, exams, sources: targets.map(target => list === "mine" ? courseSource(state.records, target) : planSource(state.plan.courses[target])),
    details: targets.some(target => records[target]?.section || records[target]?.meetings.length), inCatalog: targets.every(target => state.catalog[target]) });
  const question = code ? { title: `Remove from ${title}?`, courses: [{ code, name: courseName(code) }], confirmLabel: "Remove course" }
    : { title: `Remove ${plural(targets.length, "course")} from ${title}?`, confirmLabel: "Remove all" };
  if (!(await confirm({ ...question, facts, tone: "danger" }))) return;
  let gone;
  try { gone = await update(() => remove(targets)); } catch {
    showToast(`Could not change ${title}. Try again.`, "error");
    return;
  }
  const what = code ? `Removed ${code}${exams ? ` and its saved ${exams === 1 ? "exam" : "exams"}` : ""}` : `Removed all courses${exams ? " and their saved exams" : ""}`;
  showToast(`${what} from ${title}.`, "info", {
    label: "Undo",
    run: async () => {
      try {
        await update(() => add(gone.removed, gone.exams));
        showToast(code ? `${code} is back in ${title}.` : `Your courses are back in ${title}.`, "success");
      } catch { showToast("Could not undo. Try again.", "error"); }
    }
  });
}
