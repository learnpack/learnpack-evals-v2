/** A signed-off study of three courses — one V2 judged, one V1 judged, one never judged —
 *  with every local id written out, so a test can prove none of them leaves. Shared by the
 *  tests of what leaves the study page: its files and its documents. */
import type {
  ContentResponse,
  CriterionOutcomeCell,
  CriterionOutcomes,
  InstrumentResponse,
  QualityReferenceResponse,
  StudyReport,
  StudyReportContent,
} from "@/lib/api/types";
import type { StudyExportInput } from "@/components/admin/study-report/export";

// Local ids — none of them may reach a file.
export const STUDY = "51111111-0000-0000-0000-000000000000";
export const V2_COURSE = "c2222222-0000-0000-0000-000000000000";
export const V1_COURSE = "c1111111-0000-0000-0000-000000000000";
export const UNJUDGED = "c3333333-0000-0000-0000-000000000000";
export const V2_JUDGMENT = "j2222222-0000-0000-0000-000000000000";
export const V1_JUDGMENT = "j1111111-0000-0000-0000-000000000000";
export const ASSESSOR = "a9999999-0000-0000-0000-000000000000";
export const SIGNER = "s8888888-0000-0000-0000-000000000000";
export const BRIEF = "b7777777-0000-0000-0000-000000000000";
export const GENERATOR = "g6666666-0000-0000-0000-000000000000";

export const LOCAL_IDS = [STUDY, V2_COURSE, V1_COURSE, UNJUDGED, V2_JUDGMENT, V1_JUDGMENT, ASSESSOR, SIGNER, BRIEF, GENERATOR];

export const DRAFTS = { assessorId: ASSESSOR, name: "drafts-hybrid", version: "13" };

export const INSTRUMENT: InstrumentResponse = {
  instrument_version_id: "course-drafts-qa-v10",
  instrument_id: "course-drafts-qa",
  version: "10",
  name: "Course drafts QA",
  purpose: "",
  status: "published",
  claims: [
    {
      claim_id: "cl-objectives",
      statement: "The course states objectives\na learner can observe.",
      quality_ids: ["objectives-observable"],
      warrants: [],
      alternative_explanations: [],
      sufficiency_rule: "all",
    },
    {
      claim_id: "cl-clarity",
      statement: "Lessons explain before they ask.",
      quality_ids: ["clarity"],
      warrants: [],
      alternative_explanations: [],
      sufficiency_rule: "all",
    },
  ],
  criteria: [
    {
      criterion_id: "cr-objectives-declared",
      statement: "Objectives are declared.",
      pass_condition: "Every objective names\nan observable behaviour.",
      failure_modes: ["vague", "missing"],
      claim_ids: ["cl-objectives"],
      required_data: ["learning_objectives"],
      on_missing_evidence: "fail",
      eligible_sources: [],
      condition: null,
    },
    {
      criterion_id: "cr-explains-first",
      statement: null,
      pass_condition: "Each exercise follows its explanation.",
      failure_modes: [],
      claim_ids: ["cl-clarity"],
      required_data: [],
      on_missing_evidence: "no_evidence",
      eligible_sources: [],
      condition: null,
    },
  ],
  bindings: [],
  quality_dimensions: { "objectives-observable": "alignment", clarity: "presentation" },
};

export const QUALITIES: QualityReferenceResponse[] = [
  { quality_id: "objectives-observable", quality_name: "Observable objectives", dimension_id: "alignment", dimension_name: "Alignment" },
  { quality_id: "clarity", quality_name: "Clarity", dimension_id: "presentation", dimension_name: "Presentation" },
];

function content(overrides: Partial<StudyReportContent> & { contentId: string; externalId: string }): StudyReportContent {
  return {
    packageFormat: "LearnpackV2",
    briefId: BRIEF,
    generatorVersionId: GENERATOR,
    judgmentId: null,
    assessor: null,
    ...overrides,
  };
}

export const REPORT: StudyReport = {
  schemaVersion: 3,
  studyId: STUDY,
  name: "SME round, automated",
  description: null,
  instrumentVersionId: "course-drafts-qa-v10",
  signedOffAt: "2026-12-10T10:00:00Z",
  signedOffBy: SIGNER,
  dataset: { size: 3, briefIds: [BRIEF], contentIds: [V2_COURSE, V1_COURSE, UNJUDGED] },
  judgmentIdsUsed: { [V2_COURSE]: V2_JUDGMENT, [V1_COURSE]: V1_JUDGMENT },
  assessorsUsed: [DRAFTS],
  contents: [
    content({
      contentId: V2_COURSE,
      externalId: "seo-basics-20260827183803",
      judgmentId: V2_JUDGMENT,
      assessor: DRAFTS,
      derivedAt: "2026-12-09T20:00:00Z",
      coverage: { criteria: {}, excludedClaims: [] },
      claims: [
        { claimId: "cl-objectives", status: "refuted", evidenceBasis: { pass: 0, fail: 1, noEvidence: 0, notApplicable: 0, notAssessed: 0, executionError: 0 } },
        { claimId: "cl-clarity", status: "insufficient", insufficiencyCause: "execution_error", evidenceBasis: { pass: 0, fail: 0, noEvidence: 0, notApplicable: 0, notAssessed: 0, executionError: 1 } },
      ],
    }),
    content({
      contentId: V1_COURSE,
      externalId: "html-fundamentals",
      packageFormat: "LearnpackV1",
      judgmentId: V1_JUDGMENT,
      assessor: DRAFTS,
      derivedAt: "2026-12-09T21:00:00Z",
      coverage: { criteria: {}, excludedClaims: ["cl-objectives"] },
      claims: [
        { claimId: "cl-clarity", status: "supported", evidenceBasis: { pass: 1, fail: 0, noEvidence: 0, notApplicable: 0, notAssessed: 0, executionError: 0 } },
      ],
    }),
    content({ contentId: UNJUDGED, externalId: "git-for-developers-20260827184744" }),
  ],
  generatorLevel: [
    { generatorVersionId: GENERATOR, name: "learnpack-generator", version: "cdf646c", contentsCounted: 2, perClaim: [] },
  ],
  caveats: {
    insufficientEvidence: [],
    unresolvedDisagreements: [],
    unknownExclusions: { contentIds: [], note: "" },
    unacceptedAdapters: [],
    briefCompleteness: [],
    contentsWithoutJudgment: [UNJUDGED],
    taskVariablePatterns: { status: "", reason: "" },
  },
};

function cell(contentId: string, overrides: Partial<CriterionOutcomeCell>): CriterionOutcomeCell {
  return {
    contentId,
    outcome: "pass",
    derived: false,
    quote: null,
    locator: null,
    failureMode: null,
    comment: null,
    executionCause: null,
    ...overrides,
  };
}

export const OUTCOMES: CriterionOutcomes = {
  studyId: STUDY,
  status: "signed_off",
  instrumentVersionId: "course-drafts-qa-v10",
  computedAt: "2026-12-10T11:00:00Z",
  signal: "evidence",
  judgmentBasis: { basis: "signedOffReport", note: "" },
  assessorsUsed: [DRAFTS],
  gaps: [],
  contents: [
    { contentId: V2_COURSE, externalId: "seo-basics-20260827183803", briefId: BRIEF, generatorVersionId: GENERATOR, judgmentId: V2_JUDGMENT, derivedAt: null },
    { contentId: V1_COURSE, externalId: "html-fundamentals", briefId: BRIEF, generatorVersionId: GENERATOR, judgmentId: V1_JUDGMENT, derivedAt: null },
    { contentId: UNJUDGED, externalId: "git-for-developers-20260827184744", briefId: BRIEF, generatorVersionId: GENERATOR, judgmentId: null, derivedAt: null },
  ],
  criteria: [
    {
      criterionId: "cr-objectives-declared",
      claimIds: ["cl-objectives"],
      distribution: { pass: 0, fail: 1, noEvidence: 0, notApplicable: 1, notAssessed: 0, executionError: 0 },
      coverage: { observed: 2, of: 3 },
      outcomes: [
        cell(V2_COURSE, { outcome: "fail", derived: true, failureMode: "missing" }),
        cell(V1_COURSE, { outcome: "not_applicable", derived: true }),
      ],
    },
    {
      criterionId: "cr-explains-first",
      claimIds: ["cl-clarity"],
      distribution: { pass: 1, fail: 0, noEvidence: 0, notApplicable: 0, notAssessed: 0, executionError: 1 },
      coverage: { observed: 2, of: 3 },
      outcomes: [
        cell(V2_COURSE, {
          outcome: "execution_error",
          derived: true,
          executionCause: { task: "explains", kind: "transport", message: "timeout" },
        }),
        cell(V1_COURSE, {
          quote: "First we see\n  what a tag is.",
          locator: { lesson: "01-intro", line: 3 },
          comment: "Explains,\nthen asks.",
        }),
      ],
    },
  ],
  contentsWithoutJudgment: [UNJUDGED],
};

export const CONTENTS = [
  { content_id: V2_COURSE, title: "SEO and GEO" },
  { content_id: V1_COURSE, title: "HTML Fundamentals" },
  { content_id: UNJUDGED, title: null },
] as ContentResponse[];

export const INPUT: StudyExportInput = {
  report: REPORT,
  outcomes: OUTCOMES,
  instrument: INSTRUMENT,
  qualities: QUALITIES,
  contents: CONTENTS,
};
