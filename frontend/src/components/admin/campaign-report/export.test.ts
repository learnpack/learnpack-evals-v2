import { describe, expect, it } from "vitest";
import type {
  CampaignReport,
  CampaignReportContent,
  CampaignReportItem,
  IndividualEvaluation,
} from "@/lib/api/types";
import {
  assessorCodes,
  courseRows,
  exportFiles,
  scaleRows,
  type ExportPart,
} from "@/components/admin/campaign-report/export";
import type { ExportFile } from "@/lib/csv";

const ALICE = "bbbbbbbb-0000-0000-0000-000000000000";
const BRUNO = "aaaaaaaa-0000-0000-0000-000000000000";

function item(quality_id: string, order: number, required_data: string[] = []): CampaignReportItem {
  return {
    quality_id,
    order,
    dimension: "objectives-quality",
    prompt: `Statement ${order}.`,
    guidance: "Agree if it does.\nDisagree if it does not.",
    anchor_low: "Strongly disagree",
    anchor_high: "Strongly agree",
    required_data,
    summary: {} as CampaignReportItem["summary"],
  };
}

function evaluation(assessor_id: string, name: string, score: number | null): IndividualEvaluation {
  return {
    evaluation_id: `eval-${assessor_id}`,
    assessor_id,
    assessor_name: name,
    submitted_at: "2026-11-30T10:00:00+00:00",
    scores: [
      { quality_id: "objectives-observable", score, comment: `Signed, ${name}`, derived: false },
      // A derived row may carry a number nobody judged (ADR-0053): the 1 of a course that
      // could have declared the datum and did not.
      { quality_id: "objectives-aligned", score: 1, comment: null, derived: true },
    ],
  };
}

function course(external_id: string, evaluations: IndividualEvaluation[]): CampaignReportContent {
  return {
    content_id: `content-${external_id}`,
    external_id,
    title: `Course ${external_id}`,
    submitted_count: evaluations.length,
    required: 2,
    completed: evaluations.length >= 2,
    disagreement: { mean_abs_diff: null, max_abs_diff: null, contested_items: 0 },
    evaluations,
  };
}

const REPORT: CampaignReport = {
  campaign_id: "campaign-1",
  name: "First SME round",
  description: null,
  status: "closed",
  dataset_version_id: null,
  instrument: {
    instrument_version_id: "learnpack-pedagogical@2.0.0",
    name: "LearnPack Pedagogical Rubric",
    version: "2.0.0",
    response_format: "likert",
    scale_min: 1,
    scale_max: 5,
  },
  quorum: {} as CampaignReport["quorum"],
  items: [item("objectives-aligned", 2, ["learning_objectives"]), item("objectives-observable", 1)],
  contents: [
    course("both", [
      evaluation(ALICE, "alice@example.org", 4),
      evaluation(BRUNO, "Bruno Díaz", null),
    ]),
    course("only-alice", [evaluation(ALICE, "alice@example.org", 2)]),
    course("nobody", []),
  ],
};

const ALL: ReadonlySet<ExportPart> = new Set(["answers", "courses", "items", "scale", "readme"]);
const TODAY = new Date("2026-12-05T12:00:00Z");

/** A file's text: a CSV or README as written, a workbook's XML as stored — readable here
 *  because the workbook's zip stores its parts uncompressed. */
function text({ content }: ExportFile): string {
  return typeof content === "string" ? content : new TextDecoder().decode(content);
}

/** The tabs of a workbook, in order. */
function sheetNames(file: ExportFile): string[] {
  return [...text(file).matchAll(/<sheet name="([^"]+)"/g)].map((match) => match[1]);
}

function file(part: string) {
  const found = exportFiles(REPORT, ALL, { today: TODAY }).find((f) => f.filename.includes(`-${part}.`));
  if (!found) throw new Error(`no ${part} file`);
  return text(found).split("\r\n");
}

describe("the campaign's files, for somebody outside the console", () => {
  it("carry no name, email or account id of an expert", () => {
    const everything = exportFiles(REPORT, ALL, { today: TODAY })
      .map(text)
      .join("\n");
    // Comments are the experts' own words and travel as written — the screen says so.
    const withoutComments = everything.replaceAll(/Signed, [^"]+/g, "");
    for (const leak of ["alice@example.org", "Bruno Díaz", ALICE, BRUNO]) {
      expect(withoutComments).not.toContain(leak);
    }
  });

  it("give each expert one code, by the order of their ids, stable between downloads", () => {
    expect(assessorCodes(REPORT)).toEqual(
      new Map([
        [BRUNO, "A01"],
        [ALICE, "A02"],
      ]),
    );
    const answers = file("answers").slice(1);
    const alice = answers.filter((row) => row.includes('"A02"'));
    expect(alice.map((row) => row.split(",")[1])).toEqual([
      '"both"',
      '"both"',
      '"only-alice"',
      '"only-alice"',
    ]);
  });

  it("list every course, the ones nobody rated included", () => {
    expect(courseRows(REPORT)).toEqual([
      ["First SME round", "both", "Course both", 2, 2, "yes"],
      ["First SME round", "only-alice", "Course only-alice", 1, 2, "no"],
      ["First SME round", "nobody", "Course nobody", 0, 2, "no"],
    ]);
  });

  it("put the statement beside the id, and spell out the three empties", () => {
    const answers = file("answers");
    expect(answers[0]).toBe(
      '"campaign","course_external_id","course_title","assessor","submitted_at","item",' +
        '"item_dimension","item_prompt","score","state","comment"',
    );
    expect(answers[1]).toContain('"objectives-observable","objectives-quality","Statement 1.","4","answered"');
    expect(answers.some((row) => row.includes('"","abstained"'))).toBe(true);
    expect(answers.some((row) => row.includes('"","not asked"'))).toBe(true);
  });

  it("never put a number nobody judged in the score column", () => {
    const notAsked = file("answers").filter((row) => row.includes('"not asked"'));
    expect(notAsked.length).toBeGreaterThan(0);
    for (const row of notAsked) expect(row).toContain('"","not asked"');
  });

  it("describe each item in the form's order, guidance on one line", () => {
    expect(file("items").slice(1)).toEqual([
      '"objectives-observable","1","objectives-quality","Statement 1.","Agree if it does. Disagree if it does not.","Strongly disagree","Strongly agree",""',
      '"objectives-aligned","2","objectives-quality","Statement 2.","Agree if it does. Disagree if it does not.","Strongly disagree","Strongly agree","learning_objectives"',
    ]);
  });

  it("name every point of a Likert scale the way the form did, and the way out of it", () => {
    expect(scaleRows(REPORT)).toEqual([
      [1, "Strongly disagree"],
      [2, "Disagree"],
      [3, "Neither"],
      [4, "Agree"],
      [5, "Strongly agree"],
      ["", "I couldn't see enough of this course to judge this"],
    ]);
  });

  it("name only the ends of a numeric scale, and admit when items disagree on them", () => {
    const numeric: CampaignReport = {
      ...REPORT,
      instrument: { ...REPORT.instrument, response_format: "numeric", scale_max: 3 },
      items: [REPORT.items[0], { ...REPORT.items[1], anchor_high: "Always" }],
    };
    expect(scaleRows(numeric).slice(0, 3)).toEqual([
      [1, "Strongly disagree"],
      [2, ""],
      [3, "(differs by item)"],
    ]);
  });

  it("are the files chosen, named to sort together, the README always the same", () => {
    const chosen = exportFiles(REPORT, new Set<ExportPart>(["readme", "courses"]), { today: TODAY });
    expect(chosen.map((f) => f.filename)).toEqual([
      "first-sme-round-2026-12-05-courses.csv",
      "first-sme-round-2026-12-05-README.md",
    ]);
    const all = exportFiles(REPORT, ALL, { today: TODAY });
    expect(all.at(-1)?.content).toBe(chosen.at(-1)?.content);
  });

  it("can leave as one workbook, README first, pseudonymized like the files", () => {
    const [workbook, ...rest] = exportFiles(REPORT, ALL, { format: "xlsx", today: TODAY });
    expect(rest).toEqual([]);
    expect(workbook.filename).toBe("first-sme-round-2026-12-05-data.xlsx");
    expect(sheetNames(workbook)).toEqual(["README", "answers", "courses", "items", "scale"]);
    const withoutComments = text(workbook).replaceAll(/Signed, [^<]+/g, "");
    for (const leak of ["alice@example.org", "Bruno Díaz", ALICE, BRUNO]) {
      expect(withoutComments).not.toContain(leak);
    }
    expect(text(workbook)).toContain(">A01<");
  });

  it("leaves the README out of the workbook when it is not chosen", () => {
    const [workbook] = exportFiles(REPORT, new Set<ExportPart>(["items"]), { format: "xlsx" });
    expect(sheetNames(workbook)).toEqual(["items"]);
  });
});
