// The courses of a program by trimester and category, for the catalog and for My progress.
import { normalizeCourse, searchCatalog } from "../../shared/catalog.js";
import { groupName, offeringStatus, programCourses, programSections, sumCredits } from "../../shared/curriculum.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { creditText, h, icon, plural } from "../dom.js";
import { state } from "../store.js";

const creditCount = value => plural(value, "credit");

/** The course codes of a program, or of one major in it, that match the search and, with offeredOnly, are in the department's list. */
export function programCodes({ program, major, query, offeredOnly }) {
  const codes = [...programCourses(state.programs[program], major)];
  const matches = query && new Set(searchCatalog(state.catalog, query, [], state.aliases).map(([code]) => code));
  const offering = state.offerings[program];
  return new Set(codes.filter(code => (!matches || matches.has(code)) && (!offeredOnly || !offering || offering.courses.includes(code))));
}

export function offeredBadge(program, code) {
  const status = offeringStatus(state.offerings[program], code, plannedTerm(state.plan.term));
  return status && h("span", { class: "origin-badge " + (status.listed ? "offered" : "not-offered"), title: status.note, text: status.text });
}

/** What stands beside a course: its credits, a mark for My progress, and whether it is offered. */
export const badges = (program, code, mark = null) =>
  [h("span", { class: "credit-chip", text: creditText(normalizeCourse(state.catalog[code]).credits) }), mark, offeredBadge(program, code)];

export const missingRow = code => h("p", { class: "course-row is-missing", text: code + " · Not in the course catalog" });

function intro(key) {
  const program = state.programs[key];
  const offering = state.offerings[key];
  const lines = [
    ["Curriculum: " + program.curriculum, program.credits && creditCount(program.credits)].filter(Boolean).join(" · "),
    !program.plan && "UIU has published no trimester plan for this program, so its courses are listed by category.",
    !offering ? "No list of offered courses was found for this program."
      : !offering.complete ? `Only a part of the ${termName(offering.term)} list is published.`
      : offering.term < plannedTerm(state.plan.term) ? `The newest list of offered courses is from ${termName(offering.term)}.` : ""
  ];
  const link = (href, text) => h("a", { class: "link-btn", href, target: "_blank", rel: "noreferrer", text });
  return h("div", { class: "program-intro" }, lines.filter(Boolean).map(text => h("p", { text })),
    h("p", { class: "program-links" }, link(program.source, "Curriculum page"), offering ? link(offering.source, termName(offering.term) + " list") : null));
}

/** "2 courses from Electives", which opens that list below. */
export const pickButton = ({ category, text }) => h("button", { type: "button", class: "course-row plan-pick", dataset: { category }, onclick: openCategory },
  h("span", { text }), icon("chevron-line", "chevron"));

function openCategory(event) {
  const target = [...event.target.closest(".course-list").querySelectorAll("details")].find(item => item.dataset.category === event.currentTarget.dataset.category);
  if (!target) return;
  target.open = true;
  target.querySelector("summary").focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}

const heading = (title, info) => [h("span", { text: title }), h("span", { class: "plan-head-info", text: info })];
const fold = (category, head, open, body) =>
  h("details", { class: "plan-section", open, dataset: { category } }, h("summary", { class: "plan-head" }, head, icon("expand")), ...body);

/** The groups of a category. Without a chosen major, each major is a closed list of its own. */
function groupNodes(section, { program: key, major }, filtered, rows) {
  const program = state.programs[key];
  const offered = state.offerings[key]?.courses ?? [];
  const groups = section.groups.map(group => ({ ...group, rows: rows(group.courses) })).filter(group => group.rows.length);
  const part = (title, group) => [title ? h("h4", { class: "plan-group", text: title }) : null, group.note ? h("p", { class: "plan-note", text: group.note }) : null, ...group.rows];
  const others = groups.filter(group => !group.major).flatMap(group => part(group.name, group));
  if (major) return [...groups.filter(group => group.major).flatMap(group => part(group.name, group)), ...others];
  const majors = [...new Set(groups.map(group => group.major).filter(Boolean))].map(id => {
    const own = groups.filter(group => group.major === id);
    const codes = new Set(own.flatMap(group => group.courses));
    const listed = [...codes].filter(code => offered.includes(code)).length;
    return fold(section.category + "/" + id, heading(groupName(program, { major: id }), [plural(codes.size, "course"), listed && listed + " offered"].filter(Boolean).join(" · ")),
      filtered, own.flatMap(group => part(group.name, group)));
  });
  return [...majors, ...others];
}

/** options: { program, major, query, offeredOnly }. row(code) makes the row of a course in the catalog. */
export function programList(options, row) {
  const { program: key, major, query, offeredOnly } = options;
  const shown = programCodes(options);
  const filtered = !!query || offeredOnly;
  const rows = codes => codes.filter(code => shown.has(code)).map(code => state.catalog[code] ? row(code) : missingRow(code));
  const sections = programSections(state.programs[key], state.catalog, major).map(section => {
    const list = rows(section.courses);
    const groups = groupNodes(section, options, filtered, rows);
    if (filtered && !list.length && !groups.length) return null;
    const head = heading(section.title, [section.credits && creditCount(sumCredits([section.credits])), section.choose && "choose " + section.choose].filter(Boolean).join(" · "));
    const body = [section.note ? h("p", { class: "plan-note", text: section.note }) : null, ...list, ...groups, ...(filtered ? [] : section.picks.map(pickButton))];
    return section.fold ? fold(section.category, head, filtered, body)
      : h("section", { class: "plan-section", "aria-label": section.title }, h("h3", { class: "plan-head" }, head), body);
  }).filter(Boolean);
  return { count: shown.size, label: major ? state.programs[key].majors.items[major] : PROGRAM_LABELS[key], intro: filtered ? [] : [intro(key)], nodes: sections };
}
