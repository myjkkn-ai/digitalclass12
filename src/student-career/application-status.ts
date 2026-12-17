export const APPLICATION_STATUSES = [
  "applied",
  "under_review",
  "shortlisted",
  "interview_scheduled",
  "selected",
  "rejected",
] as const;

export type ApplicationStatus = typeof APPLICATION_STATUSES[number];

export const applicationStatusLabels: Record<ApplicationStatus, string> = {
  applied: "Applied",
  under_review: "Under review",
  shortlisted: "Shortlisted",
  interview_scheduled: "Interview scheduled",
  selected: "Selected",
  rejected: "Rejected",
};