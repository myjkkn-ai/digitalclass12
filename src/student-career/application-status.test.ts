import { describe, expect, it } from "vitest";
import { APPLICATION_STATUSES, applicationStatusLabels } from "./application-status";

describe("job application tracking statuses", () => {
  it("supports each requested application stage with a readable label", () => {
    expect(APPLICATION_STATUSES).toEqual(["applied", "under_review", "shortlisted", "interview_scheduled", "selected", "rejected"]);
    expect(Object.values(applicationStatusLabels)).toEqual(["Applied", "Under review", "Shortlisted", "Interview scheduled", "Selected", "Rejected"]);
  });
});