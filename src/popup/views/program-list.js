// The catalog's "By program" list: a program's trimesters and categories, with offered marks.
import { normalizeCourse, searchCatalog } from "../../shared/catalog.js";
import { offeringStatus, pickText, programCourses, programSections, sumCredits } from "../../shared/curriculum.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { plannedTerm, termName } from "../../shared/term.js";
import { creditText, h, icon, plural } from "../dom.js";
import { planProgress, state } from "../store.js";
import { recordBadge } from "../ui/record-badge.js";
import { progressText } from "./record.js";

const creditCount = value => plural(value, "credit");

/** The course codes of a program that match the search and, with offeredOnly, are in the department's list. */
export function programCodes({ program, query, offeredOnly }) {
  const codes = [...programCourses(state.programs[program])];
  const matches = query && new Set(searchCatalog(state.catalog, query, [], state.aliases).map(([code]) => code));
  const offering = state.offerings[program];
  return new Set(codes.filter(code => (!matches || matches.has(code)) && (!offeredOnly || !offering || offering.courses.includes(code))));
}

export function offeredBadge(program, code) {
  const status = offeringStatus(state.offerings[program], code, plannedTerm(state.plan.term));
  return status && h("span", { class: "origin-badge " + (status.listed ? "offered" : "not-offered"), title: status.note, text: status.text });
}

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

const pickButton = ({ category, text }) => h("button", { type: "button", class: "course-row plan-pick", dataset: { category }, onclick: openCategory },
  h("span", { text }), icon("chevron-line", "chevron"));

/** "Trimesters 1 to 6: 2 courses not done yet", with those courses. */
function missingSection(key, rows) {
  const progress = planProgress(key);
  if (!progress) return null;
  const program = state.programs[key];
  const degree = key === state.profile.program ? state.record.degreeCredits : null;
  const note = [
    degree && program.credits && degree !== program.credits
      && `UCAM lists ${degree} credits for your degree and this plan has ${program.credits}, so your batch may follow another plan. Check with your department.`,
    progress.courses.some(code => state.states[code]) && "Failed, withdrawn and dropped courses, and grades such as I, count as not done."
  ].filter(Boolean).join(" ");
  return h("section", { class: "plan-section missing-section", "aria-label": "Missing courses" },
    h("h3", { class: "plan-head", text: progressText(progress) }), note ? h("p", { class: "plan-note", text: note }) : null,
    rows(progress.courses), progress.picks.map(({ category, count }) => pickButton({ category, text: pickText(category, program, count) })));
}

function openCategory(event) {
  const target = [...event.target.closest(".course-list").querySelectorAll("details")].find(item => item.dataset.category === event.currentTarget.dataset.category);
  if (!target) return;
  target.open = true;
  target.querySelector("summary").focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}

/** options: { program, query, offeredOnly }. row(code, marks) makes the row of a course in the catalog. */
export function programList(options, row) {
  const { program: key, query, offeredOnly } = options;
  const shown = programCodes(options);
  const filtered = !!query || offeredOnly;
  const rows = codes => codes.filter(code => shown.has(code)).map(code => state.catalog[code]
    ? row(code, [h("span", { class: "credit-chip", text: creditText(normalizeCourse(state.catalog[code]).credits) }), recordBadge(code), offeredBadge(key, code)])
    : h("p", { class: "course-row is-missing", text: code + " · Not in the course catalog" }));
  const sections = programSections(state.programs[key], state.catalog).map(section => {
    const list = rows(section.courses);
    const groups = section.groups.map(group => ({ ...group, rows: rows(group.courses) })).filter(group => group.rows.length);
    const picks = filtered ? [] : section.picks;
    if (filtered && !list.length && !groups.length) return null;
    const head = [h("span", { text: section.title }), h("span", { class: "plan-head-info",
      text: [section.credits && creditCount(sumCredits([section.credits])), section.choose && "choose " + section.choose].filter(Boolean).join(" · ") })];
    const body = [
      section.note ? h("p", { class: "plan-note", text: section.note }) : null, ...list,
      ...groups.flatMap(group => [h("h4", { class: "plan-group", text: group.name }), group.note ? h("p", { class: "plan-note", text: group.note }) : null, ...group.rows]),
      ...picks.map(pickButton)
    ];
    return section.fold
      ? h("details", { class: "plan-section", open: filtered, dataset: { category: section.title } }, h("summary", { class: "plan-head" }, head, icon("expand")), body)
      : h("section", { class: "plan-section", "aria-label": section.title }, h("h3", { class: "plan-head" }, head), body);
  }).filter(Boolean);
  return { count: shown.size, label: PROGRAM_LABELS[key], nodes: [filtered ? null : intro(key), filtered || options.ticking ? null : missingSection(key, rows), ...sections].filter(Boolean) };
}
