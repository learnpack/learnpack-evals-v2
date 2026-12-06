import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** One row of the report that opens onto its detail — a course, an item.
 *
 *  A native `<details>` rather than a button and a React state: the browser does the opening
 *  and closing, so the row still folds in the exported HTML file, which carries no script
 *  (`html-export.tsx`). A button there would be drawn and do nothing.
 */
export function Fold({
  expanded,
  summary,
  children,
}: {
  /** Open from the start — what the exported file uses, so nothing is hidden on arrival. */
  expanded: boolean;
  summary: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="text-sm">
      <details className="group" open={expanded || undefined}>
        <summary className="flex cursor-pointer list-none items-start gap-2 px-4 py-3 text-left hover:bg-accent/40 [&::-webkit-details-marker]:hidden">
          <ChevronDown
            aria-hidden
            className="mt-0.5 h-4 w-4 shrink-0 -rotate-90 text-muted-foreground transition-transform group-open:rotate-0 motion-reduce:transition-none"
          />
          {summary}
        </summary>
        {children}
      </details>
    </li>
  );
}
