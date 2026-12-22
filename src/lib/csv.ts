/**
 * Where a spreadsheet would start reading a formula: "=", "+", "-" or "@" (or
 * the wide forms Japanese Excel accepts) at the start of the text, or after a
 * character that starts a new cell when the spreadsheet isn't set to commas.
 */
const FORMULA = /(^|[;\t\r\n])([ "]*)(?=[=+\-@＝＋－＠])/g;

/**
 * One cell of a CSV file, always quoted. People pick their own names, and
 * quotes don't stop a spreadsheet running one like "=HYPERLINK(…)", so an
 * apostrophe goes in front to keep it text. Numbers are left alone, so a
 * negative amount still adds up.
 * https://owasp.org/www-community/attacks/CSV_Injection
 */
export function csv(value: string | number | null): string {
  if (typeof value === "number") return `"${value}"`;
  return `"${(value ?? "").replace(FORMULA, "$1$2'").replace(/"/g, '""')}"`;
}
