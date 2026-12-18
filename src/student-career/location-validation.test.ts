import { describe, expect, it } from "vitest";
import { hasUnselectedLocationSearch, hasValidLocationSelection } from "./location-validation";

describe("career profile location selection", () => {
  it("preserves unchanged saved locations and allows a deliberately cleared field", () => {
    expect(hasValidLocationSelection("Old saved city", null, false)).toBe(true);
    expect(hasValidLocationSelection("", null, true)).toBe(true);
  });

  it("requires edited non-empty location text to come from a selected suggestion", () => {
    expect(hasValidLocationSelection("Erode", null, true)).toBe(false);
    expect(hasValidLocationSelection("Erode, Erode, Tamil Nadu", { placeId: "ER0DE1" }, true)).toBe(true);
  });

  it("does not allow an unselected preferred-location search to be saved", () => {
    expect(hasUnselectedLocationSearch("  Er  ")).toBe(true);
    expect(hasUnselectedLocationSearch("  ")).toBe(false);
  });
});