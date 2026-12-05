/** The README that travels with a campaign's data files.
 *
 *  Written for somebody who has never seen this console: no ids of ours, no glossary, nothing
 *  to look up. It is the same text whichever files are downloaded with it — describing four
 *  files when two were taken costs a reader nothing, and a text that changes with the
 *  selection is one more thing to get wrong.
 */
export const EXPORT_README = `# Expert campaign: data files

Experts took generated courses and rated statements about each one.
These files hold their answers. There are no names or emails: each expert
appears as a code (\`A01\`, \`A02\`…), the same code in every file.

| File name ends in | One row per | Use it for |
|---|---|---|
| \`-answers.csv\` | course × expert × statement | scores and comments |
| \`-courses.csv\` | course in the campaign, rated or not | how many experts rated each course |
| \`-items.csv\` | statement | what each statement says |
| \`-scale.csv\` | possible answer | what each score means |

\`answers.csv\` links to \`courses.csv\` by \`course_external_id\`, and to
\`items.csv\` by \`item\`.

## answers.csv

- \`assessor\`: the expert's code.
- \`score\`: the answer. \`scale.csv\` says what each number meant.
- \`state\`:
  - \`answered\`: the expert gave a score.
  - \`abstained\`: the expert said they could not judge it. No score.
  - \`not asked\`: the course lacks what the statement is about, so it
    was not shown. No score.
- \`comment\`: the expert's optional note.
- \`submitted_at\`: when the expert submitted that course (ISO 8601).

## courses.csv

- \`assessors\`: how many experts rated the course.
- \`assessors_required\`: how many each course was meant to have.
- \`quorum_met\`: \`yes\` when \`assessors\` reached that number.

## items.csv

- \`prompt\`: the statement, exactly as the expert read it.
- \`guidance\`: the reading instructions the expert could open beside it.
- \`anchor_low\`, \`anchor_high\`: the statement's own words for the two
  ends of the scale. \`scale.csv\` has the words for every point.
- \`required_data\`: what a course must contain for the statement to be
  shown. Empty means it was always shown.

## scale.csv

- \`label\`: the words the expert clicked for each \`score\`.
- The row with no score is the "could not judge" option (\`abstained\`).

## Opening the files

UTF-8, comma-separated. In Excel, open them with Data › From Text/CSV:
a double-click may put each row in a single column.
`;
