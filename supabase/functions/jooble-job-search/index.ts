import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { diagnoseJoobleSearchResponse, JOOBLE_MARKETS, JoobleSearchRequestSchema, parseJoobleSearchResults } from "./search.ts";

const PAGE_SIZE = 20;

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405);

  const parsedRequest = JoobleSearchRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsedRequest.success) {
    return jsonResponse({ error: "Enter a supported Jooble country, a search term, and a location." }, 400);
  }

  const { countryCode, keywords, location, page } = parsedRequest.data;
  const market = JOOBLE_MARKETS[countryCode];
  const apiKey = Deno.env.get(market.secretName);
  if (!apiKey) return jsonResponse({ error: `Jooble is not configured for ${market.country} yet.` }, 503);

  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!cloudUrl || !serviceRoleKey) return jsonResponse({ error: "Job search is temporarily unavailable." }, 503);

  try {
    const providerResponse = await fetch(`https://${market.apiHost}/api/${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ keywords, location, page, ResultOnPage: PAGE_SIZE }),
      signal: AbortSignal.timeout(18_000),
    });
    if (!providerResponse.ok) {
      const providerErrorText = (await providerResponse.text().catch(() => ""))
        .replaceAll(apiKey, "[redacted]")
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;|&#160;/gi, " ")
        .replace(/\s+/g, " ")
        .slice(0, 400);
      console.error(`Jooble search failed with HTTP ${providerResponse.status}; content-type=${providerResponse.headers.get("content-type") ?? "unknown"}; response=${providerErrorText}`);
      const message = providerResponse.status === 403
        ? `Jooble denied the ${market.country} search (HTTP 403). Check this market's REST API access with Jooble.`
        : `Jooble could not complete the ${market.country} search. Try again later.`;
      return jsonResponse({ error: message, providerStatus: providerResponse.status }, 502);
    }

    const rawResponse = await providerResponse.json().catch(() => null);
    const searchResults = parseJoobleSearchResults(rawResponse, countryCode, new Date().toISOString());
    if (!searchResults) return jsonResponse({ error: `Jooble returned an unsupported response for ${market.country}. Try again later.` }, 502);
    if ((searchResults.receivedCount > 0 || searchResults.totalCount > 0) && searchResults.listings.length === 0) {
      return jsonResponse({
        error: `Jooble returned a total but no usable ${market.country} listing details; no results were saved.`,
        mappingDiagnostics: diagnoseJoobleSearchResponse(rawResponse),
      }, 502);
    }

    if (searchResults.listings.length) {
      const service = createClient(cloudUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
      const { error } = await service.from("job_listings")
        .upsert(searchResults.listings, { onConflict: "source,external_id" });
      if (error) return jsonResponse({ error: `The verified ${market.country} listings could not be saved. Please try again.` }, 503);
    }

    const totalPages = Math.min(Math.ceil(searchResults.totalCount / PAGE_SIZE), 20);
    return jsonResponse({
      countryCode,
      country: market.country,
      page,
      pageSize: PAGE_SIZE,
      totalCount: searchResults.totalCount,
      totalPages,
      storedListings: searchResults.listings.length,
    }, 200);
  } catch {
    return jsonResponse({ error: `Jooble could not complete the ${market.country} search. Try again later.` }, 502);
  }
});