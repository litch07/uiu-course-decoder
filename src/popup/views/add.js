// Add missing course: one the catalog does not have, in the form of details-edit.js.
import { courseCode, isCourseCode } from "../../shared/catalog.js";
import { MESSAGES } from "../../shared/storage.js";
import { $, h } from "../dom.js";
import { current, go } from "../router.js";
import { send, state } from "../store.js";
import { fieldError } from "../ui/field-error.js";
import { showToast } from "../ui/toast.js";
import { canLeaveForm, openForm, readForm } from "./details-edit.js";

const typedCode = () => courseCode($("#newCode").value);

/** A code that is there already is opened, not added again. Returns whether the code in the form is one. */
function showTaken() {
  const code = typedCode();
  const trashed = state.layers.trash.includes(code);
  const taken = trashed || Object.hasOwn(state.catalog, code);
  $("#codeTaken").hidden = !taken;
  if (taken) {
    $("#codeTaken").replaceChildren(h("span", { text: `${code} is ${trashed ? "in Trash" : "in the catalog already"}.` }),
      h("button", { type: "button", class: "text-btn", text: trashed ? "Open Trash" : "Open it", onclick: () => trashed ? go("trash") : go("course", { code }) }));
  }
  return taken;
}

function check() {
  if (!isCourseCode($("#newCode").value)) fieldError($("#newCode"), "Enter the course code, for example CSE 1111.");
  else if (showTaken()) $("#newCode").focus();
  else return false;
  return true;
}

async function save(incoming, saved) {
  const code = typedCode();
  await send({ type: MESSAGES.addCourses, entries: [{ code, incoming }] });
  saved();
  await go("course", { code }, { replace: true });
  showToast(`Added ${code} to the catalog.`, "success", { label: "Add another", run() {
    // The form takes the place of the course just added, so Back leads to where the student started.
    const { name, params } = current();
    return go("add", {}, { replace: name === "course" && params.code === code });
  } });
}

/** params: { code?, name? }  what was searched before */
export const add = {
  enter(params, before) {
    openForm({
      title: "Add missing course", hint: "For a course that is not in the catalog. Only its code and name are needed. It stays on this device.",
      newCode: before?.newCode ?? params.code ?? "", course: before?.course ?? { name: params.name ?? "" }, save, check
    });
    showTaken();
  },
  save: () => ({ newCode: $("#newCode").value, course: readForm() }),
  canLeave: canLeaveForm,
  focus: ({ code }) => $(code && $("#codeTaken").hidden ? "#editName" : "#newCode")
};

export function setupAdd() {
  $("#newCode").addEventListener("input", ({ target }) => {
    const at = target.selectionStart;
    target.value = target.value.toUpperCase();
    target.setSelectionRange(at, at);
    $("#codeTaken").hidden = true;
  });
  $("#newCode").addEventListener("change", showTaken);
}
