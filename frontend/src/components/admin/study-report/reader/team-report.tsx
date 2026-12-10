import { Fold } from "@/components/admin/campaign-report/fold";
import {
  assertExportable,
  type StudyExportInput,
} from "@/components/admin/study-report/export";
import { groupByDimension, vocabularyNames } from "@/components/admin/study-report/claim-groups";
import {
  claimTallies,
  criterionFailures,
  formatsOf,
  insufficiencyCauses,
  notApplicableByFormat,
  otherCaveats,
  rankTallies,
  runProblems,
  type ClaimTally,
  type CriterionFailure,
} from "@/components/admin/study-report/reader/reader-data";
import {
  Code,
  Counts,
  ReaderHeader,
  Section,
} from "@/components/admin/study-report/reader/reader-parts";

/** What a signed-off study found, for the team that builds the generator (ADR-0076).
 *
 *  The opposite of the researcher's document on purpose: worst first, with an example, in
 *  plain words — the question here is what to fix. It still adds nothing up: a claim is
 *  counted in courses, a criterion in failures out of the courses it reached. And it ends
 *  with every claim, so the ordering hides nothing. Refuses a study that is not signed off.
 */

/** How many claims and criteria stay in view before the rest fold away. */
const SHOWN = 8;

export function TeamReport({ input }: { input: StudyExportInput }) {
  assertExportable(input);
  const tallies = claimTallies(input);
  const ranked = rankTallies(tallies).filter(
    (tally) => tally.total.refuted > 0 || tally.total.insufficient > 0,
  );
  const failures = criterionFailures(input);
  const courses = input.report.contents.length;

  return (
    <article className="mx-auto max-w-4xl text-sm leading-relaxed">
      <ReaderHeader input={input} title="What this study found" />

      <Section title="How to read this in one minute">
        <p>
          Every course was checked against a fixed list of <strong>claims</strong>: statements
          about what a good course does. Each claim rests on one or more{" "}
          <strong>criteria</strong>, concrete checks with a condition for passing. An
          automated <strong>assessor</strong> decided each criterion on each course and quoted
          the passage it relied on.
        </p>
        <p>
          On each course a claim ends <strong>supported</strong> (every criterion passed),{" "}
          <strong>refuted</strong> (at least one failed) or <strong>insufficient</strong>{" "}
          (none failed, but some could not be checked). It can also be{" "}
          <strong>not applicable</strong>, when the course&apos;s format cannot express what
          the claim needs, or <strong>not evaluated</strong>, when the course has no verdicts.
        </p>
        <p>
          Every number below counts courses. Nothing is added up into a score: each claim is
          its own measurement.
        </p>
      </Section>

      <Section title="The claims that failed most">
        {ranked.length ? (
          <>
            <p>
              Most refuted first, then most insufficient. {ranked.length} of{" "}
              {tallies.length} claims were refuted or left without a verdict on at least one
              course.
            </p>
            <ClaimList tallies={ranked.slice(0, SHOWN)} courses={courses} />
            {ranked.length > SHOWN ? (
              <ul className="rounded-md border">
                <Fold expanded={false} summary={<span>{ranked.length - SHOWN} more claims</span>}>
                  <div className="px-4 pb-3">
                    <ClaimList tallies={ranked.slice(SHOWN)} courses={courses} />
                  </div>
                </Fold>
              </ul>
            ) : null}
          </>
        ) : (
          <p>No claim was refuted or left without a verdict on any course.</p>
        )}
      </Section>

      <Section title="The criteria that failed most">
        {failures.length ? (
          <>
            <p>
              Each with how many courses it failed out of the courses it reached, and one
              failing course as an example.
            </p>
            <CriterionList failures={failures.slice(0, SHOWN)} />
            {failures.length > SHOWN ? (
              <ul className="rounded-md border">
                <Fold
                  expanded={false}
                  summary={<span>{failures.length - SHOWN} more failing criteria</span>}
                >
                  <div className="px-4 pb-3">
                    <CriterionList failures={failures.slice(SHOWN)} />
                  </div>
                </Fold>
              </ul>
            ) : null}
          </>
        ) : (
          <p>No criterion failed on any course.</p>
        )}
      </Section>

      <ByFormat input={input} tallies={rankTallies(tallies)} />

      <Section title="What could not be judged">
        <NotJudged input={input} tallies={tallies} />
      </Section>

      <Section title="Limits">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            The assessor is automated. Its name and version fix the models and prompts it
            used; another version may read the same course differently.
          </li>
          <li>
            This document does not say how closely the assessor agrees with human experts.
            That is measured separately, against an expert campaign.
          </li>
          <li>
            A refuted claim means at least one of its criteria failed on that course. It does
            not say how far the course is from passing.
          </li>
        </ul>
      </Section>

      <Section title="Every claim">
        <AllClaims input={input} tallies={tallies} courses={courses} />
      </Section>
    </article>
  );
}

function ClaimList({ tallies, courses }: { tallies: ClaimTally[]; courses: number }) {
  return (
    <ol className="space-y-3">
      {tallies.map((tally) => (
        <li key={tally.claimId} className="space-y-1">
          <p>{tally.statement}</p>
          <Counts counts={tally.total} of={courses} />
        </li>
      ))}
    </ol>
  );
}

function CriterionList({ failures }: { failures: CriterionFailure[] }) {
  return (
    <ol className="space-y-4">
      {failures.map((failure) => (
        <li key={failure.criterionId} className="space-y-1">
          <p>
            {failure.statement ?? <Code>{failure.criterionId}</Code>}{" "}
            <span className="tabular-nums text-muted-foreground">
              — failed in {failure.failed} of {failure.assessed}{" "}
              {failure.assessed === 1 ? "course" : "courses"} checked
            </span>
          </p>
          {failure.passCondition ? (
            <p className="text-muted-foreground">Passes when: {failure.passCondition}</p>
          ) : null}
          {failure.example ? (
            <div className="border-l-2 pl-3">
              {failure.example.quote ? (
                <blockquote className="italic">&ldquo;{failure.example.quote}&rdquo;</blockquote>
              ) : (
                <p className="italic text-muted-foreground">
                  {failure.example.derived
                    ? "No passage to quote: the course lacks what this criterion needs."
                    : "No passage was quoted for this failure."}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                in <Code>{failure.example.course}</Code>
                {failure.example.failureMode ? (
                  <>
                    {" "}
                    · how it failed: <Code>{failure.example.failureMode}</Code>
                  </>
                ) : null}
              </p>
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function ByFormat({ input, tallies }: { input: StudyExportInput; tallies: ClaimTally[] }) {
  const formats = formatsOf(input);
  if (formats.length < 2) return null;
  return (
    <Section title="By package format">
      <p>
        Every claim, most refuted first, counted separately for each package format. Each
        format is counted out of its own courses.
      </p>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="py-1 pr-3 font-medium">Claim</th>
            {formats.map((format) => (
              <th key={format} className="py-1 pr-3 font-medium">
                {format}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {tallies.map((tally) => (
            <tr key={tally.claimId} className="border-b align-top">
              <td className="py-1.5 pr-3">{tally.statement}</td>
              {tally.byFormat.map(({ format, courses, counts }) => (
                <td key={format} className="whitespace-nowrap py-1.5 pr-3 text-xs">
                  {counts.not_applicable === courses ? (
                    <span className="text-muted-foreground">not applicable</span>
                  ) : (
                    <>
                      {counts.refuted} refuted · {counts.supported} supported
                      {counts.insufficient ? ` · ${counts.insufficient} insufficient` : ""}
                      <span className="block text-muted-foreground">
                        of {courses} {courses === 1 ? "course" : "courses"}
                        {counts.not_applicable ? ` · ${counts.not_applicable} not applicable` : ""}
                        {counts.not_evaluated ? ` · ${counts.not_evaluated} not evaluated` : ""}
                      </span>
                    </>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function NotJudged({ input, tallies }: { input: StudyExportInput; tallies: ClaimTally[] }) {
  const notApplicable = notApplicableByFormat(input);
  const run = runProblems(input);
  const errors = run.executionErrors.reduce((sum, entry) => sum + entry.count, 0);
  const causes = insufficiencyCauses(tallies);
  const insufficient = Object.values(causes).reduce((sum, count) => sum + count, 0);
  const lines = [
    ...notApplicable.map(
      ({ format, claims }) =>
        `In ${format} courses, ${claims.length} ${claims.length === 1 ? "claim does not apply: the format does not declare what its criteria read" : "claims do not apply: the format does not declare what their criteria read"}.`,
    ),
    run.unjudged.length
      ? `${run.unjudged.length} ${run.unjudged.length === 1 ? "course has" : "courses have"} no verdicts at all: ${run.unjudged.join(", ")}.`
      : null,
    errors
      ? `${errors} ${errors === 1 ? "check" : "checks"} failed to run, across ${run.executionErrors.length} ${run.executionErrors.length === 1 ? "course" : "courses"}. That is a failure of the run, not of the course.`
      : null,
    insufficient
      ? `${insufficient} claim ${insufficient === 1 ? "verdict was" : "verdicts were"} insufficient: ${Object.entries(
          causes,
        )
          .map(([cause, count]) => `${count} because ${CAUSE[cause] ?? cause}`)
          .join("; ")}.`
      : null,
    ...otherCaveats(input),
  ].filter((line): line is string => Boolean(line));
  return lines.length ? (
    <ul className="list-disc space-y-1.5 pl-5">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  ) : (
    <p>Every claim reached a verdict on every course.</p>
  );
}

function AllClaims({
  input,
  tallies,
  courses,
}: {
  input: StudyExportInput;
  tallies: ClaimTally[];
  courses: number;
}) {
  const byClaim = new Map(tallies.map((tally) => [tally.claimId, tally]));
  const names = vocabularyNames(input.qualities);
  const groups = groupByDimension(input.instrument, (claim) => byClaim.get(claim.claim_id));
  return (
    <ul className="rounded-md border">
      <Fold expanded={false} summary={<span>All {tallies.length} claims, by dimension</span>}>
        <div className="space-y-4 px-4 pb-3">
          {groups.map((group) => (
            <div key={group.dimensionId ?? "none"} className="space-y-2">
              <h3 className="font-medium">
                {group.dimensionId
                  ? (names.dimension.get(group.dimensionId) ?? group.dimensionId)
                  : "Not grouped under a dimension"}
              </h3>
              <ul className="space-y-3">
                {group.qualities.flatMap((quality) =>
                  quality.rows.flatMap((tally) =>
                    tally ? (
                      <li key={tally.claimId} className="space-y-1">
                        <p>{tally.statement}</p>
                        <Counts counts={tally.total} of={courses} />
                      </li>
                    ) : (
                      []
                    ),
                  ),
                )}
              </ul>
            </div>
          ))}
        </div>
      </Fold>
    </ul>
  );
}

const CAUSE: Record<string, string> = {
  no_evidence: "the course lacks what a check reads",
  not_assessed: "the assessor cannot run a check",
  execution_error: "a check failed to run",
  mixed: "of more than one of these",
  unknown: "some checks passed and the rest did not apply",
};
