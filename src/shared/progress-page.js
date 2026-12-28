// What the Results page shows: the credits, and every course of the degree with how it stands. Pure functions.
import { categoryCourses, isChoice, majorPlan, pickText, programSections, sumCredits, termWord } from "./curriculum.js";
import { choiceProgress, electiveProgress, isStarted, missingCourses } from "./eligibility.js";
import { attemptText, stateLabel } from "./record.js";
import { plural } from "./words.js";

/**
 * The credits: { title: "44 of 141 credits done", done and running: 0 to 1 or null, more: "13 more running", text, note }.
 * text: only when the student ticked courses, because those are not in UCAM
 * record: from cleanAcademicRecord; completed: the credits done
 */
export function creditCard({ record, states, completed, program = null }) {
  const total = record.degreeCredits ?? program?.credits ?? null;
  const running = sumCredits(Object.values(states).filter(({ state }) => state === "running").map(({ credits }) => credits ?? 0));
  const ticked = Object.values(states).filter(({ marked }) => marked).length;
  const from = [record.attempts.length && "your UCAM results", ticked && plural(ticked, "course") + " you ticked"].filter(Boolean).join(" and ");
  const done = total ? Math.min(1, completed / total) : null;
  return {
    title: total ? `${completed} of ${total} credits done` : plural(completed, "credit") + " done",
    done, running: total ? Math.min(1 - done, running / total) : null,
    more: running ? `${running} more running` : "",
    text: ticked ? `Counted from ${from}.` : "",
    note: record.degreeCredits && program?.credits && record.degreeCredits !== program.credits
      ? `UCAM says ${record.degreeCredits} credits and this program has ${program.credits}, so your batch may follow another plan. Check with your department.` : ""
  };
}

/** What is left up to now: { range: "Trimesters 1 to 6", left: 7 }. count: the trimesters reached */
function openSoFar(program, states, count, major) {
  const { courses, picks } = missingCourses(program, states, count, major);
  return { left: courses.length + picks.reduce((sum, pick) => sum + pick.count, 0), range: count === 1 ? `${termWord(program)} 1` : `${termWord(program)}s 1 to ${count}` };
}

/** "Trimesters 1 to 6: 7 courses still to complete", or "" when the trimester is not known. count: the trimesters reached */
export function leftSoFar(program, states, count, major = "") {
  if (!count) return "";
  const { range, left } = openSoFar(program, states, count, major);
  return `${range}: ${left ? plural(left, "course") + " still to complete" : "nothing left"}`;
}

const LISTS_SHOWN = 3;

/** How many courses a program asks for from its lists. */
export const wantedCourses = (program, major = "") => electiveProgress(program, {}, major).reduce((sum, { needed, part }) => sum + (part ? 0 : needed ?? 0), 0);

/** How far the student is with each list to choose from: [{ value: "2 of 5", text: "Electives" }] */
export function listFigures(program, states, major = "") {
  const figures = [];
  for (const { label, taken, needed, part } of electiveProgress(program, states, major)) {
    // What a list must have from the major stands with the list.
    if (part) figures.at(-1).text += `; ${label}: ${taken} of ${needed}`;
    else figures.push({ value: needed ? `${taken} of ${needed}` : String(taken), text: label });
  }
  return figures;
}

/**
 * The numbers at the top of Results: [{ value, text, warning }]. With results: what is open up to now, and the lists to choose from.
 * Without: what the program asks for. known: there are results; count: the trimesters reached
 */
export function resultFigures(program, { states, known, count = 0, major = "" }) {
  if (!known) {
    const wanted = wantedCourses(program, major);
    return [
      program.credits && { value: plural(program.credits, "credit"), text: "in this program" },
      program.plan && { value: plural(program.plan.length, termWord(program).toLowerCase()), text: "in its plan" },
      wanted && { value: plural(wanted, "course"), text: "to choose from lists" }
    ].filter(Boolean);
  }
  const now = count ? openSoFar(program, states, count, major) : null;
  return [now && { value: now.left ? `${now.left} open` : "Nothing open", text: "in " + now.range.toLowerCase(), ...(now.left ? { warning: true } : {}) }, ...listFigures(program, states, major).slice(0, LISTS_SHOWN)].filter(Boolean);
}

const NAMES = { planned: "In my plan", open: "Open" };

/** One course: { code, state: "done" | "running" | "planned" | "missed" | "open", label, grade, detail }. detail: every time it was taken */
function courseItem(code, states, planned) {
  const own = states[code];
  const state = isStarted(states, code) ? own.state : planned.includes(code) ? "planned" : own ? "missed" : "open";
  const attempts = own?.attempts ?? [];
  return {
    code, state, label: NAMES[state] ?? stateLabel(own),
    grade: own?.marked ? "ticked" : attempts.findLast(({ grade }) => grade)?.grade ?? (attempts.some(({ status }) => status === "waived") ? "waived" : ""),
    detail: own?.marked ? "Marked as done by you" : attempts.map(attemptText).join(", ")
  };
}

/** What fills the places of a category to choose from, those of the major first: [[code]]. A course and its lab fill one place together. */
function chosen(category, states, planned, major, fixed) {
  const own = (category.groups ?? []).filter(group => major && group.major === major).flatMap(({ courses }) => courses);
  const codes = [...new Set([...own, ...categoryCourses(category)])].filter(code => !fixed.has(code));
  const units = category.withLab ? codes.flatMap((code, index) => index % 2 ? [] : [codes.slice(index, index + 2)]) : codes.map(code => [code]);
  const all = test => units.filter(unit => unit.every(test));
  const started = [...all(code => states[code]?.state === "done"), ...all(code => isStarted(states, code) && states[code].state !== "done")];
  const counted = started.slice(0, choiceProgress(category, states, major).taken);
  return [...counted, ...all(code => !isStarted(states, code) && planned.includes(code))].slice(0, category.choose);
}

/**
 * The whole degree as cards: [{ title, credits, note, items }], the trimesters first, then what the plan does not place, and at the end
 * courses of the results that stand nowhere else. A program without a published plan has a card for each category.
 * item: see courseItem, or { category, text } for a place that is still to fill from a list
 */
export function degreeCards(program, states, catalog, { major = "", planned = [] } = {}) {
  const item = code => courseItem(code, states, planned);
  const cards = [];
  if (program) {
    const plan = majorPlan(program, major);
    const fixed = new Set(plan.flat().filter(entry => entry[0] !== "@"));
    const places = new Map(program.categories.filter(({ choose }) => choose).map(category => [category.name, chosen(category, states, planned, major, fixed)]));
    const sections = programSections(program, catalog, major);
    plan.forEach((entries, index) => cards.push({
      title: sections[index].title, credits: plural(sections[index].credits, "credit"), note: "",
      items: entries.flatMap(entry => {
        if (entry[0] !== "@") return [item(entry)];
        const category = entry.slice(1);
        return places.get(category)?.shift()?.map(item) ?? [{ category, text: pickText(category, program) }];
      })
    }));
    for (const { title, category: name, note, courses } of sections.slice(plan.length)) {
      const category = program.categories.find(entry => entry.name === name);
      if (!isChoice(category)) cards.push({ title, credits: "", note, items: courses.map(item) });
      else if (!plan.length && category.choose) {
        const filled = places.get(name);
        const left = category.choose - filled.length;
        cards.push({ title: name, credits: "", note, items: [...filled.flat().map(item), ...(left ? [{ category: name, text: pickText(name, program, left) }] : [])] });
      }
    }
  }
  const shown = new Set(cards.flatMap(({ items }) => items.map(({ code }) => code)));
  const others = Object.keys(states).filter(code => !shown.has(code));
  if (others.length) cards.push({ title: program ? "Other courses" : "My courses in UCAM", credits: "", note: program ? "In your results, but not part of this plan." : "", items: others.map(item) });
  return cards.filter(({ items }) => items.length);
}

/** How far one card of degreeCards is, in its closed line: { kind, text }. kind: as the state of a course. known: there are results */
export function cardProgress({ credits, items }, known) {
  if (!known) return { kind: "open", text: credits || plural(items.length, "course") };
  const count = wanted => items.filter(({ state }) => state === wanted).length;
  const done = count("done");
  if (done === items.length) return { kind: "done", text: "complete" };
  return { kind: count("missed") ? "missed" : done || count("running") ? "running" : "open", text: `${done} of ${items.length} done` };
}

/** The card to open first: the one with the most running courses, else the trimester the student has reached, else the first. count: the trimesters reached */
export function currentCard(cards, count = 0) {
  const running = cards.map(({ items }) => items.filter(({ state }) => state === "running").length);
  const most = Math.max(0, ...running);
  return most ? running.lastIndexOf(most) : Math.max(0, Math.min(count, cards.length) - 1);
}

/**
 * The degree as one bar for each trimester: [{ title, text, parts: ["done" | "running" | "open"] }], the done ones first.
 * Empty for a program without a published plan.
 */
export function degreeBars(program, states, catalog, major = "") {
  if (!program?.plan) return [];
  return degreeCards(program, states, catalog, { major }).slice(0, majorPlan(program, major).length).map(({ title, items }) => {
    const count = wanted => items.filter(({ state }) => state === wanted).length;
    const [done, running] = [count("done"), count("running")];
    return {
      title, text: `${title}: ${done} of ${plural(items.length, "course")} done` + (running ? `, ${running} running` : ""),
      parts: [...Array(done).fill("done"), ...Array(running).fill("running"), ...Array(items.length - done - running).fill("open")]
    };
  });
}
