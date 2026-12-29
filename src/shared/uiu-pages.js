// The four pages of UIU a student can save from, and what the extension looks at in a tab after the press.
import { EXAMCON, findExams, readExams } from "./examcon.js";
import {
  findSchedule, hasSignIn, isCourseHistory, isPreAdvising, isRegistrationHome, isUcamHome, menuLink, readResults, readSchedule, readTaken, UCAM_HOME, UCAM_PATTERN
} from "./ucam-page.js";

const isExamSite = url => /^https?:\/\/examcon\.uiu\.ac\.bd\//i.test(url ?? "");

function readRoutine(doc, options) {
  const { records, skipped } = readExams(doc, options);
  if (records.exams.length) return { status: "ok", kind: "exams", records, skipped };
  // A routine without a date yet can stand beside the site's sign-in forms. The table says the student did sign in.
  return { status: !findExams(doc) && hasSignIn(doc) ? "signed-out" : "empty" };
}

/**
 * pattern: the tabs of the website; start: where the website begins; isPage: the address of the page with the table; read: reads it;
 * section: the page whose menu leads there, for a page that the menu of the home page does not name
 */
export const UIU_PAGES = {
  classes: { pattern: UCAM_PATTERN, start: UCAM_HOME, isPage: isUcamHome, read: readSchedule },
  plan: { pattern: UCAM_PATTERN, start: UCAM_HOME, isPage: isPreAdvising, section: isRegistrationHome, read: readTaken },
  results: { pattern: UCAM_PATTERN, start: UCAM_HOME, isPage: isCourseHistory, section: isRegistrationHome, read: readResults },
  exams: { pattern: "*://examcon.uiu.ac.bd/*", start: EXAMCON, isPage: isExamSite, read: readRoutine }
};

/**
 * What a tab shows: the result of `read` on the wanted page (with its address as link when the table is missing), and on any other page of the website only
 * { status: "link", link } with the address of the menu link that leads there (with section: true when it only leads to the section
 * with that link), or { status: "signed-out" | "other-page" }.
 */
export function lookAt(doc, name, options) {
  const { isPage, section, read } = UIU_PAGES[name];
  // UCAM may show the home page at its bare address too.
  if (isPage(doc.location.href) || (name === "classes" && findSchedule(doc))) {
    const found = read(doc, options);
    // A page without the table may be an old one. Its own address leads to a new one.
    return ["ok", "signed-out"].includes(found.status) ? found : { ...found, link: doc.location.href };
  }
  const link = name === "exams" ? "" : menuLink(doc, isPage);
  if (link) return { status: "link", link };
  const step = section && !section(doc.location.href) ? menuLink(doc, section) : "";
  if (step) return { status: "link", link: step, section: true };
  return { status: hasSignIn(doc) ? "signed-out" : "other-page" };
}
