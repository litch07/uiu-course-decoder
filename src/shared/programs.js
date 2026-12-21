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

/** Used when the student has not chosen a program: Data Science courses suggest BSDS. */
export function guessProgram(code) {
  return String(code).toUpperCase().startsWith("DS ") ? "BSDS-233" : "BSCSE-current";
}
