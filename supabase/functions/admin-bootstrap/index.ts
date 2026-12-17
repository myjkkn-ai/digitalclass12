import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.24.2";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const BodySchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().max(100).default(""),
}).strict();

function response(body: Record<string, unknown>, status: number, origin: string | null) {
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
  if (origin && !allowedOrigins.has(origin)) return response({ error: "This website is not allowed to set up the admin account." }, 403, origin);
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return response({ error: "This request is not supported." }, 405, origin);

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return response({ error: "Use a valid email and a password with at least 8 characters." }, 400, origin);
  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!cloudUrl || !anonKey || !serviceKey) return response({ error: "Initial administrator setup is unavailable." }, 503, origin);

  try {
    const service = createClient(cloudUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: admins, error: roleError } = await service.from("user_roles").select("user_id").eq("role", "admin").limit(1);
    const { data: bootstrap, error: bootstrapError } = await service.from("admin_bootstrap_settings").select("allowed_email,claimed_at").eq("id", 1).single();
    if (roleError || bootstrapError) return response({ error: "Initial administrator setup is unavailable." }, 503, origin);

    if (!(admins?.length) && !bootstrap.claimed_at && bootstrap.allowed_email && bootstrap.allowed_email.toLowerCase() === parsed.data.email.toLowerCase()) {
      const anon = createClient(cloudUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
      await anon.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${origin ?? new URL(cloudUrl).origin}/admin/login`,
          data: { display_name: parsed.data.displayName },
        },
      });
    }
    return response({ success: true, message: "If this address is approved for initial admin setup, check its inbox for a confirmation link." }, 200, origin);
  } catch {
    return response({ error: "Setup could not be started. Please try again later." }, 503, origin);
  }
});