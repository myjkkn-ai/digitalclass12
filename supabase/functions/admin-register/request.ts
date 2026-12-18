import { z } from "npm:zod@4.6.6";

const adminRegistrationRequestSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  confirmPassword: z.string().min(1).max(128),
}).strict().refine((values) => values.password === values.confirmPassword, {
  path: ["confirmPassword"],
  message: "Passwords do not match.",
});

export type AdminRegistrationRequest = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
};

export function parseAdminRegistrationRequest(value: unknown): AdminRegistrationRequest | null {
  const parsed = adminRegistrationRequestSchema.safeParse(value);
  if (!parsed.success) return null;
  return { ...parsed.data, email: parsed.data.email.toLowerCase() };
}

export function isPendingApproval(approval: { status: string } | null | undefined): boolean {
  return approval?.status === "pending";
}