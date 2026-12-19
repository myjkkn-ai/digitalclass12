import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import careerGuidanceData from "./career-guidance-data.json" with { type: "json" };
import { canReadStudentCareerGuidance } from "./access.ts";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

function jsonResponse(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Access-Control-Allow-Origin": origin ?? "*",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      Vary: "Origin",
    },
  });
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website is not allowed to request career guidance." }, 403, origin);
  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        ...corsHeaders,
        "Access-Control-Allow-Origin": origin ?? "*",
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        Vary: "Origin",
      },
    });
  }
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
  if (!token) return jsonResponse({ error: "Sign in with an active student account to view career guidance." }, 401, origin);

  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!cloudUrl || !anonKey) return jsonResponse({ error: "Career guidance is temporarily unavailable." }, 503, origin);

  try {
    const caller = createClient(cloudUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: identity, error: identityError } = await caller.auth.getUser(token);
    if (identityError || !identity.user) return jsonResponse({ error: "Your session has expired. Sign in again to continue." }, 401, origin);

    const [activeResult, adminResult, moderatorResult, recruiterResult, recruiterAccountResult] = await Promise.all([
      caller.rpc("is_current_user_active"),
      caller.rpc("has_role", { _user_id: identity.user.id, _role: "admin" }),
      caller.rpc("has_role", { _user_id: identity.user.id, _role: "moderator" }),
      caller.rpc("has_role", { _user_id: identity.user.id, _role: "recruiter" }),
      caller.from("recruiter_accounts").select("id").eq("id", identity.user.id).maybeSingle(),
    ]);

    if (activeResult.error || adminResult.error || moderatorResult.error || recruiterResult.error || recruiterAccountResult.error) {
      return jsonResponse({ error: "Your account access could not be verified." }, 503, origin);
    }

    const access = {
      authenticated: true,
      accountActive: activeResult.data,
      isAdmin: adminResult.data,
      isModerator: moderatorResult.data,
      isRecruiter: recruiterResult.data,
      hasRecruiterAccount: Boolean(recruiterAccountResult.data),
    };
    if (!canReadStudentCareerGuidance(access)) {
      return jsonResponse({ error: "Career guidance is available only to active student accounts." }, 403, origin);
    }

    return jsonResponse(careerGuidanceData, 200, origin);
  } catch {
    return jsonResponse({ error: "Career guidance is temporarily unavailable." }, 503, origin);
  }
});