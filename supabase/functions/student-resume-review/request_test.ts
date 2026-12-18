import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { StudentResumeReviewRequestSchema } from "./request.ts";

Deno.test("resume feedback can target a selected job listing id", () => {
  const result = StudentResumeReviewRequestSchema.safeParse({
    resumeId: "00000000-0000-4000-8000-000000000001",
    jobListingId: "00000000-0000-4000-8000-000000000002",
  });
  assert(result.success);
});

Deno.test("resume feedback rejects invalid job identifiers and extra fields", () => {
  assertEquals(StudentResumeReviewRequestSchema.safeParse({ resumeId: "00000000-0000-4000-8000-000000000001", jobListingId: "latest" }).success, false);
  assertEquals(StudentResumeReviewRequestSchema.safeParse({ resumeId: "00000000-0000-4000-8000-000000000001", role: "admin" }).success, false);
});