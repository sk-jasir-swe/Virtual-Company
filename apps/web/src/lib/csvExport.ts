export type CsvCellValue = string | number | boolean | null | undefined;

/**
 * Safely escapes a single CSV cell value:
 * - Defends against spreadsheet formula injection (=, +, -, @, tab, CR prefix)
 * - Properly quotes cells containing commas, quotes, or newlines
 */
export function escapeCsvCell(value: CsvCellValue): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes headers + rows into a UTF-8 CSV string with BOM so Excel & Google Sheets
 * render Indian Rupee (₹), accents, and Unicode cleanly.
 */
export function buildCsvContent(headers: string[], rows: CsvCellValue[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

/**
 * Triggers a browser download of a UTF-8 CSV file.
 */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: CsvCellValue[][],
): void {
  const csv = buildCsvContent(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
