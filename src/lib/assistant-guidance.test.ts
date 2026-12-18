import { describe, expect, it } from "vitest";
import { GENERAL_ASSISTANT_GUIDANCE } from "../../supabase/functions/_shared/assistant-guidance";

describe("shared AI assistant guidance", () => {
  it("covers language matching and clear, step-by-step teaching", () => {
    expect(GENERAL_ASSISTANT_GUIDANCE).toContain("Reply in the same language the user uses");
    expect(GENERAL_ASSISTANT_GUIDANCE).toContain("Give the direct answer first, then explain step by step");
    expect(GENERAL_ASSISTANT_GUIDANCE).toContain("For coding, provide working code where practical");
    expect(GENERAL_ASSISTANT_GUIDANCE).toContain("never promise a job or guaranteed result");
  });

  it("preserves factuality, safety, and application-enforced access boundaries", () => {
    expect(GENERAL_ASSISTANT_GUIDANCE).toContain("Never make up facts");
    expect(GENERAL_ASSISTANT_GUIDANCE).toContain("cheating on a live exam");
    expect(GENERAL_ASSISTANT_GUIDANCE).toContain("does not grant access, bypass student or administrator roles");
  });
});