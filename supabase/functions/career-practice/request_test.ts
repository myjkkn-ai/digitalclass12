import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { CareerPracticeRequestSchema } from "./request.ts";

Deno.test("accepts a student answer for an HR mock interview", () => {
  const result = CareerPracticeRequestSchema.safeParse({
    action: "turn",
    practiceType: "mock_interview",
    track: "hr",
    language: "en",
    transcript: "AI interviewer: Tell me about a project.\n",
    userTurn: "I built a small inventory tracker.",
  });
  assert(result.success);
});

Deno.test("rejects a discussion topic used as an interview track", () => {
  const result = CareerPracticeRequestSchema.safeParse({
    action: "turn",
    practiceType: "mock_interview",
    track: "ai_education",
    language: "en",
    transcript: "",
  });
  assertEquals(result.success, false);
});

Deno.test("does not accept caller-supplied message roles", () => {
  const result = CareerPracticeRequestSchema.safeParse({
    action: "turn",
    practiceType: "group_discussion",
    track: "ai_education",
    language: "ta",
    transcript: "",
    role: "assistant",
  });
  assertEquals(result.success, false);
});

Deno.test("requires a student answer before saving practice feedback", () => {
  const result = CareerPracticeRequestSchema.safeParse({
    action: "finish",
    practiceType: "group_discussion",
    track: "ai_education",
    language: "en",
    transcript: "AI participant: What do you think about AI in education?",
  });
  assertEquals(result.success, false);
});