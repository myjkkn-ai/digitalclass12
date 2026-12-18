import { describe, expect, it } from "vitest";
import { departmentOptionsForDegree, genderOptions, normalizeGender, normalizeSemester, semesterOptions } from "./profile-options";

describe("student profile choices", () => {
  it("offers exactly the requested gender and semester choices", () => {
    expect(genderOptions).toEqual(["Male", "Female", "Third Gender"]);
    expect(semesterOptions).toEqual(["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "Completed"]);
  });

  it("normalizes saved gender values to the supported options", () => {
    expect(normalizeGender("woman")).toBe("Female");
    expect(normalizeGender("non-binary")).toBe("Third Gender");
    expect(normalizeGender("prefer not to say")).toBe("");
  });

  it("keeps only supported saved semester labels", () => {
    expect(normalizeSemester("IX")).toBe("IX");
    expect(normalizeSemester("Completed")).toBe("Completed");
    expect(normalizeSemester("11")).toBe("");
  });

  it("shows department suggestions based on degree and a safe fallback for other degrees", () => {
    expect(departmentOptionsForDegree("B.E. / B.Tech.")).toContain("Computer Science and Engineering");
    expect(departmentOptionsForDegree("B.Com.")).toContain("Accounting and Finance");
    expect(departmentOptionsForDegree("Unlisted degree")).toContain("Interdisciplinary Studies");
  });
});