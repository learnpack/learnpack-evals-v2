import { describe, expect, it } from "vitest";
import { htmlDocument } from "@/components/admin/campaign-report/report-html";

describe("a report saved as one HTML file", () => {
  const html = htmlDocument({
    title: 'Round <1> & "pilot"',
    css: ".a{color:red}",
    body: "<section>report</section>",
  });

  it("is a whole document, styles inside, nothing fetched and nothing run", () => {
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain("<style>.a{color:red}</style>");
    expect(html).toContain("<section>report</section>");
    expect(html).not.toMatch(/<script|<link|src=/);
  });

  it("escapes the campaign's name, which somebody typed", () => {
    expect(html).toContain("<title>Round &lt;1&gt; &amp; &quot;pilot&quot;</title>");
  });

  it("cannot have its stylesheet closed early", () => {
    const hostile = htmlDocument({ title: "x", css: "a{}</style><b>", body: "" });
    expect(hostile).not.toContain("</style><b>");
  });
});
