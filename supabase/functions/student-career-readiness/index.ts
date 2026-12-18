import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.3.8";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { GENERAL_ASSISTANT_GUIDANCE } from "../_shared/assistant-guidance.ts";
import { z } from "npm:zod@4.6.6";
import { calculateReadinessSnapshot } from "./readiness.ts";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const RequestSchema = z.object({ language: z.enum(["en", "ta"]) }).strict();
const ExplanationSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  nextSteps: z.array(z.string().trim().min(1).max(400)).min(3).max(5),
  caveat: z.string().trim().min(1).max(500),
}).strict();
const explanationJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    nextSteps: { type: "array", minItems: 3, maxItems: 5, items: { type: "string" } },
    caveat: { type: "string" },
  },
  required: ["summary", "nextSteps", "caveat"],
} as const;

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

async function readAllRows<T>(queryPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let page = 0; page < 10; page += 1) {
    const { data, error } = await queryPage(page * 1000, page * 1000 + 999);
    if (error) throw new Error("A student evidence list could not be loaded.");
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
  throw new Error("A student evidence list is too large to review safely.");
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website is not allowed to request a readiness review." }, 403, origin);
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  }
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ error: "Choose English or Tamil for the readiness explanation." }, 400, origin);

  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = request.headers.get("Authorization");
  if (!cloudUrl || !anonKey || !authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Sign in with an active student account to review career readiness." }, 401, origin);

  const caller = createClient(cloudUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: identity, error: identityError } = await caller.auth.getUser(authorization.slice("Bearer ".length));
  if (identityError || !identity.user) return jsonResponse({ error: "Your session has expired. Sign in again to continue." }, 401, origin);

  const [adminResult, moderatorResult, recruiterResult, activeResult] = await Promise.all([
    caller.rpc("has_role", { _user_id: identity.user.id, _role: "admin" }),
    caller.rpc("has_role", { _user_id: identity.user.id, _role: "moderator" }),
    caller.rpc("has_role", { _user_id: identity.user.id, _role: "recruiter" }),
    caller.rpc("is_current_user_active"),
  ]);
  if (adminResult.error || moderatorResult.error || recruiterResult.error || activeResult.error) return jsonResponse({ error: "Your account access could not be verified. Please try again later." }, 503, origin);
  if (activeResult.data !== true) return jsonResponse({ error: "Readiness reviews are available only to active student accounts." }, 403, origin);
  if (adminResult.data === true || moderatorResult.data === true || recruiterResult.data === true) return jsonResponse({ error: "Readiness reviews are available from a student account." }, 403, origin);

  try {
    const [profileResult, skillRows, assessmentResult, resumeResult, projectResult, certificateResult, practiceResult] = await Promise.all([
      caller.from("profiles").select("career_objective,career_interests").eq("id", identity.user.id).maybeSingle(),
      readAllRows((from, to) => caller.from("student_skills").select("self_assessed_percentage").eq("profile_id", identity.user.id).order("id").range(from, to)),
      caller.from("student_skill_assessments").select("score_percent").eq("profile_id", identity.user.id).order("completed_at", { ascending: false }).limit(100),
      caller.from("student_resumes").select("content").eq("profile_id", identity.user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
      caller.from("student_projects").select("id", { count: "exact", head: true }).eq("profile_id", identity.user.id),
      caller.from("student_certifications").select("id", { count: "exact", head: true }).eq("profile_id", identity.user.id),
      caller.from("student_career_practice_sessions").select("score_percent").eq("profile_id", identity.user.id).order("completed_at", { ascending: false }).limit(100),
    ]);

    const queryError = profileResult.error ?? assessmentResult.error ?? resumeResult.error ?? projectResult.error ?? certificateResult.error ?? practiceResult.error;
    if (queryError) return jsonResponse({ error: "Your saved career evidence could not be loaded. Please refresh and try again." }, 503, origin);
    const resumeContent = resumeResult.data?.content && typeof resumeResult.data.content === "object" && !Array.isArray(resumeResult.data.content)
      ? resumeResult.data.content
      : null;
    const careerInterests = profileResult.data?.career_interests ?? [];
    const careerObjective = profileResult.data?.career_objective?.trim() ?? "";
    const snapshot = calculateReadinessSnapshot({
      selfReportedSkillScores: skillRows.map(({ self_assessed_percentage }) => Number(self_assessed_percentage)).filter((value) => Number.isFinite(value) && value >= 0 && value <= 100),
      learningCheckScores: (assessmentResult.data ?? []).map(({ score_percent }) => Number(score_percent)).filter((value) => Number.isFinite(value) && value >= 0 && value <= 100),
      practiceScores: (practiceResult.data ?? []).map(({ score_percent }) => Number(score_percent)).filter((value) => Number.isFinite(value) && value >= 0 && value <= 100),
      latestResumeContent: resumeContent,
      projectCount: projectResult.count ?? 0,
      certificationCount: certificateResult.count ?? 0,
      hasCareerGoal: careerObjective.length > 0 || careerInterests.length > 0,
    });

    const languageRule = parsed.data.language === "ta" ? "Write in clear, natural Tamil, keeping common technical terms in English when clearer." : "Write in clear, natural English.";
    const instructions = [
      GENERAL_ASSISTANT_GUIDANCE,
      "You explain a provisional student career-readiness indicator, not a hiring decision or professional certification.",
      "Use only the supplied career objective and measured evidence categories. Explicitly distinguish self-reported skills and unverified student-entered records from server-scored learning checks and saved practice results.",
      "Do not invent missing evidence, job requirements, credentials, or eligibility. Give practical next steps the student can actually take within this app. Never promise employment or claim the score guarantees a result.",
      languageRule,
      "Return one concise summary, three to five ordered next steps, and one caveat. The score and evidence breakdown are computed by the application and must not be changed.",
    ].join(" ");

    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions,
      input: JSON.stringify({ careerObjective: careerObjective || null, careerInterests, readinessSnapshot: snapshot }),
      text: { format: { type: "json_schema", name: "career_readiness_explanation", strict: true, schema: explanationJsonSchema } },
    });
    let output = "";
    let completed = false;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") output += event.delta;
      else if (event.type === "response.completed") completed = true;
    }
    if (!completed || !output.trim()) return jsonResponse({ error: "The readiness explanation could not finish. Please try again later." }, 503, origin);
    let decoded: unknown;
    try {
      decoded = JSON.parse(output);
    } catch {
      return jsonResponse({ error: "The readiness explanation could not be read. Please try again later." }, 502, origin);
    }
    const explanation = ExplanationSchema.safeParse(decoded);
    if (!explanation.success) return jsonResponse({ error: "The readiness explanation did not meet the expected format." }, 502, origin);
    return jsonResponse({ snapshot, explanation: explanation.data }, 200, origin);
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("Career readiness model request failed.", { code: error.code, httpStatus: error.httpStatus, outcome: error.outcome, recovery: error.recovery, remote: error.remote, ids: error.ids });
      if (error.httpStatus === 402) return jsonResponse({ error: "AI readiness explanations need available workspace credits before another attempt." }, 402, origin);
      if (error.httpStatus === 403) return jsonResponse({ error: "AI readiness explanations are currently unavailable for this workspace or model." }, 403, origin);
      if (error.httpStatus === 429) return jsonResponse({ error: "AI readiness is busy. Please wait before requesting another review." }, 429, origin);
    } else {
      console.error("Career readiness request failed.", error instanceof Error ? error.message : "Unknown error");
    }
    return jsonResponse({ error: "Career readiness is temporarily unavailable. Your saved records are unchanged." }, 503, origin);
  }
});