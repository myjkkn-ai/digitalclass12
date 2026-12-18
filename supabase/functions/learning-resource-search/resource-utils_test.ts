import { buildSearchQuery, exaResults, formatIsoDuration, getYoutubeVideoId } from "./resource-utils.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("search queries use the saved course and lesson context", () => {
  assert(buildSearchQuery("Python", "Loops", "For loops", "pdf").includes("Python Loops For loops"), "The PDF search must include lesson context.");
  assert(buildSearchQuery("HTML", "Basics", "Elements", "youtube").endsWith("tutorial for beginners"), "The video search must request tutorials.");
  assert(buildSearchQuery("Python", "Loops", "While", "practice").includes("Practice exercises and questions"), "Practice search must request exercises.");
});

Deno.test("automatic PDF results contain only real HTTPS direct PDF URLs", () => {
  const results = exaResults([
    { title: "Study notes", url: "https://files.example.edu/notes.pdf" },
    { title: "HTML page", url: "https://example.edu/notes" },
    { title: "Insecure", url: "http://files.example.edu/notes.pdf" },
    { title: "Duplicate", url: "https://files.example.edu/notes.pdf" },
  ], "pdf");
  assert(results.length === 1 && results[0].title === "Study notes", "Only unique secure direct PDFs should be shown.");
});

Deno.test("YouTube links must use official hosts and valid video IDs", () => {
  assert(getYoutubeVideoId("https://youtu.be/AbCdEf12345") === "AbCdEf12345", "Short YouTube URLs should parse.");
  assert(getYoutubeVideoId("https://www.youtube.com/watch?v=AbCdEf12345") === "AbCdEf12345", "Watch URLs should parse.");
  assert(getYoutubeVideoId("https://youtube.com.evil.invalid/watch?v=AbCdEf12345") === null, "Lookalike hosts must be rejected.");
});

Deno.test("YouTube ISO durations display in a readable format", () => {
  assert(formatIsoDuration("PT2H3M4S") === "2:03:04", "Hours should be included when available.");
  assert(formatIsoDuration("PT9M8S") === "9:08", "Short durations should display minutes and seconds.");
  assert(formatIsoDuration("not-a-duration") === null, "Invalid durations should be omitted.");
});