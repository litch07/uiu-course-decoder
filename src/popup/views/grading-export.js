import { GRADING_POLICY, GRADING_SCALE } from "../../shared/grading.js";
import { $, h } from "../dom.js";
import { closePaper, exportOptions, openPaper, paperFoot, paperHead, usePaper } from "../ui/paper.js";

export const gradingRows = () => GRADING_SCALE.map(([, grade, points, marks, assessment]) => h("tr", {},
  h("th", { scope: "row" }, h("span", { class: "grading-badge", text: grade })),
  h("td", { text: points.toFixed(2) }), h("td", { text: marks }), h("td", { text: assessment })));

export const printGrading = {
  enter() {
    $("#gradingPaper").replaceChildren(
      paperHead("UIU grading system", "Official letter grades, grade points and marks"),
      h("table", { class: "grading-table" },
        h("thead", {}, h("tr", {}, ["Letter grade", "Grade point", "Marks (%)", "Assessment"].map(text => h("th", { scope: "col", text })))),
        h("tbody", {}, gradingRows())),
      h("p", { class: "paper-muted grading-policy" }, h("a", { href: GRADING_POLICY, target: "_blank", rel: "noopener noreferrer", text: "UIU grading policy" })),
      paperFoot());
    openPaper({ size: "A4 portrait", title: "UIU grading system", name: "uiu-grading-system" });
  },
  leave: closePaper
};

export const setupGradingExport = () => exportOptions("#gradingExportFormats", action => usePaper($("#gradingPaper"), action));
