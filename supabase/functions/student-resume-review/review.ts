import { z } from "npm:zod@4.6.6";

const AtsCheckSchema = z.object({
  label: z.string().max(120),
  passed: z.boolean(),
  detail: z.string().max(500),
}).strict();

const JobAlignmentSchema = z.object({
  matchSummary: z.string().max(1000),
  matchedRequirements: z.array(z.string().max(400)).max(8),
  gaps: z.array(z.string().max(400)).max(8),
  tailoredSummary: z.string().max(1200),
  suggestedBullets: z.array(z.string().max(700)).max(6),
}).strict();

export const ResumeReviewModelSchema = z.object({
  overall: z.string().max(1200),
  strengths: z.array(z.string().max(500)).max(6),
  improvements: z.array(z.string().max(500)).max(8),
  evidenceGaps: z.array(z.string().max(500)).max(8),
  suggestedBullets: z.array(z.string().max(700)).max(6),
  atsChecks: z.array(AtsCheckSchema).length(6),
  jobAlignment: JobAlignmentSchema.nullable(),
}).strict();

export const resumeReviewJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    overall: { type: "string" },
    strengths: { type: "array", items: { type: "string" }, maxItems: 6 },
    improvements: { type: "array", items: { type: "string" }, maxItems: 8 },
    evidenceGaps: { type: "array", items: { type: "string" }, maxItems: 8 },
    suggestedBullets: { type: "array", items: { type: "string" }, maxItems: 6 },
    atsChecks: {
      type: "array",
      minItems: 6,
      maxItems: 6,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string" },
          passed: { type: "boolean" },
          detail: { type: "string" },
        },
        required: ["label", "passed", "detail"],
      },
    },
    jobAlignment: {
      anyOf: [
        {
          type: "object",
          additionalProperties: false,
          properties: {
            matchSummary: { type: "string" },
            matchedRequirements: { type: "array", items: { type: "string" }, maxItems: 8 },
            gaps: { type: "array", items: { type: "string" }, maxItems: 8 },
            tailoredSummary: { type: "string" },
            suggestedBullets: { type: "array", items: { type: "string" }, maxItems: 6 },
          },
          required: ["matchSummary", "matchedRequirements", "gaps", "tailoredSummary", "suggestedBullets"],
        },
        { type: "null" },
      ],
    },
  },
  required: ["overall", "strengths", "improvements", "evidenceGaps", "suggestedBullets", "atsChecks", "jobAlignment"],
} as const;

export type ResumeReviewModel = z.infer<typeof ResumeReviewModelSchema>;

export function calculateAtsChecklistScore(checks: { passed: boolean }[]) {
  if (checks.length !== 6) throw new RangeError("The checklist score requires six review items.");
  return Math.round((checks.filter(({ passed }) => passed).length / checks.length) * 100);
}

export function buildSavedResumeReview(
  review: ResumeReviewModel,
  job: { id: string; title: string; company_name: string } | null,
) {
  return {
    ...review,
    atsChecklistScore: calculateAtsChecklistScore(review.atsChecks),
    jobTarget: job ? { id: job.id, title: job.title, companyName: job.company_name } : null,
  };
}