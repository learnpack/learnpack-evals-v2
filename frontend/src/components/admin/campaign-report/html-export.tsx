"use client";

import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { ReactNode } from "react";
import { FileCode } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pseudonymize } from "@/components/admin/campaign-report/export";
import { ReportBody } from "@/components/admin/campaign-report/report-body";
import { htmlDocument } from "@/components/admin/campaign-report/report-html";
import { downloadFiles, exportFilename } from "@/lib/csv";
import type { CampaignReport, GoldenStatus } from "@/lib/api/types";

/** The report as one HTML file, for somebody who will read it without the console.
 *
 *  It is the page's own components, drawn again off-screen rather than copied from the
 *  screen: a copy of the screen would carry the experts' names, and whatever the admin had
 *  folded would arrive folded. Here the report is pseudonymized first, as every file that
 *  leaves is (ADR-0073), and every course and item arrives closed, as the page first shows
 *  them: the list is the overview, and the reader opens what they need. They open in the file
 *  because they are `<details>` (`fold.tsx`), which the browser handles without a script.
 *  Closed rows do not print, so whoever prints the file opens first what they want on paper.
 */
export function HtmlExport({
  report,
  golden,
  scope,
  ready,
}: {
  report: CampaignReport;
  golden: GoldenStatus | undefined;
  /** Where the courses came from, in words — the page shows it as a link. */
  scope: string;
  /** Whether everything the copy shows has loaded. A file is a snapshot: saved early, it
   *  would keep a half-loaded report forever, where the page would have filled itself in. */
  ready: boolean;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={!ready}
      onClick={() => void save(report, golden, scope)}
    >
      <FileCode className="h-4 w-4" /> Export HTML
    </Button>
  );
}

async function save(report: CampaignReport, golden: GoldenStatus | undefined, scope: string) {
  const safe = pseudonymize(report);
  const body = renderOffscreen(
    <>
      <header className="mb-6">
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
          {safe.name}
          <Badge variant={safe.status === "open" ? "success" : "secondary"}>{safe.status}</Badge>
        </h1>
        {safe.description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{safe.description}</p>
        ) : null}
        <p className="mt-1 text-sm text-muted-foreground">
          {safe.instrument.name} · {safe.instrument.version} · quorum{" "}
          {safe.quorum.required_per_content} · {scope}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Exported {new Date().toISOString().slice(0, 10)}. Experts appear as codes (A01,
          A02…); their comments are quoted as they wrote them.
        </p>
      </header>
      <ReportBody report={safe} golden={golden} />
    </>,
  );
  await downloadFiles([
    {
      filename: exportFilename(report.name, "report", "html"),
      content: htmlDocument({ title: report.name, css: pageCss(), body }),
    },
  ]);
}

/** Render into a detached node and read the markup back. Synchronous, so the markup is
 *  complete when it is read; unmounted at once, so nothing of it stays alive. */
function renderOffscreen(element: ReactNode): string {
  const container = document.createElement("div");
  const root = createRoot(container);
  flushSync(() => root.render(element));
  const html = container.innerHTML;
  root.unmount();
  return html;
}

/** Every rule the page is styled with. A sheet from another origin refuses to be read, and
 *  none of ours comes from one — skipping it is the honest fallback, not a silent loss. */
function pageCss(): string {
  return [...document.styleSheets]
    .map((sheet) => {
      try {
        return [...sheet.cssRules].map((rule) => rule.cssText).join("\n");
      } catch {
        return "";
      }
    })
    .join("\n");
}
