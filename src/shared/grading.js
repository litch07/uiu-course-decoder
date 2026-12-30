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

/** Term estimates count graded attempts in that term. The cumulative estimate uses the latest graded attempt per course. */
export function gradeAverages(states, reportedCgpa, creditsOf = () => null) {
  const terms = new Map();
  const cumulative = [];
  for (const [code, { attempts, credits }] of Object.entries(states)) {
    const graded = attempts.flatMap(attempt => {
      const point = gradePoint(attempt);
      const weight = attempt.credits ?? credits ?? creditsOf(code);
      return point != null && weight > 0 ? [{ term: attempt.term, point, credits: weight }] : [];
    });
    for (const row of graded) {
      if (!row.term) continue;
      if (!terms.has(row.term)) terms.set(row.term, []);
      terms.get(row.term).push(row);
    }
    const latest = graded.sort((a, b) => a.term.localeCompare(b.term)).at(-1);
    if (latest) cumulative.push(latest);
  }
  return {
    terms: new Map([...terms].map(([term, rows]) => [term, average(rows)])),
    cgpa: reportedCgpa ?? average(cumulative),
    estimated: reportedCgpa == null
  };
}
