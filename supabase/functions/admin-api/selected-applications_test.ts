import { recruiterSelectionCountQuery } from "./selected-applications.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("admin selection totals count only employer-managed recruiter applications", () => {
  const calls: unknown[][] = [];
  const query = {
    select(...args: unknown[]) { calls.push(["select", ...args]); return this; },
    eq(...args: unknown[]) { calls.push(["eq", ...args]); return this; },
  };
  const service = {
    from(table: string) { calls.push(["from", table]); return query; },
  };

  recruiterSelectionCountQuery(service);

  assert(JSON.stringify(calls) === JSON.stringify([
    ["from", "job_applications"],
    ["select", "id, job_listings!inner(source)", { count: "exact", head: true }],
    ["eq", "status", "selected"],
    ["eq", "job_listings.source", "recruiter"],
  ]), "The total must exclude student-reported status on external listings.");
});