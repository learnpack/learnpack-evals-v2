"use client";

import { useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadFiles, type ExportFile } from "@/lib/csv";

export interface FileExportPart<Part extends string> {
  part: Part;
  label: string;
  description: string;
}

/** A report's data, as files — choose which, then one button.
 *
 *  A checklist rather than a button per file: the usual request is "everything, for
 *  somebody else", which is the default, and a row of five buttons would make the reader
 *  work out which ones they need before they can take any.
 *
 *  The panel knows nothing about what it exports: `build` is the only way to a file, so the
 *  rules a report's files obey (ADR-0073, ADR-0074) live where the files are built and a
 *  second report cannot skip them by mounting this.
 */
export function FileExport<Part extends string>({
  title,
  note,
  parts,
  build,
}: {
  title: string;
  note: ReactNode;
  parts: readonly FileExportPart<Part>[];
  build: (chosen: ReadonlySet<Part>) => ExportFile[];
}) {
  const [chosen, setChosen] = useState<Set<Part>>(() => new Set(parts.map(({ part }) => part)));

  const toggle = (part: Part, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(part);
      else next.delete(part);
      return next;
    });

  return (
    <section className="rounded-lg border bg-card px-4 py-3">
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs text-muted-foreground">{note}</p>
      <fieldset className="mt-3 space-y-1.5">
        <legend className="sr-only">Files to download</legend>
        {parts.map(({ part, label, description }) => (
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
          onClick={() => void downloadFiles(build(chosen))}
        >
          <Download className="h-4 w-4" /> Download
          {chosen.size > 1 ? ` ${chosen.size} files` : ""}
        </Button>
      </div>
    </section>
  );
}
