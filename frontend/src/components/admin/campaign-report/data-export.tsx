"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EXPORT_PARTS,
  exportFiles,
  type ExportPart,
} from "@/components/admin/campaign-report/export";
import { downloadFiles } from "@/lib/csv";
import type { CampaignReport } from "@/lib/api/types";

/** The campaign's data, as files — choose which, then one button.
 *
 *  A checklist rather than a button per file: the usual request is "everything, for
 *  somebody else", which is the default, and a row of five buttons would make the reader
 *  work out which ones they need before they can take any.
 */
export function DataExport({ report }: { report: CampaignReport }) {
  const [chosen, setChosen] = useState<Set<ExportPart>>(
    () => new Set(EXPORT_PARTS.map(({ part }) => part)),
  );

  const toggle = (part: ExportPart, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(part);
      else next.delete(part);
      return next;
    });

  return (
    <section className="rounded-lg border bg-card px-4 py-3">
      <p className="text-sm font-medium">The campaign&apos;s data, as files</p>
      <p className="text-xs text-muted-foreground">
        For the analyses this screen does not anticipate. Experts appear as codes (A01,
        A02…), never by name or email — but comments are their own words: read them before
        the files leave. Your browser may ask once to allow several downloads.
      </p>
      <fieldset className="mt-3 space-y-1.5">
        <legend className="sr-only">Files to download</legend>
        {EXPORT_PARTS.map(({ part, label, description }) => (
          <label key={part} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0"
              checked={chosen.has(part)}
              onChange={(event) => toggle(part, event.target.checked)}
            />
            <span>
              {label}
              <span className="text-muted-foreground"> — {description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="mt-3 flex justify-end">
        <Button
          variant="outline"
          disabled={chosen.size === 0}
          onClick={() => void downloadFiles(exportFiles(report, chosen))}
        >
          <Download className="h-4 w-4" /> Download
          {chosen.size > 1 ? ` ${chosen.size} files` : ""}
        </Button>
      </div>
    </section>
  );
}
