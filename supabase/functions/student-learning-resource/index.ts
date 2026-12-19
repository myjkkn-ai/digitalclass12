import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";
import { getCurrentAccountActivity } from "../_shared/account-access.ts";
import { canReadLearningResource } from "./resource-access.ts";

const RequestSchema = z.object({
  filePath: z.string().trim().min(1).max(512),
}).strict();

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405);

  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ error: "Choose a published learning resource." }, 400);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!token) {
    return jsonResponse({ error: "Sign in to open this learning resource." }, 401);
  }
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: "The learning resource service is temporarily unavailable." }, 503);
  }

  try {
    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: identity, error: identityError } = await caller.auth.getUser(token);
    if (identityError || !identity.user) return jsonResponse({ error: "Sign in to open this learning resource." }, 401);

    const accountActivity = await getCurrentAccountActivity(() => caller.rpc("is_current_user_active"));
    if (accountActivity === "unavailable") return jsonResponse({ error: "The learning resource access could not be verified." }, 503);
    if (accountActivity !== "active") return jsonResponse({ error: "This account is not allowed to open learning resources." }, 403);

    const service = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const filePath = parsed.data.filePath;
    const { data: adminRole, error: adminRoleError } = await caller.rpc("has_role", {
      _user_id: identity.user.id,
      _role: "admin",
    });
    if (adminRoleError) return jsonResponse({ error: "The learning resource could not be checked." }, 503);
    const isAdmin = adminRole === true;

    if (!isAdmin) {
      const [{ data: materials, error: materialError }, { data: images, error: imageError }] = await Promise.all([
        service.from("study_materials").select("subject_id").eq("file_path", filePath).eq("is_published", true),
        service.from("subjects").select("id").eq("image_path", filePath).eq("is_published", true),
      ]);
      if (materialError || imageError) return jsonResponse({ error: "The learning resource could not be checked." }, 503);

      const materialSubjectIds = [...new Set((materials ?? []).map((row) => row.subject_id as string))];
      let publishedSubjectIds: string[] = [];
      if (materialSubjectIds.length) {
        const { data: subjects, error: subjectError } = await service
          .from("subjects")
          .select("id")
          .in("id", materialSubjectIds)
          .eq("is_published", true);
        if (subjectError) return jsonResponse({ error: "The learning resource could not be checked." }, 503);
        publishedSubjectIds = (subjects ?? []).map((subject) => subject.id as string);
      }

      if (!canReadLearningResource(false, materialSubjectIds, publishedSubjectIds, Boolean(images?.length))) {
        return jsonResponse({ error: "This learning resource is not available." }, 404);
      }
    }

    const { data: file, error: downloadError } = await service.storage.from("admin-learning-resources").download(filePath);
    if (downloadError || !file) return jsonResponse({ error: "This learning resource is not available." }, 404);

    const contentType = file.type || "application/octet-stream";
    const inlineTypes = new Set([
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "text/plain",
      "video/mp4",
      "video/quicktime",
      "video/webm",
    ]);
    return new Response(file, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": contentType,
        "Content-Disposition": inlineTypes.has(contentType) ? "inline" : "attachment",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return jsonResponse({ error: "The learning resource could not be opened. Please try again." }, 503);
  }
});