import { canReadStudentCareerGuidance } from "./access.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const activeStudent = {
  authenticated: true,
  accountActive: true,
  isAdmin: false,
  isModerator: false,
  isRecruiter: false,
  hasRecruiterAccount: false,
};

Deno.test("only active student accounts can read career guidance", () => {
  assert(canReadStudentCareerGuidance(activeStudent), "Active students must retain career guidance access.");
  assert(!canReadStudentCareerGuidance({ ...activeStudent, authenticated: false }), "Signed-out users must be denied.");
  assert(!canReadStudentCareerGuidance({ ...activeStudent, accountActive: false }), "Suspended accounts must be denied.");
  assert(!canReadStudentCareerGuidance({ ...activeStudent, accountActive: null }), "Unknown account status must fail closed.");
  assert(!canReadStudentCareerGuidance({ ...activeStudent, isAdmin: true }), "Administrator accounts must not use student guidance access.");
  assert(!canReadStudentCareerGuidance({ ...activeStudent, isModerator: true }), "Moderator accounts must not use student guidance access.");
  assert(!canReadStudentCareerGuidance({ ...activeStudent, isRecruiter: true }), "Recruiter accounts must not use student guidance access.");
  assert(!canReadStudentCareerGuidance({ ...activeStudent, hasRecruiterAccount: true }), "Pending recruiter accounts must be denied.");
  assert(!canReadStudentCareerGuidance({ ...activeStudent, hasRecruiterAccount: null }), "Unknown recruiter status must fail closed.");
});