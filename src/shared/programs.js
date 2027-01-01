// UIU programs. Keys match the curriculum names used by prerequisiteVariants in courses.json.
// Programs without variants of their own use each course's default prerequisites.

/** Programs by department, as [department, [[key, label]]]. */
export const PROGRAM_GROUPS = [
  ["Computer Science and Engineering", [["BSCSE-current", "B.Sc. in CSE"], ["MSCSE", "M.Sc. in CSE"]]],
  ["Data Science", [["BSDS-233", "B.Sc. in Data Science"]]],
  ["Electrical and Electronic Engineering", [["EEE-231", "B.Sc. in EEE"]]],
  ["Civil Engineering", [["CE-251", "B.Sc. in Civil Engineering"]]],
  ["Business Administration", [
    ["BBA-231", "BBA"],
    ["AIS-231", "BBA in AIS"],
    ["MBA-211", "MBA"],
    ["EMBA-211", "Executive MBA"],
    ["MIHRM-211", "MIHRM"]
  ]],
  ["Economics", [
    ["BSECO-263", "B.Sc. in Economics (Fall 2026 onward)"],
    ["BSECO-231", "B.Sc. in Economics (before Fall 2026)"],
    ["MSECO", "M.Sc. in Economics"]
  ]],
  ["Environment and Development Studies", [["EDS", "BSS in Environment and Development Studies"], ["MDS", "Master in Development Studies"]]],
  ["Media Studies and Journalism", [["MSJ", "BSS in Media Studies and Journalism"]]],
  ["English", [["ENG", "BA in English"]]],
  ["Pharmacy", [["BPHARM", "Bachelor of Pharmacy"]]],
  ["Biotechnology and Genetic Engineering", [["BGE", "B.Sc. in Biotechnology and Genetic Engineering"]]]
];
/** The departments by field, to choose a program from: [title, [department]]. */
const FIELDS = [
  ["Computer Science, Data Science", ["Computer Science and Engineering", "Data Science"]],
  ["Economics", ["Economics"]],
  ["Business", ["Business Administration"]],
  ["Life Sciences", ["Pharmacy", "Biotechnology and Genetic Engineering"]],
  ["Engineering", ["Electrical and Electronic Engineering", "Civil Engineering"]],
  ["Humanities, Social Sciences", ["Environment and Development Studies", "Media Studies and Journalism", "English"]]
];
const GRADUATE = ["MSCSE", "MBA-211", "EMBA-211", "MIHRM-211", "MSECO", "MDS"];

export const PROGRAM_LABELS = Object.fromEntries(PROGRAM_GROUPS.flatMap(([, programs]) => programs));

/** The line below the title of a page about the student: the program and the batch, as far as they are known. */
export const programLine = (program, batch) => PROGRAM_LABELS[program]
  ? [PROGRAM_LABELS[program], batch && "batch " + batch].filter(Boolean).join(", ")
  : batch ? "Batch " + batch : "";

/** The programs to choose from: [{ title, programs: [{ key, label, credits }] }]. programs: from cleanPrograms; credits: null when UIU gives none */
export const programFields = programs => FIELDS.map(([title, departments]) => ({
  title, programs: PROGRAM_GROUPS.filter(([name]) => departments.includes(name)).flatMap(([, list]) => list)
    .map(([key, label]) => ({ key, label, credits: programs[key]?.credits ?? null }))
}));

export const isProgram = value => typeof value === "string" && Object.hasOwn(PROGRAM_LABELS, value);

/** Which academic calendar a program follows: "ug", "grad", or "" for B.Pharm, which has semesters of its own. */
export function calendarAudience(program) {
  if (program === "BPHARM") return "";
  return GRADUATE.includes(program) ? "grad" : "ug";
}

const isMajorId = value => typeof value === "string" && /^[a-z0-9-]{1,40}$/.test(value);

/** Majors the student does not want suggested, for each program: { "ENG": ["elt"] }. */
const cleanDismissed = value => Object.fromEntries(Object.entries(value ?? {}).filter(([program, majors]) => isProgram(program) && Array.isArray(majors))
  .map(([program, majors]) => [program, [...new Set(majors.filter(isMajorId))]]).filter(([, majors]) => majors.length));

/**
 * The stored student profile with unknown values dropped: { program, batch, major, dismissedMajors? }.
 * `major` is only checked for its form, see majorOf in curriculum.js. dismissedMajors: only when there are some, see dismissMajor
 */
export function cleanProfile(value) {
  const dismissedMajors = cleanDismissed(value?.dismissedMajors);
  return {
    program: isProgram(value?.program) ? value.program : "",
    batch: typeof value?.batch === "string" ? value.batch.trim() : "",
    major: isProgram(value?.program) && isMajorId(value.major) ? value.major : "",
    ...(Object.keys(dismissedMajors).length ? { dismissedMajors } : {})
  };
}

/** The profile after a change. A major belongs to its program, so another program clears it. */
export const changeProfile = (profile, change) =>
  cleanProfile({ ...profile, ...(change.program !== undefined && change.program !== profile?.program ? { major: "" } : {}), ...change });

/** The majors of the student's program that are not suggested any more. */
export const dismissedMajors = profile => profile.dismissedMajors?.[profile.program] ?? [];

/** The profile once a major is not to be suggested any more. */
export const dismissMajor = (profile, major) => changeProfile(profile, { dismissedMajors: { ...profile.dismissedMajors, [profile.program]: [...dismissedMajors(profile), major] } });

/** UCAM's short program names, without spaces and dots. */
const UCAM_PROGRAMS = {
  BSCSE: "BSCSE-current", BSDS: "BSDS-233", BSEEE: "EEE-231", EEE: "EEE-231", BSCE: "CE-251", CE: "CE-251", BBA: "BBA-231",
  BBAAIS: "AIS-231", BBAINAIS: "AIS-231", AIS: "AIS-231", EDS: "EDS", BSSEDS: "EDS", MSJ: "MSJ", BSSMSJ: "MSJ", ENG: "ENG", ENGLISH: "ENG", BAENG: "ENG",
  BAENGLISH: "ENG", BPHARM: "BPHARM", BGE: "BGE", BSBGE: "BGE", MBA: "MBA-211", EMBA: "EMBA-211", MIHRM: "MIHRM-211", MSECO: "MSECO", MSCSE: "MSCSE", MDS: "MDS"
};

/** The program UCAM names, such as "BSCSE", or "" when it is not clear. Economics has two curricula, so its batch decides. */
export function programFromUcam(name, batch = "") {
  const key = String(name).toUpperCase().replace(/[^A-Z]/g, "");
  if (["BSECO", "BSSECO", "ECO"].includes(key)) return batch ? (batch >= "263" ? "BSECO-263" : "BSECO-231") : "";
  return Object.hasOwn(UCAM_PROGRAMS, key) ? UCAM_PROGRAMS[key] : "";
}

/** Used when the student has not chosen a program: Data Science courses suggest BSDS. */
export function guessProgram(code) {
  return String(code).toUpperCase().startsWith("DS ") ? "BSDS-233" : "BSCSE-current";
}
