import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StudyNotExportable, type StudyExportInput } from "@/components/admin/study-report/export";
import {
  INPUT,
  INSTRUMENT,
  LOCAL_IDS,
  OUTCOMES,
  REPORT,
} from "@/components/admin/study-report/export-fixture";
import { ResearcherReport } from "@/components/admin/study-report/reader/researcher-report";

const render = (input: StudyExportInput) =>
  renderToStaticMarkup(createElement(ResearcherReport, { input }));

describe("the researcher's document of a study", () => {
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

  it("states every claim, in the instrument's order, and quotes no course", () => {
    const objectives = html.indexOf("The course states objectives");
    const clarity = html.indexOf("Lessons explain before they ask.");
    expect(objectives).toBeGreaterThan(-1);
    expect(clarity).toBeGreaterThan(objectives);
    // The one quoted passage in the fixture: a document that ranks nothing chooses no example.
    expect(html).not.toContain("First we see");
  });

  it("says why a claim's verdict is all or nothing, counting this instrument's claims", () => {
    const single = INSTRUMENT.claims.filter(
      (claim) => INSTRUMENT.criteria.filter((c) => c.claim_ids.includes(claim.claim_id)).length === 1,
    ).length;
    expect(html).toContain("Why a verdict is all or nothing");
    expect(html).toContain(`${single} of ${INSTRUMENT.claims.length} claims rest on a single criterion`);
  });

  it("names the level of every line of what was checked, with the instrument's own example", () => {
    for (const level of ["Dimension", "Quality", "Claim", "Criterion 1 of"]) {
      expect(html).toContain(level);
    }
    // The guide's claim example is the instrument's first claim.
    expect(html).toContain(`e.g. “${INSTRUMENT.claims[0].statement}”`);
  });

  it("says why its results are counted per claim and where each course's verdicts are", () => {
    expect(html).toContain("Why the results are counted per claim, not per course");
    expect(html).toContain("one row per course and claim");
  });

  it("says what a format could not answer, and which courses have no verdicts", () => {
    expect(html).toContain("learning_objectives");
    expect(html).toContain("git-for-developers-20260827184744");
  });
});
