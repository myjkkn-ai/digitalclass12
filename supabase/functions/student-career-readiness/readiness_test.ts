import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { calculateReadinessSnapshot } from "./readiness.ts";

Deno.test("readiness score averages only the assessed evidence categories", () => {
  const result = calculateReadinessSnapshot({
    selfReportedSkillScores: [80, 60],
    learningCheckScores: [70],
    practiceScores: [],
    latestResumeContent: null,
    projectCount: 1,
    certificationCount: 0,
    hasCareerGoal: false,
  });
  assertEquals(result.score, 58);
  assertEquals(result.assessedCategories, 3);
  assertEquals(result.missingCategories, ["practice", "resume", "certifications", "career goal"]);
});

Deno.test("readiness stays unavailable until at least three categories have evidence", () => {
  const result = calculateReadinessSnapshot({
    selfReportedSkillScores: [],
    learningCheckScores: [],
    practiceScores: [],
    latestResumeContent: null,
    projectCount: 1,
    certificationCount: 0,
    hasCareerGoal: false,
  });
  assertEquals(result.score, null);
  assertEquals(result.assessedCategories, 1);
});

Deno.test("resume completeness is based on six present sections and clearly labeled", () => {
  const result = calculateReadinessSnapshot({
    selfReportedSkillScores: [90],
    learningCheckScores: [],
    practiceScores: [],
    latestResumeContent: { summary: "Seeking analyst role", education: ["BSc"], skills: ["SQL"], experience: "", projects: [], certifications: [] },
    projectCount: 0,
    certificationCount: 0,
    hasCareerGoal: false,
  });
  assertEquals(result.dimensions.find(({ key }) => key === "resume")?.score, 50);
});