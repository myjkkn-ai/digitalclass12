import { JOOBLE_MARKETS, JoobleSearchRequestSchema, parseJoobleSearchResults } from "./search.ts";

Deno.test("Jooble search requests are limited to supported markets and bounded inputs", () => {
  const valid = JoobleSearchRequestSchema.safeParse({ countryCode: "in", keywords: "Python developer", location: "Chennai", page: 2 });
  if (!valid.success || valid.data.page !== 2) throw new Error("A valid India search request was rejected.");

  const unsupportedCountry = JoobleSearchRequestSchema.safeParse({ countryCode: "xx", keywords: "engineer", location: "Anywhere" });
  if (unsupportedCountry.success) throw new Error("An unsupported market was accepted.");

  const longKeyword = JoobleSearchRequestSchema.safeParse({ countryCode: "in", keywords: "x".repeat(121), location: "Chennai" });
  if (longKeyword.success) throw new Error("An oversized search keyword was accepted.");
});

Deno.test("country-specific Jooble keys are mapped without exposing their values", () => {
  if (JOOBLE_MARKETS.in.country !== "India" || JOOBLE_MARKETS.in.apiHost !== "in.jooble.org" || JOOBLE_MARKETS.in.secretName !== "JOOBLE_INDIA_API_KEY") {
    throw new Error("India did not map to its dedicated key and country label.");
  }
  if (JOOBLE_MARKETS.ja.country !== "Japan" || JOOBLE_MARKETS.ja.apiHost !== "ja.jooble.org" || JOOBLE_MARKETS.ae.country !== "United Arab Emirates") {
    throw new Error("Regional Jooble country names were not mapped correctly.");
  }
});

Deno.test("Jooble results keep source links and leave unsupported details empty", () => {
  const result = parseJoobleSearchResults({
    totalCount: 37,
    jobs: [
      {
        id: 1024,
        title: "Python Developer",
        company: "Example employer",
        location: "Chennai, Tamil Nadu",
        snippet: "<p>Build Python services.</p>",
        salary: "INR 300,000–500,000 per year",
        type: "Full-time",
        link: "https://jooble.org/jdp/example",
        updated: "2026-12-18T10:00:00Z",
      },
      { id: 1025, title: "Listing without employer", link: "https://jooble.org/jdp/missing-company" },
      { id: 1026, title: "Listing with an unsafe URL", company: "Example employer", link: "http://example.com/job" },
    ],
  }, "in", "2026-12-19T12:00:00.000Z");

  if (!result || result.totalCount !== 37 || result.listings.length !== 1) throw new Error("Jooble results were not filtered or counted correctly.");
  const listing = result.listings[0];
  if (listing.source !== "jooble" || listing.country !== "India" || listing.external_id !== "in:jooble.org/jdp/example") throw new Error("The listing source or canonical source-page identity was not preserved.");
  if (listing.application_url !== "https://jooble.org/jdp/example" || listing.source_url !== listing.application_url) throw new Error("The original Jooble application link was not preserved.");
  if (listing.required_skills.length || listing.qualification !== null || listing.minimum_experience !== null) throw new Error("Unsupported job details were fabricated.");
  if (listing.description !== "Build Python services." || listing.salary_text !== "INR 300,000–500,000 per year") throw new Error("The source description or salary was not preserved.");
});

Deno.test("Jooble source-page identity remains stable with signed provider IDs", () => {
  const result = parseJoobleSearchResults({
    totalCount: 1,
    jobs: [{ id: -801, title: "Data Analyst", company: "Example employer", link: "https://jooble.org/jdp/signed-id" }],
  }, "in", "2026-12-19T12:00:00.000Z");
  if (!result || result.listings[0]?.external_id !== "in:jooble.org/jdp/signed-id") throw new Error("A source page was not retained when its provider ID was signed.");
});

Deno.test("Jooble source-page identity does not depend on an imprecise numeric provider ID", () => {
  const sourceUrl = "https://jooble.org/jdp/large-id";
  const result = parseJoobleSearchResults({
    totalCount: 1,
    jobs: [{ id: Number.MAX_SAFE_INTEGER + 1, title: "QA Engineer", company: "Example employer", link: sourceUrl }],
  }, "in", "2026-12-19T12:00:00.000Z");
  if (!result || result.listings[0]?.external_id !== "in:jooble.org/jdp/large-id") throw new Error("An imprecise provider ID affected the stable source identity.");
});

Deno.test("Jooble removes repeated source pages with different tracking parameters before storage", () => {
  const result = parseJoobleSearchResults({
    totalCount: 2,
    jobs: [
      { id: 1, title: "Developer", company: "Example employer", link: "https://in.jooble.org/desc/123?ckey=first" },
      { id: -2, title: "Developer", company: "Example employer", link: "https://in.jooble.org/desc/123?ckey=second" },
    ],
  }, "in", "2026-12-19T12:00:00.000Z");
  if (!result || result.listings.length !== 1 || result.listings[0].application_url !== "https://in.jooble.org/desc/123?ckey=first") {
    throw new Error("Repeated Jooble source pages were not reduced to one original application link.");
  }
});