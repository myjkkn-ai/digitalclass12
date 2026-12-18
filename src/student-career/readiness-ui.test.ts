import { describe, expect, it } from "vitest";
import { ReadinessResponseSchema } from "./readiness-ui";

describe("readiness response validation", () => {
  it("accepts a real evidence breakdown with a provisional score", () => {
    const result = ReadinessResponseSchema.safeParse({
      snapshot: {
        score: 72,
        assessedCategories: 3,
        totalCategories: 7,
        dimensions: [
          { key: "skills", label: "Self-rated skills", score: 80, evidence: "Two self-ratings", source: "self-reported" },
          { key: "projects", label: "Project evidence", score: 34, evidence: "One student-entered project", source: "self-reported" },
          { key: "certifications", label: "Certification records", score: 100, evidence: "Three student-entered records", source: "self-reported" },
        ],
        missingCategories: ["practice", "resume"],
      },
      explanation: { summary: "A provisional estimate.", nextSteps: ["Add a resume.", "Take a quiz.", "Practice an interview."], caveat: "Not a hiring result." },
    });
    expect(result.success).toBe(true);
  });

  it("rejects an out-of-range readiness score", () => {
    const result = ReadinessResponseSchema.safeParse({
      snapshot: { score: 101, assessedCategories: 3, totalCategories: 7, dimensions: [], missingCategories: [] },
      explanation: { summary: "x", nextSteps: ["a", "b", "c"], caveat: "x" },
    });
    expect(result.success).toBe(false);
  });
});