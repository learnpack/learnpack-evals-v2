import type { StudyReportContent } from "@/lib/api/types";
import {
  assessorName,
  claimGrid,
  type ClaimCellStatus,
  type StudyExportInput,
} from "@/components/admin/study-report/export";
import { rankCriteria } from "@/components/admin/study-report/rollup";

/** What the two documents of a signed-off study read (ADR-0076) — pure, and built only from
 *  what the files are built from, so a document and a table cannot disagree.
 *
 *  Two rules hold everywhere here:
 *  - **Nothing local leaves.** A course is named by the id its package declares; where that
 *    is missing it is left out, never shown by our id. An assessor is `name:version`.
 *  - **Nothing is added up across claims** (ADR-0011). Every count is of courses, for one
 *    claim or one criterion, and carries its own denominator.
 */

export const STATUS_ORDER: readonly ClaimCellStatus[] = [
  "supported",
  "refuted",
  "insufficient",
  "not_applicable",
  "not_evaluated",
];

export type StatusCounts = Record<ClaimCellStatus, number>;

function emptyCounts(): StatusCounts {
  return { supported: 0, refuted: 0, insufficient: 0, not_applicable: 0, not_evaluated: 0 };
}

/** The package formats of the study, in a fixed order so two documents list them alike. */
export function formatsOf({ report }: Pick<StudyExportInput, "report">): string[] {
  return [...new Set(report.contents.map((content) => content.packageFormat))].sort();
}

/** A course's public id, or null when it has none — the caller leaves it out. */
export function externalIds({ report }: Pick<StudyExportInput, "report">): (contentId: string) => string | null {
  const byId = new Map(report.contents.map((content) => [content.contentId, content.externalId]));
  return (contentId) => byId.get(contentId) || null;
}

/** The automated assessors behind the study, as artifacts. One, in every study so far. */
export function assessorNames({ report }: Pick<StudyExportInput, "report">): string[] {
  return (report.assessorsUsed ?? []).map(assessorName).filter(Boolean);
}

// --------------------------------------------------------------------------- courses

export interface CourseCounts {
  total: number;
  judged: number;
  byFormat: { format: string; courses: number; judged: number }[];
  /** `name version` of what made the courses; "unknown" when a course does not say. */
  byGenerator: { generator: string; courses: number }[];
}

export function courseCounts(input: StudyExportInput): CourseCounts {
  const { report } = input;
  const generators = new Map(report.generatorLevel.map((g) => [g.generatorVersionId, g]));
  const generatorOf = (content: StudyReportContent) => {
    const generator = content.generatorVersionId ? generators.get(content.generatorVersionId) : undefined;
    return generator?.name ? `${generator.name}${generator.version ? ` ${generator.version}` : ""}` : "unknown";
  };
  const byGenerator = new Map<string, number>();
  for (const content of report.contents) {
    const label = generatorOf(content);
    byGenerator.set(label, (byGenerator.get(label) ?? 0) + 1);
  }
  return {
    total: report.contents.length,
    judged: report.contents.filter((content) => content.judgmentId).length,
    byFormat: formatsOf(input).map((format) => {
      const ofFormat = report.contents.filter((content) => content.packageFormat === format);
      return {
        format,
        courses: ofFormat.length,
        judged: ofFormat.filter((content) => content.judgmentId).length,
      };
    }),
    byGenerator: [...byGenerator].map(([generator, courses]) => ({ generator, courses })),
  };
}

// --------------------------------------------------------------------------- claims

export interface ClaimTally {
  claimId: string;
  statement: string;
  qualityId: string | null;
  /** Over every course of the study. */
  total: StatusCounts;
  /** One entry per package format, in `formatsOf` order. */
  byFormat: { format: string; courses: number; counts: StatusCounts }[];
  /** Why a claim ended `insufficient`, counted over courses. */
  causes: Record<string, number>;
}

/** Each claim of the instrument with how many courses landed in each status — in the
 *  instrument's order, which is the researcher's order. */
export function claimTallies(input: StudyExportInput): ClaimTally[] {
  const formats = formatsOf(input);
  const grid = claimGrid(input);
  return input.instrument.claims.map((claim) => {
    const cells = grid.filter((cell) => cell.claim.claim_id === claim.claim_id);
    const total = emptyCounts();
    const causes: Record<string, number> = {};
    for (const cell of cells) {
      total[cell.status] += 1;
      if (cell.status === "insufficient") {
        const cause = cell.verdict?.insufficiencyCause ?? "unknown";
        causes[cause] = (causes[cause] ?? 0) + 1;
      }
    }
    return {
      claimId: claim.claim_id,
      statement: claim.statement,
      qualityId: claim.quality_ids[0] ?? null,
      total,
      byFormat: formats.map((format) => {
        const counts = emptyCounts();
        const ofFormat = cells.filter((cell) => cell.content.packageFormat === format);
        for (const cell of ofFormat) counts[cell.status] += 1;
        return { format, courses: ofFormat.length, counts };
      }),
      causes,
    };
  });
}

/** The team's order: most refuted first, then most insufficient — the rule the study page's
 *  "weakest first" uses — but one row per claim over the whole study, rather than one per
 *  generator version. */
export function rankTallies(tallies: readonly ClaimTally[]): ClaimTally[] {
  return [...tallies].sort(
    (a, b) =>
      b.total.refuted - a.total.refuted ||
      b.total.insufficient - a.total.insufficient ||
      a.claimId.localeCompare(b.claimId),
  );
}

/** Why `insufficient` verdicts happened, over every claim and course. */
export function insufficiencyCauses(tallies: readonly ClaimTally[]): Record<string, number> {
  const causes: Record<string, number> = {};
  for (const tally of tallies) {
    for (const [cause, count] of Object.entries(tally.causes)) {
      causes[cause] = (causes[cause] ?? 0) + count;
    }
  }
  return causes;
}

// --------------------------------------------------------------------------- not applicable

export interface NotApplicableClaims {
  format: string;
  claims: {
    claimId: string;
    statement: string;
    courses: number;
    /** What its criteria read that no course of this format provided. */
    missingData: string[];
  }[];
}

/** For each format, the claims that could not be asked of its courses, and why.
 *
 *  The why is read off the study rather than written down: a datum counts as available in a
 *  format when some criterion that reads it reached a course of that format. What the
 *  claim's criteria read and no such criterion ever reached is what the format lacks. When
 *  that leaves nothing — the study is too small to tell — every datum the criteria read is
 *  listed instead, which is less precise and still true. */
export function notApplicableByFormat(input: StudyExportInput): NotApplicableClaims[] {
  const { report, outcomes, instrument } = input;
  const formatOf = new Map(report.contents.map((content) => [content.contentId, content.packageFormat]));
  const requires = new Map(instrument.criteria.map((c) => [c.criterion_id, c.required_data]));
  const tallies = claimTallies(input);

  return formatsOf(input)
    .map((format) => {
      const available = new Set<string>();
      for (const section of outcomes.criteria) {
        const reached = section.outcomes.some(
          (cell) => formatOf.get(cell.contentId) === format && cell.outcome !== "not_applicable",
        );
        if (reached) for (const datum of requires.get(section.criterionId) ?? []) available.add(datum);
      }
      const claims = tallies.flatMap((tally) => {
        const counts = tally.byFormat.find((entry) => entry.format === format)?.counts;
        if (!counts?.not_applicable) return [];
        const read = [
          ...new Set(
            instrument.criteria
              .filter((criterion) => criterion.claim_ids.includes(tally.claimId))
              .flatMap((criterion) => criterion.required_data),
          ),
        ];
        const lacking = read.filter((datum) => !available.has(datum));
        return [
          {
            claimId: tally.claimId,
            statement: tally.statement,
            courses: counts.not_applicable,
            missingData: lacking.length ? lacking : read,
          },
        ];
      });
      return { format, claims };
    })
    .filter((entry) => entry.claims.length > 0);
}

// --------------------------------------------------------------------------- the run

export interface RunProblems {
  /** Courses with no verdicts at all, by their public id. */
  unjudged: string[];
  /** Criteria the run failed to decide, per course. A fact about the run, not the course. */
  executionErrors: { course: string; count: number }[];
}

export function runProblems(input: StudyExportInput): RunProblems {
  const name = externalIds(input);
  const { caveats } = input.report;
  return {
    unjudged: caveats.contentsWithoutJudgment.flatMap((id) => name(id) ?? []),
    executionErrors: (caveats.executionErrors?.perContent ?? []).flatMap(({ contentId, count }) => {
      const course = name(contentId);
      return course ? [{ course, count }] : [];
    }),
  };
}

/** The report's other caveats, those that fired, in plain words. Written here rather than
 *  borrowed from the study page, whose wording is the console's and which names an assessor
 *  the console's way. Insufficient verdicts, unjudged courses and run failures have their
 *  own sections, so they are not repeated. */
export function otherCaveats({ report }: Pick<StudyExportInput, "report">): string[] {
  const c = report.caveats;
  const notes: string[] = [];
  const unknown = c.unknownExclusions.contentIds.length;
  if (unknown) {
    notes.push(
      `${unknown} course(s) do not say which version of the generator made them, so they are missing from any count by generator.`,
    );
  }
  for (const adapter of c.unacceptedAdapters) {
    notes.push(
      `What the assessor reads from ${adapter.packageFormat} courses had not been reviewed and accepted before the study, so their results may rest on an incomplete reading.`,
    );
  }
  if (c.briefCompleteness.length) {
    notes.push(
      `${c.briefCompleteness.length} course request(s) do not record the prompt the course was generated from.`,
    );
  }
  const mixed = (c.mixedAssessors?.assessors ?? []).map(assessorName).filter(Boolean);
  if (mixed.length > 1) {
    notes.push(
      `More than one assessor produced these verdicts (${mixed.join(", ")}): the counts pool courses judged by different versions.`,
    );
  }
  if (c.unresolvedDisagreements.length) {
    notes.push(`${c.unresolvedDisagreements.length} disagreement(s) between assessors are unresolved.`);
  }
  return notes;
}

// --------------------------------------------------------------------------- criteria

export interface CriterionFailure {
  criterionId: string;
  statement: string | null;
  passCondition: string | null;
  failed: number;
  /** How many courses got any outcome for it — the denominator of `failed`. */
  assessed: number;
  example: {
    course: string;
    quote: string | null;
    failureMode: string | null;
    /** True when the failure followed from what the course lacks, so there is no passage. */
    derived: boolean;
  } | null;
}

/** The criteria that failed at least once, most failures first, each with one failing
 *  course as an example: the first whose failure quoted a passage, named by its public id. */
export function criterionFailures(input: StudyExportInput): CriterionFailure[] {
  const name = externalIds(input);
  return rankCriteria(input.outcomes, input.instrument)
    .filter((row) => row.failed > 0)
    .map((row) => {
      const failing = row.cells.filter((cell) => cell.outcome === "fail" && name(cell.contentId));
      const chosen = failing.find((cell) => cell.quote !== null) ?? failing[0] ?? null;
      const course = chosen ? name(chosen.contentId) : null;
      return {
        criterionId: row.criterionId,
        statement: row.statement,
        passCondition: row.passCondition,
        failed: row.failed,
        assessed: row.assessed,
        example:
          chosen && course
            ? { course, quote: chosen.quote, failureMode: chosen.failureMode, derived: chosen.derived }
            : null,
      };
    });
}
