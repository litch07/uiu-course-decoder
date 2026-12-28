// Small text helpers for sentences. Pure functions.

/** "A", "A and B" or "A, B and C" */
export const joined = items => items.length < 2 ? items.join("") : items.slice(0, -1).join(", ") + " and " + items.at(-1);

/** 1, "course" -> "1 course"; 2, "class", "classes" -> "2 classes" */
export const plural = (count, one, many = one + "s") => count + " " + (count === 1 ? one : many);
