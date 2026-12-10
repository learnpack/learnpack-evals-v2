/** Tables as one Excel workbook (ADR-0075) — pure, so it can be tested without a browser.
 *
 *  An `.xlsx` is a zip of XML parts. A workbook of flat tables needs six kinds of part, and a
 *  zip that only stores them (no compression) is a few dozen lines, so this writes both
 *  rather than pulling a spreadsheet library into the console.
 *
 *  Two promises the rest of the console relies on:
 *  - **Text is text.** Every string is an inline string, never a formula, so a quote that
 *    starts with `=` reads as written and nothing in the file is ever evaluated.
 *  - **The same tables give the same bytes.** Every timestamp in the zip is fixed, so a test
 *    can compare two workbooks and a reader can compare two downloads.
 */

export type Cell = string | number;

export interface Sheet {
  /** The tab's name. Fixed by the caller — a part id — and checked, never repaired. */
  name: string;
  /** The header row, bold and kept in view while scrolling. Absent for a sheet of prose. */
  columns?: readonly string[];
  rows: readonly (readonly Cell[])[];
  /** Width of a sheet without columns, in characters — prose reads better wide. */
  width?: number;
}

/** The most characters a cell may hold. Excel refuses to open a file with a longer one. */
export const MAX_CELL_CHARS = 32767;

const encoder = new TextEncoder();

export function toXlsx(sheets: readonly Sheet[]): Uint8Array<ArrayBuffer> {
  if (sheets.length === 0) throw new Error("A workbook needs at least one sheet.");
  assertSheetNames(sheets);
  const parts: [string, string][] = [
    ["[Content_Types].xml", contentTypes(sheets.length)],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", workbook(sheets)],
    ["xl/_rels/workbook.xml.rels", workbookRels(sheets.length)],
    ["xl/styles.xml", STYLES],
    ...sheets.map((sheet, index): [string, string] => [
      `xl/worksheets/sheet${index + 1}.xml`,
      worksheet(sheet),
    ]),
  ];
  return zipStored(parts.map(([name, xml]) => ({ name, data: encoder.encode(xml) })));
}

// --------------------------------------------------------------------------- sheet names

/** Excel's rules for a tab name. A name that breaks one makes Excel "repair" the file, which
 *  is how a reader learns to distrust it — so a bad name fails here, loudly, instead. */
export function assertSheetNames(sheets: readonly Sheet[]): void {
  const seen = new Set<string>();
  for (const { name } of sheets) {
    const problem =
      name.length === 0 || name.length > 31
        ? "must be 1 to 31 characters"
        : /[[\]:*?/\\]/.test(name)
          ? "cannot contain [ ] : * ? / \\"
          : name.startsWith("'") || name.endsWith("'")
            ? "cannot start or end with an apostrophe"
            : name.toLowerCase() === "history"
              ? "is reserved by Excel"
              : seen.has(name.toLowerCase())
                ? "is used twice (Excel ignores case)"
                : null;
    if (problem) throw new Error(`Sheet name "${name}" ${problem}.`);
    seen.add(name.toLowerCase());
  }
}

// --------------------------------------------------------------------------- cells

/** Characters XML 1.0 does not allow at all, not even escaped. A control character in a
 *  quote would otherwise make the whole workbook unreadable. */
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** A value short enough for a cell. Cut with a note rather than silently, and never between
 *  the two halves of a character outside the basic plane (an emoji, say). */
export function fitCell(text: string): string {
  if (text.length <= MAX_CELL_CHARS) return text;
  const note = ` […cut: ${text.length} characters, more than a spreadsheet cell holds]`;
  let end = MAX_CELL_CHARS - note.length;
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return text.slice(0, end) + note;
}

/** `A`, `B`, … `Z`, `AA`, `AB`… for the zero-based column `index`. */
export function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

function cellXml(value: Cell, ref: string, style: string): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${ref}"${style}><v>${value}</v></c>`;
  }
  const text = fitCell(String(value).replace(NOT_XML, ""));
  // An empty value is an empty cell, not a cell holding nothing: filters and counts in the
  // spreadsheet treat the two differently, and a CSV has no way to say the second.
  if (text === "") return "";
  // `xml:space` keeps leading spaces — the README's indented lines — which XML would drop.
  return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
}

function rowXml(cells: readonly Cell[], rowNumber: number, bold: boolean): string {
  const style = bold ? ' s="1"' : "";
  const body = cells
    .map((value, column) => cellXml(value, `${columnName(column)}${rowNumber}`, style))
    .join("");
  return `<row r="${rowNumber}">${body}</row>`;
}

/** Widths from what the columns hold, so a reader does not open a sheet of narrow columns.
 *  Sampled, because a width is a guess anyway; clamped, because a long quote should wrap the
 *  reader's attention, not their screen. */
function widths(sheet: Sheet): number[] {
  if (!sheet.columns) return [sheet.width ?? 100];
  return sheet.columns.map((header, column) => {
    const longest = sheet.rows
      .slice(0, 200)
      .reduce((most, row) => Math.max(most, String(row[column] ?? "").length), header.length);
    return Math.min(60, Math.max(8, longest + 2));
  });
}

const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function worksheet(sheet: Sheet): string {
  // The order of these elements is fixed by the format; Excel offers to repair a sheet whose
  // elements are out of order.
  const views = sheet.columns
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  const cols = widths(sheet)
    .map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`)
    .join("");
  const header = sheet.columns ? [rowXml(sheet.columns, 1, true)] : [];
  const offset = header.length + 1;
  const rows = sheet.rows.map((row, index) => rowXml(row, index + offset, false));
  return (
    XML_HEAD +
    `<worksheet xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">${views}<cols>${cols}</cols>` +
    `<sheetData>${[...header, ...rows].join("")}</sheetData></worksheet>`
  );
}

// --------------------------------------------------------------------------- the package

function contentTypes(sheetCount: number): string {
  const sheets = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join("");
  return (
    XML_HEAD +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    `${sheets}</Types>`
  );
}

const ROOT_RELS =
  XML_HEAD +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  `<Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/>` +
  "</Relationships>";

function workbook(sheets: readonly Sheet[]): string {
  const entries = sheets
    .map(({ name }, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join("");
  return (
    XML_HEAD +
    `<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">` +
    `<bookViews><workbookView/></bookViews><sheets>${entries}</sheets></workbook>`
  );
}

function workbookRels(sheetCount: number): string {
  const sheets = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  ).join("");
  return (
    XML_HEAD +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    `${sheets}<Relationship Id="rId${sheetCount + 1}" Type="${REL_NS}/styles" Target="styles.xml"/>` +
    "</Relationships>"
  );
}

/** Two cell formats: the default, and bold for a header. The two fills are the ones Excel
 *  reserves; leaving either out makes it repair the file. */
const STYLES =
  XML_HEAD +
  `<styleSheet xmlns="${MAIN_NS}">` +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  "</styleSheet>";

// --------------------------------------------------------------------------- the zip

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** 1980-01-01 00:00, the earliest time a zip can say. Fixed, so equal tables give equal
 *  bytes; zero would be month 0, which some readers reject. */
const DOS_DATE = 0x0021;
const DOS_TIME = 0;
/** Names are UTF-8. Ours are ASCII; the flag says so for any reader that asks. */
const UTF8_FLAG = 0x0800;

/** A zip whose entries are stored, not compressed: local headers with the sizes in them,
 *  then the central directory, then its end record. */
export function zipStored(entries: readonly { name: string; data: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const named = entries.map((entry) => ({
    ...entry,
    nameBytes: encoder.encode(entry.name),
    crc: crc32(entry.data),
  }));
  const localSize = named.reduce((sum, e) => sum + 30 + e.nameBytes.length + e.data.length, 0);
  const centralSize = named.reduce((sum, e) => sum + 46 + e.nameBytes.length, 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (value: number) => {
    view.setUint16(at, value, true);
    at += 2;
  };
  const u32 = (value: number) => {
    view.setUint32(at, value, true);
    at += 4;
  };
  const bytes = (value: Uint8Array) => {
    out.set(value, at);
    at += value.length;
  };

  const offsets: number[] = [];
  for (const e of named) {
    offsets.push(at);
    u32(0x04034b50);
    u16(20);
    u16(UTF8_FLAG);
    u16(0);
    u16(DOS_TIME);
    u16(DOS_DATE);
    u32(e.crc);
    u32(e.data.length);
    u32(e.data.length);
    u16(e.nameBytes.length);
    u16(0);
    bytes(e.nameBytes);
    bytes(e.data);
  }

  const centralStart = at;
  named.forEach((e, index) => {
    u32(0x02014b50);
    u16(20);
    u16(20);
    u16(UTF8_FLAG);
    u16(0);
    u16(DOS_TIME);
    u16(DOS_DATE);
    u32(e.crc);
    u32(e.data.length);
    u32(e.data.length);
    u16(e.nameBytes.length);
    u16(0);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(offsets[index]);
    bytes(e.nameBytes);
  });

  const centralLength = at - centralStart;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(named.length);
  u16(named.length);
  u32(centralLength);
  u32(centralStart);
  u16(0);
  return out;
}
