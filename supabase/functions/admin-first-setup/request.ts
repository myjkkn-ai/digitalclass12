import { z } from "npm:zod@4.6.6";

const phoneSchema = z.string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^\+?[0-9][0-9 ()-]*$/)
  .refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return digits >= 7 && digits <= 15;
  });

const registrationSchema = z.object({
  action: z.literal("register"),
  setupCode: z.string().trim().min(1).max(256),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  fullName: z.string().trim().min(2).max(100),
  phoneNumber: phoneSchema,
  password: z.string().min(8).max(128),
  confirmation: z.string().min(8).max(128),
}).strict().superRefine((value, context) => {
  if (value.password !== value.confirmation) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmation"], message: "Passwords do not match." });
  }
});

const statusSchema = z.object({
  action: z.literal("status"),
  setupCode: z.string().trim().min(1).max(256),
}).strict();

export type FirstAdminRegistration = z.infer<typeof registrationSchema>;

export function parseFirstAdminRegistration(value: unknown): FirstAdminRegistration | null {
  const result = registrationSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function parseFirstAdminStatusRequest(value: unknown) {
  const result = statusSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function canOpenFirstAdminSetup(input: {
  adminCount: number;
  bootstrapClaimed: boolean;
  bootstrapReserved: boolean;
  setupCodeConfigured: boolean;
}) {
  return input.adminCount === 0 && !input.bootstrapClaimed && !input.bootstrapReserved && input.setupCodeConfigured;
}

export async function matchesFirstAdminSetupCode(candidate: string, expected: string) {
  const encoder = new TextEncoder();
  const [candidateHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(candidate)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const candidateBytes = new Uint8Array(candidateHash);
  const expectedBytes = new Uint8Array(expectedHash);
  let difference = 0;
  for (let index = 0; index < candidateBytes.length; index += 1) {
    difference |= candidateBytes[index] ^ expectedBytes[index];
  }
  return difference === 0;
}