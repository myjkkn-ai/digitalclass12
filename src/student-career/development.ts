import { z } from "zod";

const optionalWebUrl = z.string().trim().max(300).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}, "Enter a complete link beginning with https://.");

export const projectFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a project name.").max(140),
  role: z.string().trim().max(120),
  description: z.string().trim().max(3000),
  technologies: z.string().trim().max(500),
  repositoryUrl: optionalWebUrl,
  demoUrl: optionalWebUrl,
  startedOn: z.string(),
  completedOn: z.string(),
}).superRefine((values, context) => {
  if (values.startedOn && values.completedOn && values.completedOn < values.startedOn) {
    context.addIssue({ code: "custom", path: ["completedOn"], message: "End date must be on or after the start date." });
  }
});

export const certificationFormSchema = z.object({
  title: z.string().trim().min(1, "Enter the certificate name.").max(180),
  issuer: z.string().trim().min(1, "Enter the issuing organization.").max(180),
  issuedOn: z.string(),
  expiresOn: z.string(),
  credentialUrl: optionalWebUrl,
  relatedSkills: z.string().trim().max(500),
}).superRefine((values, context) => {
  if (values.issuedOn && values.expiresOn && values.expiresOn < values.issuedOn) {
    context.addIssue({ code: "custom", path: ["expiresOn"], message: "Expiry date must be on or after the issue date." });
  }
});

export const resumeContentSchema = z.object({
  fullName: z.string().trim().max(100),
  email: z.string().trim().max(254),
  phone: z.string().trim().max(40),
  location: z.string().trim().max(200),
  profilePhotoUrl: optionalWebUrl.default(""),
  linkedinUrl: optionalWebUrl,
  githubUrl: optionalWebUrl,
  portfolioUrl: optionalWebUrl,
  summary: z.string().trim().max(1800),
  education: z.array(z.string().trim().max(300)).max(8),
  skills: z.array(z.string().trim().min(1).max(100)).max(60),
  experience: z.string().trim().max(5000),
  achievements: z.array(z.string().trim().max(300)).max(30).default([]),
  workshops: z.array(z.string().trim().max(300)).max(30).default([]),
  languagesKnown: z.array(z.string().trim().max(80)).max(20).default([]),
  extraActivities: z.array(z.string().trim().max(300)).max(30).default([]),
  projects: z.array(z.object({
    title: z.string().max(140),
    role: z.string().max(120),
    description: z.string().max(3000),
    technologies: z.array(z.string().max(100)).max(20),
    repositoryUrl: z.string().max(300),
    demoUrl: z.string().max(300),
  })).max(30),
  certifications: z.array(z.object({
    title: z.string().max(180),
    issuer: z.string().max(180),
    issuedOn: z.string().max(10),
    credentialUrl: z.string().max(300),
  })).max(30),
});

export type ResumeContent = z.infer<typeof resumeContentSchema>;
export type LearningResource = { title: string; url: string };
export type RoadmapStepDraft = { position: number; skillName: string; resourceTitle: string | null; resourceUrl: string | null; practiceProject: string };

export const emptyResumeContent: ResumeContent = {
  fullName: "", email: "", phone: "", location: "", profilePhotoUrl: "", linkedinUrl: "", githubUrl: "", portfolioUrl: "",
  summary: "", education: [], skills: [], experience: "", achievements: [], workshops: [], languagesKnown: [], extraActivities: [], projects: [], certifications: [],
};

function normalized(value: string) {
  return value.trim().toLocaleLowerCase();
}

function uniqueList(value: string) {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 20);
}

export function learningResourceForSkill(skill: string): LearningResource | null {
  const value = normalized(skill);
  if (/\breact\b/.test(value)) return { title: "React: Quick Start", url: "https://react.dev/learn" };
  if (/\bpython\b/.test(value)) return { title: "The Python Tutorial", url: "https://docs.python.org/3/tutorial/index.html" };
  if (/\b(sql|postgres|database|mysql)\b/.test(value)) return { title: "SQLBolt interactive lessons", url: "https://sqlbolt.com/" };
  if (/\b(git|github)\b/.test(value)) return { title: "GitHub Skills", url: "https://learn.github.com/skills/" };
  if (/\b(marketing|google ads|analytics)\b/.test(value)) return { title: "Google Skillshop", url: "https://skillshop.withgoogle.com/" };
  if (/\b(sales|inbound sales)\b/.test(value)) return { title: "HubSpot Academy sales training", url: "https://www.hubspot.com/sales/sales-training" };
  if (/\b(javascript|html|css|web development|frontend|front-end)\b/.test(value)) return { title: "MDN web development learning path", url: "https://developer.mozilla.org/en-US/docs/Learn_web_development" };
  return null;
}

const nonSkillListingTerms = new Set(["remote", "hybrid", "onsite", "on-site", "full time", "part time", "contract", "internship", "other"]);

export function buildRoadmapStepDrafts(requiredSkills: string[], studentSkills: Array<{ skill_name: string; self_assessed_percentage: number }>): RoadmapStepDraft[] {
  const scores = new Map(studentSkills.map((skill) => [normalized(skill.skill_name), Math.max(0, Math.min(100, skill.self_assessed_percentage))]));
  return [...new Set(requiredSkills.map((skill) => skill.trim()).filter(Boolean))]
    .filter((skill) => !nonSkillListingTerms.has(normalized(skill)))
    .filter((skill) => (scores.get(normalized(skill)) ?? 0) < 50)
    .slice(0, 8)
    .map((skillName, index) => {
      const resource = learningResourceForSkill(skillName);
      return {
        position: index + 1,
        skillName,
        resourceTitle: resource?.title ?? null,
        resourceUrl: resource?.url ?? null,
        practiceProject: `Create a small portfolio example that demonstrates ${skillName} in a real task.`,
      };
    });
}

export function makeResumeContent(input: {
  profile: {
    display_name: string;
    phone_number: string | null;
    current_location: string | null;
    linkedin_url: string | null;
    github_url: string | null;
    portfolio_url: string | null;
    career_objective: string | null;
    college_name: string | null;
    degree: string | null;
    department: string | null;
    graduation_year: number | null;
    gpa_value: number | null;
  };
  email: string;
  skills: Array<{ skill_name: string }>;
  projects: Array<{ title: string; role: string | null; description: string; technologies: string[]; repository_url: string | null; demo_url: string | null }>;
  certifications: Array<{ title: string; issuing_organization: string; issued_on: string | null; credential_url: string | null }>;
}): ResumeContent {
  const { profile } = input;
  const education = [
    [profile.degree, profile.department].filter(Boolean).join(" · "),
    [profile.college_name, profile.graduation_year ? `Graduation ${profile.graduation_year}` : ""].filter(Boolean).join(" · "),
    profile.gpa_value !== null ? `CGPA ${profile.gpa_value}` : "",
  ].filter(Boolean);
  return {
    fullName: profile.display_name,
    email: input.email,
    phone: profile.phone_number ?? "",
    location: profile.current_location ?? "",
    profilePhotoUrl: "",
    linkedinUrl: profile.linkedin_url ?? "",
    githubUrl: profile.github_url ?? "",
    portfolioUrl: profile.portfolio_url ?? "",
    summary: profile.career_objective ?? "",
    education,
    skills: [...new Set(input.skills.map((skill) => skill.skill_name))],
    experience: "",
    achievements: [],
    workshops: [],
    languagesKnown: [],
    extraActivities: [],
    projects: input.projects.map((project) => ({
      title: project.title,
      role: project.role ?? "",
      description: project.description,
      technologies: project.technologies,
      repositoryUrl: project.repository_url ?? "",
      demoUrl: project.demo_url ?? "",
    })),
    certifications: input.certifications.map((certification) => ({
      title: certification.title,
      issuer: certification.issuing_organization,
      issuedOn: certification.issued_on ?? "",
      credentialUrl: certification.credential_url ?? "",
    })),
  };
}