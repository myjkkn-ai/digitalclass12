import { describe, expect, it } from "vitest";
import { careerProfileSchema, studentSkillSchema } from "./validation";

const validProfile = {
  displayName: "Ari Student", phoneNumber: "+91 98765 43210", dateOfBirth: "2004-01-15", gender: "Female",
  collegeName: "Example College", degree: "B.Sc", department: "Computer Science", graduationYear: "2027",
  currentSemester: "V", gpaValue: "8.1",
  currentLocation: "Erode, Tamil Nadu", careerObjective: "Start as a software developer", linkedinUrl: "https://linkedin.com/in/ari",
  careerInterests: "Software Development", preferredLocations: "Chennai, Bengaluru",
  locationRecommendationsEnabled: false,
};

describe("career profile validation", () => {
  it("accepts the allowed gender choices, Roman-numeral semester, and CGPA", () => {
    expect(careerProfileSchema.safeParse(validProfile).success).toBe(true);
    expect(careerProfileSchema.safeParse({ ...validProfile, currentSemester: "Completed" }).success).toBe(true);
    expect(careerProfileSchema.safeParse({ ...validProfile, collegeName: "C".repeat(249) }).success).toBe(true);
  });

  it("rejects unsupported gender or semester values, a CGPA above 10, and retired fields", () => {
    expect(careerProfileSchema.safeParse({ ...validProfile, gender: "Prefer not to say" }).success).toBe(false);
    expect(careerProfileSchema.safeParse({ ...validProfile, currentSemester: "XI" }).success).toBe(false);
    expect(careerProfileSchema.safeParse({ ...validProfile, gpaValue: "10.1" }).success).toBe(false);
    expect(careerProfileSchema.safeParse({ ...validProfile, backlogs: "0" }).success).toBe(false);
  });

  it("rejects a future birth date and malformed LinkedIn link", () => {
    const result = careerProfileSchema.safeParse({ ...validProfile, dateOfBirth: "2999-01-01", linkedinUrl: "profile" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map((issue) => issue.path[0])).toEqual(expect.arrayContaining(["dateOfBirth", "linkedinUrl"]));
  });

  it("keeps self-assessed skill ratings within 0–100 and validates optional experience", () => {
    expect(studentSkillSchema.safeParse({ skillName: "Python", category: "technical", selfAssessedPercentage: 80, yearsExperience: "2.5" }).success).toBe(true);
    expect(studentSkillSchema.safeParse({ skillName: "Python", category: "technical", selfAssessedPercentage: 101, yearsExperience: "-1" }).success).toBe(false);
  });
});