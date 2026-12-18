import { authenticateCronRequest } from "../_shared/cron-auth.ts";

Deno.test("only the managed scheduled-job token can refresh feeds", () => {
  const previous = Deno.env.get("LOVABLE_CRON_SECRET");
  Deno.env.set("LOVABLE_CRON_SECRET", "unit-test-only-secret");
  try {
    const missing = authenticateCronRequest(new Request("https://example.test"));
    if (missing?.status !== 401) throw new Error("A request without the schedule token was accepted.");

    const invalid = authenticateCronRequest(new Request("https://example.test", {
      headers: { Authorization: "Bearer incorrect-test-value" },
    }));
    if (invalid?.status !== 401) throw new Error("An invalid schedule token was accepted.");

    const valid = authenticateCronRequest(new Request("https://example.test", {
      headers: { Authorization: "Bearer unit-test-only-secret" },
    }));
    if (valid !== null) throw new Error("The managed schedule token was rejected.");
  } finally {
    if (previous) Deno.env.set("LOVABLE_CRON_SECRET", previous);
    else Deno.env.delete("LOVABLE_CRON_SECRET");
  }
});