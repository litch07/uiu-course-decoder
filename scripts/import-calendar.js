// Converts an academic calendar copied from the UIU website to the JSON file the extension downloads.
//   node scripts/import-calendar.js data/sources/271-ug.txt
// The file name gives the trimester (271 = Spring 2027) and the audience: ug or grad.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { eventDates } from "../src/shared/academic-calendar.js";
import { termName } from "../src/shared/term.js";
import { readCalendarText } from "./calendar-text.js";
import { ROOT } from "./data-files.js";

const path = process.argv[2] ?? "";
const [, term, audience] = basename(path).match(/^(\d{2}[123])-(ug|grad)\.txt$/) ?? [];
if (!term) throw new Error("Name the text file <term>-<audience>.txt, such as data/sources/271-ug.txt");

const { calendar, warnings } = readCalendarText(readFileSync(path, "utf8"), { term, audience, source: "https://www.uiu.ac.bd/academics/calendar/" });
const target = `data/calendar/${term}-${audience}.json`;
mkdirSync(ROOT + "data/calendar", { recursive: true });
writeFileSync(ROOT + target, JSON.stringify(calendar, null, 2) + "\n");

console.log(`${target}: ${termName(term)}, ${calendar.events.length} events. Compare them with the official PDF:\n`);
for (const event of calendar.events) console.log(`  ${eventDates(event).padEnd(28)} ${event.kind.padEnd(14)} ${event.title}`);
console.log(warnings.length ? `\n${warnings.length} to check:\n${warnings.map(text => "  ! " + text).join("\n")}` : "\nNo warnings.");
console.log("\nThen run: node scripts/build-meta.js");
