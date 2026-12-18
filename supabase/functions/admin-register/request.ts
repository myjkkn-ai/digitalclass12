import { z } from "npm:zod@4.6.6";

const adminInviteRequestSchema = z.object({
  email: z.string().trim().email().max(254),
}).strict();

export type AdminInviteRequest = { email: string };

export function parseAdminInviteRequest(value: unknown): AdminInviteRequest | null {
  const parsed = adminInviteRequestSchema.safeParse(value);
  if (!parsed.success) return null;
  return { email: parsed.data.email.toLowerCase() };
}

export function isPendingApproval(approval: { status: string } | null | undefined): boolean {
  return approval?.status === "pending";
}

export function canSendAdminInvite(input: {
  userId: string | null;
  isAdmin: boolean;
  approval: { status: string } | null | undefined;
}): boolean {
  return Boolean(input.userId) && input.isAdmin && isPendingApproval(input.approval);
}