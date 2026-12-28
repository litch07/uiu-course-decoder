// The course page: everything about one course in one place, in the same order everywhere.
import { courseCode, normalizeCourse, prerequisiteGraph } from "../../shared/catalog.js";
import { classTimes, examInfo, facultyText, needs, nextCourses, placeLine, resultRows, sectionText, standing } from "../../shared/course-page.js";
import { coursePlace, listedElsewhere, offeringStatus, programCourses, usedIn } from "../../shared/curriculum.js";
import { examOf } from "../../shared/exam-records.js";
import { examNotice } from "../../shared/plan.js";
import { guessProgram, PROGRAM_LABELS } from "../../shared/programs.js";
import { hasRecord } from "../../shared/record.js";
import { buildCourseReport, reportUrl } from "../../shared/report.js";
import { MESSAGES } from "../../shared/storage.js";
import { plannedTerm } from "../../shared/term.js";
import { joined } from "../../shared/words.js";
import { $, h, icon, plural } from "../dom.js";
import { back, go } from "../router.js";
import { courseName, origin, send, state } from "../store.js";
import { confirm } from "../ui/dialogs.js";
import { courseText } from "../ui/course-copy.js";
import { requestAdd, requestRemove } from "../ui/my-courses.js";
import { removeExam } from "../ui/saved-exams.js";
import { showToast } from "../ui/toast.js";

export const ORIGIN_TAGS = { custom: "Added by me", edited: "Edited by me", catalog: "" };

let code = "";
let guessFrom = "";

/** The program whose prerequisites are shown: My program, or a guess from the course where the student started. */
export const curriculumFor = start => state.profile.program || guessProgram(start);

const textButton = (text, onclick, danger = false) => h("button", { type: "button", class: "text-btn" + (danger ? " is-danger" : ""), text, onclick });

/** A course with its state, which opens its own page. One that is not in the catalog only says so. */
export function courseRow(target, { note = "", start = guessFrom, state: word = "", open = params => go("course", params) } = {}) {
  const known = !!state.catalog[target];
  return h(known ? "button" : "div", { class: "row", ...(known ? { type: "button", dataset: { code: target }, onclick: () => open({ code: target, guessFrom: start }) } : {}) },
    courseText(target, { lines: [note] }),
    word ? h("span", { class: "meta", text: word }) : null, known ? icon("chevron-line", "chevron") : null);
}

/* ---------- What it is to me ---------- */

function renderIntro(course) {
  const { program, major } = state.profile;
  const place = program && state.programs[program] ? coursePlace(state.programs[program], code) : "";
  const offering = place ? state.offerings[program] : null;
  const offered = offeringStatus(offering, code, plannedTerm(state.plan.term));
  const old = Object.keys(state.aliases).filter(alias => state.aliases[alias] === code);
  $("#coursePlace").textContent = placeLine(course.credits, place, PROGRAM_LABELS[program]);
  $("#courseMore").textContent = [offered && offered.text + ".", offered?.note && offered.note + ".", place && listedElsewhere(state.programs[program], offering, code),
    old.length && `Old code: ${joined(old)}.`].filter(Boolean).join(" ");
}

const editClass = params => go("class-edit", { code, ...params });

function renderClass() {
  const record = state.records.courses[code];
  $("#classCard").hidden = !record;
  if (!record) return;
  const times = classTimes(record).map(({ when, room, missing }) => h("div", { class: "row" },
    h("div", { class: "row-copy" }, h("strong", { text: when }), h("span", { text: room || "No room yet" })),
    missing < 0 ? null : textButton("Add room", () => editClass({ room: missing }))));
  const [section, faculty] = [sectionText(record), facultyText(record)];
  $("#classRows").replaceChildren(...[
    ...times,
    !times.length && !record.group && h("div", { class: "row" }, h("div", { class: "row-copy" }, h("strong", { text: "No class time yet" })), textButton("Add class time", () => editClass({ time: true }))),
    (section || faculty) && h("div", { class: "row" }, h("strong", { class: "row-copy", text: section || faculty }), section && faculty ? h("span", { class: "side", text: faculty }) : null),
    record.note && h("div", { class: "row" }, h("div", { class: "row-copy" }, h("span", { text: "Note" }), h("p", { text: record.note })))
  ].filter(Boolean));
}

async function mark(done) {
  const target = code;
  try { await send({ type: MESSAGES.markDone, code: target, done }); }
  catch { return showToast("Could not save. Nothing was changed.", "error"); }
  showToast(done ? `${target} is marked as done.` : `${target} is not marked as done any more.`, "success",
    { label: "Undo", run: () => send({ type: MESSAGES.markDone, code: target, done: !done }).catch(() => showToast("Could not undo. Try again.", "error")) });
}

const LINE_BUTTONS = {
  plan: () => textButton("Remove from my plan", () => requestRemove(code, "draft"), true),
  marked: () => textButton("Undo mark", () => mark(false)),
  result: () => null
};

function renderStanding() {
  const { lines, add, mark: canMark } = standing({ mine: state.mine.includes(code), planned: state.draft.includes(code), planTerm: state.plan.term, own: state.states[code] ?? null });
  $("#standingRows").replaceChildren(...lines.map(({ kind, text }) => h("div", { class: "row" }, h("strong", { class: "row-copy", text }), LINE_BUTTONS[kind]())));
  $("#courseActions").hidden = !add;
  $("#planAddBtn").className = "btn " + (add === "main" ? "btn-primary" : "btn-secondary");
  $("#doneBtn").hidden = !canMark;
}

/* ---------- Results and exam ---------- */

function renderResults() {
  const rows = resultRows(state.states[code]);
  $("#courseResults").hidden = !rows.length;
  $("#resultRows").replaceChildren(...rows.map(({ term, result }) => h("div", { class: "row" }, h("span", { class: "row-copy", text: term }), h("strong", { text: result }))));
}

function renderExam(course) {
  const { title, text, room, rooms, saved } = examInfo(course, examOf(state.exams, code));
  const notice = [state.mine, state.draft].filter(codes => codes.includes(code)).map(codes => examNotice(code, codes, state.catalog)).filter(Boolean)
    .sort((a, b) => (b.kind === "danger") - (a.kind === "danger"))[0];
  $("#examCard").replaceChildren(
    h("div", { class: "row" }, h("div", { class: "row-copy" }, h("strong", { text: title }), h("span", { text })), room ? h("strong", { class: "side is-strong", text: room }) : null),
    ...(rooms.length ? [h("div", { class: "row" }, h("div", { class: "row-copy" }, h("span", { text: "Find your room by your student ID:" }), rooms.map(line => h("p", { text: line }))))] : []),
    // A saved date and room say more than the usual day.
    ...(notice && !(saved && room) ? [h("p", { class: "list-note " + (notice.kind === "danger" ? "is-danger" : "is-warning"), text: notice.text })] : []),
    ...(saved ? [h("div", { class: "row" }, textButton("Remove the saved exam", () => removeExam(code), true))] : []));
}

/* ---------- Other courses ---------- */

function renderCourses() {
  const graph = prerequisiteGraph(state.catalog, curriculumFor(guessFrom));
  const known = hasRecord(state.record);
  const { rows, notes } = needs(graph.catalog[code], known ? state.states : null, state.completed);
  $("#needsRows").replaceChildren(...rows.map(row => courseRow(row.code, { state: row.state })), ...notes.map(text => h("p", { class: "list-note", text })));

  const unlocks = graph.unlocks(code);
  const program = state.programs[state.profile.program];
  $("#unlockRows").replaceChildren(...nextCourses(unlocks, program ? programCourses(program, state.major) : new Set()).map(target => courseRow(target)),
    ...(unlocks.length ? [] : [h("p", { class: "list-note", text: "No later course needs it." })]));
  const before = graph.chain(code).levels.reduce((sum, level) => sum + level.codes.length, 0);
  $("#roadmapRow").hidden = !before && !unlocks.length;
  $("#roadmapCounts").textContent = `${plural(before, "course")} before it, ${unlocks.length} after it`;
}

function renderUsedIn() {
  const others = usedIn(state.programs, code).filter(({ program }) => program !== state.profile.program);
  const inMine = others.length < usedIn(state.programs, code).length;
  $("#usedIn").hidden = !others.length;
  $("#usedInTitle").textContent = inMine ? "Also used in" : "Used in";
  $("#usedInCount").textContent = plural(others.length, "program");
  $("#usedInList").replaceChildren(...others.map(({ program, place }) =>
    h("div", { class: "row" }, h("div", { class: "row-copy" }, h("strong", { text: PROGRAM_LABELS[program] }), h("span", { text: place })))));
}

/* ---------- Page ---------- */

const REPORTS = { custom: ["addition", "Suggest this course"], edited: ["update", "Suggest this change"], catalog: ["correction", "Report an error"] };

function render() {
  const course = normalizeCourse(state.catalog[code]);
  $("#courseName").textContent = course.name || code;
  $("#courseCode").textContent = course.name ? code : "Name not listed";
  $("#courseOrigin").textContent = ORIGIN_TAGS[origin(code)];
  renderIntro(course);
  renderClass();
  renderStanding();
  renderResults();
  renderExam(course);
  renderCourses();
  renderUsedIn();
  $("#reportText").textContent = REPORTS[origin(code)][1];
}

function report() {
  const [kind] = REPORTS[origin(code)];
  chrome.tabs.create({ url: reportUrl(buildCourseReport(kind, code, state.catalog[code], kind === "update" ? state.layers.shared[code] : null)) });
}

async function moveToTrash() {
  const target = code;
  if (!(await confirm({ title: "Move to Trash?", courses: [{ code: target, name: courseName(target) }], desc: "This hides it in the catalog and on web pages. You can bring it back from Trash, under Course data.",
    confirmLabel: "Move to Trash", tone: "danger" }))) return;
  try {
    await send({ type: MESSAGES.updateTrash, action: "move", code: target });
    await back();
    showToast(`Moved ${target} to Trash.`, "info", { label: "Undo", run: async () => {
      try {
        await send({ type: MESSAGES.updateTrash, action: "restore", code: target });
        showToast(`${target} is back in the catalog.`, "success");
      } catch { showToast("Could not undo. Try again.", "error"); }
    } });
  } catch (error) { showToast(error.message, "error"); }
}

/** params: { code, guessFrom?, at? }  at: the part to scroll to, such as "#courseExam" */
export const course = {
  enter(params, restored) {
    code = courseCode(params.code);
    guessFrom = params.guessFrom || code;
    if (!state.catalog[code]) { back(); return; }
    $("#usedIn").open = restored?.usedIn ?? false;
    render();
  },
  save: () => ({ usedIn: $("#usedIn").open }),
  refresh() { if (state.catalog[code]) render(); }
};

export function setupCourse() {
  $("#classEditBtn").addEventListener("click", () => editClass());
  $("#planAddBtn").addEventListener("click", () => requestAdd(code, "draft"));
  $("#mineAddBtn").addEventListener("click", () => requestAdd(code, "mine"));
  $("#doneBtn").addEventListener("click", () => mark(true));
  $("#roadmapRow").addEventListener("click", () => go("roadmap", { code, guessFrom }));
  $("#detailsEditBtn").addEventListener("click", () => go("details-edit", { code }));
  $("#reportBtn").addEventListener("click", report);
  $("#trashCourseBtn").addEventListener("click", moveToTrash);
}
