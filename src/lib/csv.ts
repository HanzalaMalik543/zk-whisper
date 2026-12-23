import type { OutgoingHttpHeaders } from "http";

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  const str = String(value);
  const dangerousPrefixes = ["=", "+", "-", "@", "\t", "\r"];
  let result = str;

  if (dangerousPrefixes.some((prefix) => str.startsWith(prefix))) {
    result = "'" + str;
  }

  result = result.replace(/"/g, '""');

  if (result.includes(",") || result.includes('"') || result.includes("\n") || result.includes("\r")) {
    result = '"' + result + '"';
  }

  return result;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(sanitizeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(sanitizeCsvCell).join(","));
  return [headerLine, ...dataLines].join("\r\n");
}

export function csvHeaders(filename: string): OutgoingHttpHeaders {
  return {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}
