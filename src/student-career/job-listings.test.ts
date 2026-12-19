import { describe, expect, it } from "vitest";
import { chunksOf, isIndianJobLocation, isTamilNaduOrNearbyJob, loadPagedRows, rankJobsByLocationAndScore, rankListingsByScore, uniqueById, uniqueBySourceExternalId } from "./job-listings";

describe("job listing retrieval helpers", () => {
  it("reads every page rather than stopping at the first response cap", async () => {
    const source = Array.from({ length: 1433 }, (_, id) => id);
    const ranges: Array<[number, number]> = [];
    const result = await loadPagedRows(async (from, to) => {
      ranges.push([from, to]);
      return source.slice(from, to + 1);
    }, 500);

    expect(result).toHaveLength(1433);
    expect(result.at(-1)).toBe(1432);
    expect(ranges).toEqual([[0, 499], [500, 999], [1000, 1499]]);
  });

  it("uses the row ID for uniqueness and the source plus external ID for feed deduplication", () => {
    expect(uniqueById([{ id: "a" }, { id: "a" }, { id: "b" }])).toEqual([{ id: "a" }, { id: "b" }]);
    expect(uniqueBySourceExternalId([
      { id: "1", source: "feed-a", external_id: "job-1" },
      { id: "2", source: "feed-a", external_id: "JOB-1" },
      { id: "3", source: "feed-b", external_id: "job-1" },
    ])).toEqual([
      { id: "1", source: "feed-a", external_id: "job-1" },
      { id: "3", source: "feed-b", external_id: "job-1" },
    ]);
  });

  it("deduplicates repeated provider source pages even when the provider assigns different IDs and tracking query strings", () => {
    const rows = [
      { id: "1", source: "jooble", external_id: "in:job-a", source_url: "https://in.jooble.org/desc/123?ckey=one" },
      { id: "2", source: "jooble", external_id: "in:job-b", source_url: "https://in.jooble.org/desc/123?ckey=two" },
      { id: "3", source: "jooble", external_id: "in:job-c", application_url: "https://in.jooble.org/desc/456?ckey=three" },
      { id: "4", source: "another-source", external_id: "other:job-a", source_url: "https://in.jooble.org/desc/123?ckey=four" },
    ];
    expect(uniqueBySourceExternalId(rows)).toEqual([rows[0], rows[2], rows[3]]);
  });

  it("splits large ID lookups into request-safe batches", () => {
    expect(chunksOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("ranks by skill score, then newest listing, and preserves ties", () => {
    const rows = [
      { id: "older", published_at: "2026-01-01T00:00:00Z" },
      { id: "best", published_at: "2025-01-01T00:00:00Z" },
      { id: "newer", published_at: "2026-06-01T00:00:00Z" },
    ];
    expect(rankListingsByScore(rows, (row) => row.id === "best" ? 90 : 60).map((row) => row.id)).toEqual(["best", "newer", "older"]);
  });

  it("recognizes Indian and Tamil Nadu listings even when the country field is blank", () => {
    expect(isIndianJobLocation({ location: "Chennai, Tamil Nadu", country: null })).toBe(true);
    expect(isTamilNaduOrNearbyJob({ location: "Coimbatore", country: null })).toBe(true);
    expect(isIndianJobLocation({ location: "Berlin", country: "Germany" })).toBe(false);
  });

  it("puts the student's preferred location first, then Tamil Nadu, India, remote, and international roles", () => {
    const jobs = [
      { id: "abroad", location: "London", country: "United Kingdom", is_remote: false, published_at: "2026-06-01" },
      { id: "india", location: "Mumbai", country: "India", is_remote: false, published_at: "2026-06-01" },
      { id: "remote", location: "Worldwide", country: null, is_remote: true, published_at: "2026-06-01" },
      { id: "tn", location: "Madurai", country: null, is_remote: false, published_at: "2026-06-01" },
      { id: "preferred", location: "Pune, Maharashtra", country: "India", is_remote: false, published_at: "2026-06-01" },
    ];
    expect(rankJobsByLocationAndScore(jobs, () => 0, ["Pune"]).map((job) => job.id)).toEqual(["preferred", "tn", "india", "remote", "abroad"]);
  });

  it("does not treat a shared word in country names as a preferred-location match", () => {
    const jobs = [
      { id: "uk", location: "London, England", country: "United Kingdom", is_remote: false, published_at: null },
      { id: "us", location: "Boston, MA", country: "United States", is_remote: false, published_at: null },
      { id: "remote", location: "Worldwide", country: null, is_remote: true, published_at: null },
    ];
    expect(rankJobsByLocationAndScore(jobs, () => 0, ["United States"]).map((job) => job.id)).toEqual(["us", "remote", "uk"]);
  });
});