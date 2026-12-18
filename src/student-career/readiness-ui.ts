import { z } from "zod";

const ReadinessDimensionSchema = z.object({
  key: z.string(),
  label: z.string(),
  score: z.number().int().min(0).max(100),
  evidence: z.string(),
  source: z.enum(["self-reported", "server-scored", "practice", "profile-records"]),
}).strict();

export const ReadinessResponseSchema = z.object({
  snapshot: z.object({
    score: z.number().int().min(0).max(100).nullable(),
    assessedCategories: z.number().int().min(0).max(7),
    totalCategories: z.literal(7),
    dimensions: z.array(ReadinessDimensionSchema).max(7),
    missingCategories: z.array(z.string()).max(7),
  }).strict(),
  explanation: z.object({
    summary: z.string(),
    nextSteps: z.array(z.string()).min(3).max(5),
    caveat: z.string(),
  }).strict(),
}).strict();

export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;