// UIU programs. Keys match the curriculum names used by prerequisiteVariants in courses.json.
// Programs without variants of their own use each course's default prerequisites.

export const PROGRAM_GROUPS = [
  ["Undergraduate", [
    ["BSCSE-current", "B.Sc. in CSE"],
    ["BSDS-233", "B.Sc. in Data Science"],
    ["EEE-231", "B.Sc. in EEE"],
    ["CE-251", "B.Sc. in Civil Engineering"],
    ["BBA-231", "BBA"],
    ["AIS-231", "BBA in AIS"],
    ["BSECO-263", "B.Sc. in Economics (Fall 2026 onward)"],
    ["BSECO-231", "B.Sc. in Economics (before Fall 2026)"],
    ["EDS", "BSS in Environment and Development Studies"],
    ["MSJ", "BSS in Media Studies and Journalism"],
    ["ENG", "BA in English"],
    ["BPHARM", "Bachelor of Pharmacy"],
    ["BGE", "B.Sc. in Biotechnology and Genetic Engineering"]
  ]],
  ["Graduate", [
    ["MBA-211", "MBA"],
    ["EMBA-211", "Executive MBA"],
    ["MIHRM-211", "MIHRM"],
    ["MSECO", "M.Sc. in Economics"],
    ["MSCSE", "M.Sc. in CSE"],
    ["MDS", "Master in Development Studies"]
  ]]
];


export const PROGRAM_LABELS = Object.fromEntries(PROGRAM_GROUPS.flatMap(([, programs]) => programs));

export const isProgram = value => typeof value === "string" && Object.hasOwn(PROGRAM_LABELS, value);


/** Which academic calendar a program follows: "ug", "grad", or "" for B.Pharm, which has semesters of its own. */
export function calendarAudience(program) {
  if (program === "BPHARM") return "";
  return PROGRAM_GROUPS[1][1].some(([key]) => key === program) ? "grad" : "ug";
}

/** The stored student profile with unknown values dropped. */
export function cleanProfile(value) {
  return {
    program: isProgram(value?.program) ? value.program : "",
    batch: typeof value?.batch === "string" ? value.batch.trim() : ""
  };
}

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
