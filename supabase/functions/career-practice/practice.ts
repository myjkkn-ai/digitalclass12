import { z } from "npm:zod@4.6.6";

export const CareerPracticeFeedbackSchema = z.object({
  summary: z.string().trim().min(1).max(900),
  dimensions: z.array(z.object({
    label: z.string().trim().min(1).max(80),
    score: z.number().int().min(0).max(100),
    note: z.string().trim().min(1).max(400),
  }).strict()).length(4),
  strengths: z.array(z.string().trim().min(1).max(400)).min(1).max(4),
  nextSteps: z.array(z.string().trim().min(1).max(400)).min(1).max(4),
}).strict();

export type CareerPracticeFeedback = z.infer<typeof CareerPracticeFeedbackSchema> & { scorePercent: number };

export const careerPracticeFeedbackJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    dimensions: {
      type: "array",
      minItems: 4,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string" },
          score: { type: "integer", minimum: 0, maximum: 100 },
          note: { type: "string" },
        },
        required: ["label", "score", "note"],
      },
    },
    strengths: { type: "array", minItems: 1, maxItems: 4, items: { type: "string" } },
    nextSteps: { type: "array", minItems: 1, maxItems: 4, items: { type: "string" } },
  },
  required: ["summary", "dimensions", "strengths", "nextSteps"],
} as const;

export function averageDimensionScore(scores: number[]) {
  if (scores.length !== 4 || scores.some((score) => !Number.isInteger(score) || score < 0 || score > 100)) {
    throw new RangeError("A practice score needs four whole-number rubric scores from 0 to 100.");
  }
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}

export function withPracticeScore(feedback: z.infer<typeof CareerPracticeFeedbackSchema>): CareerPracticeFeedback {
  return {
    ...feedback,
    scorePercent: averageDimensionScore(feedback.dimensions.map(({ score }) => score)),
  };
}