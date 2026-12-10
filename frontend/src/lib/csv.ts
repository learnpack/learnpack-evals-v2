/** Handing a table to the person who has to analyse it elsewhere.
 *
 *  A campaign's raw answers are the input of analyses the report cannot anticipate — a
 *  correlation, a severity model, a chart somebody wants in a paper. Without a download, every
 *  such question becomes a feature request against the report.
 *
 *  RFC 4180 quoting, which is the whole of the format: quote every field, double the quotes
 *  inside it. A CRLF line ending because Excel still wants one, and a UTF-8 BOM because
 *  without it Excel reads accented names as mojibake — the two concessions that decide
 *  whether the file opens correctly for the person who asked for it.
 */

function field(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

export function toCsv(columns: readonly string[], rows: (string | number)[][]): string {
  return [columns, ...rows].map((row) => row.map(field).join(",")).join("\r\n");
}

/** Free text on one line: a cell is easier to read, filter and paste than a paragraph. */
export function oneLine(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

export interface ExportFile {
  filename: string;
  content: string;
}

const MIME: Record<string, string> = {
  csv: "text/csv;charset=utf-8",
  md: "text/markdown;charset=utf-8",
  html: "text/html;charset=utf-8",
};

/** Save text as a file in the reader's browser. Nothing leaves the page.
 *
 *  The BOM goes on CSVs only: it is there for Excel, and a Markdown reader would show it.
 */
function save({ filename, content }: ExportFile): void {
  const extension = filename.slice(filename.lastIndexOf(".") + 1);
  const body = extension === "csv" ? `\uFEFF${content}` : content;
  const url = URL.createObjectURL(
    new Blob([body], { type: MIME[extension] ?? "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // The object URL pins the blob in memory until it is released, and nothing else will.
  URL.revokeObjectURL(url);
}

/** Several files from one click, one after another.
 *
 *  Spaced, because a browser that sees several downloads start in the same tick keeps the
 *  first and drops the rest. Chrome still asks once whether the page may download several
 *  files — that prompt is the browser's, and nothing here can or should get around it.
 */
export async function downloadFiles(files: ExportFile[]): Promise<void> {
  for (const [index, file] of files.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, 250));
    save(file);
  }
}

/** A filename that stays sortable, does not depend on what somebody typed as a name, and
 *  keeps the files of one download next to each other: `<label>-<day>-<part>.<ext>`. */
export function exportFilename(
  label: string,
  part: string,
  extension: string,
  today: Date = new Date(),
): string {
  const slug =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "untitled";
  return `${slug}-${today.toISOString().slice(0, 10)}-${part}.${extension}`;
}
