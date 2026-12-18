import { z } from "zod";

const mobileNumberSchema = z.string()
  .trim()
  .min(1, "Enter your mobile number.")
  .max(40, "Mobile number must be 40 characters or fewer.")
  .regex(/^\+?[0-9][0-9 ()-]*$/, "Enter a valid mobile number.")
  .refine((value) => {
    const digitCount = value.replace(/\D/g, "").length;
    return digitCount >= 7 && digitCount <= 15;
  }, "Mobile number must contain 7 to 15 digits.");

const fullNameSchema = z.string().trim().min(2, "Enter your full name using 2 to 100 characters.").max(100, "Enter your full name using 2 to 100 characters.");
const passwordSchema = z.string().min(8, "Password must be at least 8 characters.").max(128, "Password must be 128 characters or fewer.");
const confirmationSchema = z.string().min(8, "Confirm your password.").max(128, "Password must be 128 characters or fewer.");

function requireMatchingPasswords(values: { password: string; confirmation: string }, context: z.RefinementCtx) {
  if (values.password !== values.confirmation) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmation"], message: "The passwords do not match." });
  }
}

export const adminSetupSchema = z.object({
  fullName: fullNameSchema,
  phoneNumber: mobileNumberSchema,
  password: passwordSchema,
  confirmation: confirmationSchema,
}).superRefine(requireMatchingPasswords);

export const firstAdminRegistrationSchema = z.object({
  fullName: fullNameSchema,
  email: z.string().trim().email("Enter a valid email address.").max(254, "Email address is too long.").transform((value) => value.toLowerCase()),
  phoneNumber: mobileNumberSchema,
  password: passwordSchema,
  confirmation: confirmationSchema,
  setupCode: z.string().trim().min(1, "Enter the one-time setup code.").max(256, "The setup code is invalid."),
}).superRefine(requireMatchingPasswords);

export function normalizeAdminPhone(value: string) {
  return value.trim().replace(/[\s().-]/g, "");
}