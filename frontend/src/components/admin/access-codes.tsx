"use client";

/**
 * Issuing access codes, and handing them over (ADR-0071).
 *
 * The codes exist in plain text in one answer and nowhere else — the backend keeps only their
 * hashes — so this is the one moment anybody can take them. The dialog that shows them does
 * not close until the admin says they took them, and the file it offers is built here, in the
 * browser: it never passes through the server and is never stored by it.
 */

import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/states";
import { ApiError } from "@/lib/api/client";
import { useIssueAccessCodes } from "@/lib/api/hooks";
import { accessCodesCsv, accessCodesFileName } from "@/lib/access-codes-file";
import type { IssuedAccessCode } from "@/lib/api/types";
import { ENTER_PATH } from "@/lib/auth/code-routing";

function download(issued: IssuedAccessCode[]) {
  const blob = new Blob([accessCodesCsv(issued, window.location.origin)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = accessCodesFileName(issued, new Date());
  anchor.click();
  URL.revokeObjectURL(url);
}

export function IssueAccessCodesForm({
  onIssued,
  onCancel,
}: {
  onIssued: (issued: IssuedAccessCode[]) => void;
  onCancel: () => void;
}) {
  const issue = useIssueAccessCodes();
  const [prefix, setPrefix] = useState("PANEL-A");
  const [count, setCount] = useState("10");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // A promise rather than `mutate`'s callbacks: those are dropped if this form unmounts
    // while the request is in flight — the dialog closed with Escape — and the accounts would
    // exist with codes nobody ever saw. `onIssued` belongs to the section, which stays.
    issue
      .mutateAsync({ prefix: prefix.trim(), count: Number(count) })
      .then(onIssued)
      .catch((err) =>
        toast.error("Could not issue the codes.", { description: (err as ApiError).message }),
      );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="batch-prefix">Batch name</Label>
        <Input
          id="batch-prefix"
          value={prefix}
          onChange={(e) => setPrefix(e.target.value.toUpperCase())}
          placeholder="PANEL-A"
        />
        <p className="text-xs text-muted-foreground">
          Letters, digits and dashes. The accounts are called {prefix.trim() || "PANEL-A"}-01,{" "}
          {prefix.trim() || "PANEL-A"}-02… — never a person&apos;s name. Using the same name
          again continues the numbering.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="batch-count">How many</Label>
        <Input
          id="batch-count"
          type="number"
          min={1}
          max={50}
          value={count}
          onChange={(e) => setCount(e.target.value)}
          className="w-28"
        />
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onCancel} disabled={issue.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={issue.isPending || !prefix.trim() || !Number(count)}>
          {issue.isPending ? <Spinner /> : null} Issue codes
        </Button>
      </div>
    </form>
  );
}

/** Shows the codes once. It only closes after the admin confirms they took them. */
export function IssuedCodesDialog({
  issued,
  onClose,
}: {
  issued: IssuedAccessCode[] | null;
  onClose: () => void;
}) {
  const [taken, setTaken] = useState(false);
  const rows = issued ?? [];
  const allText = rows.map((r) => `${r.display_name ?? r.assessor_id}\t${r.code}`).join("\n");

  function close() {
    if (!taken) return;
    setTaken(false);
    onClose();
  }

  return (
    <Dialog
      open={issued !== null}
      onClose={close}
      title={rows.length === 1 ? "The new access code" : `${rows.length} access codes`}
      description="This is the only time they can be seen: only a fingerprint of each is kept. Download the file for whoever hands them out, or copy them."
      className="max-w-2xl"
    >
      <div className="max-h-72 overflow-y-auto rounded-md border">
        <table className="w-full text-sm">
          <tbody>
            {rows.map((entry) => (
              <tr key={entry.assessor_id} className="border-b last:border-0">
                <td className="px-3 py-2 font-medium">{entry.display_name}</td>
                <td className="px-3 py-2 font-mono text-xs">{entry.code}</td>
                <td className="px-3 py-2 text-right">
                  <CopyButton value={entry.code} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Each person signs in at{" "}
        <span className="font-mono">
          {typeof window === "undefined" ? ENTER_PATH : `${window.location.origin}${ENTER_PATH}`}
        </span>{" "}
        — the file carries that link on every row. Whoever holds a code is that account: hand
        each one to one person, and never pass it on to somebody else.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => download(rows)}>
          <Download className="h-4 w-4" /> Download for whoever hands them out
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            navigator.clipboard
              .writeText(allText)
              .then(() => toast.success("Copied."))
              .catch(() => toast.error("Could not copy."))
          }
        >
          Copy all
        </Button>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={taken} onChange={(e) => setTaken(e.target.checked)} />
        I downloaded or copied them
      </label>
      <div className="mt-4 flex justify-end">
        <Button onClick={close} disabled={!taken}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}
