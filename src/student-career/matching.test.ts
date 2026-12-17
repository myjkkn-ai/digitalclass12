import { describe, expect, it } from "vitest";
import { matchCareerSkills } from "./matching";

describe("transparent career skill matching", () => {
  it("averages each required skill, treating absent skills as zero and naming the gaps", () => {
    expect(matchCareerSkills([{ name: " python ", level: 80 }], ["Python", "SQL"])).toEqual({
      matchScore: 40,
      matchedSkills: ["Python"],
      missingSkills: ["SQL"],
      matchCategory: "Build more skills",
    });
  });

  it("assigns the requested match bands at their boundaries", () => {
    expect(matchCareerSkills([{ name: "A", level: 85 }], ["A"]).matchCategory).toBe("Excellent match");
    expect(matchCareerSkills([{ name: "A", level: 70 }], ["A"]).matchCategory).toBe("Good match");
    expect(matchCareerSkills([{ name: "A", level: 50 }], ["A"]).matchCategory).toBe("Potential match");
  });

  it("handles careers with no listed skill requirements", () => {
    expect(matchCareerSkills([], [])).toMatchObject({ matchScore: 0, matchCategory: "No requirements listed" });
  });
});