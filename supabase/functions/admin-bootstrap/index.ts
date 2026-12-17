import { createClient, type User } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const SetupRequest = z.object({ email: z.string().trim().email().max(320) }).strict();
type SetupUser = User & { email_confirmed_at?: string | null };

function response(body: Record<string, unknown>, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Access-Control-Allow-Origin": origin ?? "*",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      Vary: "Origin",
    },
  });
}

async function findUserByEmail(service: ReturnType<typeof createClient>, email: string) {
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = (data.users as SetupUser[]).find((item) => item.email?.trim().toLowerCase() === email);
    if (user) return user;
    if (data.users.length < 1000) break;
  }
  return null;
}

async function setupState(service: ReturnType<typeof createClient>) {
  const [admins, settings] = await Promise.all([
    service.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role", "admin"),
    service.from("admin_bootstrap_settings").select("allowed_email,claimed_at").eq("id", 1).maybeSingle(),
  ]);
  if (admins.error || settings.error) throw new Error("Setup status unavailable");
  const allowedEmail = settings.data?.allowed_email?.trim().toLowerCase() ?? "";
  return {
    allowedEmail,
    available: (admins.count ?? 0) === 0 && Boolean(allowedEmail) && settings.data?.claimed_at === null,
  };
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) {
    return new Response(JSON.stringify({ error: "This website is not allowed to use first-administrator setup." }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } });
  }
  if (request.method !== "GET" && request.method !== "POST") return response({ error: "This request is not supported." }, 405, origin);

  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!cloudUrl || !anonKey || !serviceKey) return response({ error: "First-administrator setup is unavailable." }, 503, origin);

  const service = createClient(cloudUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const state = await setupState(service);
    if (request.method === "GET") return response({ available: state.available }, 200, origin);
    if (!state.available) return response({ success: false, error: "First-administrator setup is not available." }, 409, origin);

    const parsed = SetupRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return response({ success: false, error: "Enter a valid email address." }, 400, origin);
    const email = parsed.data.email.toLowerCase();
    const genericMessage = "If this address is eligible, setup instructions have been sent.";
    if (email !== state.allowedEmail) return response({ success: true, message: genericMessage }, 200, origin);

    const existing = await findUserByEmail(service, email);
    if (existing?.email_confirmed_at) {
      const { error } = await service.rpc("try_assign_bootstrap_admin", { _user_id: existing.id });
      if (error) throw error;
      return response({ success: true, message: "Your email is already verified. You can now try signing in." }, 200, origin);
    }

    if (existing) {
      const publicClient = createClient(cloudUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
      const { error } = await publicClient.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${origin ?? "https://skilltrack-journey-guy.gptengineer.run"}/admin/login` },
      });
      if (error) throw error;
      return response({ success: true, message: genericMessage }, 200, origin);
    }

    const { error } = await service.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${origin ?? "https://skilltrack-journey-guy.gptengineer.run"}/admin/complete-setup`,
    });
    if (error) throw error;
    return response({ success: true, message: genericMessage }, 200, origin);
  } catch {
    console.error("First-administrator setup could not be completed.");
    return response({ success: false, error: "First-administrator setup could not be completed. Please try again." }, 500, origin);
  }
});