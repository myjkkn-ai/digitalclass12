import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";
import { canReadPublishedLearningResource } from "./resource-access.ts";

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

    const service = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const filePath = parsed.data.filePath;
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

    if (!canReadPublishedLearningResource(materialSubjectIds, publishedSubjectIds, Boolean(images?.length))) {
      return jsonResponse({ error: "This learning resource is not available." }, 404);
    }

    const { data: signedFile, error: signingError } = await service
      .storage.from("admin-learning-resources").createSignedUrl(filePath, 300);
    if (signingError || !signedFile?.signedUrl) return jsonResponse({ error: "This learning resource is not available." }, 404);
    return jsonResponse({ signedUrl: signedFile.signedUrl }, 200);
  } catch {
    return jsonResponse({ error: "The learning resource could not be opened. Please try again." }, 503);
  }
});