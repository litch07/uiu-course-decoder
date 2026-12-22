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

const SCIENCE = "School of Science & Engineering";
const BUSINESS = "School of Business & Economics";
const HUMANITIES = "School of Humanities & Social Sciences";
const LIFE = "School of Life Sciences";

/** Program -> [school, department], as listed on uiu.ac.bd. Business programs and MDS belong to the school itself. */
const PROGRAM_UNITS = {
  "BSCSE-current": [SCIENCE, "Computer Science and Engineering"],
  "BSDS-233": [SCIENCE, "Computer Science and Engineering"],
  "EEE-231": [SCIENCE, "Electrical and Electronic Engineering"],
  "CE-251": [SCIENCE, "Civil Engineering"],
  "BBA-231": [BUSINESS, ""],
  "AIS-231": [BUSINESS, ""],
  "BSECO-263": [BUSINESS, "Economics"],
  "BSECO-231": [BUSINESS, "Economics"],
  EDS: [HUMANITIES, "Environment and Development Studies"],
  MSJ: [HUMANITIES, "Media Studies and Journalism"],
  ENG: [HUMANITIES, "English"],
  BPHARM: [LIFE, "Pharmacy"],
  BGE: [LIFE, "Biotechnology & Genetic Engineering"],
  "MBA-211": [BUSINESS, ""],
  "EMBA-211": [BUSINESS, ""],
  "MIHRM-211": [BUSINESS, ""],
  MSECO: [BUSINESS, "Economics"],
  MSCSE: [SCIENCE, "Computer Science and Engineering"],
  MDS: [HUMANITIES, ""]
};

export const PROGRAM_LABELS = Object.fromEntries(PROGRAM_GROUPS.flatMap(([, programs]) => programs));

export const isProgram = value => typeof value === "string" && Object.hasOwn(PROGRAM_LABELS, value);

/** { school, department } of a program, or null. The department is "" when the school runs the program. */
export function programUnit(program) {
  if (!isProgram(program)) return null;
  const [school, department] = PROGRAM_UNITS[program];
  return { school, department };
}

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

/** Used when the student has not chosen a program: Data Science courses suggest BSDS. */
export function guessProgram(code) {
  return String(code).toUpperCase().startsWith("DS ") ? "BSDS-233" : "BSCSE-current";
}
