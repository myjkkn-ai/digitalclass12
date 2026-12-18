import { describe, expect, it } from "vitest";
import { addPreferredLocation, normalizePreferredLocations, removePreferredLocation, updatePreferredLocation } from "./preferred-locations";

describe("manual preferred locations", () => {
  it("trims entries, ignores duplicates, and caps the list", () => {
    expect(normalizePreferredLocations([" Chennai ", "chennai", "", "Erode"])).toEqual(["Chennai", "Erode"]);
  });

  it("supports add, edit, and delete", () => {
    const initial = addPreferredLocation(["Chennai"], "Erode");
    expect(updatePreferredLocation(initial, "Erode", "Salem")).toEqual(["Chennai", "Salem"]);
    expect(removePreferredLocation(initial, "Chennai")).toEqual(["Erode"]);
  });
});