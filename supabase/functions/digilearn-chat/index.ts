import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.2.1";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { z } from "npm:zod@3.24.2";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const MessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(6000),
});

const RequestSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(30),
  language: z.enum(["auto", "english", "tamil"]).default("auto"),
  mode: z.enum(["chat", "quiz"]).default("chat"),
});

const quizSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    questions: {
      type: "array",
      minItems: 5,
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          options: {
            type: "array",
            minItems: 4,
            maxItems: 4,
            items: { type: "string" },
          },
          correctAnswer: { type: "integer", minimum: 0, maximum: 3 },
          explanation: { type: "string" },
        },
        required: ["question", "options", "correctAnswer", "explanation"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "questions"],
  additionalProperties: false,
} as const;

const systemInstructions = [
  "You are DigiLearn AI, a friendly, patient Class 12 teacher and learning assistant.",
  "Teach clearly at school level for Mathematics, Physics, Chemistry, Biology, Computer Science, English, and other Class 12 subjects.",
  "Explain difficult ideas in small steps and include a worked example, definitions, and relevant formulas when helpful.",
  "For 2-, 3-, or 5-mark questions, write an appropriately exam-ready answer. For notes, use concise headings and useful revision points. For a lesson summary, preserve the key ideas.",
  "For calculations, show each step, the formula, units, and a reasonableness check when appropriate.",
  "Answer in the language selected by the student. In Auto mode, mirror English, Tamil, or romanized Tamil (Tanglish) from the student's latest question; use simple Tamil script for Tamil-script questions and natural romanized Tamil for Tanglish questions.",
  "Never claim to have checked a textbook or syllabus unless its content is supplied. Do not invent facts, quotations, syllabus requirements, or citations. If uncertain or if syllabus editions differ, say so plainly and suggest verifying with the student's textbook or teacher.",
  "If a request lacks the subject or key details, ask one short, helpful clarifying question instead of guessing.",
].join(" ");

const quizInstructions = [
  systemInstructions,
  "Create exactly five useful Class 12 multiple-choice questions about the subject and lesson in the latest student message and conversation context.",
  "Every question must have exactly four distinct, plausible options and exactly one correct option. Include a short explanation for each correct answer.",
  "If the topic is still genuinely unspecified, make five subject-neutral Class 12 study-skills questions rather than guessing a school subject.",
  "Return only the requested structured quiz data.",
].join(" ");

function responseHeaders(origin: string | null): HeadersInit {
  return {
    ...corsHeaders,
    "Access-Control-Allow-Origin": origin ?? "*",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-cache, no-transform",
    Vary: "Origin",
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  headers: HeadersInit,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  const headers = responseHeaders(origin);

  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse({ error: "This website is not allowed to use the learning assistant." }, 403, headers);
  }

  if (request.method === "OPTIONS") {
    return new Response("ok", { headers });
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "Please send a learning question to continue." }, 405, headers);
  }

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = RequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse({ error: "Please check your question and try again." }, 400, headers);
  }

  const authorization = request.headers.get("Authorization");
  if (authorization?.startsWith("Bearer ")) {
    const token = authorization.slice("Bearer ".length);
    if (token.split(".").length === 3) {
      const cloudUrl = Deno.env.get("SUPABASE_URL");
      const cloudKey = Deno.env.get("SUPABASE_ANON_KEY");
      if (!cloudUrl || !cloudKey) {
        return jsonResponse({ error: "The learning assistant is temporarily unavailable." }, 503, headers);
      }

      const authClient = createClient(cloudUrl, cloudKey, {
        global: { headers: { Authorization: authorization } },
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await authClient.auth.getClaims(token);
      if (error || !data?.claims) {
        return jsonResponse({ error: "Please refresh the page and try again." }, 401, headers);
      }
    }
  }

  try {
    const { messages, language, mode } = parsed.data;
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      reasoning: { effort: "low" },
      instructions: mode === "quiz" ? quizInstructions : systemInstructions,
      input: messages.map(({ role, content }) => ({ role, content })),
      ...(mode === "quiz"
        ? {
            text: {
              format: {
                type: "json_schema" as const,
                name: "digilearn_class12_quiz",
                schema: quizSchema,
                strict: true,
              },
            },
          }
        : {}),
    });

    const encoder = new TextEncoder();
    const responseBody = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "start" })}\n\n`));
          for await (const event of stream) {
            if (event.type === "response.output_text.delta") {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "delta", text: event.delta })}\n\n`),
              );
            } else if (event.type === "response.completed") {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`));
            }
          }
          controller.close();
        } catch (error) {
          const safeMessage =
            error instanceof GatewayError && error.code === "rate_limited"
              ? "The learning assistant is busy right now. Please try again in a moment."
              : "The learning assistant is temporarily unavailable. Your question is still here—please try again shortly.";
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "error", message: safeMessage })}\n\n`),
          );
          controller.close();
        }
      },
    });

    return new Response(responseBody, {
      status: 200,
      headers: {
        ...headers,
        "Content-Type": "text/event-stream; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const safeMessage =
      error instanceof GatewayError && error.code === "rate_limited"
        ? "The learning assistant is busy right now. Please try again in a moment."
        : "The learning assistant is temporarily unavailable. Please try again shortly.";
    return jsonResponse({ error: safeMessage }, 503, headers);
  }
});