// Confirmation and review dialogs, built on <dialog> (it traps focus and closes on Escape).
import { describeChanges, normalizeCourse } from "../../shared/catalog.js";
import { changeCount, fieldLabel, sourceParts } from "../../shared/review.js";
import { $, $$, h, setIcon } from "../dom.js";
import { isMine, state } from "../store.js";

/** Opens a dialog and resolves with its return value ("confirm" or "cancel") when it closes. */
export function openDialog(dialog, focus) {
  dialog.returnValue = "";
  dialog.showModal();
  focus?.focus();
  return new Promise(resolve => dialog.addEventListener("close", () => resolve(dialog.returnValue || "cancel"), { once: true }));
}

/** Closes the open dialog as Escape does. Returns false when there is none. */
export function cancelDialog() {
  const dialog = $("dialog[open]");
  if (dialog?.dispatchEvent(new Event("cancel", { cancelable: true }))) dialog.close("cancel");
  return !!dialog;
}

/**
 * Asks before an action. tone "danger" paints the confirm button red. safe: the way back is the highlighted button instead.
 * facts: optional [[name, value]], listed below the description.
 * courses: optional [{ code, name }] the question is about, listed under coursesTitle.
 */
export async function confirm({ title, desc = "", warning = "", confirmLabel = "Continue", cancelLabel = "Cancel", tone = "", safe = false, facts = [], courses = [], coursesTitle = "", focusConfirm = false }) {
  const dialog = $("#confirmDialog");
  $("#confirmTitle").textContent = title;
  const description = $("#confirmDesc");
  description.replaceChildren(desc, warning ? h("strong", { class: "is-danger", text: " " + warning }) : "");
  description.hidden = !desc && !warning;
  $("#confirmFacts").replaceChildren(...facts.map(([name, value]) => h("div", {}, h("dt", { text: name }), h("dd", { text: value }))));
  $("#confirmFacts").hidden = !facts.length;
  $("#confirmCourseList").replaceChildren(...courses.map(({ code, name }) =>
    h("li", {}, h("strong", { text: name || code }), name ? h("span", { text: code }) : null)));
  $("#confirmCoursesTitle").textContent = coursesTitle || (courses.length === 1 ? "Course" : "Courses");
  $("#confirmCoursesTitle").className = coursesTitle ? "" : "sr-only";
  $("#confirmCourses").hidden = !courses.length;
  const ok = $("#confirmOk");
  ok.textContent = confirmLabel;
  ok.className = "btn " + (safe ? "btn-secondary is-danger" : tone === "danger" ? "btn-danger" : "btn-primary");
  const cancel = $("#confirmCancel");
  cancel.textContent = cancelLabel;
  cancel.className = "btn " + (safe ? "btn-primary" : "btn-secondary");
  return (await openDialog(dialog, focusConfirm ? ok : cancel)) === "confirm";
}

/** Asks before a form with changes is left. */
export const confirmLeave = () => confirm({ title: "Discard your changes?", desc: "They are not saved yet.",
  confirmLabel: "Discard", cancelLabel: "Keep editing", tone: "danger" });

const REVIEW_TEXT = {
  import: ["Review the courses", "Nothing is saved yet. A course you have already gets the details of the file.", ["Now", "In the file"]],
  update: ["What the last update changed", "Your own courses and edits were kept.", ["Before", "Now"]],
  reset: ["Reset my changes?", "Courses you edited or removed return to the catalog version. Courses you added stay.",
    ["Your version", "Catalog version"]],
  exams: ["New tentative exam slots", "Updating a selected slot replaces your personal slot edit. Other course edits, saved exams, rooms, and notes stay.", ["Now", "On UCAM"]]
};

function renderReview(diff, kind) {
  const { toAdd = [], toUpdate = [], toRemove = [], toRestore = [], errors = [], warnings = [], unchanged = [] } = diff;
  const summary = $("#reviewSummary");
  const list = $("#reviewList");
  summary.replaceChildren();
  list.replaceChildren();
  const hidden = new Set([...state.layers.trash, ...state.layers.deleted]);
  const restoring = new Set(toRestore.map(item => item.code));

  const section = (title, singular, items, card) => {
    if (!items.length) return;
    const heading = h("h3", { text: title, tabindex: "-1" });
    list.append(h("section", { class: "review-section" }, heading, h("div", { class: "rows" }, items.map(card))));
    summary.append(h("button", {
      type: "button", class: "text-btn",
      text: items.length + " " + (items.length === 1 ? singular : title.toLowerCase()),
      onclick: () => {
        heading.focus({ preventScroll: true });
        list.scrollTop += heading.getBoundingClientRect().top - list.getBoundingClientRect().top;
      }
    }));
  };
  const note = text => h("p", { class: "line", text });
  const courseCard = item => {
    const name = normalizeCourse(state.catalog[item.code]).name || normalizeCourse(item.incoming).name;
    return h("article", { class: "review-item" }, h("h4", { text: name || item.code }), name ? h("p", { class: "review-code", text: item.code }) : null);
  };
  const value = (label, raw) => {
    const { text, source, url } = sourceParts(raw);
    return h("div", {}, h("small", { text: label }), h("span", { text }),
      url ? h("a", { href: url, target: "_blank", rel: "noopener noreferrer", text: "Source: " + source })
        : source ? h("span", { class: "review-code", text: "Source: " + source }) : null);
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
    const card = courseCard(item);
    const labels = item.own ? ["Your edit", "On UCAM"] : REVIEW_TEXT[kind][2];
    card.append(h("dl", { class: "review-fields" }, item.changes.map(change => h("div", {},
      h("dt", { text: fieldLabel(change.field) }),
      h("dd", { class: "review-pair" }, value(labels[0], change.oldVal), value(labels[1], change.newVal))))));
    if (item.own) card.append(h("label", { class: "check" }, h("input", { type: "checkbox", value: item.code, dataset: { own: "" } }), h("span", { text: "Replace my slot with UCAM’s" })));
    return impacts(card, item);
  };
  const own = toUpdate.filter(item => item.own);
  const mine = kind === "update" || kind === "exams" ? toUpdate.filter(item => !item.own && isMine(item.code)) : [];
  if (kind === "exams") section("In your courses or plan", "in your courses or plan", mine, updateCard);
  else section("In My courses", "in My courses", mine, updateCard);
  section("Edited by you", "edited by you", own, updateCard);
  const [title, singular] = { reset: ["Edits to reset", "edit to reset"], exams: ["Other courses", "other course"] }[kind] ?? ["Updates", "update"];
  section(title, singular,
    toUpdate.filter(item => !mine.includes(item) && !own.includes(item)), updateCard);
  section("Additions", "addition", toAdd, item => {
    const card = courseCard(item);
    const facts = describeChanges({ name: normalizeCourse(item.incoming).name }, item.incoming);
    card.append(...(facts.length ? facts.map(fact => note(fieldLabel(fact.field) + ": " + sourceParts(fact.newVal).text)) : [note("Only the name")]));
    return impacts(card, item);
  });
  section("Removals", "removal", toRemove, item => {
    const card = courseCard(item);
    card.append(note("The update removed this course from the shared catalog."));
    return impacts(card, item);
  });
  const edits = new Set(toUpdate.map(item => item.code));
  section("Courses to restore", "course to restore", toRestore, item => {
    const card = courseCard(item);
    card.append(note(edits.has(item.code) ? "This course returns with the default details shown under Edits to reset."
      : "This course will return to your catalog."));
    return card;
  });
  section(diff.blocked ? "Issues to fix" : "Skipped entries", diff.blocked ? "issue to fix" : "skipped entry", errors, item =>
    h("article", { class: "review-item" }, h("h4", { text: item.code || "Unrecognized course code" }), note(item.reason)));
  section("Warnings", "warning", warnings, item => h("article", { class: "review-item" }, note(item.message)));

  if (kind === "import" && unchanged.length) summary.append(h("span", { class: "meta", text: unchanged.length + " unchanged" }));
  const count = changeCount(diff);
  if (!count) {
    list.prepend(h("div", { class: "review-item" }, h("h4", { text: "No changes to apply" }),
      note(diff.blocked ? "Correct the prerequisite issues below, then try importing again."
        : errors.length ? "Correct the skipped courses, then try again."
        : unchanged.length ? "The catalog has these courses with the same details." : "The file has no courses.")));
  }
  return count;
}

/**
 * Shows a change review; `apply(chosen)` runs on confirm and may throw to show an error in the dialog. chosen: the codes ticked among the
 * items with own: true, which stay as they are otherwise.
 * onEdit: runs after “Edit the text”, which is there only with it */
export async function review(diff, kind, apply, onEdit = null) {
  const dialog = $("#reviewDialog");
  const [title, description] = REVIEW_TEXT[kind];
  $("#reviewTitle").textContent = title;
  $("#reviewDesc").textContent = description;
  $("#reviewLocal").hidden = kind !== "import" && kind !== "exams";
  const count = renderReview(diff, kind);
  const confirmButton = $("#reviewConfirm");
  const label = confirmButton.querySelector("span");
  const idle = { import: "Save " + count + (count === 1 ? " change" : " changes"), update: "Undo update", reset: "Reset changes", exams: "Update exam slots" }[kind];
  label.textContent = idle;
  confirmButton.hidden = !count;
  const chosen = () => $$("[data-own]:checked", dialog).map(({ value }) => value);
  // With nothing but the student's own exams, there is only something to do once one is ticked.
  const onlyOwn = count > 0 && (diff.toUpdate ?? []).filter(item => item.own).length === count;
  const isReady = () => { confirmButton.disabled = onlyOwn && !chosen().length; };
  isReady();
  for (const box of $$("[data-own]", dialog)) box.addEventListener("change", isReady);
  setIcon(confirmButton.querySelector("svg"), kind === "update" ? "restore" : "check");
  const cancel = dialog.querySelector(".modal-actions .btn-secondary");
  cancel.textContent = count && kind !== "update" ? "Cancel" : "Close";
  if (onEdit) $("#reviewSummary").append(h("button", { type: "submit", value: "edit", class: "btn btn-secondary btn-small", text: "Edit the text" }));
  const message = $("#reviewMsg");
  message.hidden = true;
  $("#reviewList").scrollTop = 0;

  let busy = false;
  const closers = [...dialog.querySelectorAll('button[type="submit"]')];
  const blockClose = event => { if (busy) event.preventDefault(); };
  dialog.addEventListener("cancel", blockClose);
  const onConfirm = async () => {
    busy = true;
    closers.forEach(button => { button.disabled = true; });
    confirmButton.disabled = true;
    confirmButton.setAttribute("aria-busy", "true");
    label.textContent = { import: "Saving…", update: "Undoing…", reset: "Resetting…", exams: "Updating…" }[kind];
    message.hidden = true;
    try {
      await apply(chosen());
      busy = false;
      dialog.close("confirm");
    } catch (error) {
      message.textContent = error.message || "Something went wrong. Try again.";
      message.className = "note is-error";
      message.hidden = false;
    } finally {
      busy = false;
      closers.forEach(button => { button.disabled = false; });
      isReady();
      confirmButton.removeAttribute("aria-busy");
      label.textContent = idle;
    }
  };
  confirmButton.addEventListener("click", onConfirm);
  const result = await openDialog(dialog, $("#reviewTitle"));
  confirmButton.removeEventListener("click", onConfirm);
  dialog.removeEventListener("cancel", blockClose);
  if (result === "edit") onEdit();
  return result === "confirm";
}
