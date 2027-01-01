// What the extension says around an import from a page of UIU: before the press, while it loads, and when nothing was saved. Pure functions.

const UCAM_SITE = { site: "UCAM", signIn: "Sign in to UCAM", open: "Open UCAM" };

/** save: the name of the button, here and on the page of UIU. shows: what the page is read for. way: how to get there by hand */
const LOADS = {
  classes: { ...UCAM_SITE, save: "Import classes", shows: "your class routine", above: "your class routine", wait: "Getting your classes from UCAM…",
    way: ["Open UCAM and sign in.", "Press “Import classes” above your class routine on the home page."],
    empty: "UCAM shows no classes for this trimester yet.",
    "not-found": "No class routine was found on UCAM's home page. Try again, or use the PDF or paste the routine." },
  plan: { ...UCAM_SITE, save: "Import plan", shows: "Pre Advising", above: "Taken Courses", wait: "Getting your taken courses from UCAM…",
    way: ["Open UCAM and sign in.", "Open Registration, then Registration again, then Pre Advising (New course).", "Press “Import plan” above Taken Courses."],
    empty: "UCAM shows no taken courses. The page may be closed outside pre-advising. Your plan is unchanged." },
  results: { ...UCAM_SITE, save: "Import results", shows: "Result History", above: "your results", wait: "Getting your results from UCAM…",
    way: ["Open UCAM and sign in.", "Open Registration, then My View, then Result History.", "Press “Import results” above your results."],
    empty: "UCAM shows no results. What you have saved is unchanged." },
  exams: { site: "The exam site", signIn: "Sign in on the exam site", open: "Open the exam site", save: "Import exams", shows: "your exam routine", above: "your exam routine",
    wait: "Getting your exams from the exam site…",
    way: ["Open the exam site and sign in.", "Press “Import exams” above your exam routine."],
    empty: "The exam site shows no exams with a date for you yet. What you have saved is unchanged." }
};

export const saveLabel = name => LOADS[name].save;
export const waitText = name => LOADS[name].wait;

/** What a press does, for the page with the button. */
export const loadText = name => name === "exams"
  ? "Opens the exam site, reads your exam routine and shows it before anything is saved. You sign in there yourself. The extension never sees your password."
  : name === "results" ? "Reads Result History in UCAM and opens a preview. Sign in on UCAM if prompted."
  : `Opens ${LOADS[name].shows} in UCAM, reads it and closes the page again. If you are not signed in, you sign in on UCAM yourself.`;

/**
 * What to say when nothing was saved: { title, text, steps, button }. button: { label, act: "tab" } shows the tab that waits,
 * { label, act: "open" } the website; null for none.
 * status: from page-loader.js, "no-access" or "not-saved". stays: the page with this message stays open beside UIU's, as in a browser tab.
 * strips: the buttons of the extension show on the website
 */
export function loadProblem(name, status, { stays = true, strips = true } = {}) {
  const { site, signIn, open, save, shows, above, way, ...texts } = LOADS[name];
  const say = (text, more = {}) => ({ title: "Nothing was imported.", text, steps: [], button: null, ...more });
  if (status === "signed-out") {
    // The home page and the exam site show the table right after signing in. The others are further away.
    const there = strips && (name === "classes" || name === "exams");
    // In the past tense, because the message is still there when the student comes back.
    return say(name === "exams" ? "You were not signed in on the exam site." : `You were not signed in to ${site}.`, { button: { label: signIn, act: "tab" }, steps: [
      `Press “${signIn}” and sign in there.`,
      there ? `Then press “${save}” above ${above} on that page.` : `Come back ${stays ? "to this page" : "to the extension"} and press “${save}” again.`] });
  }
  if (status === "slow") return say(`${site} is slow at the moment. The page is still open in another tab. Wait until it has loaded, then press “${save}” again.`, { button: { label: "Show the page", act: "tab" } });
  if (status === "not-saved") return say(`The extension could not import ${shows}. Press “${save}” again.`);
  if (status === "closed") return say(`The page was closed before it was read. Press “${save}” again.`);
  if (status === "no-access") return say(`The browser did not allow reading ${site === "UCAM" ? site : "the exam site"}. Allow it, then try again.`);
  if (status === "other-page") return say(`The extension did not find the page with ${above}. You can open it yourself:`, { steps: way, button: { label: open, act: "open" } });
  if (texts[status]) return say(texts[status], { button: { label: open, act: "open" } });
  return say(`${site} did not open. Check your connection, then try again.`, { button: { label: open, act: "open" } });
}
