/**
 * The file an admin hands to whoever distributes access codes (ADR-0071) — pure, so it can be
 * tested without a browser. Built in the browser and never sent to the server.
 */

import type { IssuedAccessCode } from "@/lib/api/types";
import { ENTER_PATH } from "@/lib/auth/code-routing";

function csvField(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The file for whoever distributes the codes: one row per account, with the one link they
 *  should hand out alongside it. */
export function accessCodesCsv(issued: IssuedAccessCode[], origin: string): string {
  const link = `${origin}${ENTER_PATH}`;
  const rows = issued.map((entry) =>
    [entry.display_name ?? entry.assessor_id, entry.code, link].map(csvField).join(","),
  );
  return ["account,code,sign_in_url", ...rows].join("\n") + "\n";
}

/** `access-codes-PANEL-A-2026-12-02.csv`, from the batch's own names. */
export function accessCodesFileName(issued: IssuedAccessCode[], today: Date): string {
  const first = issued[0]?.display_name ?? "";
  const batch = first.replace(/-\d+$/, "") || "batch";
  return `access-codes-${batch}-${today.toISOString().slice(0, 10)}.csv`;
}
