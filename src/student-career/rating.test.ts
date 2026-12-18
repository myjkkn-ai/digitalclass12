import { describe, expect, it } from "vitest";
import { percentageToStarRating, starRatingToPercentage } from "./rating";

describe("student skill star ratings", () => {
  it("saves each one-to-five-star choice as its matching percentage for existing progress features", () => {
    expect([1, 2, 3, 4, 5].map(starRatingToPercentage)).toEqual([20, 40, 60, 80, 100]);
  });

  it("loads a stable one-to-five-star display from older percentage ratings", () => {
    expect([0, 20, 50, 80, 93, 100].map(percentageToStarRating)).toEqual([1, 1, 3, 4, 5, 5]);
  });

  it("clamps invalid values to the supported star range", () => {
    expect(starRatingToPercentage(0)).toBe(20);
    expect(starRatingToPercentage(9)).toBe(100);
  });
});