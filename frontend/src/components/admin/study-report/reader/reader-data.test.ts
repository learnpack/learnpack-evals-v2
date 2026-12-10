import { describe, expect, it } from "vitest";
import {
  ASSESSOR,
  DRAFTS,
  INPUT,
  LOCAL_IDS,
  REPORT,
  V2_COURSE,
} from "@/components/admin/study-report/export-fixture";
import {
  claimTallies,
  courseCounts,
  criterionFailures,
  insufficiencyCauses,
  notApplicableByFormat,
  otherCaveats,
  rankTallies,
  runProblems,
} from "@/components/admin/study-report/reader/reader-data";

// The fixture: a V2 course refuting cl-objectives and insufficient on cl-clarity (a run
// failure), a V1 course for which cl-objectives does not apply and cl-clarity is supported,
// and a V2 course nobody judged.

describe("what a study's documents count", () => {
  it("counts every course of every claim, overall and per package format", () => {
    const [objectives, clarity] = claimTallies(INPUT);
    expect(objectives.claimId).toBe("cl-objectives");
    expect(objectives.total).toEqual({
      supported: 0,
      refuted: 1,
      insufficient: 0,
      not_applicable: 1,
      not_evaluated: 1,
    });
    expect(objectives.byFormat).toEqual([
      {
        format: "LearnpackV1",
        courses: 1,
        counts: { supported: 0, refuted: 0, insufficient: 0, not_applicable: 1, not_evaluated: 0 },
      },
      {
        format: "LearnpackV2",
        courses: 2,
        counts: { supported: 0, refuted: 1, insufficient: 0, not_applicable: 0, not_evaluated: 1 },
      },
    ]);
    expect(clarity.total.supported).toBe(1);
    expect(clarity.causes).toEqual({ execution_error: 1 });
    expect(insufficiencyCauses(claimTallies(INPUT))).toEqual({ execution_error: 1 });
  });

  it("ranks claims for the team one row per claim, however many generator versions", () => {
    const twoGenerators = {
      ...INPUT,
      report: {
        ...REPORT,
        generatorLevel: [
          ...REPORT.generatorLevel,
          { ...REPORT.generatorLevel[0], generatorVersionId: "g5555555-0000", name: null, version: null },
        ],
      },
    };
    const ranked = rankTallies(claimTallies(twoGenerators));
    expect(ranked.map((tally) => tally.claimId)).toEqual(["cl-objectives", "cl-clarity"]);
    expect(JSON.stringify(ranked)).not.toContain("g5555555");
  });

  it("says which claims a format cannot answer, and what the format lacks for them", () => {
    expect(notApplicableByFormat(INPUT)).toEqual([
      {
        format: "LearnpackV1",
        claims: [
          {
            claimId: "cl-objectives",
            statement: "The course states objectives\na learner can observe.",
            courses: 1,
            missingData: ["learning_objectives"],
          },
        ],
      },
    ]);
  });

  it("names courses by their public id, and leaves out one it cannot name", () => {
    const withErrors = {
      ...INPUT,
      report: {
        ...REPORT,
        caveats: {
          ...REPORT.caveats,
          executionErrors: {
            perContent: [
              { contentId: V2_COURSE, count: 1 },
              { contentId: "c0000000-not-in-the-dataset", count: 2 },
            ],
            note: "",
          },
        },
      },
    };
    expect(runProblems(withErrors)).toEqual({
      unjudged: ["git-for-developers-20260827184744"],
      executionErrors: [{ course: "seo-basics-20260827183803", count: 1 }],
    });
  });

  it("gives each failing criterion one example, by the course's public id", () => {
    expect(criterionFailures(INPUT)).toEqual([
      {
        criterionId: "cr-objectives-declared",
        statement: "Objectives are declared.",
        passCondition: "Every objective names\nan observable behaviour.",
        failed: 1,
        assessed: 2,
        example: {
          course: "seo-basics-20260827183803",
          quote: null,
          failureMode: "missing",
          derived: true,
        },
      },
    ]);
  });

  it("counts courses by format and generator, without ids", () => {
    expect(courseCounts(INPUT)).toEqual({
      total: 3,
      judged: 2,
      byFormat: [
        { format: "LearnpackV1", courses: 1, judged: 1 },
        { format: "LearnpackV2", courses: 2, judged: 1 },
      ],
      byGenerator: [{ generator: "learnpack-generator cdf646c", courses: 3 }],
    });
  });

  it("words the other caveats plainly, naming assessors only as name:version", () => {
    expect(otherCaveats(INPUT)).toEqual([]);
    const caveats = otherCaveats({
      report: {
        ...REPORT,
        caveats: {
          ...REPORT.caveats,
          unknownExclusions: { contentIds: [V2_COURSE], note: "" },
          mixedAssessors: {
            assessors: [DRAFTS, { assessorId: ASSESSOR, name: "drafts-hybrid", version: "14" }],
            note: "",
          },
        },
      },
    });
    expect(caveats).toHaveLength(2);
    expect(caveats[1]).toContain("drafts-hybrid:13, drafts-hybrid:14");
    for (const leak of LOCAL_IDS) expect(caveats.join(" ")).not.toContain(leak);
  });
});
