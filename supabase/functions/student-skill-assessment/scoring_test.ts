import { gradeAssessment } from "./scoring.ts";

Deno.test("scores only complete answer sets and identifies topics to review", () => {
  const result = gradeAssessment([
    { id: "a", correctIndex: 1, topic: "SQL" },
    { id: "b", correctIndex: 2, topic: "Python" },
  ], { a: 1, b: 0 });

  if (result.scorePercent !== 50 || result.correctCount !== 1) throw new Error("The score was not calculated from the answer key.");
  if (result.strengths.join() !== "SQL" || result.improvementAreas.join() !== "Python") throw new Error("Topic feedback did not match the scored answers.");
  if (result.answerResults.length !== 2 || result.answerResults[1].selectedIndex !== 0 || result.answerResults[1].isCorrect) throw new Error("Selected answers were not preserved with their scoring details.");
});

Deno.test("rejects missing answers", () => {
  let rejected = false;
  try {
    gradeAssessment([{ id: "a", correctIndex: 0, topic: "SQL" }], {});
  } catch {
    rejected = true;
  }
  if (!rejected) throw new Error("An incomplete answer set was accepted.");
});