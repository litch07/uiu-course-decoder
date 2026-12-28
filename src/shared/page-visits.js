// The pages in the order the student saw them, for the Back button of the browser or phone. Pure, without the browser's history itself.
// page-stack.js holds what lies below the open page; this list holds what was open before it, across the tabs.
//
// A visit is the list of entries of the stack at that time, the open page last. After a reload the numbers go on, and older visits are not known.

const same = (one, other) => one.name === other.name && one.params?.code === other.params?.code;

export function createVisits(first = 0) {
  let at = first;
  const visits = new Map(); // number -> entries
  const top = number => visits.get(number)?.at(-1) ?? null;

  const place = (number, entries) => {
    at = number;
    visits.set(number, entries);
  };
  return {
    /** The number of the visit the student is at. */
    at: () => at,
    /** The entries of a visit, or null when they are not known. */
    entries: number => visits.get(number) ?? null,
    /** A new page. Returns true for a new visit, false when it takes the place of this one: the first page, the same page again, or on request. */
    add(entries, replace = false) {
      const isNew = !replace && visits.has(at) && !same(top(at), entries.at(-1));
      if (isNew) this.forget(at + 1);
      place(at + (isNew ? 1 : 0), entries);
      return isNew;
    },
    /** The student is at a page that was open before: at its visit, or without one, in the place of this visit. */
    back(entries) {
      for (let number = at - 1; visits.has(number); number--) {
        if (top(number) === entries.at(-1)) return place(number, entries);
      }
      place(at, entries);
    },
    /** A job is done and leads to its result: the visits that belong to the job are gone. isStep(name): the page is part of the job */
    finish(entries, isStep) {
      let number = at;
      while (visits.has(number) && isStep(top(number).name)) number--;
      if (number === at) return this.add(entries);
      place(visits.has(number) && same(top(number), entries.at(-1)) ? number : number + 1, entries);
      return false;
    },
    /** What is known about this visit and the later ones is wrong now. */
    forget(from) {
      for (const number of visits.keys()) if (number >= from) visits.delete(number);
    },
    /** The browser is at another visit already. */
    move(number) {
      at = number;
    }
  };
}
