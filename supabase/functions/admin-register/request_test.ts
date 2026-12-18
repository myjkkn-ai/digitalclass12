import { canSendAdminInvite, isPendingApproval, parseAdminInviteRequest } from "./request.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("valid invitation email is normalized before lookup", () => {
  const request = parseAdminInviteRequest({ email: "  ADMIN@EXAMPLE.COM " });
  assert(request?.email === "admin@example.com", "Email should be normalized.");
});

Deno.test("malformed or password-bearing invite requests are rejected", () => {
  assert(parseAdminInviteRequest({ email: "not-an-email" }) === null, "Malformed email must be rejected.");
  assert(parseAdminInviteRequest({ email: "admin@example.com", password: "a-secret" }) === null, "Caller-supplied passwords must be rejected.");
});

Deno.test("only an authenticated administrator can invite a pending approved email", () => {
  const approval = { status: "pending" };
  assert(canSendAdminInvite({ userId: "admin-id", isAdmin: true, approval }), "An administrator may invite an approved pending email.");
  assert(!canSendAdminInvite({ userId: null, isAdmin: true, approval }), "An unauthenticated caller must be denied.");
  assert(!canSendAdminInvite({ userId: "student-id", isAdmin: false, approval }), "A student must be denied.");
  assert(!canSendAdminInvite({ userId: "admin-id", isAdmin: true, approval: { status: "registered" } }), "A used approval must not be invited again.");
  assert(!canSendAdminInvite({ userId: "admin-id", isAdmin: true, approval: null }), "A missing approval must be denied.");
  assert(isPendingApproval(approval), "Pending approval should be recognized.");
});