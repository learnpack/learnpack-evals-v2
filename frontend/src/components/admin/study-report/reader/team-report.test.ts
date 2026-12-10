import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StudyNotExportable, type StudyExportInput } from "@/components/admin/study-report/export";
import {
  INPUT,
  LOCAL_IDS,
  OUTCOMES,
  REPORT,
} from "@/components/admin/study-report/export-fixture";
import { TeamReport } from "@/components/admin/study-report/reader/team-report";

const render = (input: StudyExportInput) => renderToStaticMarkup(createElement(TeamReport, { input }));

describe("the team's document of a study", () => {
  const html = render({ ...INPUT, report: { ...REPORT, description: "Prepared by Dana Example" } });

  it("is refused unless the study is signed off", () => {
    const current = {
      ...INPUT,
      outcomes: { ...OUTCOMES, judgmentBasis: { basis: "current" as const, note: "" } },
    };
    expect(() => render(current)).toThrow(StudyNotExportable);
  });

  it("names no person, none of this database's ids, and runs nothing", () => {
    for (const leak of LOCAL_IDS) expect(html).not.toContain(leak);
    expect(html).not.toContain("Dana Example");
    expect(html).not.toContain("<script");
    expect(html).toContain("drafts-hybrid:13");
  });

  it("puts the claim that failed most first, and still lists every claim", () => {
    const failedMost = html.indexOf("The course states objectives");
    const insufficient = html.indexOf("Lessons explain before they ask.");
    expect(failedMost).toBeGreaterThan(-1);
    expect(insufficient).toBeGreaterThan(failedMost);
    expect(html).toContain("All 2 claims, by dimension");
  });

  it("shows a failing criterion with its count and an example course by its public id", () => {
    expect(html).toContain("Objectives are declared.");
    expect(html).toContain("failed in 1 of 2 courses checked");
    expect(html).toContain("No passage to quote");
    expect(html).toContain("seo-basics-20260827183803");
    expect(html).toContain("missing");
  });

  it("counts each package format out of its own courses", () => {
    expect(html).toContain("By package format");
    expect(html).toContain("of 2 courses");
  });
});
