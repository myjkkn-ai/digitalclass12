import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";
import { contentDisposition, isUserCurrentlyActive, storagePathBelongsToProfile } from "./access.ts";

const RequestSchema = z.object({
  documentId: z.string().uuid(),
  download: z.boolean().optional().default(false),
}).strict();

const DOCUMENT_BUCKET = "student-career-documents";
const INLINE_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

function jsonResponse(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse("This request is not supported.", 405);

  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonResponse("Choose a saved document to open.", 400);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
  if (!token) return jsonResponse("Sign in to open this private document.", 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse("Private document access is temporarily unavailable.", 503);
  }

  try {
    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: identity, error: identityError } = await caller.auth.getUser(token);
    if (identityError || !identity.user) return jsonResponse("Sign in to open this private document.", 401);

    const service = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: authAccount, error: authAccountError } = await service.auth.admin.getUserById(identity.user.id);
    if (authAccountError) return jsonResponse("Account access could not be verified.", 503);
    const authUser = authAccount.user as (typeof authAccount.user & { banned_until?: string | null }) | null;
    if (!authUser || !isUserCurrentlyActive(authUser.banned_until)) {
      return jsonResponse("This account is not allowed to open private documents.", 403);
    }

    const { data: adminRole, error: roleError } = await service
      .from("user_roles")
      .select("user_id")
      .eq("user_id", identity.user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (roleError) return jsonResponse("Document access could not be verified.", 503);

    let documentQuery = service
      .from("student_documents")
      .select("profile_id, storage_path, original_filename, mime_type")
      .eq("id", parsed.data.documentId);
    if (!adminRole) documentQuery = documentQuery.eq("profile_id", identity.user.id);

    const { data: document, error: documentError } = await documentQuery.maybeSingle();
    if (documentError) return jsonResponse("The private document could not be checked.", 503);
    if (!document || !storagePathBelongsToProfile(document.profile_id, document.storage_path)) {
      return jsonResponse("This private document is not available.", 404);
    }

    const { data: file, error: fileError } = await service.storage.from(DOCUMENT_BUCKET).download(document.storage_path);
    if (fileError || !file) return jsonResponse("This private document is not available.", 404);

    const canPreview = INLINE_MIME_TYPES.has(document.mime_type);
    const disposition = contentDisposition(document.original_filename, parsed.data.download || !canPreview);
    return new Response(file, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": document.mime_type,
        "Content-Disposition": disposition,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return jsonResponse("The private document could not be opened. Please try again.", 503);
  }
});