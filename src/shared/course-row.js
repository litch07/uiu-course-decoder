// The words of a course row. The name of the course stands on top; this is the line below it, the same in the popup, in a browser tab,
// on a phone and on the course card of websites. Pure functions.
import { plural } from "./words.js";

/** What stands after the code: ["3 credits", "Next class"]. What is not known is left out. */
export const courseFacts = (credits, ...status) => [credits ? plural(credits, "credit") : "", ...status].filter(Boolean);

/** "CSE 3313 · 3 credits · Next class" */
export const courseLine = (code, credits, ...status) => [code, ...courseFacts(credits, ...status)].join(" · ");

/** What to say about one of shownItems. exam: what its exam is called, or "" where the page says so already */
export const itemStatus = ({ past, next }, exam = "") => [exam, past ? "Ended" : next].filter(Boolean).join(" · ");
