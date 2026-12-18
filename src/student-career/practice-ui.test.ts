import { describe, expect, it } from "vitest";
import { buildPracticeTranscript, parsePracticeFeedback } from "./practice-ui";

describe("career practice UI helpers", () => {
  it("sends a plain-text transcript with server-selected speaker labels", () => {
    expect(buildPracticeTranscript([
      { role: "assistant", content: "Tell me about a project." },
      { role: "user", content: "I built a budget tracker." },
    ])).toBe("DigiLearn AI: Tell me about a project.\n\nStudent: I built a budget tracker.");
  });

  it("rejects malformed AI feedback instead of rendering an invalid score", () => {
    expect(parsePracticeFeedback({ scorePercent: 101 })).toBeNull();
  });
});