export type ScoringQuestion = { id: string; correctIndex: number; topic: string };

export function gradeAssessment(questions: ScoringQuestion[], answers: Record<string, number>) {
  const expectedIds = new Set(questions.map((question) => question.id));
  const suppliedIds = Object.keys(answers);
  if (questions.length === 0 || suppliedIds.length !== expectedIds.size || suppliedIds.some((id) => !expectedIds.has(id))) {
    throw new Error("Answer every question exactly once.");
  }

  const strengths: string[] = [];
  const improvementAreas: string[] = [];
  let correctCount = 0;
  const answerResults: Array<{ questionId: string; topic: string; selectedIndex: number; correctIndex: number; isCorrect: boolean }> = [];
  for (const question of questions) {
    if (!Number.isInteger(answers[question.id]) || answers[question.id] < 0 || answers[question.id] > 3) {
      throw new Error("One or more answers are invalid.");
    }
    const isCorrect = answers[question.id] === question.correctIndex;
    answerResults.push({ questionId: question.id, topic: question.topic, selectedIndex: answers[question.id], correctIndex: question.correctIndex, isCorrect });
    if (isCorrect) {
      correctCount += 1;
      strengths.push(question.topic);
    } else {
      improvementAreas.push(question.topic);
    }
  }

  return {
    correctCount,
    questionCount: questions.length,
    scorePercent: Math.round((correctCount / questions.length) * 100),
    strengths: [...new Set(strengths)],
    improvementAreas: [...new Set(improvementAreas)],
    answerResults,
  };
}