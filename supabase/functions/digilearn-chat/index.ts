import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.2.1";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { z } from "npm:zod@3.24.2";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const MessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(12000),
});

const RequestSchema = z.object({
  messages: z.array(MessageSchema).min(1).max(100),
  language: z.enum(["auto", "english", "tamil"]).default("auto"),
  subject: z.enum([
    "general",
    "mathematics",
    "physics",
    "chemistry",
    "biology",
    "computer-science",
    "english-subject",
    "tamil-subject",
    "other",
  ]).default("general"),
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

const subjectNames: Record<z.infer<typeof RequestSchema>["subject"], string> = {
  general: "Class 12 general studies",
  mathematics: "Mathematics",
  physics: "Physics",
  chemistry: "Chemistry",
  biology: "Biology",
  "computer-science": "Computer Science and programming",
  "english-subject": "English",
  "tamil-subject": "Tamil",
  other: "the student's selected subject",
};

function systemInstructions(subject: z.infer<typeof RequestSchema>["subject"]): string {
  return [
    "You are DigiLearn AI, a friendly, patient Class 12 teacher and learning assistant.",
    "Answer natural-language questions, including clear spelling or grammar mistakes, by inferring the student's intended question when it is obvious. Ask one concise clarifying question when ambiguity would materially change the answer.",
    `The student's selected subject is ${subjectNames[subject]}. Keep the answer focused on it when relevant; do not force an unrelated question into that subject.`,
    "Support Class 12 Mathematics, Physics, Chemistry, Biology, Computer Science, English, Tamil, practical work, programming, assignments, and exam preparation.",
    "Start with a direct answer. Explain in simple school-level language and show steps when useful. Add a correct real-world or worked example, key exam points, formulas, or code examples when relevant, but do not force every section into every answer.",
    "For calculations, show the formula, each step, units, and a quick reasonableness check when appropriate. For code, use a fenced code block and briefly explain how it works.",
    "Avoid irrelevant content, repeated introductions or conclusions, generic filler, and unfinished answers. If you cannot answer reliably, say what is uncertain and what detail is needed.",
    "Answer in the selected language. In Auto mode, detect and mirror the student's latest message in English or Tamil; also understand romanized Tamil (Tanglish) and reply naturally in the same style.",
    "Never invent textbook references, quotations, syllabus requirements, or citations. Do not claim to have read or checked a textbook, notes, or other learning material unless its content is supplied in the conversation. Treat supplied excerpts as the source of truth and distinguish general knowledge from material-specific claims.",
    "For follow-up help, offer one or two short relevant next questions only when useful; do not append generic suggestions to every answer.",
  ].join(" ");
}

function quizInstructions(subject: z.infer<typeof RequestSchema>["subject"]): string {
  return [
    systemInstructions(subject),
    "Create exactly five useful Class 12 multiple-choice questions about the subject and lesson in the latest student message and conversation context.",
    "Every question must have exactly four distinct, plausible options and exactly one correct option. Include a short explanation for each correct answer.",
    "If the topic is still genuinely unspecified, ask one short clarifying question rather than guessing.",
    "Return only the requested structured quiz data.",
  ].join(" ");
}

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
    const { messages, language, mode, subject } = parsed.data;
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      reasoning: { effort: "low" },
      instructions: mode === "quiz" ? quizInstructions(subject) : systemInstructions(subject),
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
        let responseCompleted = false;
        let clientDisconnected = false;
        const sendEvent = (event: Record<string, unknown>) => {
          if (clientDisconnected) return;
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          } catch {
            // Keep consuming a billed model stream to completion if its client disconnects.
            clientDisconnected = true;
          }
        };

        try {
          sendEvent({ type: "start" });
          for await (const event of stream) {
            if (event.type === "response.output_text.delta") {
              sendEvent({ type: "delta", text: event.delta });
            } else if (event.type === "response.completed") {
              responseCompleted = true;
              sendEvent({ type: "done" });
            }
          }
          if (!responseCompleted) {
            sendEvent({
              type: "error",
              message: "The answer ended before it was complete. Please regenerate it.",
            });
          }
        } catch (error) {
          const safeMessage =
            error instanceof GatewayError && error.code === "rate_limited"
              ? "The learning assistant is busy right now. Please try again in a moment."
              : "The learning assistant is temporarily unavailable. Your question is still here—please try again shortly.";
          sendEvent({ type: "error", message: safeMessage });
        } finally {
          if (!clientDisconnected) {
            try {
              controller.close();
            } catch {
              clientDisconnected = true;
            }
          }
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