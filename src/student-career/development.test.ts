import { describe, expect, it } from "vitest";
import { buildRoadmapStepDrafts, learningResourceForSkill, makeResumeContent, projectFormSchema } from "./development";

describe("job-focused learning plans", () => {
  it("creates steps only for missing self-rated skills and excludes listing attributes", () => {
    expect(buildRoadmapStepDrafts(["Python", "SQL", "Remote", "Python"], [
      { skill_name: " python ", self_assessed_percentage: 50 },
    ])).toEqual([
      { position: 1, skillName: "SQL", resourceTitle: "SQLBolt interactive lessons", resourceUrl: "https://sqlbolt.com/", practiceProject: "Create a small portfolio example that demonstrates SQL in a real task." },
    ]);
  });

  it("does not invent a learning link for an unmapped skill", () => {
    expect(learningResourceForSkill("Specialized local certification")).toBeNull();
  });
});

describe("resume snapshots", () => {
  it("uses only saved profile, project, certification, and skill data", () => {
    const content = makeResumeContent({
      profile: {
        display_name: "Ari Student", phone_number: null, current_location: "Erode", linkedin_url: null,
        career_objective: null, college_name: "Example College",
        degree: "B.Sc", department: "Computer Science", graduation_year: 2027, gpa_value: 8.1,
      },
      email: "ari@example.com",
      skills: [{ skill_name: "Python" }],
      projects: [],
      certifications: [],
    });
    expect(content).toMatchObject({ fullName: "Ari Student", email: "ari@example.com", location: "Erode", summary: "", skills: ["Python"] });
    expect(content).not.toHaveProperty("githubUrl");
    expect(content).not.toHaveProperty("portfolioUrl");
    expect(content.education).toEqual(["B.Sc · Computer Science", "Example College · Graduation 2027", "CGPA 8.1"]);
  });

  it("rejects invalid project URLs and reversed project dates", () => {
    expect(projectFormSchema.safeParse({
      title: "Demo", role: "Developer", description: "", technologies: "React", repositoryUrl: "javascript:alert(1)",
      demoUrl: "", startedOn: "2025-05-01", completedOn: "2025-01-01",
    }).success).toBe(false);
  });
});