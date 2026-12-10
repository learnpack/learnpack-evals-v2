import { crc32 as nodeCrc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  assertSheetNames,
  columnName,
  crc32,
  fitCell,
  MAX_CELL_CHARS,
  toXlsx,
  type Sheet,
} from "@/lib/xlsx";

const decoder = new TextDecoder();

/** Read a zip back through its central directory, the way a spreadsheet does, checking every
 *  entry's CRC against Node's own — so the test does not trust the code it is testing. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  const centralSize = view.getUint32(end + 12, true);
  let at = view.getUint32(end + 16, true);
  expect(at + centralSize).toBe(end);

  const files = new Map<string, string>();
  for (let index = 0; index < count; index++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    expect(view.getUint16(at + 10, true)).toBe(0); // stored
    const crc = view.getUint32(at + 16, true);
    const stored = view.getUint32(at + 20, true);
    expect(view.getUint32(at + 24, true)).toBe(stored);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const offset = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));

    expect(view.getUint32(offset, true)).toBe(0x04034b50);
    const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
    const data = bytes.subarray(start, start + stored);
    expect(nodeCrc32(data) >>> 0).toBe(crc);
    files.set(name, decoder.decode(data));
    at += 46 + nameLength + extra;
  }
  return files;
}

const TABLE: Sheet = {
  name: "claims",
  columns: ["course", "claim", "criteria_pass"],
  rows: [
    ["html-fundamentals", "cl-objectives", 3],
    ["", "=1+1", ""],
    ["<b> & \"quoted\"", "bell\u0007here", Number.NaN],
  ],
};
const README: Sheet = { name: "README", rows: [["# Title"], [""], ["  - indented"]] };

describe("a workbook written by hand", () => {
  const parts = unzip(toXlsx([README, TABLE]));
  const sheet = parts.get("xl/worksheets/sheet2.xml") ?? "";

  it("is a zip a spreadsheet can open: every part, every CRC right", () => {
    expect([...parts.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ]);
    expect(parts.get("[Content_Types].xml")).toContain('PartName="/xl/worksheets/sheet2.xml"');
    expect(parts.get("xl/_rels/workbook.xml.rels")).toContain('Id="rId3"');
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("names its tabs in the order given", () => {
    expect(parts.get("xl/workbook.xml")).toContain(
      '<sheet name="README" sheetId="1" r:id="rId1"/><sheet name="claims" sheetId="2" r:id="rId2"/>',
    );
  });

  it("writes text as text — never a formula — and numbers as numbers", () => {
    expect(sheet).toContain('<c r="B3" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>');
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain('<c r="C2"><v>3</v></c>');
    // Not a finite number: written as the text it is, not as a broken number.
    expect(sheet).toContain('<c r="C4" t="inlineStr"><is><t xml:space="preserve">NaN</t></is></c>');
  });

  it("leaves an empty value as an empty cell", () => {
    expect(sheet).not.toContain('r="A3"');
    expect(sheet).not.toContain('r="C3"');
  });

  it("escapes markup and drops what XML cannot hold", () => {
    expect(sheet).toContain("&lt;b&gt; &amp; &quot;quoted&quot;");
    expect(sheet).toContain(">bellhere<");
  });

  it("keeps a table's header bold and in view, and a README's indentation", () => {
    expect(sheet).toContain('<c r="A1" t="inlineStr" s="1">');
    expect(sheet).toMatch(/<sheetViews>.*state="frozen".*<\/sheetViews><cols>.*<\/cols><sheetData>/);
    const readme = parts.get("xl/worksheets/sheet1.xml") ?? "";
    expect(readme).not.toContain("frozen");
    expect(readme).not.toContain('s="1"');
    expect(readme).toContain('<t xml:space="preserve">  - indented</t>');
  });

  it("gives the same bytes for the same tables", () => {
    expect(toXlsx([README, TABLE])).toEqual(toXlsx([README, TABLE]));
  });
});

describe("the limits a spreadsheet sets", () => {
  it("names columns past Z", () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });

  it("cuts an overlong cell with a note, never through a character", () => {
    const total = 40000;
    const note = ` […cut: ${total} characters, more than a spreadsheet cell holds]`;
    const end = MAX_CELL_CHARS - note.length;
    // An emoji straddling the cut: its first half is the last unit that would be kept.
    const long = "a".repeat(end - 1) + "😀" + "b".repeat(total - end - 1);
    expect(long.length).toBe(total);
    const cut = fitCell(long);
    expect(cut.length).toBeLessThanOrEqual(MAX_CELL_CHARS);
    expect(cut.endsWith(note)).toBe(true);
    expect(cut).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    expect(fitCell("short")).toBe("short");
  });

  it("refuses a tab name Excel would repair", () => {
    const named = (...names: string[]) => names.map((name): Sheet => ({ name, rows: [] }));
    expect(() => assertSheetNames(named("claims", "Claims"))).toThrow(/twice/);
    expect(() => assertSheetNames(named("a/b"))).toThrow(/cannot contain/);
    expect(() => assertSheetNames(named("x".repeat(32)))).toThrow(/1 to 31/);
    expect(() => assertSheetNames(named("History"))).toThrow(/reserved/);
    expect(() => assertSheetNames(named("'quoted"))).toThrow(/apostrophe/);
    expect(() => assertSheetNames(named("claim-definitions", "criterion-definitions"))).not.toThrow();
    expect(() => toXlsx([])).toThrow(/at least one sheet/);
  });
});
