import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { isPendingApproval, parseAdminRegistrationRequest } from "./request.ts";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const genericMessage = "If this email is approved, registration instructions will be sent. Confirm your email before signing in.";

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
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website cannot start administrator registration." }, 403, null);
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const registration = parseAdminRegistrationRequest(await request.json().catch(() => null));
  if (!registration) return jsonResponse({ error: "Enter valid registration details and matching passwords." }, 400, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return jsonResponse({ error: "Administrator registration is temporarily unavailable." }, 503, origin);

  try {
    const service = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: approval, error: approvalError } = await service
      .from("admin_registration_approvals")
      .select("id,status")
      .eq("email", registration.email)
      .maybeSingle();
    if (approvalError) return jsonResponse({ error: "Administrator registration is temporarily unavailable." }, 503, origin);

    if (isPendingApproval(approval)) {
      const signupClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
      await signupClient.auth.signUp({
        email: registration.email,
        password: registration.password,
        options: {
          emailRedirectTo: `${origin ?? "https://skilltrack-journey-guy.gptengineer.run"}/admin/register?verified=1`,
          data: { display_name: registration.fullName },
        },
      });
    }

    return jsonResponse({ success: true, message: genericMessage }, 202, origin);
  } catch {
    return jsonResponse({ success: true, message: genericMessage }, 202, origin);
  }
});