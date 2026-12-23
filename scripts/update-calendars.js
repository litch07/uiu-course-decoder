// Reads UIU's calendar page and updates data/calendar/ and data/sources/. The workflow update-calendars.yml runs it every day.
//   node scripts/update-calendars.js [--check] [--force] [--page saved.html] [--report problems.md]
// --check writes nothing and fails when there is a problem. --force publishes although a person should look at it.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { checkCalendar } from "../src/shared/academic-calendar.js";
import { pdfLines } from "../src/shared/pdf-text.js";
import { dateStamp } from "../src/shared/time.js";
import { CALENDAR_PAGE } from "./calendar-page.js";
import { revisionDate } from "./calendar-text.js";
import { commitMessage, planUpdate, problemReport } from "./calendar-update.js";
import { readText, ROOT } from "./data-files.js";

const { values: options } = parseArgs({ options: {
  check: { type: "boolean" }, force: { type: "boolean" }, page: { type: "string" }, report: { type: "string" }
} });
const TRIES = 4;
const wait = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));

/** Downloads from UIU's website, trying again when it does not answer. */
async function download(url) {
  for (let left = TRIES - 1; ; left--) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (!left) throw new Error(`${url} could not be opened (${error.cause?.code ?? error.message}).`);
      await wait(30);
    }
  }
}

/** The "Revised 01-24.10.26" line of a PDF. A PDF without a readable one counts as revised on the day it was noticed. */
async function revisionLine({ pdf }) {
  const [year, month, day] = dateStamp().split("-");
  const today = `Revised 01-${day}.${month}.${year.slice(2)}`;
  if (!pdf.startsWith("https://www.uiu.ac.bd/")) return today;
  const lines = await download(pdf).then(pdfLines).catch(() => []);
  return lines.map(line => line.map(({ text }) => text).join("").replace(/\s+/g, " ").trim()).find(revisionDate) ?? today;
}

function filesInUse() {
  const folder = ROOT + "data/calendar";
  const names = existsSync(folder) ? readdirSync(folder).filter(name => name.endsWith(".json")).map(name => name.slice(0, -5)) : [];
  return Object.fromEntries(names.map(name => {
    const source = `data/sources/${name}.txt`;
    return [name, { calendar: checkCalendar(JSON.parse(readText(`data/calendar/${name}.json`))), text: existsSync(ROOT + source) ? readText(source) : "" }];
  }));
}

async function plan(files) {
  let html;
  try {
    html = options.page ? readFileSync(options.page, "utf8") : new TextDecoder().decode(await download(CALENDAR_PAGE));
  } catch (error) {
    return { write: {}, remove: [], notes: [], problems: [{ title: "UIU's website", lines: [error.message], events: [] }] };
  }
  return planUpdate({ html, files, today: dateStamp(), force: options.force, revisionLine });
}

const files = filesInUse();
const result = await plan(files);
const { write, remove, problems, notes } = result;
const changed = Object.keys(write).length + remove.length > 0;
const message = changed ? commitMessage(result, files) : "The calendars in use are up to date.";
const report = problemReport(problems);

if (changed && !options.check) {
  for (const folder of ["data/calendar", "data/sources"]) mkdirSync(ROOT + folder, { recursive: true });
  for (const [name, { text, calendar }] of Object.entries(write)) {
    writeFileSync(`${ROOT}data/sources/${name}.txt`, text);
    writeFileSync(`${ROOT}data/calendar/${name}.json`, JSON.stringify(calendar, null, 2) + "\n");
  }
  for (const name of remove) for (const path of [`data/sources/${name}.txt`, `data/calendar/${name}.json`]) rmSync(ROOT + path, { force: true });
  execFileSync(process.execPath, [ROOT + "scripts/build-meta.js"], { stdio: "inherit" });
}
if (options.report) writeFileSync(options.report, report);
console.log([message, ...notes, report].filter(Boolean).join("\n"));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\nmessage=${message}\n`);
if (options.check && problems.length) process.exitCode = 1;
