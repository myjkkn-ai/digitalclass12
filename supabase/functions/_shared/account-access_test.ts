import { getCurrentAccountActivity } from "./account-access.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("only a confirmed active account passes the shared access check", async () => {
  assert(await getCurrentAccountActivity(async () => ({ data: true, error: null })) === "active", "Active accounts must pass.");
  assert(await getCurrentAccountActivity(async () => ({ data: false, error: null })) === "inactive", "Suspended accounts must fail.");
  assert(await getCurrentAccountActivity(async () => ({ data: null, error: null })) === "inactive", "Unknown status must fail closed.");
});

Deno.test("account-check failures do not grant access", async () => {
  assert(await getCurrentAccountActivity(async () => ({ data: true, error: new Error("unavailable") })) === "unavailable", "RPC errors must fail closed.");
  assert(await getCurrentAccountActivity(async () => { throw new Error("unavailable"); }) === "unavailable", "Thrown errors must fail closed.");
});