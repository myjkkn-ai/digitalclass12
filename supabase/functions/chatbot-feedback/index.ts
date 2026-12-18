import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";
import { createArchiveConversationKey } from "../_shared/chat-archive.ts";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const BodySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("response"),
    conversationKey: z.string().min(1).max(128).regex(/^[A-Za-z0-9._-]+$/),
    messageKey: z.string().min(1).max(128).regex(/^[A-Za-z0-9._-]+$/),
    rating: z.number().int().min(1).max(5),
    report: z.string().trim().max(2000).default(""),
  }).strict(),
  z.object({
    kind: z.literal("general"),
    category: z.enum(["suggestion", "issue"]),
    message: z.string().trim().min(1).max(2000),
  }).strict(),
]);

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
  if (origin && !allowedOrigins.has(origin)) return response({ error: "This website is not allowed to submit feedback." }, 403, origin);
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return response({ error: "This request is not supported." }, 405, origin);

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return response({ error: "Please check the feedback and try again." }, 400, origin);

  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!cloudUrl || !anonKey || !serviceKey) return response({ error: "Feedback is temporarily unavailable." }, 503, origin);

  let userId: string | null = null;
  const authorization = request.headers.get("Authorization");
  if (authorization?.startsWith("Bearer ")) {
    const token = authorization.slice("Bearer ".length);
    if (token.split(".").length === 3) {
      const authClient = createClient(cloudUrl, anonKey, {
        global: { headers: { Authorization: authorization } },
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await authClient.auth.getUser(token);
      if (error || !data.user) return response({ error: "Your sign-in has expired. Refresh and try again." }, 401, origin);
      userId = data.user.id;
    }
  }

  const service = createClient(cloudUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    if (parsed.data.kind === "general") {
      const { error } = await service.from("feedback").insert({
        user_id: userId,
        category: parsed.data.category,
        message: parsed.data.message,
        status: "open",
      });
      if (error) throw error;
      return response({ success: true }, 200, origin);
    }

    const archiveKey = await createArchiveConversationKey(userId, parsed.data.conversationKey, serviceKey);
    const { data: conversation, error: conversationError } = await service
      .from("chatbot_conversations")
      .select("id,user_id,client_conversation_key")
      .eq("conversation_key", archiveKey)
      .maybeSingle();
    if (conversationError || !conversation || conversation.user_id !== userId || conversation.client_conversation_key !== parsed.data.conversationKey) {
      return response({ error: "That conversation is no longer available for feedback." }, 404, origin);
    }

    const { data: message, error: messageError } = await service
      .from("chatbot_messages")
      .select("id")
      .eq("conversation_id", conversation.id)
      .eq("message_key", parsed.data.messageKey)
      .eq("role", "assistant")
      .maybeSingle();
    if (messageError || !message) return response({ error: "That assistant response could not be found." }, 404, origin);

    const { error } = await service.from("feedback").upsert({
      user_id: userId,
      conversation_id: conversation.id,
      message_id: message.id,
      category: parsed.data.rating <= 2 ? "reported_response" : "chat_rating",
      rating: parsed.data.rating,
      message: parsed.data.report,
      status: parsed.data.rating <= 2 ? "open" : "resolved",
      updated_at: new Date().toISOString(),
    }, { onConflict: "message_id" });
    if (error) throw error;
    return response({ success: true }, 200, origin);
  } catch {
    return response({ error: "Your feedback could not be saved. Please try again." }, 500, origin);
  }
});