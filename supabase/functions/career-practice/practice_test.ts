import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { averageDimensionScore } from "./practice.ts";

Deno.test("practice score is the rounded average of four rubric scores", () => {
  assertEquals(averageDimensionScore([81, 72, 91, 78]), 81);
});

Deno.test("practice score rejects incomplete or out-of-range rubrics", () => {
  assertThrows(() => averageDimensionScore([80, 70, 90]));
  assertThrows(() => averageDimensionScore([80, 70, 90, 101]));
});