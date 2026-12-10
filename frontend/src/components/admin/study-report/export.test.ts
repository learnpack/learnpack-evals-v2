import { describe, expect, it } from "vitest";
import {
  assessorName,
  StudyNotExportable,
  studyExportFiles,
  type StudyExportInput,
  type StudyExportPart,
} from "@/components/admin/study-report/export";
import { STUDY_EXPORT_README } from "@/components/admin/study-report/export-readme";
import type { ExportFile } from "@/lib/csv";
import {
  ASSESSOR,
  DRAFTS,
  INPUT,
  INSTRUMENT,
  LOCAL_IDS,
  OUTCOMES,
  V1_COURSE,
} from "@/components/admin/study-report/export-fixture";

const ALL: ReadonlySet<StudyExportPart> = new Set([
  "courses",
  "claims",
  "criteria",
  "claim-definitions",
  "criterion-definitions",
  "readme",
]);
const TODAY = new Date("2026-12-10T12:00:00Z");

/** A file's text: a CSV or README as written, a workbook's XML as stored — readable here
 *  because the workbook's zip stores its parts uncompressed. */
function text({ content }: ExportFile): string {
  return typeof content === "string" ? content : new TextDecoder().decode(content);
}

/** The tabs of a workbook, in order. */
function sheetNames(file: ExportFile): string[] {
  return [...text(file).matchAll(/<sheet name="([^"]+)"/g)].map((match) => match[1]);
}

function file(part: string, input: StudyExportInput = INPUT) {
  const found = studyExportFiles(input, ALL, { today: TODAY }).find((f) => f.filename.endsWith(`-${part}.csv`));
  if (!found) throw new Error(`no ${part} file`);
  return text(found).split("\r\n");
}

describe("a study's files, for somebody outside the console", () => {
  it("are refused unless the study is signed off and read through its frozen record", () => {
    const current = { ...INPUT, outcomes: { ...OUTCOMES, judgmentBasis: { basis: "current" as const, note: "" } } };
    expect(() => studyExportFiles(current, ALL, { today: TODAY })).toThrow(StudyNotExportable);

    const rejudged = {
      ...INPUT,
      outcomes: {
        ...OUTCOMES,
        contents: OUTCOMES.contents.map((c) =>
          c.contentId === V1_COURSE ? { ...c, judgmentId: "j-later-0000" } : c,
        ),
      },
    };
    expect(() => studyExportFiles(rejudged, ALL, { today: TODAY })).toThrow(/did not record/);

    const otherInstrument = { ...INPUT, instrument: { ...INSTRUMENT, instrument_version_id: "course-drafts-qa-v9" } };
    expect(() => studyExportFiles(otherInstrument, ALL, { today: TODAY })).toThrow(StudyNotExportable);
  });

  it("carry no person and none of this database's ids", () => {
    const everything = studyExportFiles(INPUT, ALL, { today: TODAY })
      .map(text)
      .join("\n");
    for (const leak of LOCAL_IDS) expect(everything).not.toContain(leak);
  });

  it("list every course of the dataset, judged or not, with what judged it", () => {
    expect(file("courses")).toEqual([
      '"study","course_external_id","course_title","package_format","generator","generator_version","instrument_version","assessor","judged","derived_at","signed_off_at"',
      '"SME round, automated","seo-basics-20260827183803","SEO and GEO","LearnpackV2","learnpack-generator","cdf646c","course-drafts-qa-v10","drafts-hybrid:13","yes","2026-12-09T20:00:00Z","2026-12-10T10:00:00Z"',
      '"SME round, automated","html-fundamentals","HTML Fundamentals","LearnpackV1","learnpack-generator","cdf646c","course-drafts-qa-v10","drafts-hybrid:13","yes","2026-12-09T21:00:00Z","2026-12-10T10:00:00Z"',
      '"SME round, automated","git-for-developers-20260827184744","","LearnpackV2","learnpack-generator","cdf646c","course-drafts-qa-v10","","no","","2026-12-10T10:00:00Z"',
    ]);
  });

  it("give the whole claim grid, naming why a cell has no verdict", () => {
    const rows = file("claims");
    expect(rows[0]).toBe(
      '"course_external_id","claim","quality","status","insufficiency_cause","criteria_pass","criteria_fail","criteria_no_evidence","criteria_not_applicable","criteria_not_assessed","criteria_execution_error"',
    );
    expect(rows.slice(1)).toEqual([
      '"seo-basics-20260827183803","cl-objectives","objectives-observable","refuted","","0","1","0","0","0","0"',
      '"seo-basics-20260827183803","cl-clarity","clarity","insufficient","execution_error","0","0","0","0","0","1"',
      // Excluded by its judgment: every criterion under it is not_applicable on a V1 course.
      '"html-fundamentals","cl-objectives","objectives-observable","not_applicable","","","","","","",""',
      '"html-fundamentals","cl-clarity","clarity","supported","","1","0","0","0","0","0"',
      '"git-for-developers-20260827184744","cl-objectives","objectives-observable","not_evaluated","","","","","","",""',
      '"git-for-developers-20260827184744","cl-clarity","clarity","not_evaluated","","","","","","",""',
    ]);
  });

  it("give each judged criterion with its passage on one line and its cause when it has none", () => {
    expect(file("criteria").slice(1)).toEqual([
      // A fail derived from absence: no passage to quote.
      '"seo-basics-20260827183803","cr-objectives-declared","cl-objectives","fail","yes","","","missing","",""',
      '"seo-basics-20260827183803","cr-explains-first","cl-clarity","execution_error","yes","","","","","transport"',
      '"html-fundamentals","cr-objectives-declared","cl-objectives","not_applicable","yes","","","","",""',
      '"html-fundamentals","cr-explains-first","cl-clarity","pass","no","First we see what a tag is.","{""lesson"":""01-intro"",""line"":3}","","Explains, then asks.",""',
    ]);
  });

  it("define claims by the quality and dimension frozen with the instrument version", () => {
    expect(file("claim-definitions").slice(1)).toEqual([
      '"cl-objectives","The course states objectives a learner can observe.","objectives-observable","Observable objectives","alignment"',
      '"cl-clarity","Lessons explain before they ask.","clarity","Clarity","presentation"',
    ]);
    expect(file("criterion-definitions").slice(1)).toEqual([
      '"cr-objectives-declared","Objectives are declared.","Every objective names an observable behaviour.","vague; missing","cl-objectives","learning_objectives","fail"',
      '"cr-explains-first","","Each exercise follows its explanation.","","cl-clarity","","no_evidence"',
    ]);
  });

  it("name an assessor only as name:version, never by its id", () => {
    expect(assessorName(DRAFTS)).toBe("drafts-hybrid:13");
    expect(assessorName({ assessorId: ASSESSOR, name: null, version: null })).toBe("");
    expect(assessorName(null)).toBe("");
  });

  it("are named after the study and the day, with the same README every time", () => {
    const files = studyExportFiles(INPUT, ALL, { today: TODAY });
    expect(files.map((f) => f.filename)).toEqual([
      "sme-round-automated-2026-12-10-courses.csv",
      "sme-round-automated-2026-12-10-claims.csv",
      "sme-round-automated-2026-12-10-criteria.csv",
      "sme-round-automated-2026-12-10-claim-definitions.csv",
      "sme-round-automated-2026-12-10-criterion-definitions.csv",
      "sme-round-automated-2026-12-10-README.md",
    ]);
    expect(files.at(-1)?.content).toBe(STUDY_EXPORT_README);
    expect(studyExportFiles(INPUT, new Set(["claims"]), { today: TODAY }).map((f) => f.filename)).toEqual([
      "sme-round-automated-2026-12-10-claims.csv",
    ]);
  });

  it("can leave as one workbook, README first, under the same rules", () => {
    const [workbook, ...rest] = studyExportFiles(INPUT, ALL, { format: "xlsx", today: TODAY });
    expect(rest).toEqual([]);
    expect(workbook.filename).toBe("sme-round-automated-2026-12-10-data.xlsx");
    expect(sheetNames(workbook)).toEqual([
      "README",
      "courses",
      "claims",
      "criteria",
      "claim-definitions",
      "criterion-definitions",
    ]);
    for (const leak of LOCAL_IDS) expect(text(workbook)).not.toContain(leak);

    const current = { ...INPUT, outcomes: { ...OUTCOMES, judgmentBasis: { basis: "current" as const, note: "" } } };
    expect(() => studyExportFiles(current, ALL, { format: "xlsx" })).toThrow(StudyNotExportable);
  });
});
