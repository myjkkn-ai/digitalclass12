import { describe, expect, it } from "vitest";
import { gradeAssessment } from "../../supabase/functions/student-skill-assessment/scoring";

const questions = [
  { id: "q1", correctIndex: 0, topic: "SQL" },
  { id: "q2", correctIndex: 2, topic: "Python" },
  { id: "q3", correctIndex: 1, topic: "Web" },
];

describe("verified assessment scoring", () => {
  it("scores answers on the server without trusting a submitted percentage", () => {
    expect(gradeAssessment(questions, { q1: 0, q2: 1, q3: 1 })).toEqual({
      correctCount: 2,
      questionCount: 3,
      scorePercent: 67,
      strengths: ["SQL", "Web"],
      improvementAreas: ["Python"],
      answerResults: [
        { questionId: "q1", topic: "SQL", selectedIndex: 0, correctIndex: 0, isCorrect: true },
        { questionId: "q2", topic: "Python", selectedIndex: 1, correctIndex: 2, isCorrect: false },
        { questionId: "q3", topic: "Web", selectedIndex: 1, correctIndex: 1, isCorrect: true },
      ],
    });
  });

  it("rejects missing, extra, and out-of-range answers", () => {
    expect(() => gradeAssessment(questions, { q1: 0, q2: 2 })).toThrow("Answer every question exactly once.");
    expect(() => gradeAssessment(questions, { q1: 0, q2: 2, q3: 1, q4: 0 })).toThrow("Answer every question exactly once.");
    expect(() => gradeAssessment(questions, { q1: 0, q2: 4, q3: 1 })).toThrow("One or more answers are invalid.");
  });
});