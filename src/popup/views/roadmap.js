// Course roadmap: prerequisite stages, notes, and the courses this one unlocks.
import { auditCatalog, courseCode, normalizeCourse, ORIGIN_LABELS, overrideIssues, prerequisiteCodes, prerequisiteGraph } from "../../shared/catalog.js";
import { PROGRAM_LABELS } from "../../shared/programs.js";
import { $, creditText, h, plural } from "../dom.js";
import { go } from "../router.js";
import { origin, state } from "../store.js";
import { recordBadge } from "../ui/record-badge.js";
import { curriculumFor } from "./details.js";

let code = "";
let guessFrom = "";

function courseCard(target, graph, requirement, extra = "") {
  const course = graph.catalog[target];
  const data = course ? normalizeCourse(course) : null;
  const card = h("button", {
    type: "button", class: "road-card" + (course ? "" : " is-missing"), dataset: { code: target },
    title: course ? target + " — " + (data.name || "Course details") : target + " — not in catalog",
    disabled: !course,
    onclick: () => go("details", { code: target, guessFrom })
  },
    h("span", { class: "road-card-top" }, h("strong", { text: target }), course ? recordBadge(target) : null,
      h("span", { class: "road-credits", text: creditText(data?.credits) })),
    h("span", { class: "road-card-name", text: data?.name || target }),
    h("span", { class: "road-card-req", text: requirement + extra + (data?.prerequisiteNote ? " · Additional requirements" : "") }));
  return card;
}

function emptyBlock(title, text) {
  return h("div", { class: "road-empty" }, h("strong", { text: title }), h("p", { text }));
}

function render() {
  const curriculum = curriculumFor(guessFrom);
  const graph = prerequisiteGraph(state.catalog, curriculum);
  const data = normalizeCourse(graph.catalog[code]);
  const kind = origin(code);
  const badge = $("#roadmapOrigin");
  badge.className = "origin-badge " + kind;
  badge.textContent = ORIGIN_LABELS[kind];
  badge.setAttribute("aria-label", "Course type: " + ORIGIN_LABELS[kind]);
  $("#anchorCode").textContent = code;
  $("#anchorCredits").textContent = creditText(data.credits);
  $("#anchorName").textContent = data.name || code;

  const program = $("#roadmapProgram");
  program.replaceChildren("Prerequisites shown for: ", h("strong", { text: PROGRAM_LABELS[graph.curriculum] || graph.curriculum }),
    state.profile.program ? "" : " (guessed; set My program in Settings)");
  program.hidden = false;

  // Stages
  const chain = graph.chain(code);
  const total = chain.levels.reduce((sum, level) => sum + level.codes.length, 0);
  $("#stagesCount").textContent = String(total);
  const stagesBody = $("#stagesBody");
  if (!total && !chain.directCodes.length) {
    stagesBody.replaceChildren(emptyBlock(data.prerequisites[0] === "None" ? "No prerequisites" : "Prerequisites not listed",
      "Check any additional enrollment requirements below."));
  } else {
    stagesBody.replaceChildren(...graph.stages(code).map((stage, index) => h("section", { class: "stage" + (stage.unresolved ? " is-cycle" : "") },
      h("h3", { class: "stage-title" },
        stage.unresolved ? "Review dependency cycle" : "Stage " + (index + 1) + (index === 0 ? " · Foundation" : " · Next requirements"),
        h("span", { text: plural(stage.codes.length, "course") })),
      stage.unresolved ? h("p", { class: "road-card-req", text: "A circular requirement prevents ordering these courses. Review their requirements before planning." }) : null,
      stage.codes.map(target => {
        const course = graph.catalog[target];
        const requires = course ? prerequisiteCodes(course) : [];
        const requirement = !course ? "Not in catalog · requirements unknown"
          : requires.length ? "Requires: " + requires.join(" + ") : "Prerequisites not listed";
        return courseCard(target, graph, requirement, chain.directCodes.includes(target) ? " · Required for " + code : "");
      }))));
  }

  // Notes: the course's own note, plus catalog problems along this roadmap.
  const reachable = new Set([code, ...chain.levels.flatMap(level => level.codes)]);
  const issues = [...auditCatalog(state.catalog, graph.curriculum), ...overrideIssues(state.layers.shared, state.layers.user)]
    .filter(issue => reachable.has(issue.code)).map(issue => issue.message);
  const notes = [
    !state.profile.program && graph.curriculum === "BSDS-233" && !code.startsWith("DS ") ? "Roadmap uses the BSDS 233 curriculum." : "",
    data.prerequisiteNote, ...new Set(issues)
  ].filter(Boolean);
  $("#notesFold").hidden = !notes.length;
  $("#notesBody").replaceChildren(...notes.map(note => h("p", { text: note })));

  // Unlocks
  const unlocks = graph.unlocks(code);
  $("#unlocksCount").textContent = String(unlocks.length);
  $("#unlocksBody").replaceChildren(...(unlocks.length
    ? unlocks.map(target => courseCard(target, graph, "Requires: " + prerequisiteCodes(graph.catalog[target]).join(" + ")))
    : [emptyBlock("No next courses listed", "No courses in this catalog list this course as a prerequisite.")]));
}

export const roadmap = {
  enter(params, restored) {
    code = courseCode(params.code);
    guessFrom = params.guessFrom || code;
    $("#stagesFold").open = restored?.stages ?? true;
    $("#unlocksFold").open = restored?.unlocks ?? true;
    $("#notesFold").open = restored?.notes ?? false;
    render();
    if (restored?.focus) $(`.road-card[data-code="${restored.focus}"]`)?.focus({ preventScroll: true });
  },
  save: () => ({
    stages: $("#stagesFold").open, unlocks: $("#unlocksFold").open, notes: $("#notesFold").open,
    focus: document.activeElement?.closest?.(".road-card")?.dataset.code
  }),
  refresh() { if (state.catalog[code]) render(); }
};
