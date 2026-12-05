import type { CampaignReport } from "@/lib/api/types";
import { exportFilename, toCsv, type ExportFile } from "@/lib/csv";
import { ABSTAIN_LABEL, AGREEMENT_LABELS } from "@/lib/scale";
import { EXPORT_README } from "@/components/admin/campaign-report/export-readme";

/** A campaign's result, as files for somebody who will analyse it without this console.
 *
 *  Everything that leaves goes through `pseudonymize` first, and `exportFiles` is the only
 *  way out, so a caller cannot forget it: no name, email or account id of an expert reaches a
 *  file. What does leave is enough to tell experts apart — which courses one person rated,
 *  how many people rated a course — and that is all an outside analysis needs of a person.
 */

/** `A01`, `A02`… for every expert with an answer in the campaign, in the order of their
 *  account ids.
 *
 *  The order is the id's, not the order of first submission or of the list on screen,
 *  because it is the one order that says nothing about when somebody took part, and the one
 *  that does not change between two downloads while the same experts have answered. An
 *  expert who answers later, in a campaign still open, can shift the codes after them. We can walk a
 *  code back to a person by sorting the same ids; whoever holds only the files cannot.
 */
export function assessorCodes(report: CampaignReport): Map<string, string> {
  const ids = [
    ...new Set(report.contents.flatMap((c) => c.evaluations.map((e) => e.assessor_id))),
  ].sort();
  const width = Math.max(2, String(ids.length).length);
  return new Map(ids.map((id, i) => [id, `A${String(i + 1).padStart(width, "0")}`]));
}

/** The same report with every expert replaced by their code — the id as well as the name,
 *  since the id is a key into this system. */
export function pseudonymize(report: CampaignReport): CampaignReport {
  const codes = assessorCodes(report);
  return {
    ...report,
    contents: report.contents.map((content) => ({
      ...content,
      evaluations: content.evaluations.map((evaluation) => {
        const code = codes.get(evaluation.assessor_id) ?? "A??";
        return { ...evaluation, assessor_id: code, assessor_name: code };
      }),
    })),
  };
}

/** Free text on one line: a cell is easier to read, filter and paste than a paragraph. */
function oneLine(text: string | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

// --------------------------------------------------------------------------- the four tables

export const ANSWER_COLUMNS = [
  "campaign",
  "course_external_id",
  "course_title",
  "assessor",
  "submitted_at",
  "item",
  "item_dimension",
  "item_prompt",
  "score",
  "state",
  "comment",
] as const;

/** One line per (course, expert, item).
 *
 *  The statement is repeated on every line on purpose: a pivot table in a spreadsheet reads
 *  better by the words than by an id that has to be looked up in another file.
 */
export function answerRows(report: CampaignReport): (string | number)[][] {
  const items = new Map(report.items.map((item) => [item.quality_id, item]));
  const rows: (string | number)[][] = [];
  for (const content of report.contents) {
    for (const evaluation of content.evaluations) {
      for (const score of evaluation.scores) {
        const item = items.get(score.quality_id);
        rows.push([
          report.name,
          content.external_id,
          content.title ?? "",
          evaluation.assessor_name ?? evaluation.assessor_id,
          evaluation.submitted_at ?? "",
          score.quality_id,
          item?.dimension ?? "",
          item?.prompt ?? "",
          // A derived row can carry a number — a 1 when the course could have declared what
          // the item is about and did not — but nobody judged it, and a reader averaging this
          // column would count it as an expert's answer. The state says what happened.
          score.derived ? "" : (score.score ?? ""),
          // The three empties, spelled out rather than left as a blank cell.
          score.derived ? "not asked" : score.score === null ? "abstained" : "answered",
          oneLine(score.comment),
        ]);
      }
    }
  }
  return rows;
}

export const COURSE_COLUMNS = [
  "campaign",
  "course_external_id",
  "course_title",
  "assessors",
  "assessors_required",
  "quorum_met",
] as const;

/** Every course of the scope, including those nobody rated.
 *
 *  This is the file the answers cannot replace: a course with no answer has no line there,
 *  and "how many experts rated each course" needs the courses where the answer is zero.
 */
export function courseRows(report: CampaignReport): (string | number)[][] {
  return report.contents.map((content) => [
    report.name,
    content.external_id,
    content.title ?? "",
    ...quorum(content),
  ]);
}

/** Counted from the same answers as the answers file, so the two files cannot disagree. */
function quorum(content: CampaignReport["contents"][number]): (string | number)[] {
  const assessors = new Set(content.evaluations.map((e) => e.assessor_id)).size;
  return [assessors, content.required, assessors >= content.required ? "yes" : "no"];
}

export const ITEM_COLUMNS = [
  "item",
  "order",
  "dimension",
  "prompt",
  "guidance",
  "anchor_low",
  "anchor_high",
  "required_data",
] as const;

/** What each statement said and how the expert was told to read it, in the form's order.
 *  The anchors are each item's own words for the ends of its scale: on a numeric form they
 *  differ by item, and this is the one file that can hold them. */
export function itemRows(report: CampaignReport): (string | number)[][] {
  return [...report.items]
    .sort((a, b) => a.order - b.order)
    .map((item) => [
      item.quality_id,
      item.order,
      item.dimension,
      item.prompt,
      oneLine(item.guidance),
      item.anchor_low,
      item.anchor_high,
      item.required_data.join("; "),
    ]);
}

export const SCALE_COLUMNS = ["score", "label"] as const;

/** Every answer the form offered, with the words the expert clicked.
 *
 *  A Likert form labels every point the same way for every item (ADR-0052). A numeric one
 *  labels only its two ends, with each item's own anchors: they are written here when every
 *  item shares them, and otherwise the row says they differ rather than picking one.
 *  The last row is the off-scale answer, which is not the bottom of the scale.
 */
export function scaleRows(report: CampaignReport): (string | number)[][] {
  const { scale_min: min, scale_max: max, response_format: format } = report.instrument;
  const shared = (pick: (item: CampaignReport["items"][number]) => string): string => {
    const values = new Set(report.items.map(pick));
    return values.size === 1 ? [...values][0] : "(differs by item)";
  };
  const rows: (string | number)[][] = [];
  for (let score = min; score <= max; score++) {
    const label =
      format === "likert"
        ? (AGREEMENT_LABELS[score - min] ?? "")
        : score === min
          ? shared((item) => item.anchor_low)
          : score === max
            ? shared((item) => item.anchor_high)
            : "";
    rows.push([score, label]);
  }
  rows.push(["", ABSTAIN_LABEL]);
  return rows;
}

// --------------------------------------------------------------------------- the files

export type ExportPart = "answers" | "courses" | "items" | "scale" | "readme";

export const EXPORT_PARTS: { part: ExportPart; label: string; description: string }[] = [
  { part: "answers", label: "Answers", description: "one row per course, expert and item" },
  { part: "courses", label: "Courses", description: "every course, with how many experts rated it" },
  { part: "items", label: "Items", description: "each statement and its guidance" },
  { part: "scale", label: "Scale", description: "what each score meant to the expert" },
  { part: "readme", label: "README", description: "what each file holds, for whoever receives them" },
];

/** The chosen files, in the order above — pseudonymized here, where they are built, so no
 *  caller can hand a file the report as it was fetched. */
export function exportFiles(
  report: CampaignReport,
  parts: ReadonlySet<ExportPart>,
  today: Date = new Date(),
): ExportFile[] {
  const safe = pseudonymize(report);
  const csv = (part: string, columns: readonly string[], rows: (string | number)[][]) => ({
    filename: exportFilename(report.name, part, "csv", today),
    content: toCsv(columns, rows),
  });
  const build: Record<ExportPart, () => ExportFile> = {
    answers: () => csv("answers", ANSWER_COLUMNS, answerRows(safe)),
    courses: () => csv("courses", COURSE_COLUMNS, courseRows(safe)),
    items: () => csv("items", ITEM_COLUMNS, itemRows(safe)),
    scale: () => csv("scale", SCALE_COLUMNS, scaleRows(safe)),
    readme: () => ({
      filename: exportFilename(report.name, "README", "md", today),
      content: EXPORT_README,
    }),
  };
  return EXPORT_PARTS.filter(({ part }) => parts.has(part)).map(({ part }) => build[part]());
}
