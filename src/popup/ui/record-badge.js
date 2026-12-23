// The small mark beside a course that says what My record knows about it.
import { h } from "../dom.js";
import { markOf } from "../store.js";

const badge = ({ kind, label }) => h("span", { class: "origin-badge state-" + kind, text: label });

/** "Done", "Failed", "Can take", "Needs CSE 2217", or null. */
export function recordBadge(code) {
  const mark = markOf(code);
  return mark && badge(mark);
}
