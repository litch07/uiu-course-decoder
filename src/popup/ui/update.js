// The last course data update: what it changed, and Undo.
import { sharedCatalog } from "../../shared/catalog.js";
import { updateDiff } from "../../shared/review.js";
import { MESSAGES } from "../../shared/storage.js";
import { send, state } from "../store.js";
import { review } from "./dialogs.js";
import { showToast } from "./toast.js";

async function undo() {
  await send({ type: MESSAGES.undoUpdate });
  showToast("Update undone. Your earlier course data is back.", "success");
}

export const undoUpdate = () => undo().catch(error => showToast(error.message, "error"));

/** Lists every change of the last update, the student's own courses first. */
export async function showUpdate() {
  if (!state.backup) return;
  await review(updateDiff(sharedCatalog(state.bundled, state.backup.remote), state.layers.shared), "update", undo);
}
