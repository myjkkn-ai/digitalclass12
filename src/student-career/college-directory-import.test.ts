import { describe, expect, it } from "vitest";
import { hasUncodedCollegeDuplicate, parseAisheCollegeRows } from "./college-directory-import";

describe("AISHE college import parsing", () => {
  it("finds the AISHE header below export title rows and maps official fields", () => {
    const parsed = parseAisheCollegeRows([
      ["ALL COLLEGE"],
      ["(As on Date: 18-12-2026)"],
      ["Aishe Code", "Name", "State", "District", "College Type"],
      ["C-123", "National Arts College", "Tamil Nadu", "Chennai", "Affiliated College"],
    ]);

    expect(parsed.records).toEqual([{
      aishe_code: "C-123",
      name: "National Arts College",
      state: "Tamil Nadu",
      district: "Chennai",
      institution_type: "Affiliated College",
    }]);
  });

  it("skips duplicate codes and incomplete rows without inventing records", () => {
    const parsed = parseAisheCollegeRows([
      ["AISHE Code", "Name", "State", "District", "Institution Type"],
      ["C-1", "First College", "Kerala", "Kochi", "Affiliated College"],
      ["C-1", "Duplicate College", "Kerala", "Kochi", "Affiliated College"],
      ["C-2", "", "Kerala", "Kochi", "Affiliated College"],
    ]);

    expect(parsed.records).toHaveLength(1);
    expect(parsed.duplicateCodes).toBe(1);
    expect(parsed.incompleteRows).toBe(1);
  });

  it("rejects files without the required AISHE columns", () => {
    expect(() => parseAisheCollegeRows([["School", "District"], ["Sample", "Chennai"]])).toThrow(/AISHE college directory/);
  });

  it("blocks an unkeyed exact duplicate without collapsing official records that have distinct AISHE codes", () => {
    const existing = [{ name: "Rural Teachers Training College", state: "Bihar", district: "Nalanda" }];
    expect(hasUncodedCollegeDuplicate({ name: " RURAL  TEACHERS TRAINING COLLEGE ", state: "BIHAR", district: "Nalanda" }, existing)).toBe(true);
    expect(hasUncodedCollegeDuplicate({ name: "Rural Teachers Training College", state: "Bihar", district: "Nalanda", aisheCode: "C-99999" }, existing)).toBe(false);
    expect(hasUncodedCollegeDuplicate({ name: "Rural Teachers Training College", state: "Bihar", district: "Gaya" }, existing)).toBe(false);
  });
});