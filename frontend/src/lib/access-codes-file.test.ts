import { describe, expect, it } from "vitest";
import { accessCodesCsv, accessCodesFileName } from "./access-codes-file";

const ISSUED = [
  { assessor_id: "a1", display_name: "PANEL-A-01", code: "LPE-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE" },
  { assessor_id: "a2", display_name: "PANEL-A-02", code: "LPE-FFFFF-GGGGG-HHHHH-JJJJJ-KKKKK" },
];

describe("the file for whoever hands the codes out", () => {
  it("has one row per account, with the one link to hand out", () => {
    expect(accessCodesCsv(ISSUED, "https://evals.example.org")).toBe(
      "account,code,sign_in_url\n" +
        "PANEL-A-01,LPE-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE,https://evals.example.org/enter\n" +
        "PANEL-A-02,LPE-FFFFF-GGGGG-HHHHH-JJJJJ-KKKKK,https://evals.example.org/enter\n",
    );
  });

  it("is named after its batch and its day", () => {
    expect(accessCodesFileName(ISSUED, new Date("2026-12-02T10:00:00Z"))).toBe(
      "access-codes-PANEL-A-2026-12-02.csv",
    );
  });
});
