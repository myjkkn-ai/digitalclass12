export const careerInterestAreas = [
  { id: "software", label: "Software & IT" },
  { id: "data", label: "Data & Research" },
  { id: "design", label: "Design & Product" },
  { id: "people", label: "Education & People" },
  { id: "operations", label: "Business & Operations" },
] as const;

type CareerAreaId = typeof careerInterestAreas[number]["id"];

export const careerInterestQuestions: Array<{
  id: string;
  prompt: string;
  options: Array<{ label: string; area: CareerAreaId }>;
}> = [
  {
    id: "enjoy",
    prompt: "Which kind of task sounds most enjoyable?",
    options: [
      { label: "Build an app or software tool", area: "software" },
      { label: "Find patterns in information", area: "data" },
      { label: "Design a clear product experience", area: "design" },
      { label: "Teach or support someone", area: "people" },
      { label: "Organize people and deadlines", area: "operations" },
    ],
  },
  {
    id: "schoolwork",
    prompt: "Which school or college activity would you choose?",
    options: [
      { label: "Write or debug code", area: "software" },
      { label: "Compare results and explain the evidence", area: "data" },
      { label: "Sketch a useful interface", area: "design" },
      { label: "Explain a lesson to a classmate", area: "people" },
      { label: "Plan an event or team process", area: "operations" },
    ],
  },
  {
    id: "challenge",
    prompt: "When a problem is unclear, what do you tend to do first?",
    options: [
      { label: "Try a small technical solution", area: "software" },
      { label: "Collect facts and look for a pattern", area: "data" },
      { label: "Ask users what would make it easier", area: "design" },
      { label: "Talk it through with the people affected", area: "people" },
      { label: "Break it into steps and assign owners", area: "operations" },
    ],
  },
  {
    id: "teamwork",
    prompt: "Which role feels most natural in a team project?",
    options: [
      { label: "Implement the working solution", area: "software" },
      { label: "Check the evidence and measure progress", area: "data" },
      { label: "Shape how the product looks and feels", area: "design" },
      { label: "Help people communicate and learn", area: "people" },
      { label: "Coordinate tasks and follow-through", area: "operations" },
    ],
  },
  {
    id: "impact",
    prompt: "What kind of impact would make you proud?",
    options: [
      { label: "A tool that works reliably", area: "software" },
      { label: "A decision supported by useful findings", area: "data" },
      { label: "A product that is easier to use", area: "design" },
      { label: "A person learning or feeling supported", area: "people" },
      { label: "A project or service running smoothly", area: "operations" },
    ],
  },
  {
    id: "learning",
    prompt: "Which subject would you most like to explore next?",
    options: [
      { label: "Programming and cloud tools", area: "software" },
      { label: "Statistics and research", area: "data" },
      { label: "Interaction and visual design", area: "design" },
      { label: "Teaching and communication", area: "people" },
      { label: "Marketing and project management", area: "operations" },
    ],
  },
  {
    id: "first-project",
    prompt: "Which first project would you be keen to try?",
    options: [
      { label: "Create a simple web or mobile app", area: "software" },
      { label: "Analyze a public dataset and explain it", area: "data" },
      { label: "Redesign a confusing student service", area: "design" },
      { label: "Make a study guide or peer-learning activity", area: "people" },
      { label: "Improve how a club or small service is organized", area: "operations" },
    ],
  },
];

export type CareerInterestResult = { id: CareerAreaId; label: string; score: number; percent: number };

export function scoreCareerInterest(answers: Record<string, number>): CareerInterestResult[] {
  const questionIds = new Set(careerInterestQuestions.map((question) => question.id));
  if (Object.keys(answers).length !== questionIds.size || Object.keys(answers).some((id) => !questionIds.has(id))) {
    throw new Error("Answer every career question once before continuing.");
  }

  const scores = new Map<CareerAreaId, number>(careerInterestAreas.map((area) => [area.id, 0]));
  for (const question of careerInterestQuestions) {
    const selected = answers[question.id];
    if (!Number.isInteger(selected) || selected < 0 || selected >= question.options.length) {
      throw new Error("One or more career answers are invalid.");
    }
    const area = question.options[selected].area;
    scores.set(area, (scores.get(area) ?? 0) + 1);
  }

  return careerInterestAreas
    .map((area) => {
      const score = scores.get(area.id) ?? 0;
      return { ...area, score, percent: Math.round((score / careerInterestQuestions.length) * 100) };
    })
    .sort((left, right) => right.score - left.score || careerInterestAreas.findIndex((area) => area.id === left.id) - careerInterestAreas.findIndex((area) => area.id === right.id));
}

export function buildCareerAssessmentPrompt(answers: Record<string, number>, language: "en" | "ta") {
  const interestResults = scoreCareerInterest(answers);
  const selectedAnswers = careerInterestQuestions.map((question) => `${question.prompt} ${question.options[answers[question.id]].label}`);
  const languageInstruction = language === "ta" ? "Write the report in Tamil." : "Write the report in English.";
  return [
    "Give me an educational career-interest assessment based on my answers below and my saved student profile.",
    "This is a brief self-reflection, not a validated psychometric test. Explain uncertainty and do not promise employment or claim eligibility.",
    "Suggest up to three suitable career directions, why they may fit, useful skills to build, and one practical project or next step for each.",
    "Use only exact active, approved job listings supplied to you when naming a current vacancy; otherwise give general role names without inventing openings, pay, or application links.",
    languageInstruction,
    `My answer pattern: ${selectedAnswers.join("; ")}`,
    `My highest self-reported interest areas: ${interestResults.slice(0, 3).map((item) => `${item.label} (${item.score}/${careerInterestQuestions.length})`).join(", ")}`,
  ].join("\n");
}