import { describe, expect, it } from "vitest";
import { canSearchCandidate, canViewCandidateResume, recruiterLoginDestination } from "./access";

describe("recruiter access boundaries", () => {
  it("opens the recruiter dashboard only for approved accounts with the recruiter role", () => {
    expect(recruiterLoginDestination("approved", true)).toBe("/recruiter/dashboard");
    expect(recruiterLoginDestination("approved", true, false)).toBe("/recruiter/access");
    expect(recruiterLoginDestination("approved", false)).toBe("/recruiter/pending");
    expect(recruiterLoginDestination("pending", false)).toBe("/recruiter/pending");
    expect(recruiterLoginDestination(null, false)).toBe("/recruiter/access");
  });

  it("keeps search opt-in and resumes separately shared", () => {
    expect(canSearchCandidate(false)).toBe(false);
    expect(canSearchCandidate(true)).toBe(true);
    expect(canViewCandidateResume({ discoverable: true, resumeDiscoverable: false, applicantSharedResume: false })).toBe(false);
    expect(canViewCandidateResume({ discoverable: true, resumeDiscoverable: true, applicantSharedResume: false })).toBe(true);
    expect(canViewCandidateResume({ discoverable: false, resumeDiscoverable: false, applicantSharedResume: true })).toBe(true);
  });
});