import { z } from "npm:zod@4.6.6";

const phoneSchema = z.string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^\+?[0-9][0-9 ()-]*$/)
  .refine((value) => {
    const digitCount = value.replace(/\D/g, "").length;
    return digitCount >= 7 && digitCount <= 15;
  }, "Mobile number must contain 7 to 15 digits.");

const statusSchema = z.object({ action: z.literal("status") }).strict();

const completionSchema = z.object({
  action: z.literal("complete"),
  fullName: z.string().trim().min(2).max(100),
  phoneNumber: phoneSchema,
  password: z.string().min(8).max(128),
  confirmation: z.string().min(8).max(128),
}).strict().superRefine((value, context) => {
  if (value.password !== value.confirmation) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmation"], message: "Passwords do not match." });
  }
});

export type AdminInvitationCompletion = z.infer<typeof completionSchema>;

export function parseInvitationAction(value: unknown): "status" | null {
  return statusSchema.safeParse(value).success ? "status" : null;
}

export function parseInvitationCompletion(value: unknown): AdminInvitationCompletion | null {
  const parsed = completionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function isValidInvitation(input: {
  sessionEmail: string | null | undefined;
  confirmed: boolean;
  invitationEmail: string | null | undefined;
  status: string | null | undefined;
  invitedAt: string | null | undefined;
}) {
  return Boolean(
    input.confirmed &&
    input.sessionEmail &&
    input.invitationEmail &&
    input.sessionEmail.trim().toLowerCase() === input.invitationEmail.trim().toLowerCase() &&
    input.status === "invited" &&
    input.invitedAt,
  );
}