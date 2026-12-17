import { describe, expect, it } from "vitest";
import { careerProfileSchema, studentSkillSchema } from "./validation";

const validProfile = {
  displayName: "Ari Student", phoneNumber: "+91 98765 43210", dateOfBirth: "2004-01-15", gender: "",
  collegeName: "Example College", degree: "B.Sc", department: "Computer Science", graduationYear: "2027",
  currentAcademicYear: "3", currentSemester: "5", gpaValue: "8.1", gpaScale: "10", percentage: "", backlogs: "0",
  currentLocation: "Erode, Tamil Nadu", careerObjective: "Start as a software developer", linkedinUrl: "https://linkedin.com/in/ari",
  githubUrl: "", portfolioUrl: "", careerInterests: "Software Development", preferredLocations: "Chennai, Bengaluru",
  locationRecommendationsEnabled: false,
};

describe("career profile validation", () => {
  it("accepts optional profile details and a GPA with its grading scale", () => {
    expect(careerProfileSchema.safeParse(validProfile).success).toBe(true);
  });

  it("rejects a future birth date, malformed link, and GPA above its scale", () => {
    const result = careerProfileSchema.safeParse({ ...validProfile, dateOfBirth: "2999-01-01", linkedinUrl: "profile", gpaValue: "11" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map((issue) => issue.path[0])).toEqual(expect.arrayContaining(["dateOfBirth", "linkedinUrl", "gpaValue"]));
  });

  it("keeps self-assessed skill ratings within 0–100 and validates optional experience", () => {
    expect(studentSkillSchema.safeParse({ skillName: "Python", category: "technical", selfAssessedPercentage: 80, yearsExperience: "2.5" }).success).toBe(true);
    expect(studentSkillSchema.safeParse({ skillName: "Python", category: "technical", selfAssessedPercentage: 101, yearsExperience: "-1" }).success).toBe(false);
  });
});