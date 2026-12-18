export type ProjectIdea = {
  key: string;
  title: string;
  problem: string;
  approach: string;
  skills: string[];
  firstMilestones: string[];
};

export const projectIdeas: ProjectIdea[] = [
  {
    key: "campus-accessibility-map",
    title: "Accessible Campus Route Reporter",
    problem: "Students and visitors may not know which campus routes have steps, steep slopes, or blocked paths.",
    approach: "Build a route directory where users can submit accessibility observations and campus staff can review updates.",
    skills: ["React", "JavaScript", "Maps", "SQL", "Accessibility"],
    firstMilestones: ["Model routes and access features", "Add a searchable route view", "Create a review queue for reports"],
  },
  {
    key: "community-food-network",
    title: "Community Food Share Coordinator",
    problem: "Community kitchens and student groups often coordinate surplus food using disconnected messages and spreadsheets.",
    approach: "Create a consent-based listing board for available portions, pickup windows, and volunteer handoffs.",
    skills: ["React", "SQL", "Forms", "Notifications", "Privacy"],
    firstMilestones: ["Define listing expiry rules", "Build role-aware listing forms", "Add pickup status and moderation"],
  },
  {
    key: "water-leak-reporter",
    title: "Water Leak Reporting and Repair Tracker",
    problem: "Small leaks can remain unnoticed when residents do not know where to report them or whether they were fixed.",
    approach: "Develop a maintenance workflow that records a report, location label, urgency, and repair status.",
    skills: ["JavaScript", "SQL", "Dashboards", "Data Visualization"],
    firstMilestones: ["Design a clear report form", "Add status changes and timestamps", "Summarize open issues by area"],
  },
  {
    key: "public-transit-reliability",
    title: "Public Transit Reliability Journal",
    problem: "Travelers may have difficulty comparing published schedules with the reliability they experience on recurring routes.",
    approach: "Let users record trip observations and show transparent trends without claiming official real-time transit data.",
    skills: ["Python", "Data Analysis", "SQL", "Charts"],
    firstMilestones: ["Create a route and trip schema", "Collect time-stamped observations", "Show sample-size-aware trend charts"],
  },
  {
    key: "local-language-service-guide",
    title: "Local-Language Public Service Guide",
    problem: "People may struggle to understand which documents and steps are needed for common public services.",
    approach: "Create a reviewed, multilingual checklist library with clear sources, update dates, and feedback reporting.",
    skills: ["Web Development", "Content Design", "Search", "Accessibility"],
    firstMilestones: ["Choose one service and verify its steps", "Add language-aware search", "Show source and last-reviewed date"],
  },
  {
    key: "energy-use-dashboard",
    title: "Shared-Space Energy Use Dashboard",
    problem: "Clubs and small offices may not have an easy way to understand recurring energy-use patterns.",
    approach: "Visualize manually entered or authorized meter readings and highlight changes with transparent calculations.",
    skills: ["Python", "SQL", "Data Visualization", "Statistics"],
    firstMilestones: ["Record readings with units", "Chart daily and monthly totals", "Document assumptions and missing values"],
  },
];

export function rankProjectIdeas(ideas: ProjectIdea[], skillNames: string[]) {
  const normalizedSkills = skillNames.map((skill) => skill.trim().toLocaleLowerCase()).filter(Boolean);
  return ideas
    .map((idea) => {
      const matchedSkills = idea.skills.filter((ideaSkill) => normalizedSkills.some((skill) =>
        skill === ideaSkill.toLocaleLowerCase() || skill.includes(ideaSkill.toLocaleLowerCase()) || ideaSkill.toLocaleLowerCase().includes(skill),
      ));
      return { ...idea, matchedSkills };
    })
    .sort((left, right) => right.matchedSkills.length - left.matchedSkills.length || left.title.localeCompare(right.title));
}