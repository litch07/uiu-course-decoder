// Small text helpers for sentences. Pure functions.

/** "A", "A and B" or "A, B and C" */
export const joined = items => items.length < 2 ? items.join("") : items.slice(0, -1).join(", ") + " and " + items.at(-1);

/** 1, "course" -> "1 course"; 2, "class", "classes" -> "2 classes" */
export const plural = (count, one, many = one + "s") => count + " " + (count === 1 ? one : many);

/** Stands on every page that imports or reviews something. In popup.html it is part of the markup. */
export const LOCAL_ONLY = "Read and saved only on this device.";
/** "2 rows of your results could not be read. Compare this list with UCAM.", or "". where: what the rows are of */
export const unreadRows = (missed, where) => missed ? `${plural(missed, "row")} of ${where} could not be read. Compare this list with UCAM.` : "";
