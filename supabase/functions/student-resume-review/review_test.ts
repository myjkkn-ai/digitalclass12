import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { calculateAtsChecklistScore } from "./review.ts";

Deno.test("ATS-friendly checklist score is derived from six evidence checks", () => {
  assertEquals(calculateAtsChecklistScore([
    { passed: true }, { passed: true }, { passed: false }, { passed: true }, { passed: false }, { passed: true },
  ]), 67);
});

Deno.test("ATS-friendly checklist score rejects a variable-length rubric", () => {
  assertThrows(() => calculateAtsChecklistScore([{ passed: true }]));
});