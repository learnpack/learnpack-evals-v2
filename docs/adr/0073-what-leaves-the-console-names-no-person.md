# ADR-0073 — What leaves the console names no person

**Status:** accepted · **Date:** 2026-12 · **DDD context:** Reporting (supporting)

**Builds on ADR-0060**: the campaign report it defines gets a way out of the console — files
meant to be read without it, which identify experts by a code instead of their name.

## Context

The campaign report had one download, a CSV of every answer. Its `assessor` column carried the
expert's display name, or their email when there was none. That was harmless while the file
stayed with the admin who downloaded it. It stopped being harmless when the first campaign's
data was going to be handed to a researcher outside the team, to analyse with a spreadsheet or
their own scripts.

What that reader needs of a person is narrow: to tell experts apart — which courses one expert
rated, how many experts rated a course — and nothing about who they are. The file also failed
that reader in three ways unrelated to privacy: the courses nobody rated did not appear at all,
an item was an id rather than the statement the expert read, and nothing said what a score
meant.

## Decision

**Every file the console produces about a campaign identifies an expert only by a code, `A01`,
`A02`…, and carries what a reader needs to interpret it without the console.**

1. **The code is assigned by sorting the experts' account ids.** It is the same in every file of
   one download, and across downloads while the same experts have answered — always, once the
   campaign is closed. It reveals nothing about when or in what order anybody took part. We can walk a code back to a person by sorting the same ids.
   Whoever holds only the files cannot.
2. **The account id goes too, not only the name.** It is a key into this system, so the code
   replaces both.
3. **Pseudonymizing happens where a file is built, not where it is asked for.** The code that
   builds a file receives the report as fetched and pseudonymizes it itself (`exportFiles` for
   the data files), so no caller can produce a file without it.
4. **Comments travel with the experts' own words,** on one line each. Free text cannot be cleaned
   mechanically: an expert may sign a note or name a colleague. The download says so, and
   reading the comments before the files leave is the admin's job. The same holds for the
   campaign's description, which somebody on our side typed.
5. **The download is a set of files, chosen with checkboxes, all checked by default:**
   - answers, one row per course, expert and item, with the statement beside its id;
   - courses, every course in scope, including the ones nobody rated;
   - items, with the guidance the expert could read;
   - scale, every point with the words the form put on it, plus the "could not judge" option;
   - a README that describes all of them. It is the same text whatever is chosen.
6. **The campaign report's items carry `guidance`, `anchor_low` and `anchor_high`.** The
   instrument already stored them, and the items file carries them. A numeric scale names its
   ends with them, and a Likert scale names every point with the form's labels. Those labels now live in one module that both the
   form and the export read, so the file cannot describe a scale the form did not show.

## Consequences

- (+) The files can be handed over as they are, apart from reading the comments.
- (+) A reader can answer "how many experts rated each course" from the courses file, zero
  included, without reconstructing it.
- (−) A code means nothing across campaigns: `A01` here and `A01` in another round need not be the
  same person. Joining two campaigns by expert is not supported, and a campaign is read inside
  itself anyway (ADR-0060).
- (−) Pseudonymous is not anonymous. A small panel and the content of the comments can still
  point to a person for somebody who knows the panel.

## Alternatives considered

- **The account UUID as the pseudonym.** It is stable and costs nothing, but it is a key into
  this system and reads badly in a spreadsheet.
- **A salted hash.** It brings a secret to keep and nothing the sorted order does not already
  give.
- **Numbering by first submission.** It is just as readable, but it leaks the order in which
  people took part, and that order is a quasi-identifier for whoever ran the recruiting.
- **A server-side export endpoint.** The report already reaches the browser whole, so the rule
  would live in two places, on two sides of the API.

## References

ADR-0060 (the campaign report) · ADR-0065 §7 (no correction inside a campaign, so the old
"corrections flagged" wording was false) · ADR-0052 (the Likert form).
