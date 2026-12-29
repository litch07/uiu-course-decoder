// Removing exams saved from UIU's exam site: one at once with Undo, all of them after a question.
import { examTotal, withoutExams } from "../../shared/exam-records.js";
import { KEYS } from "../../shared/storage.js";
import { plural } from "../../shared/words.js";
import { save, state } from "../store.js";
import { confirm } from "./dialogs.js";
import { showToast } from "./toast.js";

/** left: the records without the removed exams, or null for none */
async function remove(left, message) {
  const before = state.exams;
  try { await save({ [KEYS.examRecords]: left && examTotal(left) ? left : null }); }
  catch { return showToast("Could not remove. Try again.", "error"); }
  showToast(message, "info", { label: "Undo", run: () => save({ [KEYS.examRecords]: before })
    .catch(() => showToast("Could not undo. Try again.", "error")) });
}

export const removeExam = code => remove(withoutExams(state.exams, [code]), `Removed the saved exam of ${code}.`);

export async function removeAllExams() {
  if (!(await confirm({
    title: "Remove all saved exams?", desc: `This removes ${plural(examTotal(state.exams), "exam")} with the dates and rooms. You can save them again from the exam site.`,
    confirmLabel: "Remove all", tone: "danger"
  }))) return;
  await remove(null, "Removed your saved exams.");
}
