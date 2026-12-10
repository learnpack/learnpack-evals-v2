# ADR-0074 — What a study measured leaves as files, and only once it is signed off

**Status:** accepted · **Date:** 2026-12 · **DDD context:** Reporting (supporting) · Evaluation
Studies

**Builds on ADR-0073**: the rule that a file leaving the console names no person, and carries what
a reader needs without the console, is applied to the automated side. It changes nothing in 0073.

## Context

A campaign's answers already leave the console as pseudonymous CSVs with a README (ADR-0073). The
first campaign's forty courses are going to a researcher who will compare three readings of them:
the experts', their own metrics, and ours. Ours exist — a study pins an instrument version and an
assessor, `evaluate-study` judges every course, and signing off freezes the result — but they can
only be read inside the console. What the study offers is three JSON reads (`/report`,
`/report/preview`, `/criterion-outcomes`) written for the screens that render them: internal ids,
no statement of any claim or criterion, and no way to tell an empty cell from a missing one.

ADR-0041 deferred denormalizing statements into the report and named the one case that would
justify it: an export consumed outside this console. This is that case, and the statements still
need not enter the frozen document — the instrument version is immutable, so joining it at export
time is as stable as copying it.

Three properties of the reads decide what such an export can promise:

1. **Only a signed-off study has a fixed answer.** Before sign-off the preview and the
   per-criterion record are composed from each course's *latest* judgment, so re-evaluating one
   course changes the file. After sign-off, `/criterion-outcomes` reads exactly the judgments the
   frozen report recorded (ADR-0041 clause 6).
2. **A judgment does not list every claim.** A claim whose criteria all derived `not_applicable` is
   moved out of `claims` into `coverage.excludedClaims`, and a course nobody judged has no claims at
   all. A grid that leaves those cells out cannot say why they are empty.
3. **The study reads carry local ids and a person.** Content, judgment and brief ids are keys into
   this database and differ from the instance where the experts answered. `signedOffBy` is an
   account.

## Decision

**A signed-off study leaves the console as a set of CSV files and a README, built in the browser
from what the study page already holds, joinable with a campaign's export by
`course_external_id`.**

1. **Signed off, or nothing.** The function that builds the files takes the frozen report and
   refuses unless the per-criterion record says it was read through the signed-off report and
   every judgment in it is one the report recorded. The rule lives where the files are built, as
   pseudonymizing does in ADR-0073 §3, so no caller can export a moving target.
2. **No person and no local id.** The automated assessor appears as `name:version` — an artifact,
   not a person — and an empty cell when either is missing, never its id. `signedOffBy` does not
   leave. Courses are named by `course_external_id`, which the package declares and which is the
   same in every instance that registered it, and by their title.
3. **The claim grid is complete.** One row per course and per claim of the pinned instrument, with
   `not_applicable` for an excluded claim and `not_evaluated` for a course without a judgment —
   for the reason ADR-0073 lists unrated courses: in a grid, an empty cell says nothing about why.
4. **What varies with the study travels in the data; the README is fixed text.** The instrument
   version and the sign-off time are columns of the courses file. The README says what each file
   holds, how they join each other and a campaign's files, what each state means, and how a claim
   relates to an expert's item: one claim asserts about one quality, the item *is* the quality
   (ADR-0052, ADR-0062), several claims can share a quality, some claims have no item, and claims
   are not averaged into a quality score (ADR-0011, ADR-0063 §1).
5. **The files**, chosen with checkboxes, all checked by default:
   - courses, every course in the study's dataset, judged or not;
   - claims, one row per course and claim, with the status and its evidence counts;
   - criteria, one row per course and judged criterion, with the outcome and the quote;
   - claim definitions and criterion definitions, from the pinned instrument version;
   - a README.
6. **The checkbox panel is shared** with the campaign's export: one component, given the parts
   and the function that builds them.

## Consequences

- (+) Our measurement can be handed over beside the experts' and joined to it with no console and
  no knowledge of our ids.
- (+) A researcher can see every course the study covered, including those it could not judge, and
  every claim it could not reach on a course, with the reason.
- (−) A study must be signed off before its results leave. Re-judging a course afterwards needs a
  new study; that is the cost of a file that does not move.
- (−) The models an assessor version calls are fixed by its `name:version` but are not in any read
  the console holds, so they do not travel in the files. Whoever hands the files over names them.
- (−) Two vocabularies describe the same absence: the file says `not_applicable` where the validity
  table of ADR-0063 counts the claim under `insufficient`. The README states the file's meaning.

## Alternatives considered

- **A server-side export endpoint.** Rejected for ADR-0073's reason: the page already holds every
  read, and the rules would live on two sides of the API.
- **Exporting a study that is not signed off.** Rejected: two downloads of the same study could
  differ, and a researcher could not tell which one a result came from.
- **Denormalizing statements into the frozen report** (ADR-0041's deferred alternative). Rejected
  here: the instrument version is immutable, so the export joins it, and the frozen document keeps
  its size.
- **Leaving the course title out**, since no study read carries it (ADR-0059). Rejected: the
  registry read the console already has gives it, and a file named only by ids is the reading
  surface ADR-0059 replaced.

## References

ADR-0073 (what leaves names no person) · ADR-0041 (the frozen report is not the reading surface;
the deferred denormalization, clause 6) · ADR-0011 (no single aggregate score) · ADR-0026 (one
quality per claim) · ADR-0052 and ADR-0062 (the item is the quality) · ADR-0063 (a campaign
qualifies the assessor) · ADR-0059 (a course carries the name its package declares).
