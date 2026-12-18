import { describe, expect, it } from "vitest";
import { studentApplicationsQueryKey, studentJobSearchApplicationsQueryKey } from "./query-keys";

describe("student job query cache separation", () => {
  it("keeps the tracker and job-search application data in separate caches", () => {
    const profileId = "student-1";
    expect(studentApplicationsQueryKey(profileId)).not.toEqual(studentJobSearchApplicationsQueryKey(profileId));
    expect(studentApplicationsQueryKey(profileId)).toEqual(["student-job-applications", profileId]);
    expect(studentJobSearchApplicationsQueryKey(profileId)).toEqual(["student-job-search-applications", profileId]);
  });
});