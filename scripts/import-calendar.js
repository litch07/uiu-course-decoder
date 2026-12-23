// Converts an academic calendar copied by hand to the JSON file the extension downloads. update-calendars.js does this from UIU's
// page every day; this is for a page it cannot read.
//   node scripts/import-calendar.js data/sources/271-ug.txt
// The file name gives the trimester (271 = Spring 2027) and the audience: ug or grad.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { calendarVersion, eventDates } from "../src/shared/academic-calendar.js";
import { CALENDAR_PAGE } from "./calendar-page.js";
import { readCalendarText } from "./calendar-text.js";
import { ROOT } from "./data-files.js";

const path = process.argv[2] ?? "";
const [, term, audience] = basename(path).match(/^(\d{2}[123])-(ug|grad)\.txt$/) ?? [];
if (!term) throw new Error("Name the text file <term>-<audience>.txt, such as data/sources/271-ug.txt");

const { calendar, problems, notes } = readCalendarText(readFileSync(path, "utf8"), { term, audience, source: CALENDAR_PAGE });
const target = `data/calendar/${term}-${audience}.json`;
mkdirSync(ROOT + "data/calendar", { recursive: true });
writeFileSync(ROOT + target, JSON.stringify(calendar, null, 2) + "\n");

console.log(`${target}: ${calendarVersion(calendar)} ${calendar.events.length} events. Compare them with the official PDF:\n`);
if (!calendar.revised) console.log("Is it a revised calendar? Then add the last line of its PDF to the text file, such as \"Revised 01-24.10.26\".\n");
for (const event of calendar.events) console.log(`  ${eventDates(event).padEnd(28)} ${event.kind.padEnd(14)} ${event.title}`);
for (const [title, lines] of [["Check these, they can change a class day", problems], ["Good to know", notes]]) {
  if (lines.length) console.log(`\n${title}:\n${lines.map(text => "  ! " + text).join("\n")}`);
}
console.log("\nThen run: node scripts/build-meta.js");
