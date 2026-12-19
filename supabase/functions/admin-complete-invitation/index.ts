import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getCurrentAccountActivity } from "../_shared/account-access.ts";
import { isValidInvitation, parseInvitationAction, parseInvitationCompletion } from "./request.ts";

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
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website cannot complete administrator registration." }, 403, null);
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  }
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const body: unknown = await request.json().catch(() => null);
  const action = parseInvitationAction(body);
  const completion = parseInvitationCompletion(body);
  if (!action && !completion) return jsonResponse({ error: "Check the required fields and enter matching passwords." }, 400, origin);

  const baseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!baseUrl || !anonKey || !serviceKey || !authorization?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Open the secure invitation email and sign in to continue." }, 401, origin);
  }

  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return jsonResponse({ error: "Open the secure invitation email and sign in to continue." }, 401, origin);

  const caller = createClient(baseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const service = createClient(baseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  try {
    const { data: identity, error: identityError } = await caller.auth.getUser(token);
    const authUser = identity.user;
    if (identityError || !authUser?.email) return jsonResponse({ error: "Your invitation session has expired. Open the latest invitation email." }, 401, origin);
    if (!authUser.email_confirmed_at) return jsonResponse({ error: "Confirm the invited email address before completing administrator registration." }, 403, origin);

    const accountActivity = await getCurrentAccountActivity(() => caller.rpc("is_current_user_active"));
    if (accountActivity === "unavailable") return jsonResponse({ error: "Your account access could not be verified. Please try again." }, 503, origin);
    if (accountActivity !== "active") return jsonResponse({ error: "An active account is required to complete administrator registration." }, 403, origin);

    const { data: approval, error: approvalError } = await service
      .from("admin_registration_approvals")
      .select("id,email,status,invited_at,registered_user_id")
      .eq("email", authUser.email.trim().toLowerCase())
      .maybeSingle();
    if (approvalError) return jsonResponse({ error: "The invitation could not be verified right now. Please try again." }, 503, origin);

    if (action === "status") {
      const completed = approval?.status === "registered" && approval.registered_user_id === authUser.id;
      return jsonResponse({ valid: isValidInvitation({
        sessionEmail: authUser.email,
        confirmed: Boolean(authUser.email_confirmed_at),
        invitationEmail: approval?.email,
        status: approval?.status,
        invitedAt: approval?.invited_at,
      }), completed }, 200, origin);
    }

    if (!completion) return jsonResponse({ error: "Check the required fields and enter matching passwords." }, 400, origin);
    const invitationValid = isValidInvitation({
      sessionEmail: authUser.email,
      confirmed: Boolean(authUser.email_confirmed_at),
      invitationEmail: approval?.email,
      status: approval?.status,
      invitedAt: approval?.invited_at,
    });
    if (!invitationValid) {
      const alreadyCompleted = approval?.status === "registered" && approval.registered_user_id === authUser.id;
      return jsonResponse({ error: alreadyCompleted ? "This administrator invitation has already been completed. Sign in from Admin Login." : "This invitation is invalid, revoked, or already used. Ask an administrator for a new invitation." }, 409, origin);
    }

    const { error: passwordError } = await service.auth.admin.updateUserById(authUser.id, {
      password: completion.password,
      user_metadata: { ...authUser.user_metadata, display_name: completion.fullName.trim(), phone_number: completion.phoneNumber.trim() },
    });
    if (passwordError) return jsonResponse({ error: "The account password could not be saved. Please try again." }, 503, origin);

    const { data: completedRegistration, error: completionError } = await service.rpc("complete_invited_admin_registration", {
      p_user_id: authUser.id,
      p_email: authUser.email.trim().toLowerCase(),
      p_full_name: completion.fullName.trim(),
      p_phone_number: completion.phoneNumber.trim(),
    });
    if (completionError) return jsonResponse({ error: "The administrator profile and access could not be completed. Please retry from the invitation page." }, 503, origin);
    if (completedRegistration !== true) {
      return jsonResponse({ error: "The invitation was revoked or used before registration completed. Ask an administrator for a new invitation." }, 409, origin);
    }

    return jsonResponse({ success: true, message: "Administrator registration completed." }, 200, origin);
  } catch {
    return jsonResponse({ error: "Administrator registration could not be completed right now. Please try again." }, 503, origin);
  }
});