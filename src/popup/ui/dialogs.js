// Confirmation and review dialogs, built on <dialog> (it traps focus and closes on Escape).
import { describeChanges, normalizeCourse } from "../../shared/catalog.js";
import { changeCount } from "../../shared/review.js";
import { $, h, setIcon } from "../dom.js";
import { isPlanned, state } from "../store.js";

/** Opens a dialog and resolves with its return value ("confirm" or "cancel") when it closes. */
export function openDialog(dialog, focus) {
  dialog.returnValue = "";
  dialog.showModal();
  focus?.focus();
  return new Promise(resolve => dialog.addEventListener("close", () => resolve(dialog.returnValue || "cancel"), { once: true }));
}

/**
 * Asks before an action. tone "danger" paints the confirm button red.
 * exams: optional [{ name, detail, clash }] list for exam clash warnings.
 */
export async function confirm({ title, desc = "", warning = "", confirmLabel = "Continue", cancelLabel = "Cancel", tone = "", exams = null, focusConfirm = false }) {
  const dialog = $("#confirmDialog");
  $("#confirmTitle").textContent = title;
  const description = $("#confirmDesc");
  description.replaceChildren(desc, warning ? h("strong", { class: "dialog-warning", text: " " + warning }) : "");
  description.hidden = !desc && !warning;
  const list = $("#confirmExamList");
  list.replaceChildren(...(exams || []).map(exam =>
    h("li", { class: exam.clash ? "is-clash" : "" }, h("strong", { text: exam.name }), " ", h("span", { text: exam.detail }))));
  $("#confirmExams").hidden = !exams?.length;
  const ok = $("#confirmOk");
  ok.textContent = confirmLabel;
  ok.className = "btn " + (tone === "danger" ? "btn-danger" : "btn-primary");
  const cancel = $("#confirmCancel");
  cancel.textContent = cancelLabel;
  return (await openDialog(dialog, focusConfirm ? ok : cancel)) === "confirm";
}

const REVIEW_TEXT = {
  import: ["Review JSON import", "Import adds new courses and updates matching course codes.", ["In your catalog", "From JSON"]],
  update: ["What the last update changed", "Your own courses and edits were kept.", ["Before", "Now"]],
  reset: ["Review catalog reset", "Restore removed catalog courses and revert edits to shared courses. Courses you added stay in your catalog.",
    ["Your saved edit", "Catalog default"]]
};

function renderReview(diff, kind) {
  const { toAdd = [], toUpdate = [], toRemove = [], toRestore = [], errors = [], warnings = [], unchanged = [] } = diff;
  const summary = $("#reviewSummary");
  const list = $("#reviewList");
  summary.replaceChildren();
  list.replaceChildren();
  const labels = REVIEW_TEXT[kind][2];
  const hidden = new Set([...state.layers.trash, ...state.layers.deleted]);
  const restoring = new Set(toRestore.map(item => item.code));

  const section = (title, singular, tone, items, card) => {
    if (!items.length) return;
    const heading = h("h3", { text: title, tabindex: "-1" });
    list.append(h("section", { class: "review-section" }, heading, items.map(card)));
    summary.append(h("button", {
      type: "button", class: "review-count " + tone,
      text: items.length + " " + (items.length === 1 ? singular : title.toLowerCase()),
      onclick: () => {
        heading.focus({ preventScroll: true });
        list.scrollTop += heading.getBoundingClientRect().top - list.getBoundingClientRect().top;
      }
    }));
  };
  const note = text => h("p", { class: "review-note", text });
  const courseCard = (item, tone, showName = true) => {
    const name = normalizeCourse(item.incoming).name;
    return h("article", { class: "review-card " + tone }, h("h4", { text: item.code }), showName && name ? h("p", { text: name }) : null);
  };
  const impacts = (card, item) => {
    if (kind === "update" && Object.hasOwn(state.layers.user, item.code)) card.append(note("You keep your saved version of this course."));
    if (kind === "update" && hidden.has(item.code)) card.append(note("This course stays out of your catalog."));
    if ((kind === "import" && hidden.has(item.code)) || (kind === "reset" && restoring.has(item.code))) {
      card.append(note("This course will return to your catalog."));
    }
    return card;
  };

  const updateCard = item => {
    const card = courseCard(item, "update", !item.changes.some(change => change.field === "Course title"));
    card.append(h("dl", { class: "review-fields" }, item.changes.map(change => h("div", {},
      h("dt", { text: change.field }),
      h("dd", { class: "review-pair" },
        h("div", {}, h("small", { text: labels[0] }), h("span", { text: change.oldVal })),
        h("div", {}, h("small", { text: labels[1] }), h("span", { text: change.newVal })))))));
    return impacts(card, item);
  };
  const mine = kind === "update" ? toUpdate.filter(item => isPlanned(item.code)) : [];
  section("In My courses", "in My courses", "update", mine, updateCard);
  section(kind === "reset" ? "Edits to reset" : "Updates", kind === "reset" ? "edit to reset" : "update", "update",
    toUpdate.filter(item => !mine.includes(item)), updateCard);
  section("Additions", "addition", "add", toAdd, item => {
    const card = courseCard(item, "add");
    const facts = describeChanges({ name: normalizeCourse(item.incoming).name }, item.incoming);
    card.append(...(facts.length ? facts.map(fact => note(fact.field + " · " + fact.newVal)) : [note("Course title only")]));
    return impacts(card, item);
  });
  section("Removals", "removal", "remove", toRemove, item => {
    const card = courseCard(item, "remove");
    card.append(note("The update removed this course from the shared catalog."));
    return impacts(card, item);
  });
  const edits = new Set(toUpdate.map(item => item.code));
  section("Courses to restore", "course to restore", "add", toRestore, item => {
    const card = courseCard(item, "add");
    card.append(note(edits.has(item.code) ? "This course returns with the default details shown under Edits to reset."
      : "This course will return to your catalog."));
    return card;
  });
  section(diff.blocked ? "Issues to fix" : "Skipped entries", diff.blocked ? "issue to fix" : "skipped entry", "issue", errors, item =>
    h("article", { class: "review-card issue" }, h("h4", { text: item.code || "Unrecognized course code" }), note(item.reason)));
  section("Warnings", "warning", "warn", warnings, item => h("article", { class: "review-card warn" }, note(item.message)));

  if (kind === "import" && unchanged.length) summary.append(h("span", { class: "review-count", text: unchanged.length + " unchanged" }));
  const count = changeCount(diff);
  if (!count) {
    list.prepend(h("div", { class: "review-card" }, h("h4", { text: "No changes to apply" }),
      note(diff.blocked ? "Correct the prerequisite issues below, then try importing again."
        : errors.length ? "Correct the skipped entries in your JSON, then try again."
        : unchanged.length ? "These courses already match your catalog." : "Add course entries to your JSON to import them.")));
  }
  return count;
}

/** Shows a change review; `apply()` runs on confirm and may throw to show an error in the dialog. */
export async function review(diff, kind, apply) {
  const dialog = $("#reviewDialog");
  const [title, description] = REVIEW_TEXT[kind];
  $("#reviewTitle").textContent = title;
  $("#reviewDesc").textContent = description;
  const count = renderReview(diff, kind);
  const confirmButton = $("#reviewConfirm");
  const label = confirmButton.querySelector("span");
  const idle = { import: "Apply " + count + (count === 1 ? " change" : " changes"), update: "Undo update", reset: "Reset changes" }[kind];
  label.textContent = idle;
  confirmButton.hidden = !count;
  confirmButton.disabled = false;
  confirmButton.className = "btn " + (kind === "update" ? "btn-danger-soft" : "btn-primary");
  setIcon(confirmButton.querySelector("svg"), kind === "update" ? "restore" : "check");
  const cancel = dialog.querySelector(".modal-actions .btn-secondary");
  cancel.textContent = count && kind !== "update" ? "Cancel" : "Close";
  const message = $("#reviewMsg");
  message.hidden = true;
  $("#reviewList").scrollTop = 0;

  let busy = false;
  const closers = [...dialog.querySelectorAll('button[value="cancel"]')];
  const blockClose = event => { if (busy) event.preventDefault(); };
  dialog.addEventListener("cancel", blockClose);
  const onConfirm = async () => {
    busy = true;
    closers.forEach(button => { button.disabled = true; });
    confirmButton.disabled = true;
    confirmButton.setAttribute("aria-busy", "true");
    label.textContent = { import: "Applying…", update: "Undoing…", reset: "Resetting…" }[kind];
    message.hidden = true;
    try {
      await apply();
      busy = false;
      dialog.close("confirm");
    } catch (error) {
      message.textContent = error.message || "Something went wrong. Try again.";
      message.className = "form-msg error";
      message.hidden = false;
    } finally {
      busy = false;
      closers.forEach(button => { button.disabled = false; });
      confirmButton.disabled = false;
      confirmButton.removeAttribute("aria-busy");
      label.textContent = idle;
    }
  };
  confirmButton.addEventListener("click", onConfirm);
  const result = await openDialog(dialog, $("#reviewTitle"));
  confirmButton.removeEventListener("click", onConfirm);
  dialog.removeEventListener("cancel", blockClose);
  return result === "confirm";
}
