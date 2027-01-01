// What the Results page shows: the credits, and every course of the degree with how it stands. Pure functions.
import { normalizeCourse } from "./catalog.js";
import { categoryCourses, groupName, isChoice, majorPlan, pickText, programSections, sumCredits, termWord } from "./curriculum.js";
import { choiceProgress, electiveProgress, isStarted, missingCourses } from "./eligibility.js";
import { attemptText, courseStates, markedTotals, stateLabel } from "./record.js";
import { gradePoint } from "./grading.js";
import { resultsByTrimester } from "./save-review.js";
import { guessTerm, termName, termNumber } from "./term.js";
import { plural } from "./words.js";

/** Only what is completed. */
const completedOnly = states => Object.fromEntries(Object.entries(states).filter(([, { state }]) => state === "done"));

/**
 * The credits: { title: "44 of 141 credits completed", percent: "31%" or "", done, running and planned: 0 to 1 or null, more: "13 credits running · 6 planned", text, note }.
 * text: only when the student marked courses, because those are not in UCAM
 * record: from cleanAcademicRecord; completed: the credits done; planned: the codes of My plan; creditsOf(code): the credits of a course, or null
 */
export function creditCard({ record, states, completed, program = null, planned = [], creditsOf = () => null }) {
  const total = record.degreeCredits ?? program?.credits ?? null;
  const running = sumCredits(Object.values(states).filter(({ state }) => state === "running").map(({ credits }) => credits ?? 0));
  const next = sumCredits(planned.filter(code => !isStarted(states, code)).map(code => creditsOf(code) ?? 0));
  const marked = markedTotals(states);
  const waived = Object.values(states).some(({ attempts = [] }) => attempts.some(({ status }) => status === "waived"));
  const done = total ? Math.min(1, completed / total) : null;
  return {
    title: total ? `${completed} of ${total} credits completed` : plural(completed, "credit") + " completed",
    // Rounding never says that a degree is complete before it is.
    percent: total ? (completed < total ? Math.min(99, Math.round(done * 100)) : 100) + "%" : "",
    done, running: total ? Math.min(1 - done, running / total) : null, planned: total ? Math.max(0, Math.min(1 - done - running / total, next / total)) : null,
    more: [running && plural(running, "credit") + " running", next && (running ? next : plural(next, "credit")) + " planned"].filter(Boolean).join(" · "),
    text: !marked.courses ? "" : (!record.attempts.length ? "Counted from " + plural(marked.courses, "course") : "Includes " + (marked.credits ? plural(marked.credits, "credit") : plural(marked.courses, "course"))) +
      ` you marked${marked.grades ? ` and ${plural(marked.grades, "grade")} you added` : ""}.`,
    note: [record.degreeCredits && program?.credits && record.degreeCredits !== program.credits
      ? `UCAM lists ${record.degreeCredits} required credits. The bundled curriculum lists ${program.credits}, so your batch may have different requirements.` : "",
      // Their table has not been seen with a row in it, so a total without courses is said.
      record.waivedCredits && !waived ? `UCAM lists ${plural(record.waivedCredits, "waived or transferred credit")}, but their courses could not be read.` : ""].filter(Boolean).join(" ")
  };
}

/** How a recorded trimester stands: its GPA, or why there is none. running: no GPA yet, and a course still runs. */
function standing(rows, [gpa]) {
  const running = !gpa && rows.some(({ state }) => state === "Running");
  return { running, status: gpa ? `${gpa.label.startsWith("Estimated") ? "Est. GPA" : "GPA"} ${gpa.value}` : running ? "Running" : "No GPA" };
}

/**
 * Results by trimester: the groups of resultsByTrimester, the newest first and the only open one, then what the student marked.
 * Each row has the code its course page opens with. totals: from termTotals
 */
export function resultHistory({ record, states, catalog, totals }) {
  const current = new Map(Object.entries(states).flatMap(([code, { attempts }]) => attempts.map(attempt => [attempt.code, code])));
  const marked = Object.entries(states).filter(([, own]) => own.marked).map(([code, { title, credits, grade = "" }]) =>
    ({ code, name: normalizeCourse(catalog[code]).name || title, credits, grade, point: gradePoint({ grade }), state: "Completed", open: code }));
  return [...resultsByTrimester(record.attempts, catalog, totals).map(group =>
    ({ ...group, ...standing(group.rows, group.totals), rows: group.rows.map(row => ({ ...row, open: current.get(row.code) ?? row.code })) })),
    ...(marked.length ? [{ title: "Marked completed", closed: true, rows: marked, totals: [] }] : [])];
}

/**
 * The trimesters to choose from in Results, the oldest first: [{ title, label, note, about }]. groups: from resultHistory
 * note: the GPA, or why there is none; about: everything in one line, for the tooltip and a screen reader. What the student marked has no trimester, so it only stands under All.
 */
export const termTiles = groups => groups.filter(({ term }) => term !== undefined).reverse().map(({ term, title, rows, totals, status, running }) =>
  ({ title, label: termName(term) || "Not listed", note: status.replace("Est. GPA", "Est."), running,
    about: [title, plural(rows.length, "course"), ...(running ? ["Running"] : []), ...totals.map(({ label, value }) => `${label} ${value}`)].join(", ") }));

/**
 * How many tiles of Results stand beside each other, all as wide as one another. Up to three make one row, more make two or three,
 * with as few places left over as that allows. From 22 tiles on there are seven, and the rows go on.
 */
export function tileColumns(tiles) {
  if (tiles <= 3) return Math.max(1, tiles);
  const fits = [7, 6, 5, 4, 3, 2].map(columns => ({ columns, rows: Math.ceil(tiles / columns) })).filter(({ rows }) => rows === 2 || rows === 3);
  const left = ({ columns, rows }) => columns * rows - tiles;
  return fits.sort((a, b) => left(a) - left(b))[0]?.columns ?? 7; // on a tie the fewer rows, which come first
}

/** The sign of a recorded course, as in the degree plan. */
export const resultSign = state => ({ Completed: "done", Waived: "done", Running: "running" })[state] ?? "missed";

/** What is left up to now: { range: "Trimesters 1 to 6", left: 7 }. count: the trimesters reached */
function openSoFar(program, states, count, major) {
  const { courses, picks } = missingCourses(program, states, count, major);
  return { left: courses.length + picks.reduce((sum, pick) => sum + pick.count, 0), range: count === 1 ? `${termWord(program)} 1` : `${termWord(program)}s 1 to ${count}` };
}

/** How many courses a program asks for from its lists. */
export const wantedCourses = (program, major = "") => electiveProgress(program, {}, major).reduce((sum, { needed, part }) => sum + (part ? 0 : needed ?? 0), 0);

const includesMajor = (count, label) => `Includes at least ${count} from ${label}`;

/** Progress figures with any major requirements on their own lines beneath the category. */
export function listFigures(program, states, major = "", draft = []) {
  const started = electiveProgress(program, states, major, draft);
  const figures = [];
  electiveProgress(program, completedOnly(states), major).forEach(({ label, taken, needed, part }, index) => {
    const { taken: inProgress, planned, plannedElsewhere } = started[index];
    const running = inProgress - taken;
    const value = needed ? `${taken} of ${needed}` : String(taken);
        // What a list must have from the major stands with the list.
    if (part) {
      const figure = figures.at(-1);
      const hasMoreParts = started[index - 1]?.part || started[index + 1]?.part;
      const heading = hasMoreParts ? label : program.majors?.word || "Major";
      const split = [planned && `${planned} here`, plannedElsewhere && `${plannedElsewhere} elsewhere`].filter(Boolean).join(", ");
      const plan = plannedElsewhere ? split : planned && `${planned} planned`;
      (figure.details ??= []).push(`${heading}: ${taken} of ${needed} done${plan ? ` · ${plan}` : ""}`);
    }
    else figures.push({ value, unit: "completed", text: label, ...(running && { running }), ...(planned && { planned }) });
  });
  return figures;
}

/**
 * The numbers at the top of Results: [{ value, text, warning }]. With results: what is open up to now. The chips say how far each list is.
 * Without: what the program asks for. known: there are results; count: the trimesters reached
 */
export function resultFigures(program, { states, known, count = 0, major = "" }) {
  if (!known) {
    const wanted = wantedCourses(program, major);
    return [
      program.credits && { value: plural(program.credits, "credit"), text: "in this program" },
      program.plan && { value: plural(program.plan.length, termWord(program).toLowerCase()), text: "in the curriculum" },
      wanted && { value: plural(wanted, "elective"), text: "required" }
    ].filter(Boolean);
  }
  const now = count ? openSoFar(program, states, count, major) : null;
  return now ? [{ value: now.left ? plural(now.left, "course") + " remaining" : "None remaining", text: "in " + now.range.toLowerCase(), ...(now.left ? { warning: true } : {}) }] : [];
}

/** Dated evidence for Results. A future plan can add a card without becoming the current trimester. */
export function degreeTimeline(program, record, profileBatch, planTerm, today = guessTerm()) {
  if (!program?.plan?.length || program.termName) return {};
  const batch = record.batch || profileBatch;
  const number = term => termNumber(batch, term);
  const latest = Math.max(0, ...record.attempts.map(({ term }) => number(term)));
  const active = Math.max(0, ...record.attempts.filter(({ status }) => status === "running").map(({ term }) => number(term)));
  return {
    batch, current: active || latest, planned: number(planTerm),
    reached: active || (latest && Math.max(latest, number(today)))
  };
}

const NAMES = { planned: "Planned", open: "Remaining" };

/** One course: { code, state: "done" | "running" | "planned" | "missed" | "open", label, grade, detail }. detail: every time it was taken */
function courseItem(code, states, planned) {
  const own = states[code];
  const state = isStarted(states, code) ? own.state : planned.includes(code) ? "planned" : own ? "missed" : "open";
  const attempts = own?.attempts ?? [];
  const graded = attempts.findLast(({ grade }) => grade);
  return {
    code, state, label: own?.marked ? "Marked by you" : NAMES[state] ?? stateLabel(own),
    grade: own?.marked ? own.grade ?? "" : graded?.grade ?? (attempts.some(({ status }) => status === "waived") ? "waived" : ""),
    point: state === "running" || state === "planned" ? null : gradePoint(own?.marked ? own : graded),
    detail: own?.marked ? "Marked as completed by you" : attempts.map(attemptText).join(", ")
  };
}

/** The states as they are once the planned courses are taken too. */
const withPlanned = (states, planned) => ({ ...states, ...Object.fromEntries(planned.filter(code => !isStarted(states, code)).map(code => [code, { state: "running" }])) });

/** What fills the places of a category to choose from, those of the major first: [[code]]. A course and its lab fill one place together. */
function chosen(category, states, planned, major, fixed) {
  const own = (category.groups ?? []).filter(group => major && group.major === major).flatMap(({ courses }) => courses);
  const codes = [...new Set([...own, ...categoryCourses(category)])].filter(code => !fixed.has(code));
  const units = category.withLab ? codes.flatMap((code, index) => index % 2 ? [] : [codes.slice(index, index + 2)]) : codes.map(code => [code]);
  const later = withPlanned(states, planned);
  const [started, next] = [states, later].map(all => units.filter(unit => unit.every(code => isStarted(all, code))));
  const isDone = unit => unit.every(code => states[code].state === "done");
  const counted = [...started.filter(isDone), ...started.filter(unit => !isDone(unit))].slice(0, choiceProgress(category, states, major).taken);
  return [...counted, ...next.filter(unit => !started.includes(unit))].slice(0, choiceProgress(category, later, major).taken);
}

const ORDER = ["done", "running", "planned", "missed"];

/**
 * The card of a list to choose from: every course of it that the student has or plans, then how many are still to choose. Null when it has nothing to say.
 * list: { done, running, needed }, courses and their labs counted as one; needed is null when UIU gives no number
 * placed: the trimesters have places for the list. A list of one course says nothing more than its place until the student has a course of it.
 * whole: one group of the list is taken as a whole: "open" when any can be taken, "placed" when the trimesters have the one of the major
 * elsewhere: courses that other cards account for. A list without a number, or one that is not required, leaves them out.
 */
function listCard(category, { program, states, planned, major, note, placed, whole, elsewhere }) {
  const { name, choose, optional } = category;
  const codes = categoryCourses(category).filter(code => (Object.hasOwn(states, code) || planned.includes(code)) && !((optional || !choose) && elsewhere.has(code)));
  if (!codes.length && (optional || whole === "placed" || (placed && choose === 1))) return null;
  const items = codes.map(code => courseItem(code, states, planned)).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const later = withPlanned(states, planned);
  const count = wanted => items.filter(({ state }) => state === wanted).length;
  let [done, running, needed, open] = [count("done"), count("running"), null, items.length ? "" : `Choose from ${name}`];
  const majorDetails = [];
  if (choose) {
    const completed = choiceProgress(category, completedOnly(states), major);
    done = completed.taken;
    for (const { group, needs } of completed.parts) {
      if (needs > 0 && needs < choose) majorDetails.push(includesMajor(needs, groupName(program, group)) + ".");
    }
    running = choiceProgress(category, states, major).taken - done;
    needed = choose;
    const left = choose - choiceProgress(category, later, major).taken;
    open = left ? pickText(name, program, left) : "";
  } else if (whole === "open") {
    // The group with the fewest courses left is the one the student seems to take.
    const left = Math.min(...category.groups.map(({ courses }) => courses.filter(code => !isStarted(later, code)).length));
    needed = left + codes.filter(code => isStarted(later, code)).length;
    open = !left ? "" : left === needed ? pickText(name, program) : `${plural(left, "course")} from ${name}`;
  }
  if (open) items.push({ category: name, text: open });
  return { title: name, credits: "", note, items, list: { done, running, needed }, ...(majorDetails.length && { majorDetails }) };
}

/** Later trimesters come from dated attempts, the plan, or requirements still open after the last curriculum term. */
function laterCards(program, states, planned, major, length, timeline) {
  const { batch, planned: plannedTerm, reached } = timeline;
  const terms = new Map();
  const termItems = term => {
    if (!terms.has(term)) terms.set(term, []);
    return terms.get(term);
  };
  const attempts = new Map();
  for (const [code, own] of Object.entries(states)) {
    for (const attempt of own.attempts ?? []) {
      const term = termNumber(batch, attempt.term);
      if (term <= length) continue;
      if (!attempts.has(term)) attempts.set(term, []);
      attempts.get(term).push({ ...attempt, code });
    }
  }
  for (const [term, rows] of attempts) {
    const own = courseStates({ attempts: rows, marked: [] });
    termItems(term).push(...Object.keys(own).map(code => courseItem(code, own, [])));
  }
  if (plannedTerm > length && planned.length) {
    const items = termItems(plannedTerm);
    const attempted = new Set(items.map(({ code }) => code));
    items.push(...planned.filter(code => !attempted.has(code)).map(code => courseItem(code, {}, planned)));
  }
  if (reached > length) {
    const { courses, picks } = missingCourses(program, withPlanned(states, planned), length, major);
    const items = termItems(reached);
    const attempted = new Set(items.map(({ code }) => code));
    items.push(...courses.filter(code => !attempted.has(code)).map(code => courseItem(code, states, [])),
      ...picks.map(({ category, count }) => ({ category, text: pickText(category, program, count) })));
  }
  return [...terms].filter(([, items]) => items.length).sort(([a], [b]) => a - b).map(([term, items]) => ({
    term, title: `${termWord(program)} ${term}`, credits: "", note: "", items
  }));
}

/**
 * The whole degree as cards: [{ term, title, credits, note, items, list }], the trimesters first (term: 1, 2, ...), then what the plan does not place and
 * each list to choose from (list: see listCard), whose courses fill places in the trimesters too, and at the end courses that stand nowhere else.
 * A list that is not required only has a card once the student has a course of it. A program without a published plan has a card for each category.
 * item: see courseItem, or { category, text } for places that are still to fill from a list
 */
export function degreeCards(program, states, catalog, { major = "", planned = [], timeline = {} } = {}) {
  const item = code => courseItem(code, states, planned);
  const cards = [];
  let later = [];
  if (program) {
    const plan = majorPlan(program, major);
    const fixed = new Set(plan.flat().filter(entry => entry[0] !== "@"));
    const places = new Map(program.categories.filter(({ choose }) => choose).map(category => [category.name, chosen(category, states, planned, major, fixed)]));
    const sections = programSections(program, catalog, major);
    plan.forEach((entries, index) => cards.push({
      term: index + 1, title: sections[index].title, credits: plural(sections[index].credits, "credit"), note: "",
      items: entries.flatMap(entry => {
        if (entry[0] !== "@") return [item(entry)];
        const category = entry.slice(1);
        return places.get(category)?.shift()?.map(item) ?? [{ category, text: pickText(category, program) }];
      })
    }));
    later = laterCards(program, states, planned, major, plan.length, timeline);
    const coursesOf = test => program.categories.filter(test).flatMap(categoryCourses);
    const compulsory = new Set([...fixed, ...coursesOf(category => !isChoice(category))]);
    const required = new Set([...compulsory, ...coursesOf(category => isChoice(category) && !category.optional)]);
    for (const category of program.categories) {
      const section = sections.slice(plan.length).find(entry => entry.category === category.name);
      if (isChoice(category)) {
        const entry = "@" + category.name;
        const placed = (program.plan ?? []).flat().includes(entry);
        const whole = category.choose || !placed ? "" : plan.flat().includes(entry) ? "open" : "placed";
        cards.push(listCard(category, { program, states, planned, major, note: section?.note ?? category.note ?? "", placed, whole, elsewhere: category.optional ? required : compulsory }));
      } else if (section) cards.push({ title: section.title, credits: "", note: section.note, items: section.courses.map(item) });
    }
  }
  const kept = cards.filter(card => card?.items.length);
  const shown = new Set(kept.flatMap(({ items }) => items.map(({ code }) => code)));
  const others = [...new Set([...Object.keys(states), ...program ? planned : []])].filter(code => !shown.has(code));
  if (others.length) kept.push({ title: program ? "Other courses" : "Courses from UCAM results", credits: "", note: program ? "Not part of this curriculum." : "", items: others.map(item) });
  if (later.length) kept.splice(kept.filter(({ term }) => term).length, 0, ...later);
  return kept;
}

/** The parts of a card's courses that are done, running, not passed and planned, for its bar: { done, running, missed, planned }, each 0 to 1. */
export function cardShares({ items }) {
  const share = wanted => items.filter(({ state }) => state === wanted).length / items.length;
  return { done: share("done"), running: share("running"), missed: share("missed"), planned: share("planned") };
}

/** How far one card of degreeCards is, in words: { kind, text }. kind: as the state of a course. known: there are results */
export function cardProgress({ credits, items, list }, known) {
  const total = list ? list.needed : items.length;
  if (!known) return { kind: "open", text: credits || (total ? plural(total, "course") : "") };
  const count = wanted => items.filter(({ state }) => state === wanted).length;
  const done = list?.done ?? count("done");
  if (total && done >= total) return { kind: "done", text: "complete" };
  return { kind: count("missed") ? "missed" : done || count("running") ? "running" : "open", text: total ? `${done} of ${total} completed` : `${done} completed` };
}

const MOST_PARTS = 12;

/**
 * The parts of the bar of a count such as "2 of 5": [{ kind: "done" | "running" | "planned" | "open", size }], or null for a count without an end.
 * One part for each course. A long list has one part for each kind.
 */
export function countParts(value, { running = 0, planned = 0 } = {}) {
  const [, taken, total] = value.match(/^(\d+) of (\d+)$/)?.map(Number) ?? [];
  if (!total) return null;
  let left = total;
  const kinds = Object.entries({ done: taken, running, planned, open: total }).map(([kind, count]) => {
    const size = Math.min(left, count);
    left -= size;
    return { kind, size };
  }).filter(({ size }) => size);
  return total > MOST_PARTS ? kinds : kinds.flatMap(({ kind, size }) => Array.from({ length: size }, () => ({ kind, size: 1 })));
}

/** The same for a list on its button: { value, unit }, the count and what it counts. */
export function cardFigure(card, known) {
  const { credits, items, list } = card;
  const total = list ? list.needed : items.length;
  if (!known) {
    const [, value = "", unit = ""] = cardProgress(card, false).text.match(/^(\S*) ?(.*)$/);
    return { value, unit };
  }
  const done = list?.done ?? items.filter(({ state }) => state === "done").length;
  return { value: total ? `${Math.min(done, total)} of ${total}` : String(done), unit: "completed" };
}

/** Prefer the dated trimester, with curriculum progress as a fallback when Results has no usable term codes. */
export function currentCard(cards, count = 0, current = 0) {
  const dated = cards.findIndex(({ term }) => term === current);
  if (dated >= 0) return dated;
  const terms = cards.filter(({ term }) => term); // they come first
  const running = (terms.length ? terms : cards).map(({ items }) => items.filter(({ state }) => state === "running").length);
  const most = Math.max(0, ...running);
  return most ? running.lastIndexOf(most) : Math.max(0, Math.min(count, running.length) - 1);
}
