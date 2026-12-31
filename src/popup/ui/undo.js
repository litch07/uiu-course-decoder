// The Undo button of the message after classes, the plan, results, exams or a file with courses were saved.
import { MESSAGES } from "../../shared/storage.js";
import { showToast } from "./toast.js";

const BACK = { classes: "Your earlier classes are back.", plan: "Your earlier plan is back.", results: "Your earlier results are back.",
  exams: "Your earlier exams are back.", courses: "Your earlier course details are back." };

async function run(id) {
  const response = await chrome.runtime.sendMessage({ type: MESSAGES.undoSave, id }).catch(() => null);
  if (response?.ok) showToast(BACK[response.kind], "success");
  else showToast(response?.changed ? "Not undone, because something was changed after saving." : "Could not undo. Try again.", "error");
}

/** The button for showToast. id: from the message that saved, "" when there is nothing to undo it with */
export const undoAction = id => id ? { label: "Undo", run: () => run(id) } : null;
