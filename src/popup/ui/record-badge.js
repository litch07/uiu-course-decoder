// The small mark beside a course that says what My record knows about it.
import { h } from "../dom.js";
import { markOf, state } from "../store.js";

const badge = ({ kind, label }) => h("span", { class: "origin-badge state-" + kind, text: label });

/** "Done", "Failed", "Can take", "Needs CSE 2217", or null. own: only for courses that are in the record. */
export function recordBadge(code, { own = false } = {}) {
  const mark = own && !state.states[code] ? null : markOf(code);
  return mark && badge(mark);
}
