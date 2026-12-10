"use client";

import { useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { LoadingState } from "@/components/ui/states";
import { assessorLabel } from "@/components/admin/assessor-label";
import { CaveatsLine } from "@/components/admin/study-report/caveats-line";
import { ClaimValiditySection } from "@/components/admin/study-report/claim-validity";
import { CourseList } from "@/components/admin/study-report/course-list";
import { CriteriaRollup } from "@/components/admin/study-report/criteria-rollup";
import { DocumentBand } from "@/components/admin/study-report/document-band";
import { WeakestClaims } from "@/components/admin/study-report/weakest-claims";
import { ClaimsByDimension } from "@/components/admin/study-report/claims-by-dimension";
import { ExplainButton } from "@/components/explain/explain-button";
import { FileExport } from "@/components/admin/file-export";
import { STUDY_EXPORT_PARTS, studyExportFiles } from "@/components/admin/study-report/export";
import { ReaderExport } from "@/components/admin/study-report/reader/reader-export";
import {
  useClaimValidity,
  useContents,
  useInstruments,
  useQualityReference,
  useStudyCriterionOutcomes,
  useStudyReport,
  useStudyReportPreview,
} from "@/lib/api/hooks";
import type {
  ClaimValidity,
  DocumentSource,
  ReportBody,
  StudyResponse,
  Uuid,
} from "@/lib/api/types";

/** The study's result, readable before it is signed.
 *
 *  One renderer, two sources. While the study is not signed off this shows the preview —
 *  what signing off would write, composed from today's judgments — and once it is, the
 *  frozen document. Only `DocumentBand` knows which; everything below it receives
 *  `ReportBody`, the shape the two payloads have in common, and could not tell them apart
 *  if it tried.
 *
 *  The human text every layer reads (claim statements, criterion statements, pass
 *  conditions, failure modes) is joined from the instrument rather than duplicated into the
 *  frozen document: the version is immutable, so the join is stable, and the report stays
 *  the size it is. */
export function StudyReportSection({ study }: { study: StudyResponse }) {
  const signedOff = study.status === "signed_off";
  const frozen = useStudyReport(study.study_id, signedOff);
  const preview = useStudyReportPreview(study.study_id);
  const outcomes = useStudyCriterionOutcomes(study.study_id);
  const instruments = useInstruments();
  const vocabulary = useQualityReference();
  // Only the export reads it: the course titles no study read carries (ADR-0059, ADR-0074).
  const contents = useContents();
  // Grouped by dimension by default, because that is how a reader thinks about a course;
  // worst-first is the other question, "what should be fixed first".
  const [order, setOrder] = useState<"dimension" | "weakest">("dimension");

  // The reader's choice of campaign lives here because two things answer to it: the validity
  // table below, and the badge each claim carries above it (ADR-0063 §7).
  const [campaign, setCampaign] = useState<Uuid | "">("");
  const validity = useClaimValidity(
    campaign || null,
    study.assessor_id,
    study.instrument_version_id,
  );
  const validityByClaim = useMemo(
    () => new Map<string, ClaimValidity>((validity.data?.claims ?? []).map((c) => [c.claim_id, c])),
    [validity.data],
  );

  const instrument = (instruments.data ?? []).find(
    (candidate) => candidate.instrument_version_id === study.instrument_version_id,
  );

  // The frozen document is the record once it exists; the preview stands in until then.
  const body: ReportBody | undefined = signedOff ? frozen.data?.report : preview.data;
  const source = documentSource(signedOff, frozen.data?.report, preview.data);

  if (!body || !source) return <LoadingState label="Composing the report…" />;

  const externalIdOf = (contentId: string) =>
    body.contents.find((content) => content.contentId === contentId)?.externalId ?? contentId;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <FileText className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-lg font-semibold tracking-tight">What this study found</h2>
        <span className="text-xs text-muted-foreground">
          {body.instrumentVersionId ?? "no instrument pinned"} · dataset of{" "}
          {body.dataset.size} · {Object.keys(body.judgmentIdsUsed).length} judgments
          {/* Who judged, beside what they judged against. Absent on reports frozen before
              ADR-0042, which are read as the records they are rather than annotated with a
              guess. */}
          {body.assessorsUsed?.length
            ? ` · assessed by ${body.assessorsUsed.map(assessorLabel).join(", ")}`
            : ""}
        </span>
      </div>

      <DocumentBand source={source} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Each claim is read as how many courses supported it, refuted it or left it without a
          verdict. Nothing is added up across claims.{" "}
          <ExplainButton topic="ladder">How to read a claim</ExplainButton>{" "}
          <ExplainButton topic="total">Why no overall score</ExplainButton>
        </p>
        <div className="flex items-center gap-1 text-xs" role="group" aria-label="Order the claims">
          {(["dimension", "weakest"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={order === value}
              onClick={() => setOrder(value)}
              className={
                order === value
                  ? "rounded-md bg-accent px-2 py-1 font-medium text-foreground"
                  : "rounded-md px-2 py-1 text-muted-foreground hover:text-foreground"
              }
            >
              {value === "dimension" ? "By dimension" : "Weakest first"}
            </button>
          ))}
        </div>
      </div>

      {order === "dimension" ? (
        <ClaimsByDimension
          body={body}
          instrument={instrument}
          instrumentError={instruments.error as Error | null}
          vocabulary={vocabulary.data}
          validity={validityByClaim}
        />
      ) : (
        <WeakestClaims body={body} validity={validityByClaim} />
      )}
      {outcomes.data ? (
        <CriteriaRollup
          outcomes={outcomes.data}
          instrument={instrument}
          externalIdOf={externalIdOf}
        />
      ) : null}
      <CourseList body={body} outcomes={outcomes.data} instrument={instrument} />
      <ClaimValiditySection
        campaign={campaign}
        onCampaignChange={setCampaign}
        validity={validity}
        pinned={Boolean(study.assessor_id && study.instrument_version_id)}
      />
      <CaveatsLine body={body} />
      {/* Only the frozen record leaves (ADR-0074, ADR-0076). `studyExportFiles` and each
          document refuse anything else on their own; hiding them until then saves the reader
          buttons that cannot work. */}
      {signedOff && frozen.data && outcomes.data && instrument && vocabulary.data && contents.data
        ? (() => {
            const input = {
              report: frozen.data.report,
              outcomes: outcomes.data,
              instrument,
              qualities: vocabulary.data,
              contents: contents.data,
            };
            return (
              <>
                <ReaderExport input={input} />
                <FileExport
                  title="The study's results, as files"
                  note={
                    <>
                      For analyses outside this console. Courses are named by the id their
                      package declares, so these files join a campaign&apos;s export; the
                      assessor appears as name:version and no person appears at all. As CSV
                      files, your browser may ask once to allow several downloads.
                    </>
                  }
                  parts={STUDY_EXPORT_PARTS}
                  build={(chosen, format) => studyExportFiles(input, chosen, { format })}
                />
              </>
            );
          })()
        : null}
    </div>
  );
}

/** Which of the three things the reader is holding.
 *
 *  `recomposed` is the case the obvious two miss: a preview of an already signed-off study
 *  is the same composition making a different claim about itself, and the band must not
 *  offer it as the record. */
function documentSource(
  signedOff: boolean,
  frozen: { signedOffAt: string; signedOffBy: string | null } | undefined,
  preview: { composedAt: string; gaps: { gap: string }[]; frozenRecord: { note: string } } | undefined,
): DocumentSource | null {
  if (signedOff && frozen) {
    return { kind: "frozen", signedOffAt: frozen.signedOffAt, signedOffBy: frozen.signedOffBy };
  }
  if (!preview) return null;
  if (signedOff) {
    return {
      kind: "recomposed",
      composedAt: preview.composedAt,
      gaps: preview.gaps,
      note: preview.frozenRecord.note,
    };
  }
  return { kind: "preview", composedAt: preview.composedAt, gaps: preview.gaps };
}
