import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@4.6.6";
import { getCurrentAccountActivity } from "../_shared/account-access.ts";
import { gradeAssessment, type ScoringQuestion } from "./scoring.ts";

const allowedOrigins = new Set([
  "https://id-preview--cabfeb87-ae41-4077-ab94-2b461faf81fe.lovable.app",
  "https://cabfeb87-ae41-4077-ab94-2b461faf81fe.lovableproject.com",
  "https://skilltrack-journey-guy.gptengineer.run",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
]);

const assessmentTypes = ["technical", "coding", "aptitude", "communication"] as const;
type AssessmentType = typeof assessmentTypes[number];
type Question = ScoringQuestion & { prompt: string; options: string[] };

const quizzes: Record<AssessmentType, { title: string; questions: Question[] }> = {
  technical: {
    title: "Technical foundations",
    questions: [
      { id: "sql-filter", topic: "SQL filtering", prompt: "Which SQL clause filters rows before they are returned?", options: ["ORDER BY", "GROUP BY", "WHERE", "CREATE"], correctIndex: 2 },
      { id: "web-layout", topic: "Web layout", prompt: "Which CSS value is commonly used to arrange items in a flexible row or column?", options: ["position: fixed", "font-style: bold", "display: flex", "visibility: scroll"], correctIndex: 2 },
      { id: "python-index", topic: "Python basics", prompt: "In Python, what is the index of the first item in a list?", options: ["1", "-1", "It depends on the list", "0"], correctIndex: 3 },
      { id: "version-control", topic: "Version control", prompt: "What is Git mainly used for?", options: ["Hosting databases", "Designing page layouts", "Sending email", "Tracking changes in files and collaborating on code"], correctIndex: 3 },
      { id: "http-404", topic: "Web protocols", prompt: "What does an HTTP 404 response usually mean?", options: ["The request succeeded", "The user signed out", "The requested resource was not found", "The server is creating a file"], correctIndex: 2 },
    ],
  },
  coding: {
    title: "Coding and code reading",
    questions: [
      { id: "js-loop", topic: "Loop tracing", prompt: "What does this JavaScript code print? `let n = 0; for (const x of [1, 2, 3]) n += x; console.log(n);`", options: ["123", "3", "0", "6"], correctIndex: 3 },
      { id: "string-length", topic: "Strings", prompt: "In Python, what does `len('hello')` return?", options: ["4", "6", "5", "hello"], correctIndex: 2 },
      { id: "strict-equality", topic: "Comparisons", prompt: "In JavaScript, what does `===` compare?", options: ["Only the text representation", "It assigns a value", "Value and type", "Only object identity"], correctIndex: 2 },
      { id: "array-first", topic: "Arrays", prompt: "Given `const colors = ['red', 'blue']`, what is `colors[0]`?", options: ["red", "blue", "0", "undefined"], correctIndex: 0 },
      { id: "function-return", topic: "Functions", prompt: "What does a `return` statement normally do inside a function?", options: ["Prints automatically to the screen", "Repeats the function forever", "Declares a variable", "Sends a result back to the caller"], correctIndex: 3 },
    ],
  },
  aptitude: {
    title: "Aptitude and reasoning",
    questions: [
      { id: "percentage", topic: "Percentages", prompt: "What is 15% of 200?", options: ["15", "30", "20", "45"], correctIndex: 1 },
      { id: "sequence", topic: "Number patterns", prompt: "What comes next: 2, 4, 8, 16, …?", options: ["24", "30", "32", "18"], correctIndex: 2 },
      { id: "ratio", topic: "Ratios", prompt: "A 2:3 ratio totals 25. What is the smaller share?", options: ["10", "5", "12", "15"], correctIndex: 0 },
      { id: "speed", topic: "Rates", prompt: "A vehicle travels 60 km in 1.5 hours. What is its average speed?", options: ["45 km/h", "60 km/h", "40 km/h", "90 km/h"], correctIndex: 2 },
      { id: "logic", topic: "Logical reasoning", prompt: "All analysts in a team use spreadsheets. Mira is an analyst in that team. What follows?", options: ["Mira manages the team", "Mira uses spreadsheets", "Everyone using spreadsheets is an analyst", "No conclusion can be drawn"], correctIndex: 1 },
    ],
  },
  communication: {
    title: "Written communication",
    questions: [
      { id: "agreement", topic: "Subject-verb agreement", prompt: "Choose the correct sentence.", options: ["Each student have completed the task.", "Each students has completed the task.", "Each student has completed the task.", "Each student are completed the task."], correctIndex: 2 },
      { id: "clear-writing", topic: "Clear writing", prompt: "Which sentence is clearest for a professional update?", options: ["The report, it was done by me earlier.", "Earlier morning report submission did happen.", "Report submitted, maybe, some time.", "I submitted the report this morning."], correctIndex: 3 },
      { id: "reading", topic: "Reading comprehension", prompt: "A notice says, ‘Applications close on 30 June; late submissions are not accepted.’ What is the last day to apply?", options: ["1 July", "Any day in July", "30 June", "The notice gives no date"], correctIndex: 2 },
      { id: "email-subject", topic: "Professional email", prompt: "Which email subject is most useful when asking about an internship application?", options: ["Hello", "Application status — Data Analyst Internship", "Important!!!", "Please read"], correctIndex: 1 },
      { id: "clarification", topic: "Clarifying questions", prompt: "A task request is unclear. What is the most helpful response?", options: ["Guess and submit without checking", "Ask a brief, specific question about the unclear requirement", "Ignore the request", "Ask several unrelated questions"], correctIndex: 1 },
    ],
  },
};

const RequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("questions"), assessmentType: z.enum(assessmentTypes) }).strict(),
  z.object({ action: z.literal("submit"), assessmentType: z.enum(assessmentTypes), answers: z.record(z.string(), z.number().int().min(0).max(3)) }).strict(),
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
  if (origin && !allowedOrigins.has(origin)) return jsonResponse({ error: "This website is not allowed to use student assessments." }, 403, origin);
  if (request.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Origin": origin ?? "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (request.method !== "POST") return jsonResponse({ error: "This request is not supported." }, 405, origin);

  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ error: "Choose an assessment and provide valid answers." }, 400, origin);

  const cloudUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = request.headers.get("Authorization");
  if (!cloudUrl || !anonKey || !authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Sign in with a student account to take an assessment." }, 401, origin);

  const caller = createClient(cloudUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: identity, error: identityError } = await caller.auth.getUser(authorization.slice("Bearer ".length));
  if (identityError || !identity.user) return jsonResponse({ error: "Your session has expired. Sign in again to continue." }, 401, origin);

  const accountActivity = await getCurrentAccountActivity(() => caller.rpc("is_current_user_active"));
  if (accountActivity === "unavailable") return jsonResponse({ error: "Your account access could not be verified. Please try again later." }, 503, origin);
  if (accountActivity !== "active") return jsonResponse({ error: "Only active student accounts can take assessments." }, 403, origin);

  const { data: isAdmin, error: adminRoleError } = await caller.rpc("has_role", { _user_id: identity.user.id, _role: "admin" });
  if (adminRoleError) return jsonResponse({ error: "Your access could not be verified. Please try again later." }, 503, origin);
  const { data: isModerator, error: moderatorRoleError } = await caller.rpc("has_role", { _user_id: identity.user.id, _role: "moderator" });
  if (moderatorRoleError) return jsonResponse({ error: "Your access could not be verified. Please try again later." }, 503, origin);
  if (isAdmin === true || isModerator === true) return jsonResponse({ error: "Student skill assessments are available from a student account." }, 403, origin);

  const quiz = quizzes[parsed.data.assessmentType];
  if (parsed.data.action === "questions") {
    return jsonResponse({
      assessmentType: parsed.data.assessmentType,
      title: quiz.title,
      questions: quiz.questions.map(({ id, topic, prompt, options }) => ({ id, topic, prompt, options })),
    }, 200, origin);
  }

  let result: ReturnType<typeof gradeAssessment>;
  try {
    result = gradeAssessment(quiz.questions, parsed.data.answers);
  } catch {
    return jsonResponse({ error: "Answer every assessment question once before submitting." }, 400, origin);
  }

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return jsonResponse({ error: "Assessment results are temporarily unavailable. Please try again later." }, 503, origin);
  const service = createClient(cloudUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: saved, error: saveError } = await service.from("student_skill_assessments").insert({
    profile_id: identity.user.id,
    assessment_type: parsed.data.assessmentType,
    score_percent: result.scorePercent,
    question_count: result.questionCount,
    correct_count: result.correctCount,
    strengths: result.strengths,
    improvement_areas: result.improvementAreas,
  }).select("id,assessment_type,score_percent,question_count,correct_count,strengths,improvement_areas,completed_at").single();
  if (saveError || !saved) {
    console.error("Student assessment result could not be saved.", saveError?.message ?? "No result returned.");
    return jsonResponse({ error: "Your score could not be saved. Please try submitting again." }, 500, origin);
  }

  const answerRows = result.answerResults.map((answer) => {
    const question = quiz.questions.find((candidate) => candidate.id === answer.questionId)!;
    return {
      assessment_id: saved.id,
      profile_id: identity.user.id,
      question_id: answer.questionId,
      topic: answer.topic,
      question_prompt: question.prompt,
      selected_index: answer.selectedIndex,
      correct_index: answer.correctIndex,
      is_correct: answer.isCorrect,
      selected_answer: question.options[answer.selectedIndex],
      correct_answer: question.options[answer.correctIndex],
    };
  });
  const { error: answerSaveError } = await service.from("student_skill_assessment_answers").insert(answerRows);
  if (answerSaveError) {
    await service.from("student_skill_assessments").delete().eq("id", saved.id);
    console.error("Student assessment answers could not be saved.", answerSaveError.message);
    return jsonResponse({ error: "Your answers could not be saved with the score. Please try submitting again." }, 500, origin);
  }

  return jsonResponse({ result: saved }, 200, origin);
});