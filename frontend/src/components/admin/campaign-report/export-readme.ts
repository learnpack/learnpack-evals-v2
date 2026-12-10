/** The README that travels with a campaign's data: a file beside the CSVs, or the first
 *  sheet of the workbook (ADR-0075) — one text, worded for both.
 *
 *  Written for somebody who has never seen this console: no ids of ours, no glossary, nothing
 *  to look up. It is the same text whichever files are downloaded with it — describing four
 *  files when two were taken costs a reader nothing, and a text that changes with the
 *  selection is one more thing to get wrong.
 */
export const EXPORT_README = `# Expert campaign: data files

Experts took generated courses and rated statements about each one.
These tables hold their answers. There are no names or emails: each expert
appears as a code (\`A01\`, \`A02\`…), the same code in every table.

Each table comes either as a CSV file whose name ends in the table's name
(\`-answers.csv\`, and so on), or as a sheet of one Excel workbook whose
first sheet is this text.

| Table | One row per | Use it for |
|---|---|---|
| \`answers\` | course × expert × statement | scores and comments |
| \`courses\` | course in the campaign, rated or not | how many experts rated each course |
| \`items\` | statement | what each statement says |
| \`scale\` | possible answer | what each score means |

\`answers\` links to \`courses\` by \`course_external_id\`, and to
\`items\` by \`item\`.

## answers

- \`assessor\`: the expert's code.
- \`score\`: the answer. \`scale\` says what each number meant.
- \`state\`:
  - \`answered\`: the expert gave a score.
  - \`abstained\`: the expert said they could not judge it. No score.
  - \`not asked\`: the course lacks what the statement is about, so it
    was not shown. No score.
- \`comment\`: the expert's optional note.
- \`submitted_at\`: when the expert submitted that course (ISO 8601).

## courses

- \`assessors\`: how many experts rated the course.
- \`assessors_required\`: how many each course was meant to have.
- \`quorum_met\`: \`yes\` when \`assessors\` reached that number.

## items

- \`prompt\`: the statement, exactly as the expert read it.
- \`guidance\`: the reading instructions the expert could open beside it.
- \`anchor_low\`, \`anchor_high\`: the statement's own words for the two
  ends of the scale. \`scale\` has the words for every point.
- \`required_data\`: what a course must contain for the statement to be
  shown. Empty means it was always shown.

## scale

- \`label\`: the words the expert clicked for each \`score\`.
- The row with no score is the "could not judge" option (\`abstained\`).

## Opening the files

- CSV files: UTF-8, comma-separated. In Excel, open them with
  Data › From Text/CSV: a double-click may put each row in a single column.
- The workbook: one sheet per table, named like the table. Every value is
  stored as text or as a number, never as a formula.
`;
