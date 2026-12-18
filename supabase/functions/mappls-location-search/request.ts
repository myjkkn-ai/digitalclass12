import { z } from "npm:zod@4.6.6";

const SearchSchema = z.object({ query: z.string().trim().min(2).max(45) }).strict();

export function parseMapplsSearchRequest(input: unknown): string | null {
  const parsed = SearchSchema.safeParse(input);
  return parsed.success ? parsed.data.query : null;
}

export type IndiaLocationSuggestion = {
  provider: "mappls";
  placeId: string;
  name: string;
  city: string;
  district: string;
  state: string;
  country: "India";
  pincode: string | null;
  placeType: string;
  label: string;
};

const indiaStatesAndUnionTerritories = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function normalizeMapplsSuggestions(payload: unknown): IndiaLocationSuggestion[] {
  const root = asRecord(payload);
  const rawSuggestions = Array.isArray(root.suggestedLocations) ? root.suggestedLocations : [];
  const results = new Map<string, IndiaLocationSuggestion>();

  for (const value of rawSuggestions) {
    const row = asRecord(value);
    const addressTokens = asRecord(row.addressTokens);
    const placeId = text(row.eLoc) ?? text(row.placeId);
    const placeAddress = text(row.placeAddress) ?? "";
    const parts = placeAddress.split(",").map((part) => part.trim()).filter(Boolean);
    const pincode = text(row.pincode) ?? parts.find((part) => /^\d{6}$/.test(part)) ?? null;
    const stateFromAddress = parts.find((part) => indiaStatesAndUnionTerritories.some((state) => state.toLowerCase() === part.toLowerCase()));
    const state = text(row.state) ?? text(addressTokens.state) ?? stateFromAddress ?? null;
    const stateIndex = state ? parts.findIndex((part) => part.toLowerCase() === state.toLowerCase()) : -1;
    const district = text(row.district) ?? text(addressTokens.district) ?? (stateIndex > 0 ? parts[stateIndex - 1] : null);
    const placeName = text(row.placeName);
    const localityName = text(row.locality) ?? text(row.village) ?? text(row.subLocality) ?? text(row.subSubLocality);
    const city = text(row.city) ?? text(addressTokens.city) ?? text(row.village) ?? text(row.locality) ?? placeName;
    const name = text(row.locality) ?? text(row.village) ?? text(row.subLocality) ?? placeName ?? city;
    const placeType = text(row.type) ?? "Location";

    if (placeType.toLowerCase() === "country") continue;
    if (placeType.toLowerCase() === "poi" && (!localityName || !placeName || localityName.toLowerCase() !== placeName.toLowerCase())) continue;
    if (!placeId || !name || !city || !district || !state) continue;
    const label = `${name}, ${district}, ${state}`;
    if (!results.has(placeId)) {
      results.set(placeId, { provider: "mappls", placeId, name, city, district, state, country: "India", pincode, placeType, label });
    }
  }

  return [...results.values()].slice(0, 10);
}