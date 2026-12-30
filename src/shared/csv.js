function csvCell(value) {
  const text = String(value ?? "");
  // Prevent user and imported text from being evaluated as a spreadsheet formula.
  const safe = typeof value === "string" && /^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text;
  return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}

export const spreadsheetCsv = rows => rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
