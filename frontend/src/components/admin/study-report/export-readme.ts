/** The README that travels with a signed-off study's tables (ADR-0074): a file beside the
 *  CSVs, or the first sheet of the workbook (ADR-0075) — one text, worded for both.
 *
 *  Written for somebody who has never seen this console and who will most likely read these
 *  files beside a campaign's: no ids of ours, nothing to look up. It is the same text
 *  whichever files are downloaded and whichever study they come from — what varies with the
 *  study (its instrument version, when it was signed off) is a column of `courses`.
 */
export const STUDY_EXPORT_README = `# Automated evaluation: data files

An automated assessor read every course in a study and checked it against a
fixed instrument. These tables hold what it concluded. The study was signed
off before these files were made, so downloading them again gives the same
files.

The instrument is a set of **claims** about a course ("the course states
objectives a learner can observe", for example). Each claim rests on one or
more **criteria**: concrete checks with a pass condition, which the assessor
applies to the course and backs with a quoted passage.

Each table comes either as a CSV file whose name ends in the table's name
(\`-claims.csv\`, and so on), or as a sheet of one Excel workbook whose
first sheet is this text.

| Table | One row per | Use it for |
|---|---|---|
| \`courses\` | course in the study, judged or not | which courses were judged, and with what |
| \`claims\` | course × claim | the verdict on each claim |
| \`criteria\` | course × criterion | each check, with the passage it rests on |
| \`claim-definitions\` | claim | what each claim asserts, and about which quality |
| \`criterion-definitions\` | criterion | what each check looks for and when it passes |

\`claims\` and \`criteria\` link to \`courses\` by \`course_external_id\`,
to \`claim-definitions\` by \`claim\`, and to \`criterion-definitions\` by
\`criterion\`.

## Reading these files beside an expert campaign

A campaign's tables name courses by the same \`course_external_id\`, so the two
sets join on it. The course title is in both.

In a campaign, each expert answered a form of statements about the course.
Each statement is one row of the campaign's \`items\` table, and it is about one
**quality** of the course, named in its \`item\` column. Each claim here is
about one quality too, named in its \`quality\` column. A claim and a statement
about the same quality share that value, so \`claims\` → \`quality\` joins
\`items\` → \`item\`. Three things follow:

- Several claims can share one quality. Each is a separate verdict.
- Some claims are about a quality the experts were not asked about.
- The claims are not meant to be averaged into one score per quality or per
  course. Each claim is its own measurement.

The experts answered on a scale; the assessor's verdict on a claim is not a
scale. Any cut that turns one into the other is the analyst's decision.

## courses

- \`generator\`, \`generator_version\`: what produced the course.
- \`instrument_version\`: the instrument every verdict was reached with.
- \`assessor\`: the automated assessor, as \`name:version\`. The version fixes
  the models it calls, its prompts and its settings: two results with the
  same \`assessor\` were produced the same way.
- \`judged\`: \`no\` means the course has no verdicts. Its claims appear in
  \`claims\` as \`not_evaluated\` and it has no rows in \`criteria\`.
- \`derived_at\`: when the verdicts were reached (ISO 8601).
- \`signed_off_at\`: when the study was closed.

## claims

- \`status\`:
  - \`supported\`: every criterion of the claim passed.
  - \`refuted\`: at least one criterion failed.
  - \`insufficient\`: none failed, but not all of them passed — some could
    not be checked. \`insufficiency_cause\` says why: \`no_evidence\` (the
    course lacks what the check reads), \`not_assessed\` (this assessor has no
    way to check it), \`execution_error\` (the check failed to run),
    \`mixed\` (more than one of those) or \`unknown\` (none of those: some
    criteria passed and the rest did not apply).
  - \`not_applicable\`: every criterion of the claim needs something this
    course's format never declares, so the claim cannot be asked of it. Many
    claims are in this state for courses whose \`package_format\` is
    \`LearnpackV1\`: that format declares no objectives, audience or
    prerequisites.
  - \`not_evaluated\`: the course has no verdicts at all.
- \`criteria_*\`: how many of the claim's criteria ended in each outcome. They
  are empty when the claim was not reached.

## criteria

- \`outcome\`: \`pass\`, \`fail\`, \`no_evidence\`, \`not_applicable\`,
  \`not_assessed\` or \`execution_error\` (the meanings above).
- \`derived\`: \`yes\` when the outcome followed mechanically from what the
  course contains or lacks, without the assessor reading it — a \`fail\`
  with \`derived\` = \`yes\` means the course lacks something the criterion
  requires, and has no quote.
- \`quote\`: the passage of the course the outcome rests on.
- \`locator\`: where in the course that passage is, as JSON.
- \`failure_mode\`: on a \`fail\`, which of the criterion's ways of failing
  it was. \`criterion-definitions\` lists them.
- \`comment\`: the assessor's note, when it left one.
- \`execution_error_kind\`: on an \`execution_error\`, what went wrong. It is a
  fact about the run, not about the course.

## claim-definitions

- \`statement\`: what the claim asserts.
- \`quality\`, \`quality_name\`: the quality it is about.
- \`dimension\`: the group of qualities it belongs to.

## criterion-definitions

- \`statement\`, \`pass_condition\`: what is checked and what counts as a pass.
- \`failure_modes\`: the named ways it can fail.
- \`claims\`: the claims it is evidence for.
- \`required_data\`: what the check reads from a course. When the course's
  format cannot express it at all, the outcome is \`not_applicable\`.
- \`on_missing_evidence\`: what happens when the format could express it and
  this course lacks it: \`fail\`, or \`no_evidence\` (no verdict).

## Opening the files

- CSV files: UTF-8, comma-separated. In Excel, open them with
  Data › From Text/CSV: a double-click may put each row in a single column.
- The workbook: one sheet per table, named like the table. Every value is
  stored as text or as a number, never as a formula.
`;
