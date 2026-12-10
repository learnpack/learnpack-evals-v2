# ADR-0075 — A report's tables also leave as one workbook

**Status:** accepted · **Date:** 2026-12 · **DDD context:** Reporting (supporting)

**Builds on ADR-0073 and ADR-0074**: the tables they decided, and the rules those tables obey, are
unchanged. This adds a second way to carry them. No clause of either stops applying.

## Context

A campaign's answers and a study's results leave the console as several CSV files and a README
(ADR-0073 §5, ADR-0074 §5). One table per file keeps each fact in one place, and that is what a
reader working in R or pandas wants. A reader working in Excel gets five or six downloads, a
browser prompt asking whether the page may download several files, and an import dialog per file
to keep the accents and the leading zeros.

The two exports share one checkbox panel, so whatever is decided here applies to both.

## Decision

**The panel offers a format: the CSV files and a README, as before, or one Excel workbook with a
sheet per table and the README as its first sheet.**

1. **Same rows, same rules.** The workbook is built from the same rows as the CSVs, after the
   same functions that pseudonymize a campaign (ADR-0073 §3) and refuse a study that is not
   signed off (ADR-0074 §1). Choosing a format happens after those rules, so neither format can
   skip them.
2. **The checkboxes still choose the tables.** A chosen README becomes the first sheet, one line
   per row. Its text stays a single fixed text, as ADR-0073 and ADR-0074 require, and is worded
   for both formats: it speaks of tables, each a CSV file or a sheet of the workbook.
3. **Text is always text.** Every string is written as a string, never as a formula, so a quote
   or a comment that starts with `=`, `+`, `-` or `@` reads as written. Finite numbers are
   written as numbers. An empty value leaves the cell empty.
4. **The header row is bold and stays in view.** Column widths are approximated from the content.
5. **A cell is never longer than Excel accepts** (32,767 characters). A longer value is cut, and
   the cell says so in words. None is expected; the file must open regardless.
6. **The workbook is written by our own code, uncompressed.** An `.xlsx` is a zip of XML parts.
   Writing the handful of parts a table needs, and a zip that stores them, is a small and
   testable function with no dependency.

## Consequences

- (+) Someone who works in Excel receives one file that opens without an import dialog, with the
  explanation on its first sheet.
- (+) The workbook is safe to double-click: no cell is ever evaluated.
- (−) The file is larger than it needs to be: a few megabytes for a study of forty courses.
  Compressing it would need an asynchronous step that the export does not have today.
- (−) A second format to keep correct. The format is tested where it is written, and the exports'
  own tests run in both formats.

## Alternatives considered

- **SheetJS (`xlsx` on npm).** Rejected: the npm package is no longer maintained there and carries
  published security advisories. Its current releases are installed from the vendor's own
  server.
- **ExcelJS.** Rejected: a large library for the browser, to write flat tables with a bold
  header.
- **Compressing with `CompressionStream`.** Not now: it is built into browsers, but it is
  asynchronous, and building the files is synchronous end to end. The size does not justify the
  change.
- **Only the workbook.** Rejected: the CSVs are what a reader working in R or pandas wants, and
  they are the files ADR-0073 and ADR-0074 promised.

## References

ADR-0073 (what leaves names no person; the campaign's files) · ADR-0074 (a study's files; signed
off or nothing).
