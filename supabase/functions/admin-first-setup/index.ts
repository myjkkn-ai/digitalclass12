import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import {
  canOpenFirstAdminSetup,
  matchesFirstAdminSetupCode,
  parseFirstAdminRegistration,
  parseFirstAdminStatusRequest,
} from "./request.ts";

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

function privilegedHeaders(serviceKey: string, contentType = true) {
  const headers: Record<string, string> = { apikey: serviceKey };
  if (!serviceKey.startsWith("sb_secret_")) headers.Authorization = `Bearer ${serviceKey}`;
  if (contentType) headers["Content-Type"] = "application/json";
  return headers;
}

async function readJson(response: Response) {
  return await response.json().catch(() => null) as unknown;
}

async function getSetupStatus(baseUrl: string, serviceKey: string) {
  const headers = {
    ...privilegedHeaders(serviceKey, false),
    "Accept-Profile": "public",
  };
  const [rolesResponse, settingsResponse] = await Promise.all([
    fetch(`${baseUrl}/rest/v1/user_roles?select=user_id&role=eq.admin&limit=1`, { headers }),
    fetch(`${baseUrl}/rest/v1/admin_bootstrap_settings?id=eq.1&select=claimed_at,allowed_email&limit=1`, { headers }),
  ]);
  if (!rolesResponse.ok || !settingsResponse.ok) throw new Error("Setup status could not be read.");

  const roles = await readJson(rolesResponse) as Array<{ user_id: string }> | null;
  const settings = await readJson(settingsResponse) as Array<{ claimed_at: string | null; allowed_email: string | null }> | null;
  const bootstrap = settings?.[0];
  const setupCodeConfigured = Boolean(Deno.env.get("ADMIN_FIRST_SETUP_CODE")?.trim());
  const hasAdministrator = Boolean(roles?.length);
  const bootstrapClaimed = Boolean(bootstrap?.claimed_at);
  const bootstrapReserved = Boolean(bootstrap?.allowed_email);

  return {
    available: canOpenFirstAdminSetup({
      adminCount: roles?.length ?? 0,
      bootstrapClaimed,
      bootstrapReserved,
      setupCodeConfigured,
    }),
    hasAdministrator,
    bootstrapClaimed,
    bootstrapReserved,
    setupCodeConfigured,
  };
}

async function deleteNewAuthUser(baseUrl: string, serviceKey: string, userId: string) {
  await fetch(`${baseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: privilegedHeaders(serviceKey, false),
  }).catch(() => undefined);
}

async function hasAdminRole(baseUrl: string, serviceKey: string, userId: string): Promise<boolean | null> {
  const response = await fetch(`${baseUrl}/rest/v1/user_roles?select=user_id&user_id=eq.${encodeURIComponent(userId)}&role=eq.admin&limit=1`, {
    headers: { ...privilegedHeaders(serviceKey, false), "Accept-Profile": "public" },
  }).catch(() => null);
  if (!response?.ok) return null;
  const rows = await readJson(response) as Array<{ user_id: string }> | null;
  return Boolean(rows?.length);
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website cannot start first-administrator setup." }, 403, null);
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  }
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const body: unknown = await request.json().catch(() => null);
  const statusRequest = parseFirstAdminStatusRequest(body);
  if (statusRequest) {
    const expectedCode = Deno.env.get("ADMIN_FIRST_SETUP_CODE")?.trim();
    if (!expectedCode || !(await matchesFirstAdminSetupCode(statusRequest.setupCode, expectedCode))) {
      return jsonResponse({ error: "First-administrator setup could not be verified." }, 403, origin);
    }
    const baseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!baseUrl || !serviceKey) return jsonResponse({ error: "First-administrator setup is temporarily unavailable." }, 503, origin);
    try {
      const status = await getSetupStatus(baseUrl, serviceKey);
      return jsonResponse({ available: status.available }, 200, origin);
    } catch {
      return jsonResponse({ error: "First-administrator setup is temporarily unavailable." }, 503, origin);
    }
  }

  const registration = parseFirstAdminRegistration(body);
  if (!registration) return jsonResponse({ error: "Check the required fields and enter matching passwords." }, 400, origin);

  const expectedCode = Deno.env.get("ADMIN_FIRST_SETUP_CODE")?.trim();
  if (!expectedCode || !(await matchesFirstAdminSetupCode(registration.setupCode, expectedCode))) {
    return jsonResponse({ error: "First-administrator setup could not be verified." }, 403, origin);
  }

  const baseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!baseUrl || !serviceKey) return jsonResponse({ error: "First-administrator setup is temporarily unavailable." }, 503, origin);

  let newUserId: string | null = null;
  try {
    const createResponse = await fetch(`${baseUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: privilegedHeaders(serviceKey),
      body: JSON.stringify({
        email: registration.email,
        password: registration.password,
        email_confirm: true,
        user_metadata: { display_name: registration.fullName, phone_number: registration.phoneNumber },
      }),
    });
    const created = await readJson(createResponse) as { id?: unknown; message?: unknown } | null;
    if (!createResponse.ok || typeof created?.id !== "string") {
      const alreadyExists = createResponse.status >= 400 && createResponse.status < 500;
      return jsonResponse({ error: alreadyExists ? "An account already exists for this email. Use another address or Admin Login." : "The first administrator account could not be created." }, alreadyExists ? 409 : 503, origin);
    }
    newUserId = created.id;

    const claimResponse = await fetch(`${baseUrl}/rest/v1/rpc/claim_first_admin_role`, {
      method: "POST",
      headers: {
        ...privilegedHeaders(serviceKey),
        "Accept-Profile": "public",
        "Content-Profile": "public",
      },
      body: JSON.stringify({ p_user_id: newUserId, p_email: registration.email }),
    });
    if (!claimResponse.ok) {
      const roleWasAssigned = await hasAdminRole(baseUrl, serviceKey, newUserId);
      if (roleWasAssigned === true) return jsonResponse({ success: true, message: "First administrator account created." }, 201, origin);
      if (roleWasAssigned === false) await deleteNewAuthUser(baseUrl, serviceKey, newUserId);
      return jsonResponse({ error: "First-administrator setup could not be claimed. Please try again." }, 503, origin);
    }
    const claimed = await readJson(claimResponse);
    if (claimed !== true) {
      await deleteNewAuthUser(baseUrl, serviceKey, newUserId);
      return jsonResponse({ error: "First-administrator setup could not be completed. Use a secure administrator invitation if setup has already been claimed." }, 409, origin);
    }

    return jsonResponse({ success: true, message: "First administrator account created." }, 201, origin);
  } catch {
    if (newUserId) {
      const roleWasAssigned = await hasAdminRole(baseUrl, serviceKey, newUserId);
      if (roleWasAssigned === true) return jsonResponse({ success: true, message: "First administrator account created." }, 201, origin);
      if (roleWasAssigned === false) await deleteNewAuthUser(baseUrl, serviceKey, newUserId);
    }
    return jsonResponse({ error: "First-administrator setup is temporarily unavailable." }, 503, origin);
  }
});