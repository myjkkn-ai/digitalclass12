import { describe, expect, it } from "vitest";
import { assessmentEvidenceForSkills, matchCareerSkills, rankCareerRecommendations } from "./matching";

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

  it("matches only directly named assessment topics to job requirements", () => {
    const answer = { topic: "Python basics", question_prompt: "What does len do in Python?", selected_answer: "5", correct_answer: "5", is_correct: true };
    expect(assessmentEvidenceForSkills(["Python", "SQL"], [answer])).toEqual([{ ...answer, matchedSkills: ["Python"] }]);
    expect(assessmentEvidenceForSkills(["JS"], [answer])).toEqual([]);
  });

  it("uses a student's opted-in location as a tie-breaker after skill fit", () => {
    const recommendations = [
      { job: { title: "Remote title" }, locationMatch: false, match: { matchScore: 80, matchedSkills: [], missingSkills: [], matchCategory: "Good match" }, assessmentEvidence: [] },
      { job: { title: "Local title" }, locationMatch: true, match: { matchScore: 80, matchedSkills: [], missingSkills: [], matchCategory: "Good match" }, assessmentEvidence: [] },
      { job: { title: "Higher skill fit" }, locationMatch: false, match: { matchScore: 90, matchedSkills: [], missingSkills: [], matchCategory: "Excellent match" }, assessmentEvidence: [] },
    ];
    expect(rankCareerRecommendations(recommendations).map(({ job }) => job.title)).toEqual(["Higher skill fit", "Local title", "Remote title"]);
  });
});