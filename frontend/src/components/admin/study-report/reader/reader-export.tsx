"use client";

import type { ReactElement } from "react";
import { FileCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { htmlDocument } from "@/components/admin/report-html";
import { pageCss, renderOffscreen } from "@/components/admin/render-offscreen";
import type { StudyExportInput } from "@/components/admin/study-report/export";
import { ResearcherReport } from "@/components/admin/study-report/reader/researcher-report";
import { TeamReport } from "@/components/admin/study-report/reader/team-report";
import { downloadFiles, exportFilename } from "@/lib/csv";

/** A signed-off study as documents to read, beside the files to analyse (ADR-0076).
 *
 *  Each document is its own component drawn off-screen into one self-contained HTML file —
 *  the campaign report's shell. The component refuses a study that is not signed off, so
 *  showing these buttons only for one is a courtesy, not the guard.
 */
export function ReaderExport({ input }: { input: StudyExportInput }) {
  const documents: { part: string; label: string; title: string; render: () => ReactElement }[] = [
    {
      part: "researcher-report",
      label: "For a researcher",
      title: "How this study measured the courses",
      render: () => <ResearcherReport input={input} />,
    },
    {
      part: "team-report",
      label: "For the team",
      title: "What this study found",
      render: () => <TeamReport input={input} />,
    },
  ];
  return (
    <section className="rounded-lg border bg-card px-4 py-3">
      <p className="text-sm font-medium">The study&apos;s results, as documents to read</p>
      <p className="text-xs text-muted-foreground">
        For readers who have never seen this console, each in one HTML file that opens
        anywhere and prints. The researcher&apos;s explains the method and counts the results
        without ranking them; the team&apos;s starts with what failed most, with examples.
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {documents.map(({ part, label, title, render }) => (
          <Button
            key={part}
            variant="outline"
            onClick={() =>
              void downloadFiles([
                {
                  filename: exportFilename(input.report.name, part, "html"),
                  content: htmlDocument({
                    title: `${input.report.name}: ${title}`,
                    css: pageCss(),
                    body: renderOffscreen(render()),
                  }),
                },
              ])
            }
          >
            <FileCode className="h-4 w-4" /> {label}
          </Button>
        ))}
      </div>
    </section>
  );
}
