export async function loadPagedRows<T>(
  readPage: (from: number, to: number) => Promise<T[]>,
  pageSize = 500,
): Promise<T[]> {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error("Page size must be a positive integer.");

  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await readPage(from, from + pageSize - 1);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export function uniqueBySourceExternalId<T extends { id: string; source: string; external_id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const seenSourcePages = new Set<string>();
  return rows.filter((row) => {
    const externalId = row.external_id.trim().toLocaleLowerCase();
    const key = externalId ? `${row.source.toLocaleLowerCase()}:${externalId}` : `id:${row.id}`;
    const sourcePage = canonicalSourcePage("source_url" in row ? row.source_url : null)
      ?? canonicalSourcePage("application_url" in row ? row.application_url : null);
    const sourcePageKey = sourcePage ? `${row.source.toLocaleLowerCase()}:${sourcePage}` : null;
    if (seen.has(key) || (sourcePageKey && seenSourcePages.has(sourcePageKey))) return false;
    seen.add(key);
    if (sourcePageKey) seenSourcePages.add(sourcePageKey);
    return true;
  });
}

function canonicalSourcePage(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return `${url.hostname.toLocaleLowerCase()}${path}`;
  } catch {
    return null;
  }
}

export function chunksOf<T>(values: T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new Error("Chunk size must be a positive integer.");
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) chunks.push(values.slice(index, index + size));
  return chunks;
}

export function rankListingsByScore<T extends { published_at: string | null }>(
  rows: T[],
  scoreFor: (row: T) => number,
): T[] {
  return rows
    .map((row, index) => ({ row, index, score: scoreFor(row) }))
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      const leftDate = left.row.published_at ? Date.parse(left.row.published_at) || 0 : 0;
      const rightDate = right.row.published_at ? Date.parse(right.row.published_at) || 0 : 0;
      return rightDate - leftDate || left.index - right.index;
    })
    .map(({ row }) => row);
}

const indianStatesAndTerritories = [
  "andhra pradesh", "arunachal pradesh", "assam", "bihar", "chhattisgarh", "goa", "gujarat", "haryana",
  "himachal pradesh", "jharkhand", "karnataka", "kerala", "madhya pradesh", "maharashtra", "manipur",
  "meghalaya", "mizoram", "nagaland", "odisha", "punjab", "rajasthan", "sikkim", "tamil nadu",
  "telangana", "tripura", "uttar pradesh", "uttarakhand", "west bengal", "delhi", "jammu and kashmir",
  "ladakh", "puducherry", "chandigarh", "andaman and nicobar islands", "lakshadweep",
];

const tamilNaduPlaces = [
  "tamil nadu", "chennai", "coimbatore", "madurai", "tiruchirappalli", "trichy", "salem", "tirunelveli",
  "erode", "vellore", "thoothukudi", "thanjavur", "dindigul", "namakkal", "karur", "krishnagiri",
  "hosur", "kanchipuram", "chengalpattu", "cuddalore", "villupuram", "kallakurichi", "tirupattur",
  "ranipet", "tenkasi", "virudhunagar", "sivaganga", "ramanathapuram", "nilgiris", "ooty", "tiruppur",
  "perambalur", "ariyalur", "nagapattinam", "mayiladuthurai", "pudukkottai", "theni", "tiruvallur",
  "tiruvannamalai", "thiruvarur", "kanyakumari", "nagercoil", "pondicherry", "puducherry", "bengaluru",
  "bangalore", "mysuru", "mysore", "palakkad",
];

const otherIndianCities = ["bengaluru", "bangalore", "mysuru", "mysore", "hyderabad", "kochi", "thiruvananthapuram", "mumbai", "pune", "kolkata", "gurugram", "gurgaon", "noida"];

function normalizeLocation(value: string) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function containsLocationTerm(listing: string, terms: string[]) {
  const words = ` ${listing} `;
  return terms.some((term) => words.includes(` ${normalizeLocation(term)} `));
}

export function isIndianJobLocation(job: { location: string | null; country: string | null }) {
  if (job.country?.trim().toLocaleLowerCase() === "india") return true;
  const listing = normalizeLocation([job.location, job.country].filter(Boolean).join(" "));
  return containsLocationTerm(listing, [...indianStatesAndTerritories, ...tamilNaduPlaces, ...otherIndianCities]);
}

export function isTamilNaduOrNearbyJob(job: { location: string | null; country: string | null }) {
  const listing = normalizeLocation([job.location, job.country].filter(Boolean).join(" "));
  return containsLocationTerm(listing, tamilNaduPlaces);
}

export function rankJobsByLocationAndScore<T extends { published_at: string | null; location: string | null; country: string | null; is_remote: boolean }>(
  rows: T[],
  scoreFor: (row: T) => number,
  preferredLocations: string[],
): T[] {
  const preferred = preferredLocations.map(normalizeLocation).filter(Boolean);
  return rows
    .map((row, index) => {
      const location = normalizeLocation([row.location, row.country].filter(Boolean).join(" "));
      const locationWords = new Set(location.split(/\s+/).filter(Boolean));
      const preferenceMatch = preferred.some((place) => {
        const placeWords = place.split(/\s+/).filter(Boolean);
        return placeWords.length > 0 && placeWords.every((word) => locationWords.has(word));
      });
      const locationPriority = preferenceMatch ? 4 : isTamilNaduOrNearbyJob(row) ? 3 : isIndianJobLocation(row) ? 2 : row.is_remote ? 1 : 0;
      return { row, index, locationPriority, skillScore: scoreFor(row), published: row.published_at ? Date.parse(row.published_at) || 0 : 0 };
    })
    .sort((left, right) => right.locationPriority - left.locationPriority
      || right.skillScore - left.skillScore
      || right.published - left.published
      || left.index - right.index)
    .map(({ row }) => row);
}