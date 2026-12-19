import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getCurrentAccountActivity } from "../_shared/account-access.ts";
import { normalizeMapplsSuggestions, parseMapplsSearchRequest } from "./request.ts";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

function jsonResponse(body: Record<string, unknown>, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Access-Control-Allow-Origin": origin ?? "*",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      Vary: "Origin",
    },
  });
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website cannot search Indian locations." }, 403, null);
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const query = parseMapplsSearchRequest(await request.json().catch(() => null));
  if (!query) return jsonResponse({ error: "Enter at least 2 characters to search for a location." }, 400, origin);

  const authorization = request.headers.get("Authorization");
  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!authorization?.startsWith("Bearer ") || !cloudUrl || !anonKey) return jsonResponse({ error: "Sign in to search for locations." }, 401, origin);
  const caller = createClient(cloudUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: identity, error: identityError } = await caller.auth.getUser(authorization.slice("Bearer ".length));
  if (identityError || !identity.user) return jsonResponse({ error: "Your session has expired. Sign in again to search locations." }, 401, origin);

  const accountActivity = await getCurrentAccountActivity(() => caller.rpc("is_current_user_active"));
  if (accountActivity === "unavailable") return jsonResponse({ error: "Your account access could not be verified." }, 503, origin);
  if (accountActivity !== "active") return jsonResponse({ error: "An active account is required to search locations." }, 403, origin);

  const mapplsApiKey = Deno.env.get("MAPPLS_API_KEY");
  if (!mapplsApiKey) return jsonResponse({ error: "Mappls location search is not configured yet. The project owner must add its API key in Project Settings → Secrets." }, 503, origin);

  try {
    const params = new URLSearchParams({
      query,
      access_token: mapplsApiKey,
      region: "IND",
      tokenizeAddress: "",
    });
    const response = await fetch(`https://search.mappls.com/search/places/autosuggest/json?${params.toString()}`, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      return jsonResponse({ error: "Mappls location search could not be completed.", providerStatus: response.status }, 502, origin);
    }
    const providerData = await response.json().catch(() => null);
    return jsonResponse({ suggestions: normalizeMapplsSuggestions(providerData) }, 200, origin);
  } catch {
    return jsonResponse({ error: "Mappls location search is temporarily unavailable. Please try again." }, 502, origin);
  }
});