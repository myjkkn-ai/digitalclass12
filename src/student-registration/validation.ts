import { z } from "zod";

export const studentAgeSchema = z.number().int().min(5, "Enter an age from 5 to 120.").max(120, "Enter an age from 5 to 120.");

export const studentRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100, "Your name must be 100 characters or fewer."),
  age: studentAgeSchema,
  email: z.string().trim().email("Enter a valid email address.").max(254, "Email address is too long."),
  password: z.string().min(8, "Use at least 8 characters.").max(128, "Use 128 characters or fewer."),
  confirmPassword: z.string().min(1, "Confirm your password."),
}).refine((values) => values.password === values.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match.",
});

export type StudentRegistrationValues = z.infer<typeof studentRegistrationSchema>;