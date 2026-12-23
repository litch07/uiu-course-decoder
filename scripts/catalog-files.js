// Turns the files in catalog/ into courses.json, data/programs.json, data/offerings.json and the readable pages.
// Everything except readSource() is a pure function.
import { existsSync, readdirSync } from "node:fs";
import { courseCode, parseJson } from "../src/shared/catalog.js";
import { categoryCourses, groupName, isChoice, pickText, planCredits, sumCredits as sum, termWord, trimesterCredits } from "../src/shared/curriculum.js";
import { PROGRAM_GROUPS, PROGRAM_LABELS, isProgram } from "../src/shared/programs.js";
import { isTerm, termName } from "../src/shared/term.js";
import { readText, ROOT } from "./data-files.js";

const REPORT = "https://github.com/litch07/uiu-course-decoder/issues";
/** `remark` is about UIU's documents. It is shown on the pages in catalog/ and never reaches the extension. */
const COURSE_FIELDS = ["name", "credits", "prerequisites", "prerequisiteNote", "remark"];
const PROGRAMS = PROGRAM_GROUPS.flatMap(([, programs]) => programs.map(([key]) => key));
const prefixOf = code => code.split(" ")[0];
const lower = value => value[0].toLowerCase() + value.slice(1);

/** Every file in catalog/, parsed: { departments, programs, offerings } by file name, plus exams and leftovers. */
export function readSource(root = ROOT) {
  const read = path => {
    try { return parseJson(readText(path, root)); } catch (error) { throw new Error(path + ": " + error.message); }
  };
  const folder = name => existsSync(root + "catalog/" + name)
    ? Object.fromEntries(readdirSync(root + "catalog/" + name).filter(file => file.endsWith(".json")).sort()
      .map(file => [file.slice(0, -5), read(`catalog/${name}/${file}`)]))
    : {};
  return {
    departments: folder("departments"), programs: folder("programs"), offerings: folder("offerings"),
    exams: read("catalog/exam-days.json"), leftovers: read("catalog/leftovers.json")
  };
}

/** The catalog the extension downloads. Throws when a course is in the wrong file or in two files. */
export function buildCourses({ departments, programs, exams }) {
  const owner = new Map();
  const found = new Map();
  for (const [file, { prefixes, courses }] of Object.entries(departments)) {
    for (const prefix of prefixes) {
      if (owner.has(prefix)) throw new Error(`departments/${file}.json: ${prefix} already belongs to ${owner.get(prefix)}.json`);
      owner.set(prefix, file);
    }
    for (const [code, course] of Object.entries(courses)) {
      if (courseCode(code) !== code) throw new Error(`departments/${file}.json: write "${code}" as "${courseCode(code)}"`);
      if (!prefixes.includes(prefixOf(code))) throw new Error(`departments/${file}.json: ${code} does not belong here (prefixes: ${prefixes.join(", ")})`);
      const unknown = Object.keys(course).find(field => !COURSE_FIELDS.includes(field));
      if (unknown) throw new Error(`departments/${file}.json: ${code} has an unknown field "${unknown}"`);
      found.set(code, course);
    }
  }
  const known = (code, where) => { if (!found.has(code)) throw new Error(`${where}: ${code} is not in any department file`); };
  for (const code of Object.keys(exams.courses)) known(code, "exam-days.json");

  const result = {};
  for (const code of [...found.keys()].sort()) {
    const course = found.get(code);
    const [examDay = "", examSlot = ""] = exams.courses[code] ?? [];
    result[code] = {
      name: course.name, ...(course.credits != null && { credits: course.credits }), examDay, examSlot,
      prerequisites: course.prerequisites ?? [],
      ...(course.prerequisiteNote && { prerequisiteNote: course.prerequisiteNote })
    };
  }
  for (const key of PROGRAMS) {
    for (const [code, rule] of Object.entries(programs[key]?.prerequisites ?? {})) {
      known(code, `programs/${key}.json`);
      (result[code].prerequisiteVariants ??= {})[key] = { prerequisites: rule.prerequisites, source: rule.source };
    }
  }
  return result;
}

/** Majors and the groups that belong to them, and the lists that pair a course with its lab. */
function checkMajors({ majors, categories }, fail) {
  const items = majors?.items ?? {};
  if (majors && (!majors.word || !Object.keys(items).length)) fail('"majors" needs "word" and "items"');
  const badId = Object.keys(items).find(id => !/^[a-z0-9-]{1,40}$/.test(id));
  if (badId) fail(`write the major "${badId}" with small letters, digits and hyphens`);
  for (const category of categories) {
    const groups = category.groups ?? [];
    for (const group of groups) {
      if (group.major === undefined && !group.name) fail(`a group in "${category.name}" needs "major" or "name"`);
      if (group.major !== undefined && !Object.hasOwn(items, group.major)) fail(`"${category.name}" names the major "${group.major}", which is not in "majors"`);
      if (group.needs > group.courses.length) fail(`"${category.name}" needs more courses of "${group.major}" than it lists`);
    }
    for (const id of Object.keys(items)) {
      const own = groups.filter(group => group.major === id);
      const codes = own.flatMap(group => group.courses);
      if (new Set(codes).size !== codes.length) fail(`"${category.name}" lists a course of "${id}" twice`);
      if (category.choose && own.reduce((sum, group) => sum + (group.needs ?? category.majorNeeds ?? 0), 0) > category.choose) {
        fail(`"${id}" needs more courses than "${category.name}" lets a student choose`);
      }
    }
    if (category.withLab) {
      for (const codes of [category.courses ?? [], ...groups.map(group => group.courses)]) {
        const alone = codes.find((code, index) => index % 2 === 0 && codes[index + 1] !== code.replace(/\d+$/, number => Number(number) + 1));
        if (alone) fail(`"${category.name}" must have the lab of ${alone} right after it`);
      }
    }
  }
  const unused = Object.keys(items).find(id => !categories.some(category => category.groups?.some(group => group.major === id)));
  if (unused) fail(`the major "${unused}" has no courses`);
}

function checkPrograms(programs) {
  for (const [key, program] of Object.entries(programs)) {
    const fail = message => { throw new Error(`programs/${key}.json: ${message}`); };
    if (!isProgram(key)) fail("the file name must be a program key from src/shared/programs.js");
    for (const field of ["curriculum", "source", "checked"]) if (!program[field]) fail(`"${field}" is missing`);
    if (!Array.isArray(program.gaps) || !Array.isArray(program.categories)) fail('"gaps" and "categories" must be lists');
    checkMajors(program, fail);
    const names = program.categories.map(category => category.name);
    if (new Set(names).size !== names.length) fail("two categories have the same name");
    for (const code of [...program.categories.flatMap(categoryCourses), ...(program.plan ?? []).flat().filter(item => item[0] !== "@")]) {
      if (courseCode(code) !== code) fail(`write "${code}" as "${courseCode(code)}"`);
    }
    for (const item of (program.plan ?? []).flat()) {
      if (item[0] === "@" && !names.includes(item.slice(1))) fail(`the plan names "${item}", but no category has that name`);
    }
  }
}

function checkOfferings(offerings) {
  for (const [file, offering] of Object.entries(offerings)) {
    const fail = message => { throw new Error(`offerings/${file}.json: ${message}`); };
    if (!isTerm(offering.term) || !file.startsWith(offering.term + "-")) fail("the file name must start with its term code");
    if (!offering.programs?.length || !offering.programs.every(isProgram)) fail('"programs" must list program keys');
    if (typeof offering.complete !== "boolean" || !offering.source) fail('"complete" and "source" are needed');
    if (new Set(offering.courses).size !== offering.courses.length) fail("a course is listed twice");
    const extra = [...Object.keys(offering.plan ?? {}), ...Object.keys(offering.notes ?? {})].find(code => !offering.courses.includes(code));
    if (extra) fail(`${extra} is not in "courses"`);
  }
}

/** data/programs.json: categories and trimester plans, without the prerequisite rules that courses.json already has. */
export function buildPrograms({ programs }) {
  checkPrograms(programs);
  return Object.fromEntries(PROGRAMS.filter(key => programs[key]).map(key => {
    const { prerequisites, ...program } = programs[key];
    return [key, program];
  }));
}

/** data/offerings.json: the newest offering of each program. */
export function buildOfferings({ offerings }) {
  checkOfferings(offerings);
  const result = {};
  for (const key of PROGRAMS) {
    const newest = Object.values(offerings).filter(offering => offering.programs.includes(key)).sort((a, b) => b.term.localeCompare(a.term))[0];
    if (newest) {
      const { programs, ...offering } = newest;
      result[key] = offering;
    }
  }
  return result;
}

/**
 * What someone should compare with UIU's documents, as [{ type, text }].
 * `partners` are the other programs that share this offering list.
 */
export function findChecks(key, program, offering, courses, partners = []) {
  const checks = [];
  const add = (type, text) => checks.push({ type, text });
  const plan = program.plan ?? [];
  const term = program.termName ?? "trimester";
  const place = new Map(plan.flatMap((codes, index) => codes.filter(item => item[0] !== "@").map(code => [code, index + 1])));
  const listed = new Set(program.categories.flatMap(categoryCourses));
  const offered = new Set(offering?.courses ?? []);
  const every = [...new Set([...listed, ...place.keys(), ...offered])];

  for (const code of every) if (!courses[code]) add("unknown", `${code} is not in the catalog.`);
  if (offering?.complete) {
    plan.forEach((items, index) => {
      const missing = items.filter(item => item[0] !== "@" && !offered.has(item));
      if (missing.length) add("not-offered", `In ${term} ${index + 1} of the plan but not in the ${termName(offering.term)} list: ${missing.join(", ")}.`);
    });
  }
  const shared = new Set(partners.flatMap(other => other.categories.flatMap(categoryCourses)));
  for (const code of offered) {
    if (courses[code] && !listed.has(code) && !shared.has(code)) add("unlisted", `${code} is in the ${termName(offering.term)} list but not in this program's courses.`);
  }
  for (const code of place.keys()) if (courses[code] && !listed.has(code)) add("unlisted", `${code} is in the ${term} plan but not in this program's courses.`);
  if (plan.length) {
    for (const category of program.categories.filter(item => !isChoice(item) && !item.after)) {
      for (const code of categoryCourses(category)) if (!place.has(code)) add("unplaced", `${code} (${category.name}) is in no ${term} of the plan.`);
    }
    plan.forEach((items, index) => {
      const published = program.planCredits?.[index];
      const total = sum(items.map(item => planCredits(item, program, courses)));
      if (published != null && total !== published) add("credits", `${term} ${index + 1} adds up to ${total} credits; UIU says ${published}.`);
    });
    const total = sum(plan.flat().map(item => planCredits(item, program, courses)));
    const later = sum(program.categories.filter(item => item.after).map(item => item.credits ?? 0));
    if (program.credits && total !== sum([program.credits, -later])) {
      add("credits", `The plan adds up to ${total} credits; the degree needs ${sum([program.credits, -later])}${later ? " before the last requirement" : ""}.`);
    }
  }
  const counted = program.categories.filter(item => !item.optional);
  if (program.credits && counted.every(item => item.credits) && sum(counted.map(item => item.credits)) !== program.credits) {
    add("credits", `The categories add up to ${sum(counted.map(item => item.credits))} credits; the degree needs ${program.credits}.`);
  }
  for (const category of counted.filter(item => !isChoice(item) && item.credits && item.courses?.length)) {
    const total = sum(category.courses.map(code => courses[code]?.credits ?? 0));
    if (total !== category.credits) add("credits", `${category.name}: the courses add up to ${total} credits; UIU says ${category.credits}.`);
  }
  const extra = new Set(program.categories.filter(item => item.optional).flatMap(categoryCourses));
  for (const code of new Set([...listed, ...place.keys()])) {
    const course = courses[code];
    for (const need of course?.prerequisiteVariants?.[key]?.prerequisites ?? course?.prerequisites ?? []) {
      if (need === "None") continue;
      if (place.has(code) && place.get(need) >= place.get(code)) {
        add("order", `${code} (${term} ${place.get(code)}) needs ${need}, which the plan has in ${term} ${place.get(need)}.`);
      } else if (!listed.has(need) && !extra.has(code)) {
        add("outside", `${code} needs ${need}, which is not in this program's courses.`);
      }
    }
  }
  return checks;
}

/** Catalog courses that no program lists, for the leftovers check. */
export function coursesInNoProgram(programs, courses) {
  const listed = new Set(Object.values(programs).flatMap(program => [...program.categories.flatMap(categoryCourses), ...(program.plan ?? []).flat()]));
  return Object.keys(courses).filter(code => !listed.has(code));
}

const cell = value => String(value ?? "").replaceAll("|", "\\|");
const row = values => `| ${values.map(cell).join(" | ")} |`;
const table = (head, rows) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** The Markdown page of one program. remarks: { code: text } */
export function programPage(key, program, offering, courses, checks, remarks = {}) {
  const Term = termWord(program);
  const term = Term.toLowerCase();
  const plan = program.plan ?? [];
  const placed = new Set(plan.flat());
  const chosen = new Set(program.categories.filter(isChoice).flatMap(categoryCourses));
  const offered = new Set(offering?.courses ?? []);
  const head = ["Code", "Course", "Credits", "Prerequisites", ...(offering ? [termName(offering.term)] : [])];
  const status = (code, index) => {
    if (!offered.has(code)) return offering.complete ? "Not listed" : "";
    const listedIn = offering.plan?.[code];
    return ["Listed", index && listedIn && listedIn !== index ? `as ${term} ${listedIn}` : "", offering.notes?.[code] ? lower(offering.notes[code]) : ""]
      .filter(Boolean).join(", ");
  };
  const line = (code, index) => {
    const course = courses[code];
    const needs = course?.prerequisiteVariants?.[key]?.prerequisites ?? course?.prerequisites ?? [];
    return [code, (course?.name ?? "Not in the catalog") + (index && chosen.has(code) ? " (optional)" : ""), course?.credits ?? "",
      [needs.join(", "), course?.prerequisiteNote].filter(Boolean).join(". "), ...(offering ? [status(code, index)] : [])];
  };
  const rule = category => [category.credits ? plural(category.credits, "credit") : "",
    category.choose ? "choose " + category.choose : category.groups ? "choose one group" : "", category.after ?? ""].filter(Boolean).join(", ");

  const out = [`# ${PROGRAM_LABELS[key]}`, "",
    `<!-- Made by scripts/build-catalog.js. Edit catalog/programs/${key}.json instead. -->`, "",
    `- Curriculum: ${program.curriculum}`,
    `- Credits: ${program.credits ?? "UIU publishes no total"}`,
    `- Source: ${program.source}${program.planSource ? `\n- ${Term} plan: ${program.planSource}` : ""}`,
    ...(program.majors ? [`- ${program.majors.word}s: ${Object.values(program.majors.items).join(", ")}`] : []),
    `- Last checked: ${program.checked}`,
    offering
      ? `- Offered courses: ${termName(offering.term)}, published ${offering.published}, ${offering.source}${offering.complete ? "" : ". This is only part of the list, so a blank cell does not mean a course is not offered"}`
      : "- Offered courses: no list found"];
  if (offering?.complete) {
    out.push("", `"Not listed" means the course is not in the department's ${termName(offering.term)} list. The list can change after it is published, so check UCAM too.`);
  }
  if (program.gaps.length) out.push("", "## What UIU's documents leave open", "", ...program.gaps.map(gap => "- " + gap));

  out.push("", `## Courses by ${term}`);
  if (!plan.length) out.push("", `UIU has published no ${term} plan for this program.`);
  plan.forEach((items, index) => {
    out.push("", `### ${Term} ${index + 1} (${plural(trimesterCredits(program, index, courses), "credit")})`, "",
      table(head, items.map(item => item[0] === "@"
        ? ["", pickText(item.slice(1), program), planCredits(item, program, courses) || "", "", ...(offering ? [""] : [])] : line(item, index + 1))));
  });

  out.push("", "## Courses by category");
  for (const category of program.categories) {
    const all = categoryCourses(category);
    out.push("", `### ${category.name}${rule(category) ? ` (${rule(category)})` : ""}`);
    if (category.note) out.push("", category.note);
    if (!all.length) continue;
    if (!isChoice(category) && all.every(code => placed.has(code))) { out.push("", all.join(", ")); continue; }
    if (category.courses?.length) out.push("", table(head, category.courses.map(code => line(code))));
    for (const group of category.groups ?? []) {
      out.push("", `**${groupName(program, group)}**${group.note ? ". " + group.note : ""}`, "", table(head, group.courses.map(code => line(code))));
    }
  }

  const remarked = [...new Set([...plan.flat(), ...program.categories.flatMap(categoryCourses)])].filter(code => remarks[code]).sort();
  if (remarked.length) out.push("", "## Remarks on UIU's documents", "", ...remarked.map(code => `- ${code}: ${remarks[code]}`));

  out.push("", "## To check", "", ...(checks.length ? checks.map(check => "- " + check.text) : ["Nothing to check."]), "",
    `Found a mistake? [Report it](${REPORT}) with a link to the UIU page that shows the right value.`, "");
  return out.join("\n");
}

/** catalog/README.md: every program with its size, last check and open points. */
export function indexPage(data, offerings, courses, checks, leftovers) {
  const rows = PROGRAMS.filter(key => data.programs[key]).map(key => {
    const program = data.programs[key];
    const offering = offerings[key];
    return [`[${PROGRAM_LABELS[key]}](pages/${key}.md)`, program.curriculum, new Set(program.categories.flatMap(categoryCourses)).size,
      program.plan ? `${program.plan.length} ${program.termName ?? "trimester"}s` : "Not published",
      offering ? termName(offering.term) + (offering.complete ? "" : " (part)") : "Not found", program.checked, checks[key].length];
  });
  const departments = Object.entries(data.departments).map(([file, { title, prefixes, courses: list }]) =>
    [`[${file}.json](departments/${file}.json)`, title, Object.keys(list).length, prefixes.join(", ")]);
  const lines = ["# Course catalog", "",
    "<!-- Made by scripts/build-catalog.js. -->", "",
    `${Object.keys(courses).length} courses. Edit the files in \`departments/\`, \`programs/\`, \`offerings/\` and \`exam-days.json\`, then run \`node scripts/build-catalog.js\`. The steps are in [CONTRIBUTING.md](../CONTRIBUTING.md#edit-the-shared-catalog-in-a-pull-request).`, "",
    "## Programs", "", table(["Program", "Curriculum", "Courses", "Plan", "Newest offering", "Last checked", "To check"], rows), "",
    "## Department files", "", table(["File", "Department", "Courses", "Prefixes"], departments), "",
    "## Courses in no program", "",
    ...(leftovers.length ? [table(["Code", "Course", "Why it is kept"], leftovers.map(code => [code, courses[code].name, data.leftovers[code] ?? "No reason given"]))] : ["None."]), ""];
  return lines.join("\n");
}

/** One entry per line, so a change shows up as one changed line in a diff. */
export const compactJson = data => "{\n" + Object.entries(data).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(",\n") + "\n}\n";

/** { files: { path: text }, checks: { program: [...] }, leftovers } */
export function buildAll(source) {
  const courses = buildCourses(source);
  const programs = buildPrograms(source);
  const offerings = buildOfferings(source);
  const checks = Object.fromEntries(Object.keys(programs).map(key => {
    const shared = Object.values(source.offerings).find(item => item.source === offerings[key]?.source && item.term === offerings[key].term);
    const partners = (shared?.programs ?? []).filter(other => other !== key && programs[other]).map(other => programs[other]);
    return [key, findChecks(key, programs[key], offerings[key], courses, partners)];
  }));
  const leftovers = coursesInNoProgram(programs, courses);
  const remarks = Object.fromEntries(Object.values(source.departments).flatMap(({ courses }) => Object.entries(courses))
    .filter(([, { remark }]) => remark).map(([code, { remark }]) => [code, remark]));
  const files = {
    "courses.json": JSON.stringify(courses, null, 2) + "\n",
    "data/programs.json": compactJson(programs),
    "data/offerings.json": compactJson(offerings),
    "catalog/README.md": indexPage(source, offerings, courses, checks, leftovers)
  };
  for (const key of Object.keys(programs)) files[`catalog/pages/${key}.md`] = programPage(key, programs[key], offerings[key], courses, checks[key], remarks);
  return { files, checks, leftovers };
}
