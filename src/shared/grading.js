// UIU's published grading scale. Imported grade points take precedence.
export const GRADING_POLICY = "https://www.uiu.ac.bd/academics/grading-performance-evaluation/";
export const GRADING_SCALE = [
  ["A", "A (Plain)", 4, "90 – 100", "Outstanding"],
  ["A-", "A- (Minus)", 3.67, "86 – 89", "Excellent"],
  ["B+", "B+ (Plus)", 3.33, "82 – 85", "Very Good"],
  ["B", "B (Plain)", 3, "78 – 81", "Good"],
  ["B-", "B- (Minus)", 2.67, "74 – 77", "Above Average"],
  ["C+", "C+ (Plus)", 2.33, "70 – 73", "Average"],
  ["C", "C (Plain)", 2, "66 – 69", "Below Average"],
  ["C-", "C- (Minus)", 1.67, "62 – 65", "Poor"],
  ["D+", "D+ (Plus)", 1.33, "58 – 61", "Very poor"],
  ["D", "D (Plain)", 1, "55 – 57", "Pass"],
  ["F", "F", 0, "0 – 54", "Fail"]
];

/** The grades a student can give to a course they mark as completed. */
export const PASSING_GRADES = GRADING_SCALE.filter(([, , point]) => point > 0).map(([grade]) => grade);

const points = new Map(GRADING_SCALE.map(([grade, , point]) => [grade, point]));

export function gradePoint(attempt) {
  if (!attempt || attempt.status) return null;
  const fallback = points.get(attempt.grade?.toUpperCase());
  if (fallback == null) return null;
  const { point } = attempt;
  return Number.isFinite(point) && point >= 0 && point <= 4 ? point : fallback;
}

function average(rows) {
  const credits = rows.reduce((sum, row) => sum + row.credits, 0);
  return credits ? rows.reduce((sum, row) => sum + row.credits * row.point, 0) / credits : null;
}

/**
 * { terms: Map of { gpa, estimated } by trimester, cgpa or null, estimated }. UCAM's own figures come first, each on its own.
 * Term estimates count graded attempts in that term. The cumulative estimate uses the latest graded attempt per course.
 * A grade the student gave to a marked course is not in UCAM's CGPA, so with one the CGPA is worked out again and is an estimate.
 */
export function gradeAverages(states, record = {}, creditsOf = () => null) {
  const byTerm = new Map();
  const cumulative = [];
  let added = false;
  for (const [code, { attempts, credits, grade }] of Object.entries(states)) {
    const graded = (grade ? [{ term: "", grade }] : attempts).flatMap(attempt => {
      const point = gradePoint(attempt);
      const weight = attempt.credits ?? credits ?? creditsOf(code);
      return point != null && weight > 0 ? [{ term: attempt.term, point, credits: weight }] : [];
    });
    for (const row of graded) {
      if (!row.term) continue;
      if (!byTerm.has(row.term)) byTerm.set(row.term, []);
      byTerm.get(row.term).push(row);
    }
    const latest = graded.sort((a, b) => a.term.localeCompare(b.term)).at(-1);
    if (latest) cumulative.push(latest);
    added ||= !!grade && !!latest;
  }
  const own = average(cumulative);
  // Before the first grade UCAM shows 0.00, which says nothing.
  const official = !added && record.cgpa != null && (record.cgpa > 0 || own != null);
  const terms = new Map([...byTerm].map(([term, rows]) => [term, { gpa: average(rows), estimated: true }]));
  for (const [term, { credits, gpa }] of Object.entries(record.terms ?? {})) if (credits > 0) terms.set(term, { gpa, estimated: false });
  return { terms, cgpa: official ? record.cgpa : own, estimated: !official };
}

/**
 * What stands below a trimester: its GPA, and the CGPA as it was after it: Map of trimester -> [{ label, value }]. A trimester without a grade is not in it.
 * UCAM's own figures come first, each on its own, else they are worked out from the attempts up to that trimester.
 */
export function termTotals(states, record = {}, creditsOf = () => null) {
  const { terms } = gradeAverages(states, record, creditsOf);
  const last = [...terms.keys()].sort().at(-1);
  return new Map([...terms].map(([term, gpa]) => {
    const upTo = Object.fromEntries(Object.entries(states).map(([code, own]) => [code, { ...own, attempts: own.attempts.filter(attempt => attempt.term && attempt.term <= term) }]));
    const official = record.terms?.[term]?.cgpa ?? (term === last ? record.cgpa : null);
    const { cgpa, estimated } = gradeAverages(upTo, { cgpa: official }, creditsOf);
    return [term, [{ label: termGpaLabel(gpa), value: gpa.gpa.toFixed(2) }, ...(cgpa == null ? [] : [{ label: cgpaLabel({ estimated }), value: cgpa.toFixed(2) }])]];
  }));
}

/** "CGPA" or "Estimated CGPA", and the same for a trimester. */
export const cgpaLabel = ({ estimated }) => estimated ? "Estimated CGPA" : "CGPA";
export const termGpaLabel = ({ estimated }) => estimated ? "Estimated trimester GPA" : "Trimester GPA";
