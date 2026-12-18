export type ReadinessDimension = {
  key: string;
  label: string;
  score: number;
  evidence: string;
  source: "self-reported" | "server-scored" | "practice" | "profile-records";
};

export type ReadinessSnapshot = {
  score: number | null;
  assessedCategories: number;
  totalCategories: 7;
  dimensions: ReadinessDimension[];
  missingCategories: string[];
};

type ResumeContent = {
  summary?: unknown;
  education?: unknown;
  skills?: unknown;
  experience?: unknown;
  projects?: unknown;
  certifications?: unknown;
};

function average(values: number[]) {
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function hasText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function listCount(value: unknown) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string" ? item.trim().length > 0 : Boolean(item)).length : 0;
}

export function calculateReadinessSnapshot(input: {
  selfReportedSkillScores: number[];
  learningCheckScores: number[];
  practiceScores: number[];
  latestResumeContent: ResumeContent | null;
  projectCount: number;
  certificationCount: number;
  hasCareerGoal: boolean;
}): ReadinessSnapshot {
  const dimensions: ReadinessDimension[] = [];

  if (input.selfReportedSkillScores.length) {
    dimensions.push({ key: "skills", label: "Self-rated skills", score: average(input.selfReportedSkillScores), evidence: `${input.selfReportedSkillScores.length} saved self-ratings; these are not independently verified.`, source: "self-reported" });
  }
  if (input.learningCheckScores.length) {
    dimensions.push({ key: "learningChecks", label: "Scored learning checks", score: average(input.learningCheckScores), evidence: `${input.learningCheckScores.length} saved short quiz result(s); these are not professional credentials.`, source: "server-scored" });
  }
  if (input.practiceScores.length) {
    dimensions.push({ key: "practice", label: "Interview and discussion practice", score: average(input.practiceScores), evidence: `${input.practiceScores.length} saved AI coaching result(s).`, source: "practice" });
  }
  if (input.latestResumeContent) {
    const resumeChecks = [
      hasText(input.latestResumeContent.summary),
      listCount(input.latestResumeContent.education) > 0,
      listCount(input.latestResumeContent.skills) > 0,
      hasText(input.latestResumeContent.experience),
      listCount(input.latestResumeContent.projects) > 0,
      listCount(input.latestResumeContent.certifications) > 0,
    ];
    const filledSections = resumeChecks.filter(Boolean).length;
    dimensions.push({ key: "resume", label: "Resume section completeness", score: Math.round((filledSections / resumeChecks.length) * 100), evidence: `${filledSections} of ${resumeChecks.length} useful sections are filled; this is not an ATS scan.`, source: "profile-records" });
  }

  const projectCount = Math.max(0, Math.floor(input.projectCount));
  if (projectCount > 0) dimensions.push({ key: "projects", label: "Project evidence", score: Math.min(100, projectCount * 34), evidence: `${projectCount} student-entered project record(s); these have not been independently verified.`, source: "self-reported" });
  const certificationCount = Math.max(0, Math.floor(input.certificationCount));
  if (certificationCount > 0) dimensions.push({ key: "certifications", label: "Certification records", score: Math.min(100, certificationCount * 34), evidence: `${certificationCount} student-entered certification record(s); these have not been independently verified.`, source: "self-reported" });
  if (input.hasCareerGoal) {
    dimensions.push({ key: "careerGoal", label: "Career goal clarity", score: 100, evidence: "A career objective or interest is saved in the profile.", source: "profile-records" });
  }

  const missingCategories = ["skills", "learning checks", "practice", "resume", "projects", "certifications", "career goal"].filter((category) => {
    if (category === "skills") return !input.selfReportedSkillScores.length;
    if (category === "learning checks") return !input.learningCheckScores.length;
    if (category === "practice") return !input.practiceScores.length;
    if (category === "resume") return !input.latestResumeContent;
    if (category === "projects") return projectCount === 0;
    if (category === "certifications") return certificationCount === 0;
    return !input.hasCareerGoal;
  });
  return {
    score: dimensions.length >= 3 ? average(dimensions.map(({ score }) => score)) : null,
    assessedCategories: dimensions.length,
    totalCategories: 7,
    dimensions,
    missingCategories,
  };
}