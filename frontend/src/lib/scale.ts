/** The words an expert answers with, kept in one place.
 *
 *  The evaluation form shows them and the campaign export describes them, and the second is
 *  only true while it says exactly what the first shows. A score leaves the console as a
 *  number; these are what made it an answer.
 */

/** Uniform across every item — that uniformity is what makes it a Likert scale (ADR-0052). */
export const AGREEMENT_LABELS = [
  "Strongly disagree",
  "Disagree",
  "Neither",
  "Agree",
  "Strongly agree",
] as const;

/** The off-scale answer, as its button reads. Stored as a null score — not the bottom of
 *  the scale, which is an answer. */
export const ABSTAIN_LABEL = "I couldn't see enough of this course to judge this";
