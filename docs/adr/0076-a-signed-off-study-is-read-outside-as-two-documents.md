# ADR-0076 — A signed-off study is read outside the console as two documents, one per reader

**Status:** accepted · **Date:** 2026-12 · **DDD context:** Reporting (supporting) · Evaluation
Studies

**Builds on ADR-0074**: what may leave a study, and when, is unchanged. This adds two documents
to the files, for readers who cannot use the files alone.

## Context

A signed-off study leaves the console as tables and a README (ADR-0074, ADR-0075). The tables are
complete, but reading them needs what the console teaches its own users: what a claim and a
criterion are, how a criterion's outcome becomes a claim's verdict, why some claims have none, and
why nothing is added up. Two kinds of reader have asked for that without the console:

- **A researcher** comparing our measurement with experts' ratings and with metrics of their own.
  They need the method and the data, and they must reach their own reading: a list ordered by
  what failed most, or an example we chose, is already a reading.
- **The team** that builds the generator. They need the opposite: what failed most, first, with
  an example of it, in words a person who never opened the console can follow.

The study page answers neither. It is written in the console's vocabulary and has parts that only
work live: a campaign to choose, buttons that copy an id, links. The campaign's report already
leaves as one self-contained HTML file (ADR-0073); the same shell serves here.

## Decision

**A signed-off study can be saved as two HTML documents: one that describes how the courses were
measured, for a researcher, and one that says what was found, for the team.**

1. **Two documents, because the readers want opposite things.**
   - The researcher's follows the instrument's order. It ranks nothing and quotes no course. It
     gives the method, every claim and criterion, what could not be measured and why, the counts
     of each verdict per claim and per package format, and how the results join an expert
     campaign.
   - The team's starts with the claims and criteria that failed most, each with its count and one
     example passage, and ends with every claim, so nothing is hidden behind the ordering.
2. **The same guard and the same discretion as the files.**
   - Each document refuses to be built unless the study is signed off and read through its
     frozen record, as the files do (ADR-0074 §1).
   - What it names is held to the same standard by the code that builds it. The assessor appears
     as `name:version`, never by its id. A course appears by the id its package declares, and is
     left out rather than shown by our id when that is missing. No account appears. The study's
     description does not appear either: it is free text somebody on our side typed, and it can
     name a person.
3. **Self-contained, no script, light theme, printable.** It is the campaign's shell. What folds
   is a native `<details>`. Every number is written as a number, because a bar is not read on
   paper.
4. **Written for someone who has never seen the console.** Each term is defined where it first
   appears, beside the name it has in the files, so a reader can go from the document to the
   tables. The vocabulary is the system's own: assessor, claim, criterion, quality. The documents
   cite no decision record.
5. **Nothing is added up across claims** (ADR-0011). Every count carries its own denominator.

## Consequences

- (+) The results can be handed to a researcher and to the team without a walkthrough.
- (+) The researcher's document keeps our reading out of their comparison.
- (−) Two more texts to keep true when the instrument or the outcome vocabulary changes. Both are
  built from the instrument version and the study's data, so most of what they say changes with
  them. The fixed prose is what has to be kept.
- (−) The team's document says nothing about how far the assessor agrees with experts. That is
  read against a campaign (ADR-0063), which is a choice the document cannot make for its reader.

## Alternatives considered

- **Saving the study page as it is**, as the campaign does. Rejected: it speaks the console's
  vocabulary, and its live parts would arrive as controls that do nothing.
- **One document with a section per reader.** Rejected: the researcher would receive the ranking
  and the chosen examples that their comparison must not lean on.
- **Writing a report by hand for each study.** Not rejected but different: it can interpret, and
  these cannot. These come with every signed-off study; a hand-written one can be added on top.

## References

ADR-0074 (a study's files; signed off or nothing) · ADR-0075 (the workbook) · ADR-0073 (what
leaves names no person; the self-contained HTML file) · ADR-0011 (no single aggregate score) ·
ADR-0063 (a campaign qualifies the assessor).
