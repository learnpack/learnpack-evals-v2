import type {
  AssessorRef,
  ClaimStatus,
  ContentResponse,
  CriterionOutcomes,
  InstrumentClaim,
  InstrumentResponse,
  QualityReferenceResponse,
  StudyReport,
  StudyReportClaim,
  StudyReportContent,
} from "@/lib/api/types";
import {
  oneLine,
  packageTables,
  type ExportFile,
  type ExportOptions,
  type ExportTable,
} from "@/lib/csv";
import { STUDY_EXPORT_README } from "@/components/admin/study-report/export-readme";

/** A signed-off study's result, as files for somebody who will analyse it without this
 *  console (ADR-0074).
 *
 *  `studyExportFiles` is the only way out, and it refuses anything but the frozen record: the
 *  per-criterion read must have been taken through the signed-off report, judgment by
 *  judgment, so two downloads of one study are the same files. What leaves names courses by
 *  the id their package declares and assessors by `name:version` — no account, and none of
 *  this database's ids, which mean nothing in the instance the experts answered in.
 */

export interface StudyExportInput {
  report: StudyReport;
  outcomes: CriterionOutcomes;
  instrument: InstrumentResponse;
  qualities: readonly QualityReferenceResponse[];
  contents: readonly ContentResponse[];
}

/** Why a study cannot leave yet. Thrown where the files are built, so the panel showing
 *  only for a signed-off study is a courtesy, not the guard. */
export class StudyNotExportable extends Error {
  constructor(reason: string) {
    super(`this study cannot be exported: ${reason}`);
    this.name = "StudyNotExportable";
  }
}

export function assertExportable({ report, outcomes, instrument }: StudyExportInput): void {
  if (outcomes.studyId !== report.studyId) {
    throw new StudyNotExportable("the per-criterion record belongs to another study");
  }
  if (outcomes.judgmentBasis.basis !== "signedOffReport") {
    throw new StudyNotExportable("it is not signed off, so its judgments can still change");
  }
  for (const content of outcomes.contents) {
    if (content.judgmentId && report.judgmentIdsUsed[content.contentId] !== content.judgmentId) {
      throw new StudyNotExportable(
        `course ${content.externalId} is read through a judgment the frozen report did not record`,
      );
    }
  }
  if (instrument.instrument_version_id !== report.instrumentVersionId) {
    throw new StudyNotExportable("the instrument given is not the version the study pinned");
  }
}

/** An automated assessor as the artifact it is. Never its id: when the name or the version
 *  is missing the cell is empty, which is honest, rather than a key into this system. */
export function assessorName(ref: AssessorRef | null | undefined): string {
  return ref?.name && ref.version ? `${ref.name}:${ref.version}` : "";
}

/** The claims a judgment set aside because every criterion under them was `not_applicable`.
 *  `coverage` is typed `unknown` because frozen reports of every schema version are read
 *  through it, so it is narrowed here rather than trusted. */
export function excludedClaims(coverage: unknown): string[] {
  if (typeof coverage !== "object" || coverage === null) return [];
  const value = (coverage as { excludedClaims?: unknown }).excludedClaims;
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}

const yesNo = (value: boolean) => (value ? "yes" : "no");

// --------------------------------------------------------------------------- courses

export const COURSE_COLUMNS = [
  "study",
  "course_external_id",
  "course_title",
  "package_format",
  "generator",
  "generator_version",
  "instrument_version",
  "assessor",
  "judged",
  "derived_at",
  "signed_off_at",
] as const;

/** Every course of the study's dataset, judged or not — the denominator of every other file. */
export function courseRows({ report, contents }: StudyExportInput): (string | number)[][] {
  const titles = new Map(contents.map((content) => [content.content_id, content.title]));
  const generators = new Map(
    report.generatorLevel.map((generator) => [generator.generatorVersionId, generator]),
  );
  return report.contents.map((content) => {
    const generator = content.generatorVersionId
      ? generators.get(content.generatorVersionId)
      : undefined;
    return [
      report.name,
      content.externalId,
      titles.get(content.contentId) ?? "",
      content.packageFormat,
      generator?.name ?? "",
      generator?.version ?? "",
      report.instrumentVersionId,
      assessorName(content.assessor),
      yesNo(Boolean(content.judgmentId)),
      content.derivedAt ?? "",
      report.signedOffAt,
    ];
  });
}

// --------------------------------------------------------------------------- claims

export const CLAIM_COLUMNS = [
  "course_external_id",
  "claim",
  "quality",
  "status",
  "insufficiency_cause",
  "criteria_pass",
  "criteria_fail",
  "criteria_no_evidence",
  "criteria_not_applicable",
  "criteria_not_assessed",
  "criteria_execution_error",
] as const;

const BASIS_KEYS = [
  "pass",
  "fail",
  "noEvidence",
  "notApplicable",
  "notAssessed",
  "executionError",
] as const;

/** Where a course stands on a claim: one of the three verdicts, or why there is none. */
export type ClaimCellStatus = ClaimStatus | "not_applicable" | "not_evaluated";

export interface ClaimCell {
  content: StudyReportContent;
  claim: InstrumentClaim;
  status: ClaimCellStatus;
  /** The verdict as the judgment recorded it, when there is one. */
  verdict: StudyReportClaim | null;
}

/** Every course × every claim of the pinned instrument — the whole grid, course by course in
 *  the dataset's order and claim by claim in the instrument's.
 *
 *  A judgment lists only the claims it reached: one whose criteria were all
 *  `not_applicable` sits in its coverage instead, and a course nobody judged has none. Both
 *  get a cell with the reason as the status, because an empty cell says nothing about why.
 *  The files and the reports read this one grid, so they cannot disagree about a cell. */
export function claimGrid({
  report,
  instrument,
}: Pick<StudyExportInput, "report" | "instrument">): ClaimCell[] {
  const cells: ClaimCell[] = [];
  for (const content of report.contents) {
    const judged = new Map((content.claims ?? []).map((claim) => [claim.claimId, claim]));
    const excluded = new Set(excludedClaims(content.coverage));
    for (const claim of instrument.claims) {
      const verdict = content.judgmentId ? (judged.get(claim.claim_id) ?? null) : null;
      const status: ClaimCellStatus = verdict
        ? verdict.status
        : content.judgmentId && excluded.has(claim.claim_id)
          ? "not_applicable"
          : "not_evaluated";
      cells.push({ content, claim, status, verdict });
    }
  }
  return cells;
}

/** The grid as rows, with each verdict's evidence counts; empty counts where there is none. */
export function claimRows(input: StudyExportInput): (string | number)[][] {
  return claimGrid(input).map(({ content, claim, status, verdict }) => [
    content.externalId,
    claim.claim_id,
    claim.quality_ids.join("; "),
    status,
    verdict?.insufficiencyCause ?? "",
    ...BASIS_KEYS.map((key) => (verdict ? (verdict.evidenceBasis[key] ?? 0) : "")),
  ]);
}

// --------------------------------------------------------------------------- criteria

export const CRITERION_COLUMNS = [
  "course_external_id",
  "criterion",
  "claims",
  "outcome",
  "derived",
  "quote",
  "locator",
  "failure_mode",
  "comment",
  "execution_error_kind",
] as const;

/** One row per course and judged criterion, course by course in the dataset's order. A
 *  course without a judgment has no row here; `courses.csv` says which those are. */
export function criterionRows({ report, outcomes }: StudyExportInput): (string | number)[][] {
  const rows: (string | number)[][] = [];
  for (const content of report.contents) {
    for (const section of outcomes.criteria) {
      for (const cell of section.outcomes) {
        if (cell.contentId !== content.contentId) continue;
        rows.push([
          content.externalId,
          section.criterionId,
          section.claimIds.join("; "),
          cell.outcome,
          yesNo(cell.derived),
          oneLine(cell.quote),
          cell.locator ? JSON.stringify(cell.locator) : "",
          cell.failureMode ?? "",
          oneLine(cell.comment),
          cell.executionCause?.kind ?? "",
        ]);
      }
    }
  }
  return rows;
}

// --------------------------------------------------------------------------- definitions

export const CLAIM_DEFINITION_COLUMNS = [
  "claim",
  "statement",
  "quality",
  "quality_name",
  "dimension",
] as const;

/** What each claim asserts and about which quality. The dimension is the one frozen with
 *  the instrument version, not today's vocabulary, so the grouping cannot move under a
 *  published result. */
export function claimDefinitionRows({
  instrument,
  qualities,
}: StudyExportInput): (string | number)[][] {
  const names = new Map(qualities.map((quality) => [quality.quality_id, quality.quality_name]));
  return instrument.claims.map((claim) => [
    claim.claim_id,
    oneLine(claim.statement),
    claim.quality_ids.join("; "),
    claim.quality_ids.map((id) => names.get(id) ?? "").join("; "),
    claim.quality_ids.map((id) => instrument.quality_dimensions[id] ?? "").join("; "),
  ]);
}

export const CRITERION_DEFINITION_COLUMNS = [
  "criterion",
  "statement",
  "pass_condition",
  "failure_modes",
  "claims",
  "required_data",
  "on_missing_evidence",
] as const;

export function criterionDefinitionRows({ instrument }: StudyExportInput): (string | number)[][] {
  return instrument.criteria.map((criterion) => [
    criterion.criterion_id,
    oneLine(criterion.statement),
    oneLine(criterion.pass_condition),
    criterion.failure_modes.join("; "),
    criterion.claim_ids.join("; "),
    criterion.required_data.join("; "),
    criterion.on_missing_evidence,
  ]);
}

// --------------------------------------------------------------------------- the files

export type StudyExportPart =
  | "courses"
  | "claims"
  | "criteria"
  | "claim-definitions"
  | "criterion-definitions"
  | "readme";

export const STUDY_EXPORT_PARTS: {
  part: StudyExportPart;
  label: string;
  description: string;
}[] = [
  { part: "courses", label: "Courses", description: "every course of the study, judged or not" },
  { part: "claims", label: "Claims", description: "one row per course and claim, with its verdict" },
  {
    part: "criteria",
    label: "Criteria",
    description: "one row per course and criterion, with the passage quoted",
  },
  { part: "claim-definitions", label: "Claim definitions", description: "what each claim asserts" },
  {
    part: "criterion-definitions",
    label: "Criterion definitions",
    description: "what each criterion checks and when it passes",
  },
  { part: "readme", label: "README", description: "what each file holds, for whoever receives them" },
];

/** The chosen files, in the order above and in the chosen format. Refuses a study that is
 *  not signed off — here, where the rows are built, so no caller and no format can export a
 *  result that can still change. */
export function studyExportFiles(
  input: StudyExportInput,
  parts: ReadonlySet<StudyExportPart>,
  { format = "csv", today = new Date() }: ExportOptions = {},
): ExportFile[] {
  assertExportable(input);
  const table: Record<Exclude<StudyExportPart, "readme">, () => ExportTable> = {
    courses: () => ({ part: "courses", columns: COURSE_COLUMNS, rows: courseRows(input) }),
    claims: () => ({ part: "claims", columns: CLAIM_COLUMNS, rows: claimRows(input) }),
    criteria: () => ({ part: "criteria", columns: CRITERION_COLUMNS, rows: criterionRows(input) }),
    "claim-definitions": () => ({
      part: "claim-definitions",
      columns: CLAIM_DEFINITION_COLUMNS,
      rows: claimDefinitionRows(input),
    }),
    "criterion-definitions": () => ({
      part: "criterion-definitions",
      columns: CRITERION_DEFINITION_COLUMNS,
      rows: criterionDefinitionRows(input),
    }),
  };
  return packageTables({
    label: input.report.name,
    tables: STUDY_EXPORT_PARTS.flatMap(({ part }) =>
      part !== "readme" && parts.has(part) ? [table[part]()] : [],
    ),
    readme: parts.has("readme") ? STUDY_EXPORT_README : null,
    format,
    today,
  });
}
