import type { ReactNode } from "react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { DistributionBar } from "@/components/admin/distribution-bar";
import type { ClaimCellStatus, StudyExportInput } from "@/components/admin/study-report/export";
import {
  assessorNames,
  courseCounts,
  STATUS_ORDER,
  type StatusCounts,
} from "@/components/admin/study-report/reader/reader-data";

/** The pieces both documents of a study are made of (ADR-0076). Static on purpose: they are
 *  drawn once into a file with no script, so nothing here holds state, links into the
 *  console or reads the page. */

const STATUS_VARIANT: Record<ClaimCellStatus, BadgeProps["variant"]> = {
  supported: "success",
  refuted: "destructive",
  insufficient: "warning",
  not_applicable: "outline",
  not_evaluated: "secondary",
};

const STATUS_BAR: Record<ClaimCellStatus, string> = {
  supported: "bg-emerald-600",
  refuted: "bg-destructive",
  insufficient: "bg-amber-500",
  not_applicable: "bg-slate-300",
  not_evaluated: "bg-slate-500",
};

/** The five statuses spelled for a person; the files spell them with underscores. */
export const STATUS_LABEL: Record<ClaimCellStatus, string> = {
  supported: "supported",
  refuted: "refuted",
  insufficient: "insufficient",
  not_applicable: "not applicable",
  not_evaluated: "not evaluated",
};

export function StatusLabel({ status }: { status: ClaimCellStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** How many courses landed in each status, as a bar and in words — the words, because a bar
 *  is not read on paper. Zeros are left out of the words, never the denominator. */
export function Counts({ counts, of }: { counts: StatusCounts; of: number }) {
  const shown = STATUS_ORDER.filter((status) => counts[status] > 0);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <DistributionBar
        className="max-w-48"
        segments={STATUS_ORDER.map((status) => ({
          key: status,
          count: counts[status],
          label: STATUS_LABEL[status],
          className: STATUS_BAR[status],
        }))}
      />
      <span className="text-xs tabular-nums text-muted-foreground">
        {shown.map((status) => `${counts[status]} ${STATUS_LABEL[status]}`).join(" · ")}
        {shown.length ? " · " : ""}
        {of} {of === 1 ? "course" : "courses"}
      </span>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12 space-y-4">
      <h2 className="mb-2 border-b pb-2 text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/** A name as it appears in the data files, so the reader can find it there. */
export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{children}</code>;
}

/** The document's head: which study, when it was closed, what measured it — and the one
 *  sentence every reader needs first, that no person judged these courses. The study's
 *  description is left out: somebody typed it, and it can name a person. */
export function ReaderHeader({ input, title }: { input: StudyExportInput; title: string }) {
  const { report, instrument } = input;
  const courses = courseCounts(input);
  const assessors = assessorNames(input);
  return (
    <header className="mb-2 space-y-1">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{report.name}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">
        {courses.total} {courses.total === 1 ? "course" : "courses"} (
        {courses.byFormat.map((f) => `${f.courses} ${f.format}`).join(", ")}) · instrument{" "}
        {instrument.name} (<Code>{report.instrumentVersionId}</Code>) · assessor{" "}
        {assessors.length ? assessors.map((name) => <Code key={name}>{name}</Code>) : "unnamed"} ·
        signed off {report.signedOffAt.slice(0, 10)}
      </p>
      <p className="text-sm">
        The assessor is automated: no person judged these courses.
      </p>
    </header>
  );
}
