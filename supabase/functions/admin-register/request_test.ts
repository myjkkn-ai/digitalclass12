import { isPendingApproval, parseAdminRegistrationRequest } from "./request.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("valid admin registration details are normalized before lookup", () => {
  const request = parseAdminRegistrationRequest({
    fullName: "  Alex Admin  ",
    email: "  ADMIN@EXAMPLE.COM ",
    password: "a-secure-password",
    confirmPassword: "a-secure-password",
  });
  assert(request?.fullName === "Alex Admin", "Full name should be trimmed.");
  assert(request.email === "admin@example.com", "Email should be normalized.");
});

Deno.test("mismatched passwords and malformed details are rejected", () => {
  assert(parseAdminRegistrationRequest({
    fullName: "Alex Admin",
    email: "admin@example.com",
    password: "a-secure-password",
    confirmPassword: "different-password",
  }) === null, "Mismatched passwords must not pass validation.");
  assert(parseAdminRegistrationRequest({ email: "admin@example.com" }) === null, "Missing registration fields must not pass validation.");
});

Deno.test("only an unused pending approval can start admin registration", () => {
  assert(isPendingApproval({ status: "pending" }), "Pending approval should be accepted.");
  assert(!isPendingApproval({ status: "registered" }), "Used approval must not be reused.");
  assert(!isPendingApproval(null), "Missing approval must be rejected.");
});