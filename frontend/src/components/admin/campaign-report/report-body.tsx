import { Caveats } from "@/components/admin/campaign-report/caveats";
import { CollectionBand } from "@/components/admin/campaign-report/collection-band";
import { CourseList } from "@/components/admin/campaign-report/course-list";
import { DimensionProfile } from "@/components/admin/campaign-report/dimension-profile";
import { ItemAgreement } from "@/components/admin/campaign-report/item-agreement";
import { Verdict } from "@/components/admin/campaign-report/verdict";
import type { CampaignReport, GoldenStatus } from "@/lib/api/types";

/** The report itself, in its reading order (ADR-0060), shared by the page and by the HTML
 *  copy so that the copy cannot drift from what the page shows.
 *
 *  Reading order is the argument: what the round has collected, then which items the experts
 *  read the same way, then what they said, then the courses, then what none of it covers.
 *  Agreement comes before the scores because with two experts per course it is the number
 *  that decides whether the scores mean anything.
 */
export function ReportBody({
  report,
  golden,
  expanded = false,
}: {
  report: CampaignReport;
  golden: GoldenStatus | undefined;
  expanded?: boolean;
}) {
  return (
    <div className="space-y-6">
      <CollectionBand report={report} />
      <Verdict report={report} golden={golden} />
      <ItemAgreement report={report} expanded={expanded} />

      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">What the panel said</h2>
          <p className="text-xs text-muted-foreground">
            Grouped by dimension, as the instrument groups it — read together, never added
            together. The distribution is beside the mean because on a five-point scale they
            are not the same information.
          </p>
        </div>
        <DimensionProfile report={report} />
      </div>

      <CourseList report={report} expanded={expanded} />
      <Caveats report={report} />
    </div>
  );
}
