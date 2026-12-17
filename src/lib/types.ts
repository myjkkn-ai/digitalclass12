export type Skill = {
  name: string;
  level: number;
};

export type AcademicRecord = {
  gpa: number;
  subjects: string[];
};

export type ExtracurricularActivity = {
  name: string;
  role: string;
  duration: string;
};

export type CareerPath = {
  title: string;
  description: string;
  requiredSkills: string[];
  averageSalary: string;
  growthPotential: string;
  matchScore: number;
  matchedSkills?: string[];
  missingSkills?: string[];
  matchCategory?: string;
};

export type Course = {
  id: string;
  title: string;
  description: string;
  duration: string;
  targetSkills: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
};

export type UserProfile = {
  skills: Skill[];
  academicRecord: AcademicRecord;
  extracurriculars: ExtracurricularActivity[];
};