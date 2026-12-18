import { z } from "zod";

const phoneSchema = z.string().trim().min(7, "Enter a valid contact number.").max(40).refine(
  (value) => {
    const digits = value.replace(/\D/g, "").length;
    return digits >= 7 && digits <= 15 && /^\+?[0-9][0-9 ()-]*$/.test(value);
  },
  "Use a phone number with 7–15 digits.",
);

const optionalHttpsUrl = z.string().trim().max(2048).refine(
  (value) => !value || /^https:\/\//i.test(value),
  "Use a secure https:// website address.",
);

export const recruiterRegistrationSchema = z.object({
  recruiterName: z.string().trim().min(2, "Enter your full name.").max(100),
  email: z.string().trim().email("Enter a valid work email address.").max(254).transform((value) => value.toLowerCase()),
  phoneNumber: phoneSchema,
  companyName: z.string().trim().min(2, "Enter the company name.").max(200),
  companyWebsite: optionalHttpsUrl,
  companyDescription: z.string().trim().max(2000, "Company details must be under 2,000 characters."),
  companyLocation: z.string().trim().max(200),
  password: z.string().min(8, "Use at least 8 characters.").max(128),
  confirmPassword: z.string().min(1, "Confirm your password."),
}).superRefine((values, context) => {
  if (values.password !== values.confirmPassword) {
    context.addIssue({ code: "custom", path: ["confirmPassword"], message: "The passwords do not match." });
  }
});

export const recruiterJobSchema = z.object({
  title: z.string().trim().min(3, "Enter a job title.").max(160),
  jobType: z.enum(["full_time", "part_time", "internship", "contract"]),
  location: z.string().trim().max(160),
  country: z.string().trim().max(100),
  isRemote: z.boolean(),
  minimumExperience: z.string().trim().max(100),
  qualification: z.string().trim().max(300),
  salaryText: z.string().trim().max(160),
  requiredSkills: z.string().trim().max(1000),
  description: z.string().trim().min(50, "Add at least 50 characters describing the role.").max(12000),
  workAuthorization: z.string().trim().max(300),
  visaSponsorship: z.string().trim().max(300),
  relocationAvailable: z.enum(["unknown", "yes", "no"]),
}).superRefine((values, context) => {
  if (!values.location && !values.isRemote) {
    context.addIssue({ code: "custom", path: ["location"], message: "Enter a location or mark this job as remote." });
  }
});

export type RecruiterRegistrationValues = z.infer<typeof recruiterRegistrationSchema>;
export type RecruiterJobValues = z.infer<typeof recruiterJobSchema>;

export function normalizeJobSkills(value: string) {
  return [...new Set(value.split(",").map((skill) => skill.trim()).filter(Boolean))].slice(0, 30);
}