"use client";

import { use, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { DataExport } from "@/components/admin/campaign-report/data-export";
import { HtmlExport } from "@/components/admin/campaign-report/html-export";
import { ReportBody } from "@/components/admin/campaign-report/report-body";
import { useCampaignReport, useDatasets, useGoldenStatus } from "@/lib/api/hooks";

/** One campaign's result (ADR-0060). The report itself is `ReportBody`, which the HTML
 *  copy draws too; this page adds what only makes sense inside the console — the links and
 *  the downloads. */
export default function CampaignReportPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = use(params);
  const report = useCampaignReport(campaignId);
  const golden = useGoldenStatus(campaignId);
  const datasets = useDatasets();

  /** Where the scope came from (ADR-0058 §5). Null on campaigns opened before sets were
   *  named — they were typed into a form, and the line says so rather than guessing. */
  const scopeOrigin = useMemo(() => {
    const versionId = report.data?.dataset_version_id;
    if (!versionId) return null;
    for (const dataset of datasets.data ?? []) {
      const version = dataset.versions.find((v) => v.version_id === versionId);
      if (version) return { dataset, version };
    }
    return null;
  }, [report.data, datasets.data]);

  if (report.isLoading) return <LoadingState label="Composing the report…" />;
  if (report.error) return <ErrorState message={(report.error as Error).message} />;
  if (!report.data) return <ErrorState message="Campaign not found." />;

  const data = report.data;
  const scopeText = scopeOrigin
    ? `${data.quorum.contents_in_scope} courses from ${scopeOrigin.dataset.name} v${scopeOrigin.version.ordinal}`
    : `${data.quorum.contents_in_scope} courses, chosen before sets were named`;

  return (
    <div className="max-w-5xl">
      <Link
        href={`/admin/campaigns/${campaignId}`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to the campaign
      </Link>

      <div className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            {data.name}
            <Badge variant={data.status === "open" ? "success" : "secondary"}>
              {data.status}
            </Badge>
          </h1>
          <HtmlExport
            report={data}
            golden={golden.data}
            scope={scopeText}
            ready={!golden.isLoading && !datasets.isLoading}
          />
        </div>
        {data.description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{data.description}</p>
        ) : null}
        {/* Provenance, in one line: what was asked, of what, by how many. Everything a reader
            needs to say where a number came from without opening another screen. */}
        <p className="mt-1 text-sm text-muted-foreground">
          {data.instrument.name} · {data.instrument.version} · quorum{" "}
          {data.quorum.required_per_content} ·{" "}
          {scopeOrigin ? (
            <>
              {data.quorum.contents_in_scope} courses from{" "}
              <Link
                href={`/admin/datasets/${scopeOrigin.dataset.dataset_id}`}
                className="underline"
              >
                {scopeOrigin.dataset.name}
              </Link>{" "}
              v{scopeOrigin.version.ordinal}
            </>
          ) : (
            `${data.quorum.contents_in_scope} courses, chosen before sets were named`
          )}
        </p>
      </div>

      <div className="space-y-6">
        <ReportBody report={data} golden={golden.data} />
        <DataExport report={data} />
      </div>
    </div>
  );
}
