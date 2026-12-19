import { describe, expect, it } from "vitest";
import { buildCareerAssessmentPrompt, careerInterestQuestions, scoreCareerInterest } from "./career-assessment";

describe("career interest assessment", () => {
  it("requires every question and validates every chosen answer", () => {
    expect(() => scoreCareerInterest({})).toThrow("Answer every career question");
    const complete = Object.fromEntries(careerInterestQuestions.map((question) => [question.id, 0]));
    expect(() => scoreCareerInterest({ ...complete, enjoy: 9 })).toThrow("career answers are invalid");
  });

  it("scores all answers and returns stable, usable career-interest rankings", () => {
    const answers = Object.fromEntries(careerInterestQuestions.map((question) => [question.id, 0]));
    const result = scoreCareerInterest(answers);
    expect(result[0]).toMatchObject({ id: "software", score: careerInterestQuestions.length, percent: 100 });
    expect(result.slice(1).every((item) => item.score === 0 && item.percent === 0)).toBe(true);
  });

  it("creates a language-specific prompt from actual selected answers", () => {
    const answers = Object.fromEntries(careerInterestQuestions.map((question) => [question.id, 0]));
    const prompt = buildCareerAssessmentPrompt(answers, "ta");
    expect(prompt).toContain("Write the report in Tamil.");
    expect(prompt).toContain("Build an app or software tool");
    expect(prompt).toContain("not a validated psychometric test");
  });
});