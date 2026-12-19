import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getCurrentAccountActivity } from "../_shared/account-access.ts";
import { canSendAdminInvite, parseAdminInviteRequest } from "./request.ts";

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
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website cannot start administrator registration." }, 403, null);
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const invite = parseAdminInviteRequest(await request.json().catch(() => null));
  if (!invite) return jsonResponse({ error: "Enter a valid approved email address." }, 400, origin);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Administrator sign-in is required." }, 401, origin);
  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return jsonResponse({ error: "Administrator sign-in is required." }, 401, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return jsonResponse({ error: "Administrator invitations are temporarily unavailable." }, 503, origin);

  try {
    const service = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: claimsResult, error: claimsError } = await callerClient.auth.getClaims(token);
    const callerId = typeof claimsResult?.claims?.sub === "string" ? claimsResult.claims.sub : null;
    if (claimsError || !callerId) return jsonResponse({ error: "Administrator sign-in is required." }, 401, origin);

    const accountActivity = await getCurrentAccountActivity(() => callerClient.rpc("is_current_user_active"));
    if (accountActivity === "unavailable") return jsonResponse({ error: "Your administrator access could not be verified." }, 503, origin);
    if (accountActivity !== "active") return jsonResponse({ error: "An active administrator account is required to send invitations." }, 403, origin);

    const { data: adminRole, error: roleError } = await service
      .from("user_roles")
      .select("user_id")
      .eq("user_id", callerId)
      .eq("role", "admin")
      .maybeSingle();
    if (roleError) return jsonResponse({ error: "Administrator invitations are temporarily unavailable." }, 503, origin);
    if (!adminRole) return jsonResponse({ error: "Administrator access is required to send invitations." }, 403, origin);

    const { data: approval, error: approvalError } = await service
      .from("admin_registration_approvals")
      .select("id,status")
      .eq("email", invite.email)
      .maybeSingle();
    if (approvalError) return jsonResponse({ error: "Administrator invitations are temporarily unavailable." }, 503, origin);
    if (!approval || !canSendAdminInvite({ userId: callerId, isAdmin: true, approval })) {
      return jsonResponse({ error: "No pending administrator approval is available for that address." }, 404, origin);
    }

    const { data: invitation, error: invitationError } = await service
      .from("admin_registration_approvals")
      .update({ status: "invited", invited_at: new Date().toISOString(), invited_by: callerId })
      .eq("id", approval.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (invitationError) return jsonResponse({ error: "The approved address could not be prepared for invitation." }, 503, origin);
    if (!invitation) return jsonResponse({ error: "This approval has already been invited or used. Refresh the administrator list." }, 409, origin);

    const { error: inviteError } = await service.auth.admin.inviteUserByEmail(invite.email, {
      redirectTo: `${origin ?? "https://skilltrack-journey-guy.gptengineer.run"}/admin/register`,
      data: { display_name: invite.email.split("@")[0].slice(0, 100) || "Administrator" },
    });
    if (inviteError) {
      await service.from("admin_registration_approvals")
        .update({ status: "pending", invited_at: null, invited_by: null })
        .eq("id", invitation.id)
        .eq("status", "invited")
        .eq("invited_by", callerId);
      return jsonResponse({ error: "The invitation could not be sent. That email may already have an Auth account, or email delivery is unavailable." }, 409, origin);
    }

    return jsonResponse({ success: true, message: "A secure administrator invitation has been sent." }, 200, origin);
  } catch {
    return jsonResponse({ error: "Administrator invitations are temporarily unavailable." }, 503, origin);
  }
});