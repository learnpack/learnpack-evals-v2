import { OutcomeBadge } from "@/components/admin/outcome-badge";
import { Fold } from "@/components/admin/campaign-report/fold";
import {
  assertExportable,
  type StudyExportInput,
} from "@/components/admin/study-report/export";
import { groupByDimension, vocabularyNames } from "@/components/admin/study-report/claim-groups";
import {
  claimTallies,
  courseCounts,
  formatsOf,
  insufficiencyCauses,
  notApplicableByFormat,
  otherCaveats,
  runProblems,
  STATUS_ORDER,
  type ClaimTally,
} from "@/components/admin/study-report/reader/reader-data";
import {
  Code,
  ReaderHeader,
  Section,
  StatusLabel,
  STATUS_LABEL,
} from "@/components/admin/study-report/reader/reader-parts";
import type { ReactNode } from "react";
import type { CriterionOutcomeState } from "@/lib/api/types";

/** How a signed-off study measured its courses, for a researcher who will compare it with
 *  other readings of the same courses (ADR-0076).
 *
 *  It describes and counts; it does not read. Everything follows the instrument's order,
 *  nothing is ranked, and no course is quoted — which result matters, and which passage
 *  shows it, is the researcher's call, and a document that made it first would lean on
 *  their comparison. Refuses a study that is not signed off, like the files.
 */
export function ResearcherReport({ input }: { input: StudyExportInput }) {
  assertExportable(input);
  const { instrument } = input;
  const tallies = claimTallies(input);
  const byClaim = new Map(tallies.map((tally) => [tally.claimId, tally]));
  const names = vocabularyNames(input.qualities);
  const groups = groupByDimension(instrument, (claim) => claim);
  const criteriaOf = (claimId: string) =>
    instrument.criteria.filter((criterion) => criterion.claim_ids.includes(claimId));
  const example = instrument.claims[0]?.statement;
  // The guide's examples are the instrument's own first path, so they stay true when it changes.
  const firstDimension = groups[0]?.dimensionId ?? null;
  const firstQuality = groups[0]?.qualities[0]?.qualityId ?? null;
  const firstClaim = groups[0]?.qualities[0]?.rows[0];
  const firstCriterion = firstClaim ? criteriaOf(firstClaim.claim_id)[0] : undefined;
  const singleCriterion = instrument.claims.filter(
    (claim) => criteriaOf(claim.claim_id).length === 1,
  ).length;

  return (
    <article className="mx-auto max-w-4xl text-sm leading-relaxed">
      <ReaderHeader input={input} title="How this study measured the courses" />
      <p className="text-muted-foreground">
        This document describes the method and gives the results as counts, in the
        instrument&apos;s own order. It ranks nothing and quotes no course: the data files that
        come with it hold every verdict and every quoted passage.
      </p>

      <Section title="What was measured">
        <p>
          Every course was checked against one fixed <strong>instrument</strong>: a list of{" "}
          <strong>claims</strong>, statements about what a good course does
          {example ? <> — for example, &ldquo;{example}&rdquo;</> : null}. Each claim rests on
          one or more <strong>criteria</strong>: concrete checks, each with a condition for
          passing.
        </p>
        <p>
          An automated <strong>assessor</strong> — software that calls language models and
          runs code — read each course and decided every criterion. When it decides a
          criterion from the text, it quotes the passage it relied on. Its name and version
          fix the models, the prompts and the settings it used, so two results from the same
          assessor version were produced the same way.
        </p>
        <p>
          In the data files, claims are in <Code>claims</Code> and{" "}
          <Code>claim-definitions</Code>, criteria in <Code>criteria</Code> and{" "}
          <Code>criterion-definitions</Code>, and every course is named by{" "}
          <Code>course_external_id</Code>, the id its package declares.
        </p>
      </Section>

      <Section title="From a criterion to a claim's verdict">
        <h3 className="pt-2 font-medium">1. Each criterion ends in one outcome</h3>
        <p>On each course, every criterion ends in one of six outcomes:</p>
        <MeaningTable
          head="Outcome"
          rows={OUTCOMES.map(([outcome, meaning]) => ({
            key: outcome,
            label: <OutcomeBadge outcome={outcome} />,
            meaning,
            inFiles: outcome,
          }))}
        />

        <h3 className="pt-4 font-medium">2. A claim&apos;s verdict follows from its criteria</h3>
        <p>On each course, every claim gets one verdict, decided by the outcomes of its criteria:</p>
        <MeaningTable
          head="Verdict"
          rows={STATUS_ORDER.map((status) => ({
            key: status,
            label: <StatusLabel status={status} />,
            meaning: CLAIM_RULE[status],
            inFiles: status,
          }))}
        />

        <h3 className="pt-4 font-medium">3. Why a verdict is all or nothing</h3>
        <p>
          A claim is refuted whether one of its criteria failed or all of them did. This is
          deliberate:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Each criterion is a necessary condition of its claim.</strong> If one does not
            hold, the claim is false, however many others hold.
          </li>
          <li>
            <strong>A wrong &ldquo;refuted&rdquo; costs less than a wrong &ldquo;supported&rdquo;.</strong>{" "}
            The first is dismissed by reading the quoted passage; the second hides a defect.
          </li>
          <li>
            <strong>Grading would mean weighting.</strong> Saying that passing 5 criteria of 6 is
            better than passing 1 of 6 assumes every criterion weighs the same, and nobody chose
            that.
          </li>
        </ul>
        <p>
          The nuance lives in the criteria. A criterion&apos;s pass condition can itself be graded
          (&ldquo;at least 2 of 3 objectives…&rdquo;). In the data files,{" "}
          <Code>claims</Code> counts each claim&apos;s criteria by outcome (<Code>criteria_pass</Code>,{" "}
          <Code>criteria_fail</Code>…), and <Code>criteria</Code> holds every outcome with its
          passage. A graded reading, such as an expert&apos;s scale, can therefore also be compared
          criterion by criterion. In this instrument, {singleCriterion} of{" "}
          {instrument.claims.length} claims rest on a single criterion.
        </p>

        <div className="mt-6 rounded-md border bg-muted/40 px-4 py-3">
          <p>
            <strong>There is no overall score.</strong> Claims are not added up, per course or
            per quality. Each one is a separate measurement with its own count of courses: a
            total would hide which claims hold and which do not, and would depend on weights
            nobody chose.
          </p>
        </div>
      </Section>

      <Section title="The courses">
        <CourseTable input={input} />
      </Section>

      <Section title="What was checked">
        <p>The instrument has four levels, from the broadest to the most concrete:</p>
        <LevelGuide
          levels={[
            {
              level: "Dimension",
              meaning: "a group of related qualities",
              example: firstDimension ? (names.dimension.get(firstDimension) ?? firstDimension) : null,
            },
            {
              level: "Quality",
              meaning: "one aspect of a course",
              example: firstQuality ? (names.quality.get(firstQuality) ?? firstQuality) : null,
            },
            {
              level: "Claim",
              meaning: "a statement about that quality; it gets one verdict per course",
              example: firstClaim ? `“${firstClaim.statement}”` : null,
            },
            {
              level: "Criterion",
              meaning: "a concrete check, with a condition for passing",
              example: firstCriterion?.statement ? `“${firstCriterion.statement}”` : null,
            },
          ]}
        />
        <p>Below, every claim of the instrument, in that order. Open a claim to see its criteria.</p>
        {groups.map((group) => (
          <div key={group.dimensionId ?? "none"} className="space-y-3 pt-4">
            <div>
              <LevelTag>Dimension</LevelTag>
              <h3 className="text-base font-semibold">
                {group.dimensionId
                  ? (names.dimension.get(group.dimensionId) ?? group.dimensionId)
                  : "Not grouped under a dimension"}
              </h3>
            </div>
            {group.qualities.map((quality) => (
              <div key={quality.qualityId ?? "none"} className="space-y-2 border-l-2 pl-4">
                <p>
                  <LevelTag>Quality</LevelTag>{" "}
                  <span className="font-medium">
                    {quality.qualityId
                      ? (names.quality.get(quality.qualityId) ?? quality.qualityId)
                      : "No quality"}
                  </span>{" "}
                  {quality.qualityId ? <Code>{quality.qualityId}</Code> : null}
                </p>
                <ul className="divide-y rounded-md border">
                  {quality.rows.map((claim) => {
                    const criteria = criteriaOf(claim.claim_id);
                    return (
                      <Fold
                        key={claim.claim_id}
                        expanded={false}
                        summary={
                          <span className="min-w-0 flex-1">
                            <LevelTag>Claim</LevelTag> {claim.statement}
                            <span className="block text-xs text-muted-foreground">
                              <Code>{claim.claim_id}</Code> · {criteria.length}{" "}
                              {criteria.length === 1 ? "criterion" : "criteria"} — open to see{" "}
                              {criteria.length === 1 ? "it" : "them"}
                            </span>
                          </span>
                        }
                      >
                        <ol className="space-y-3 px-10 pb-4">
                          {criteria.map((criterion, index) => (
                            <li key={criterion.criterion_id} className="space-y-0.5">
                              <p>
                                <LevelTag>
                                  Criterion {index + 1} of {criteria.length}
                                </LevelTag>{" "}
                                {criterion.statement}
                              </p>
                              <p className="text-muted-foreground">
                                Passes when: {criterion.pass_condition}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                <Code>{criterion.criterion_id}</Code>
                                {criterion.required_data.length ? (
                                  <> · reads {criterion.required_data.map((d) => <Code key={d}>{d}</Code>)}</>
                                ) : null}
                              </p>
                            </li>
                          ))}
                        </ol>
                      </Fold>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </Section>

      <Section title="What could not be measured">
        <Unmeasured input={input} tallies={tallies} />
      </Section>

      <Section title="Results, claim by claim">
        <div className="rounded-md border bg-muted/40 px-4 py-3">
          <p className="font-medium">Why the results are counted per claim, not per course</p>
          <p>
            This system was built to judge the <em>generators</em> that write courses, so it reads
            each claim across many courses: a pattern such as &ldquo;this claim fails in most
            courses&rdquo; tells a generator&apos;s authors what to change, while one course is a
            single observation from an automated assessor. Nothing per course is lost: the data
            files hold every course&apos;s verdicts, one row per course and claim, and a comparison
            with experts is made course by course, on <Code>course_external_id</Code>.
          </p>
        </div>
        <p>
          How many courses landed in each status, for every claim and every package format,
          in the instrument&apos;s order. Each row adds up to its number of courses.
        </p>
        <ResultsTable input={input} tallies={instrument.claims.flatMap((c) => byClaim.get(c.claim_id) ?? [])} />
      </Section>

      <Section title="Reading these results beside an expert campaign">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Courses join on <Code>course_external_id</Code>, which a campaign&apos;s data files
            use too. The course title is in both.
          </li>
          <li>
            In a campaign, each expert answered a form of statements about the course. Each
            statement is one row of the campaign&apos;s <Code>items</Code> table, and it is about
            one quality of the course, named in its <Code>item</Code> column. Each claim here is
            about one quality too, named in its <Code>quality</Code> column. A claim and a
            statement about the same quality share that value, so <Code>claims</Code> →{" "}
            <Code>quality</Code> joins <Code>items</Code> → <Code>item</Code>.
          </li>
          <li>
            Several claims can be about one quality; each is a separate verdict. Some claims
            are about qualities the experts were not asked about.
          </li>
          <li>
            Claims are not meant to be averaged into one score per quality or per course.
          </li>
          <li>
            Experts answered on a scale; a claim&apos;s verdict is not a scale. Any cut that
            turns one into the other is the analyst&apos;s decision.
          </li>
        </ul>
      </Section>

      <Section title="Glossary">
        <dl className="space-y-1.5">
          {GLOSSARY.map(([term, meaning]) => (
            <div key={term}>
              <dt className="inline font-medium">{term}: </dt>
              <dd className="inline">{meaning}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </article>
  );
}

function CourseTable({ input }: { input: StudyExportInput }) {
  const courses = courseCounts(input);
  return (
    <>
      <table className="w-full max-w-md border-collapse text-left">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th className="py-1 pr-3 font-medium">Package format</th>
            <th className="py-1 pr-3 text-right font-medium">Courses</th>
            <th className="py-1 text-right font-medium">With verdicts</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {courses.byFormat.map((row) => (
            <tr key={row.format} className="border-b">
              <td className="py-1 pr-3">
                <Code>{row.format}</Code>
              </td>
              <td className="py-1 pr-3 text-right">{row.courses}</td>
              <td className="py-1 text-right">{row.judged}</td>
            </tr>
          ))}
          <tr>
            <td className="py-1 pr-3 font-medium">All</td>
            <td className="py-1 pr-3 text-right font-medium">{courses.total}</td>
            <td className="py-1 text-right font-medium">{courses.judged}</td>
          </tr>
        </tbody>
      </table>
      <p>
        Made by:{" "}
        {courses.byGenerator
          .map(({ generator, courses: n }) => `${generator} (${n} ${n === 1 ? "course" : "courses"})`)
          .join(" · ")}
        . A package format is how a course is packaged; formats differ in what a course can
        declare about itself, which is why some claims cannot be asked of some formats.
      </p>
    </>
  );
}

function Unmeasured({ input, tallies }: { input: StudyExportInput; tallies: ClaimTally[] }) {
  const notApplicable = notApplicableByFormat(input);
  const run = runProblems(input);
  const causes = Object.entries(insufficiencyCauses(tallies)).sort(([a], [b]) => a.localeCompare(b));
  const caveats = otherCaveats(input);
  const errors = run.executionErrors.reduce((sum, entry) => sum + entry.count, 0);
  return (
    <div className="space-y-3">
      {notApplicable.length ? (
        notApplicable.map(({ format, claims }) => (
          <div key={format}>
            <p>
              In <Code>{format}</Code> courses, {claims.length}{" "}
              {claims.length === 1
                ? "claim is not applicable: what its criteria read is something this format does not declare."
                : "claims are not applicable: what their criteria read is something this format does not declare."}
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {claims.map((claim) => (
                <li key={claim.claimId}>
                  {claim.statement} <Code>{claim.claimId}</Code>
                  <span className="text-muted-foreground">
                    {" "}
                    — lacks {claim.missingData.map((d) => <Code key={d}>{d}</Code>)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))
      ) : (
        <p>Every claim could be asked of every course&apos;s format.</p>
      )}
      <p>
        {run.unjudged.length ? (
          <>
            {run.unjudged.length} {run.unjudged.length === 1 ? "course has" : "courses have"}{" "}
            no verdicts at all (<Code>not_evaluated</Code>):{" "}
            {run.unjudged.map((course) => <Code key={course}>{course}</Code>)}.
          </>
        ) : (
          "Every course has verdicts."
        )}
      </p>
      <p>
        {errors ? (
          <>
            {errors} {errors === 1 ? "criterion" : "criteria"} failed to run, across{" "}
            {run.executionErrors.length}{" "}
            {run.executionErrors.length === 1 ? "course" : "courses"}. That is a failure of the
            run, not a finding about the course.
          </>
        ) : (
          "No criterion failed to run."
        )}
      </p>
      {causes.length ? (
        <div>
          <p>Why verdicts were insufficient, counted over claims and courses:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {causes.map(([cause, count]) => (
              <li key={cause}>
                <Code>{cause}</Code>: {count} — {CAUSE_MEANING[cause] ?? "a cause this document does not describe."}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p>No verdict was insufficient.</p>
      )}
      {caveats.length ? (
        <ul className="list-disc space-y-1 pl-5">
          {caveats.map((caveat) => (
            <li key={caveat}>{caveat}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ResultsTable({ input, tallies }: { input: StudyExportInput; tallies: ClaimTally[] }) {
  const several = formatsOf(input).length > 1;
  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="border-b text-xs text-muted-foreground">
          <th className="py-1 pr-3 font-medium">Claim</th>
          {several ? <th className="py-1 pr-3 font-medium">Format</th> : null}
          {STATUS_ORDER.map((status) => (
            <th key={status} className="py-1 pr-2 text-right font-medium">
              {STATUS_LABEL[status]}
            </th>
          ))}
          <th className="py-1 text-right font-medium">courses</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {tallies.flatMap((tally) => {
          const rows = several
            ? [...tally.byFormat, { format: "all", courses: sum(tally.byFormat), counts: tally.total }]
            : [{ format: "", courses: sum(tally.byFormat), counts: tally.total }];
          return rows.map((row, index) => (
            <tr
              key={`${tally.claimId}-${row.format}`}
              className={index === rows.length - 1 ? "border-b align-top" : "align-top"}
            >
              <td className="py-1 pr-3">
                {index === 0 ? (
                  <>
                    {tally.statement}
                    <span className="block text-xs text-muted-foreground">
                      <Code>{tally.claimId}</Code>
                    </span>
                  </>
                ) : null}
              </td>
              {several ? (
                <td className={`py-1 pr-3 ${row.format === "all" ? "font-medium" : ""}`}>{row.format}</td>
              ) : null}
              {STATUS_ORDER.map((status) => (
                <td key={status} className="py-1 pr-2 text-right">
                  {row.counts[status]}
                </td>
              ))}
              <td className="py-1 text-right">{row.courses}</td>
            </tr>
          ));
        })}
      </tbody>
    </table>
  );
}

/** The level a line of "What was checked" belongs to, written out so nobody has to infer it
 *  from the type size. */
function LevelTag({ children }: { children: ReactNode }) {
  return (
    <span className="mr-1 inline-block rounded border px-1.5 py-px align-[1px] text-[0.7rem] font-medium uppercase tracking-wider text-muted-foreground">
      {children}
    </span>
  );
}

/** The instrument's four levels, each indented under the one above, with a real example. */
function LevelGuide({
  levels,
}: {
  levels: { level: string; meaning: string; example: string | null }[];
}) {
  return (
    <ol className="space-y-2 rounded-md border bg-muted/40 px-4 py-3">
      {levels.map(({ level, meaning, example }, depth) => (
        <li key={level} style={{ paddingLeft: `${depth * 1.25}rem` }}>
          {depth ? <span className="text-muted-foreground">└ </span> : null}
          <strong>{level}</strong>: {meaning}.
          {example ? <span className="block text-muted-foreground">e.g. {example}</span> : null}
        </li>
      ))}
    </ol>
  );
}

/** A small legend: a label, what it means, and how the files spell it — in three columns so
 *  the file's spelling never runs into the sentence. */
function MeaningTable({
  head,
  rows,
}: {
  head: string;
  rows: { key: string; label: ReactNode; meaning: string; inFiles: string }[];
}) {
  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="border-b text-xs text-muted-foreground">
          <th className="w-36 py-2 pr-4 font-medium">{head}</th>
          <th className="py-2 pr-4 font-medium">What it means</th>
          <th className="w-36 py-2 font-medium">In the files</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-b align-top">
            <td className="py-2.5 pr-4">{row.label}</td>
            <td className="py-2.5 pr-4">{row.meaning}</td>
            <td className="py-2.5">
              <Code>{row.inFiles}</Code>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function sum(rows: readonly { courses: number }[]): number {
  return rows.reduce((total, row) => total + row.courses, 0);
}

const OUTCOMES: [CriterionOutcomeState, string][] = [
  ["pass", "The course shows what the criterion asks for."],
  ["fail", "The course does not do what the criterion asks, or lacks something it requires."],
  [
    "no_evidence",
    "The course lacks what the criterion reads. For this criterion, a missing piece gives no verdict instead of a fail.",
  ],
  [
    "not_applicable",
    "The course's package format has no place for what the criterion reads, so the criterion is not asked.",
  ],
  ["not_assessed", "This assessor has no way to check this criterion."],
  ["execution_error", "The check failed to run. This says nothing about the course."],
];

const CLAIM_RULE: Record<(typeof STATUS_ORDER)[number], string> = {
  supported: "Every criterion of the claim passed.",
  refuted: "At least one criterion failed. One counterexample is enough.",
  insufficient: "None failed, but not all passed: some could not be checked.",
  not_applicable:
    "None of the claim's criteria applies to this course's format, so the claim is not asked of it.",
  not_evaluated: "The course has no verdicts at all.",
};

const CAUSE_MEANING: Record<string, string> = {
  no_evidence: "the course lacks what a check reads.",
  not_assessed: "this assessor has no way to run a check.",
  execution_error: "a check failed to run.",
  mixed: "more than one of these.",
  unknown: "some criteria passed and the rest did not apply.",
};

const GLOSSARY: [string, string][] = [
  ["Study", "one measurement of a fixed set of courses, with one instrument and one assessor."],
  [
    "Signed off",
    "closed by a person who takes responsibility for the result. After that it cannot change, so every copy of these results is the same.",
  ],
  ["Instrument", "the fixed list of claims and criteria every course is checked against."],
  ["Claim", "a statement about what a good course does. It gets one verdict per course."],
  ["Criterion", "a concrete check with a condition for passing. A claim rests on one or more."],
  [
    "Quality",
    "an aspect of a course a claim is about. In an expert campaign, each statement of the experts' form (an item) is about one quality too.",
  ],
  ["Dimension", "a group of related qualities."],
  [
    "Assessor",
    "what decided the criteria: here, automated software. Its name and version fix how it works.",
  ],
  ["Package format", "how a course is packaged. It decides what a course can declare about itself."],
  ["course_external_id", "the id a course's package declares; the same wherever the course is registered."],
];
