export type RecruiterAccountStatus = "pending" | "approved" | "rejected" | "suspended";

export function recruiterLoginDestination(status: RecruiterAccountStatus | null, hasRecruiterRole: boolean, isActive = true) {
  if (!isActive) return "/recruiter/access" as const;
  if (status === "approved" && hasRecruiterRole) return "/recruiter/dashboard" as const;
  if (status) return "/recruiter/pending" as const;
  return "/recruiter/access" as const;
}

export function canSearchCandidate(discoverable: boolean) {
  return discoverable;
}

export function canViewCandidateResume(input: {
  discoverable: boolean;
  resumeDiscoverable: boolean;
  applicantSharedResume: boolean;
}) {
  return input.applicantSharedResume || (input.discoverable && input.resumeDiscoverable);
}