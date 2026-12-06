import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Fold } from "@/components/admin/campaign-report/fold";

function markup(expanded: boolean): string {
  return renderToStaticMarkup(
    createElement(Fold, { expanded, summary: "A course", children: "What the experts said" }),
  );
}

describe("a row of the report that folds", () => {
  it("folds with the browser's own element, so it still folds in a file with no script", () => {
    const html = markup(false);
    expect(html).toMatch(/^<li[^>]*><details[^>]*><summary[^>]*>/);
    expect(html).not.toContain("<button");
    expect(html).not.toMatch(/<details[^>]*\bopen\b/);
  });

  it("carries its detail even closed, and opens from the start when asked", () => {
    expect(markup(false)).toContain("What the experts said");
    expect(markup(true)).toMatch(/<details[^>]*\bopen=""/);
  });
});
