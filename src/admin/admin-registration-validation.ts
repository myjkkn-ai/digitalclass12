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

export const adminSetupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name using 2 to 100 characters.").max(100, "Enter your full name using 2 to 100 characters."),
  phoneNumber: mobileNumberSchema,
  password: z.string().min(8, "Password must be at least 8 characters.").max(128, "Password must be 128 characters or fewer."),
  confirmation: z.string().min(8, "Confirm your password.").max(128, "Password must be 128 characters or fewer."),
}).superRefine((values, context) => {
  if (values.password !== values.confirmation) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmation"], message: "The passwords do not match." });
  }
});

export function normalizeAdminPhone(value: string) {
  return value.trim().replace(/[\s().-]/g, "");
}