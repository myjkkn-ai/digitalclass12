import { describe, expect, it } from "vitest";
import { normalizeJobSkills, recruiterJobSchema, recruiterRegistrationSchema } from "./validation";

describe("recruiter registration validation", () => {
  const validRegistration = {
    recruiterName: "Asha Rao",
    email: "Recruiter@Example.com",
    phoneNumber: "+91 98765 43210",
    companyName: "Example Technologies",
    companyWebsite: "https://example.com",
    companyDescription: "A product engineering company.",
    companyLocation: "Chennai, India",
    password: "securepass123",
    confirmPassword: "securepass123",
  };

  it("normalizes the work email and accepts valid company details", () => {
    expect(recruiterRegistrationSchema.parse(validRegistration).email).toBe("recruiter@example.com");
  });

  it("rejects mismatched passwords and insecure company URLs", () => {
    expect(recruiterRegistrationSchema.safeParse({ ...validRegistration, confirmPassword: "different123" }).success).toBe(false);
    expect(recruiterRegistrationSchema.safeParse({ ...validRegistration, companyWebsite: "http://example.com" }).success).toBe(false);
  });
});

describe("recruiter job validation", () => {
  const validJob = {
    title: "Junior Data Analyst",
    jobType: "full_time" as const,
    location: "Chennai",
    country: "India",
    isRemote: false,
    minimumExperience: "0–1 years",
    qualification: "Bachelor's degree or equivalent experience",
    salaryText: "As discussed",
    requiredSkills: "SQL, Excel, SQL",
    description: "Work with the analytics team to prepare reports, validate datasets, and explain clear findings to internal stakeholders.",
    workAuthorization: "Must be authorized to work in India",
    visaSponsorship: "Not specified",
    relocationAvailable: "unknown" as const,
  };

  it("requires a location unless the role is remote", () => {
    expect(recruiterJobSchema.safeParse({ ...validJob, location: "" }).success).toBe(false);
    expect(recruiterJobSchema.safeParse({ ...validJob, location: "", isRemote: true }).success).toBe(true);
  });

  it("normalizes a comma-separated skills list", () => {
    expect(normalizeJobSkills("SQL, Excel, SQL")).toEqual(["SQL", "Excel"]);
  });
});