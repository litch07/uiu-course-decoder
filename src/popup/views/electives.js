// Plan next: the electives of the student's major, or of every major.
import { offeringStatus } from "../../shared/curriculum.js";
import { electiveLists } from "../../shared/eligibility.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { $, $$, h, icon, plural } from "../dom.js";
import { state, statusOf } from "../store.js";
import { electiveCounts, renderMajor } from "../ui/major.js";
import { offeredBadge } from "./program-list.js";

/** A course that can be taken comes before one that still needs something. */
const rank = code => statusOf(code)?.kind === "locked" ? 1 : 0;

/** row(code, mark) makes the row of a course with its Add button. */
export function renderElectives(shown, row) {
  const key = state.profile.program;
  const program = state.programs[key];
  $("#electives").hidden = !shown || !program?.majors;
  if ($("#electives").hidden) return;
  renderMajor($("#electivesMajor"));
  $("#electivesCounts").replaceChildren(...electiveCounts());

  const term = plannedTerm(state.plan.term);
  const isOffered = code => offeringStatus(state.offerings[key], code, term)?.listed !== false;
  const open = code => !["done", "running"].includes(state.states[code]?.state) && !state.draft.includes(code) && state.catalog[code];
  const box = $("#electivesList");
  const opened = new Set($$("details[open]", box).map(item => item.dataset.list));
  const rows = (codes, marked) => h("div", { class: "next-list" }, codes.map(code => row(code, marked ? offeredBadge(key, code) : null)));
  const fold = (title, codes, info, marked) => h("details", { class: "fold", open: opened.has(title), dataset: { list: title } },
    h("summary", {}, h("span", { text: title }), h("span", { class: "fold-count", text: info }), icon("expand")), rows(codes, marked));

  const lists = electiveLists(program, state.major);
  const single = lists.filter(({ own }) => own).length === 1; // its name would only repeat the heading
  let missing = false;
  box.replaceChildren(...lists.flatMap(({ title, own, courses }) => {
    const codes = courses.filter(open).sort((a, b) => rank(a) - rank(b));
    const now = codes.filter(isOffered);
    const later = codes.filter(code => !isOffered(code));
    if (!codes.length) return [];
    if (!own) return [fold(title, [...now, ...later], later.length ? `${now.length} of ${codes.length} offered` : plural(codes.length, "course"), later.length > 0)];
    missing ||= later.length > 0;
    return [single ? null : h("h3", { class: "plan-group", text: title }), now.length ? h("div", { class: "card" }, rows(now, false))
      : h("p", { class: "hint", text: `Nothing left to add from the ${termName(term)} list.` }),
      ...(later.length ? [fold(`Not in the ${termName(term)} list${single ? "" : ": " + title}`, later, String(later.length), false)] : [])].filter(Boolean);
  }));
  $("#electivesHint").hidden = !missing;
  $("#electivesHint").textContent = `Courses of the ${termName(term)} list come first. The list can still change, so check UCAM too.`;
}
