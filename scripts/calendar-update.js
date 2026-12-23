// Decides what changes in data/ when UIU's calendar page is read. Pure: update-calendars.js does the downloading and writing.
import { calendarVersion, eventDates } from "../src/shared/academic-calendar.js";
import { termName } from "../src/shared/term.js";
import { CALENDAR_PAGE, calendarEnd, calendarProblems, isExpired, isLongOver, readCalendarPage } from "./calendar-page.js";
import { readCalendarText, revisionDate } from "./calendar-text.js";

export const calendarName = (term, audience) => `${termName(term)}, ${audience === "grad" ? "graduate" : "undergraduate"}`;

/** The text of a calendar for comparing: without empty lines and its "Revised …" line, which is in the PDF and not on the page. */
const pageText = text => text.split("\n").map(line => line.trim()).filter(line => line && !revisionDate(line)).join("\n");

/**
 * files: what is in use, { "263-ug": { text, calendar } }
 * revisionLine: async calendar => the "Revised 01-24.10.26" line of its PDF
 * force: publish a calendar although a person should look at it
 *
 * { write: { name: { text, calendar } }, remove: [name], problems: [{ title, lines, events }], notes: [text] }
 * A calendar with a problem is not in `write`, so the one in use stays.
 */
export async function planUpdate({ html, files, today, force = false, revisionLine }) {
  const page = readCalendarPage(html);
  const plan = { write: {}, remove: Object.keys(files).filter(name => isExpired(files[name].calendar, today)), problems: [], notes: [] };
  if (page.problems.length) return { ...plan, problems: [{ title: "The calendar page", lines: page.problems, events: [] }] };

  for (const item of page.calendars) {
    const { term, audience, text, revised } = item;
    const name = `${term}-${audience}`;
    const current = files[name];
    if (isLongOver(term, today) || (current && pageText(current.text) === pageText(text) && (current.calendar.revised || !revised))) continue;
    const title = calendarName(term, audience);
    try {
      const full = revised ? `${text}${await revisionLine(item)}\n` : text;
      const { calendar, problems, notes } = readCalendarText(full, { term, audience, source: CALENDAR_PAGE });
      if (isExpired(calendar, today)) continue;
      const lines = [...problems, ...calendarProblems(calendar, current?.calendar)];
      if (lines.length && !force) {
        plan.problems.push({ title, lines, events: calendar.events.map(event => `${eventDates(event).padEnd(29)}${event.kind.padEnd(15)}${event.title}`) });
        continue;
      }
      plan.write[name] = { text: full, calendar };
      plan.notes.push(`${current ? "Updated" : "Added"}: ${calendarVersion(calendar)}`, ...[...lines, ...notes].map(line => `${title}: ${line}`));
    } catch (error) {
      plan.problems.push({ title, lines: [error.message], events: [] });
    }
  }
  for (const [name, { calendar }] of Object.entries(files)) {
    if (today <= calendarEnd(calendar) && !page.calendars.some(({ term, audience }) => `${term}-${audience}` === name)) {
      plan.problems.push({ title: calendarName(calendar.term, calendar.audience), lines: ["UIU's page no longer lists this calendar."], events: [] });
    }
  }
  return plan;
}

/** The commit message: "Update academic calendars: add 271-ug, update 263-ug, delete 262-ug" */
export function commitMessage({ write, remove }, files) {
  const names = Object.keys(write);
  const parts = [["add", names.filter(name => !files[name])], ["update", names.filter(name => files[name])], ["delete", remove]];
  return "Update academic calendars: " + parts.filter(([, list]) => list.length).map(([verb, list]) => `${verb} ${list.join(", ")}`).join("; ");
}

const fence = lines => ["```text", ...lines.map(line => line.replaceAll("```", "'''")), "```"].join("\n");

/** The text of the GitHub issue about the problems, or "" when there are none. */
export function problemReport(problems) {
  if (!problems.length) return "";
  return ["The daily check of UIU's academic calendar found something it could not settle by itself. **Nothing was changed for the calendars below**, so students keep the version they have.",
    ...problems.map(({ title, lines, events }) => [`### ${title}`, fence(lines),
      events.length && `<details><summary>Everything the check read</summary>\n\n${fence(events)}\n\n</details>`].filter(Boolean).join("\n\n")),
    ["### What to do", `1. Compare with [UIU's calendar page](${CALENDAR_PAGE}).`,
      "2. If the check read it correctly, open **Actions → Update academic calendars → Run workflow**, tick **Publish even if something needs a look**, and run it.",
      "3. If UIU made a mistake that will be corrected, wait. The check runs every day.",
      "4. If the page looks different now, follow \"Convert a calendar by hand\" in `CONTRIBUTING.md`.",
      "", "This issue closes by itself once the check has nothing to report."].join("\n")].join("\n\n") + "\n";
}
