import { z } from "zod";

const optionalInteger = (min: number, max: number, message: string) => z.string().trim().refine(
  (value) => value === "" || (/^\d+$/.test(value) && Number(value) >= min && Number(value) <= max),
  message,
);

const optionalDecimal = (min: number, max: number, message: string) => z.string().trim().refine(
  (value) => value === "" || (/^\d+(\.\d{1,2})?$/.test(value) && Number(value) >= min && Number(value) <= max),
  message,
);

const optionalUrl = z.string().trim().max(300, "Links must be 300 characters or fewer.").refine((value) => {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}, "Enter a complete link beginning with https://.");

export const careerProfileSchema = z.object({
  displayName: z.string().trim().min(2, "Enter your full name.").max(100, "Name must be 100 characters or fewer."),
  phoneNumber: z.string().trim().max(40, "Phone number is too long."),
  dateOfBirth: z.string().refine((value) => {
    if (!value) return true;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value && value <= new Date().toISOString().slice(0, 10);
  }, "Enter a valid date of birth that is not in the future."),
  gender: z.enum(["Male", "Female", "Third Gender"]).or(z.literal("")),
  collegeName: z.string().trim().max(300, "College name must be 300 characters or fewer."),
  degree: z.string().trim().max(120, "Degree must be 120 characters or fewer."),
  department: z.string().trim().max(160, "Department must be 160 characters or fewer."),
  graduationYear: optionalInteger(1970, 2200, "Enter a valid graduation year."),
  currentSemester: z.enum(["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "Completed"]).or(z.literal("")),
  gpaValue: optionalDecimal(0, 10, "CGPA must be between 0 and 10."),
  currentLocation: z.string().trim().max(200, "Location must be 200 characters or fewer."),
  careerObjective: z.string().trim().max(2000, "Career objective must be 2,000 characters or fewer."),
  linkedinUrl: optionalUrl,
  careerInterests: z.string().trim().max(500, "Career interests are too long."),
  preferredLocations: z.string().trim().max(500, "Preferred locations are too long."),
  locationRecommendationsEnabled: z.boolean(),
}).strict();

export type CareerProfileFormValues = z.infer<typeof careerProfileSchema>;

export const studentSkillSchema = z.object({
  skillName: z.string().trim().min(1, "Enter a skill name.").max(100, "Skill name must be 100 characters or fewer."),
  category: z.enum(["technical", "non_technical", "domain"]),
  selfAssessedPercentage: z.number().int().min(0).max(100),
  yearsExperience: z.string().trim().refine((value) => value === "" || (/^\d+(\.\d)?$/.test(value) && Number(value) >= 0 && Number(value) <= 80), "Experience must be from 0 to 80 years."),
});

export type StudentSkillFormValues = z.infer<typeof studentSkillSchema>;