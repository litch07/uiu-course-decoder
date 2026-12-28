// Errors stand under the field they belong to, in words, until the form is checked again.
import { $$, h } from "../dom.js";

/** Marks a field as wrong, says why under it, and moves the focus there. */
export function fieldError(input, text) {
  const place = input.closest("[data-error-place]") ?? input.closest(".field");
  const id = (input.id || "field") + "Error";
  input.setAttribute("aria-invalid", "true");
  input.setAttribute("aria-errormessage", id);
  place.append(h("p", { class: "field-error", id, role: "alert", text }));
  input.focus();
}

export function clearErrors(form) {
  for (const message of $$(".field-error", form)) message.remove();
  for (const input of $$("[aria-invalid]", form)) {
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-errormessage");
  }
}
