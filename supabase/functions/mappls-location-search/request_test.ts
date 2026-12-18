import { normalizeMapplsSuggestions, parseMapplsSearchRequest } from "./request.ts";

Deno.test("Mappls search input is trimmed and bounded", () => {
  if (parseMapplsSearchRequest({ query: "  Erode  " }) !== "Erode") throw new Error("valid location query was not normalized");
  if (parseMapplsSearchRequest({ query: "e" }) !== null) throw new Error("too-short query was accepted");
  if (parseMapplsSearchRequest({ query: "x".repeat(46) }) !== null) throw new Error("too-long query was accepted");
  if (parseMapplsSearchRequest({ query: "Erode", userId: "other-user" }) !== null) throw new Error("extra caller fields were accepted");
});

Deno.test("Mappls suggestions become structured Indian locations and duplicates are removed", () => {
  const results = normalizeMapplsSuggestions({
    suggestedLocations: [
      { eLoc: "ER0DE1", placeName: "Erode", placeAddress: "Erode, Erode, Tamil Nadu, 638001", type: "City", city: "Erode" },
      { eLoc: "ER0DE1", placeName: "Erode", placeAddress: "Erode, Erode, Tamil Nadu, 638001", type: "City", city: "Erode" },
      { eLoc: "BADLOC", placeName: "Missing district", placeAddress: "Tamil Nadu", type: "City" },
    ],
  });
  if (results.length !== 1) throw new Error("duplicate or incomplete locations were returned");
  if (results[0].label !== "Erode, Erode, Tamil Nadu" || results[0].country !== "India") throw new Error("structured label was not created");
});

Deno.test("Mappls suggestions are capped at ten valid locations", () => {
  const suggestedLocations = Array.from({ length: 14 }, (_, index) => ({
    eLoc: `LOC${index}`,
    placeName: `Town ${index}`,
    placeAddress: `Town ${index}, District ${index}, Karnataka`,
    city: `Town ${index}`,
    district: `District ${index}`,
    state: "Karnataka",
    type: "City",
  }));
  if (normalizeMapplsSuggestions({ suggestedLocations }).length !== 10) throw new Error("location list did not respect its result cap");
});

Deno.test("Mappls POI businesses are not treated as selectable city or locality locations", () => {
  const results = normalizeMapplsSuggestions({
    suggestedLocations: [
      { eLoc: "SHOP01", placeName: "Coffee Shop", placeAddress: "Erode, Erode, Tamil Nadu", type: "POI", city: "Erode", district: "Erode", state: "Tamil Nadu", locality: "Erode" },
      { eLoc: "LOCAL1", placeName: "Erode", placeAddress: "Erode, Erode, Tamil Nadu", type: "POI", city: "Erode", district: "Erode", state: "Tamil Nadu", locality: "Erode" },
    ],
  });
  if (results.length !== 1 || results[0].placeId !== "LOCAL1") throw new Error("a business was incorrectly offered as a location");
});