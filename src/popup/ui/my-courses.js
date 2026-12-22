// Adding and removing courses in the two lists: this trimester's courses and the plan for the next one.
import { normalizeCourse } from "../../shared/catalog.js";
import { recordLabel } from "../../shared/course-records.js";
import { courseLabel, examOverlap, slotLabel } from "../../shared/plan.js";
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
    add: entries => {
      const next = [...state.draft];
      for (const { code, index = 0 } of entries) if (!next.includes(code)) next.splice(index, 0, code);
      return save({ [KEYS.draftCourses]: next });
    },
    remove: async codes => {
      const removed = state.draft.map((code, index) => ({ code, index })).filter(entry => codes.includes(entry.code));
      await save({ [KEYS.draftCourses]: state.draft.filter(code => !codes.includes(code)) });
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
  const overlap = examOverlap(code, codes(), state.catalog, state.slotTimes);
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
    await update(() => add([{ code }]));
    showToast(`Added ${code} to ${title}`, "success");
  } catch {
    showToast(`Could not update ${title}. Try again.`, "error");
  }
}

/** Removes one course (or all, when code is empty), with Undo. Asks first when saved class details would go too. */
export async function requestRemove(code = "", list = "mine") {
  const { codes, add, remove, title } = LISTS[list];
  if (pending || !codes().length || (code && !codes().includes(code))) return;
  const targets = code ? [code] : codes();
  const details = list === "mine" ? targets.map(item => recordLabel(state.records.courses[item])).filter(Boolean) : [];
  if (!code || details.length) {
    const ok = await confirm({
      title: code ? `Remove ${code} from ${title}?` : `Remove all courses from ${title}?`,
      desc: code ? `This removes ${courseName(code) || "this course"} from ${title}.` : `This removes ${plural(targets.length, "course")} from ${title}.`,
      warning: !details.length ? "" : code ? `Its class details (${details[0]}) are removed too.`
        : `Class details of ${plural(details.length, "course")} are removed too.`,
      confirmLabel: code ? "Remove course" : "Remove all", tone: "danger"
    });
    if (!ok) return;
  }
  let removed;
  try {
    removed = await update(() => remove(targets));
  } catch {
    showToast(`Could not update ${title}. Try again.`, "error");
    return;
  }
  showToast(code ? `Removed ${code} from ${title}` : `Removed all courses from ${title}`, "info", {
    label: "Undo",
    run: async () => {
      try {
        await update(() => add(removed));
        showToast(code ? `${code} is back in ${title}` : `Your courses are back in ${title}`, "success");
      } catch { showToast("Could not restore. Try again.", "error"); }
    }
  });
}
