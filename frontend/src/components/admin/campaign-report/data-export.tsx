"use client";

import { FileExport } from "@/components/admin/file-export";
import { EXPORT_PARTS, exportFiles } from "@/components/admin/campaign-report/export";
import type { CampaignReport } from "@/lib/api/types";

/** The campaign's data, as files. `exportFiles` pseudonymizes, so the panel cannot hand a
 *  file the report as it was fetched (ADR-0073 §3). */
export function DataExport({ report }: { report: CampaignReport }) {
  return (
    <FileExport
      title="The campaign's data, as files"
      note={
        <>
          For the analyses this screen does not anticipate. Experts appear as codes (A01,
          A02…), never by name or email — but comments are their own words: read them before
          the files leave. As CSV files, your browser may ask once to allow several downloads.
        </>
      }
      parts={EXPORT_PARTS}
      build={(chosen, format) => exportFiles(report, chosen, { format })}
    />
  );
}
