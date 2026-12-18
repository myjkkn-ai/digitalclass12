import { contentDisposition, isUserCurrentlyActive, storagePathBelongsToProfile } from "./access.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("suspended accounts are denied while active or expired bans are allowed", () => {
  const now = Date.parse("2026-12-18T12:00:00.000Z");
  assert(isUserCurrentlyActive(null, now), "An unbanned account should remain active.");
  assert(!isUserCurrentlyActive("2026-12-18T12:01:00.000Z", now), "An active suspension must block file access.");
  assert(isUserCurrentlyActive("2026-12-18T11:59:00.000Z", now), "An expired suspension should no longer block access.");
  assert(!isUserCurrentlyActive("not-a-date", now), "An unrecognized suspension value must fail closed.");
});

Deno.test("file storage paths must stay inside the owning profile folder", () => {
  assert(storagePathBelongsToProfile("student-1", "student-1/file.pdf"), "The owner's file should be accepted.");
  assert(!storagePathBelongsToProfile("student-1", "student-2/file.pdf"), "Another student's folder must be rejected.");
  assert(!storagePathBelongsToProfile("student-1", "student-1/../student-2/file.pdf"), "Nested traversal-like paths must be rejected.");
  assert(!storagePathBelongsToProfile("student-1", "student-1/"), "An empty file name must be rejected.");
});

Deno.test("download filenames are safely encoded in response headers", () => {
  const disposition = contentDisposition('résumé "final".pdf', true);
  assert(disposition.startsWith("attachment;"), "Downloads must use attachment disposition.");
  assert(!disposition.includes("\r") && !disposition.includes("\n"), "Filename headers must not allow line breaks.");
  assert(disposition.includes("filename*=UTF-8''"), "Unicode names must use encoded filename metadata.");
});