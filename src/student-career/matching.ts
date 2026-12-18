export type MatchableSkill = { name: string; level: number };

export type CareerSkillMatch = {
  matchScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  matchCategory: string;
};

const normalizeSkill = (value: string) => value.trim().toLocaleLowerCase();

export type AssessmentSkillEvidence = { topic: string; question_prompt: string; selected_answer: string; correct_answer: string; is_correct: boolean };

export function assessmentEvidenceForSkills(requiredSkills: string[], answers: AssessmentSkillEvidence[]) {
  const usableSkills = requiredSkills.map((skill) => skill.trim()).filter((skill) => skill.length >= 3);
  return answers.flatMap((answer) => {
    const evidenceText = `${answer.topic} ${answer.question_prompt}`.toLocaleLowerCase();
    const matchedSkills = usableSkills.filter((skill) => evidenceText.includes(skill.toLocaleLowerCase()));
    return matchedSkills.length ? [{ ...answer, matchedSkills }] : [];
  });
}

export function matchCareerSkills(userSkills: MatchableSkill[], requiredSkills: string[]): CareerSkillMatch {
  if (!requiredSkills.length) {
    return { matchScore: 0, matchedSkills: [], missingSkills: [], matchCategory: "No requirements listed" };
  }

  const levels = new Map(userSkills.map((skill) => [normalizeSkill(skill.name), Math.max(0, Math.min(100, skill.level))]));
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  const total = requiredSkills.reduce((sum, requiredSkill) => {
    const level = levels.get(normalizeSkill(requiredSkill)) ?? 0;
    if (level >= 50) matchedSkills.push(requiredSkill);
    else missingSkills.push(requiredSkill);
    return sum + level;
  }, 0);
  const matchScore = Math.round(total / requiredSkills.length);

  return {
    matchScore,
    matchedSkills,
    missingSkills,
    matchCategory: matchScore >= 85 ? "Excellent match" : matchScore >= 70 ? "Good match" : matchScore >= 50 ? "Potential match" : "Build more skills",
  };
}