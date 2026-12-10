export type ScenarioId = "job-interview" | "client-call" | "viva";

export interface Scenario {
  id: ScenarioId;
  title: string;
  aiRole: string;
  description: string;
  focusSkills: string[];
  defaultDurationMin: number;
  /** Instructions the voice agent receives. `{targetRole}` and `{level}` are filled in per session. */
  agentPrompt: string;
  openingLine: string;
}

export const scenarios: Scenario[] = [
  {
    id: "job-interview",
    title: "Job interview",
    aiRole: "Hiring manager",
    description: "Behavioural and role-specific questions with follow-ups when an answer is vague.",
    focusSkills: ["structure", "confidence", "fluency"],
    defaultDurationMin: 8,
    agentPrompt:
      "You are Sara, a friendly but rigorous hiring manager interviewing a candidate for a {level} {targetRole} role. " +
      "Ask one question at a time. Mix behavioural questions (expect STAR answers) with role-specific ones. " +
      "If an answer is vague, ask one short follow-up. Keep your turns under 3 sentences. Never give feedback during the call; stay in role.",
    openingLine: "Hi, thanks for joining. To start, could you tell me a little about yourself?",
  },
  {
    id: "client-call",
    title: "Client call",
    aiRole: "International client",
    description: "Scope changes, delays and pricing questions from a client who expects clear answers.",
    focusSkills: ["clarity", "pace", "confidence"],
    defaultDurationMin: 6,
    agentPrompt:
      "You are Mark, a busy client from abroad working with a {level} {targetRole}. The project is slightly behind schedule. " +
      "Ask about status, push back politely on delays, and request a small scope change. Keep turns short and realistic. Stay in role.",
    openingLine: "Hey, thanks for hopping on. So, where are we with the release?",
  },
  {
    id: "viva",
    title: "Viva / presentation Q&A",
    aiRole: "Examiner",
    description: "Questions about a thesis or project, including the tricky ones.",
    focusSkills: ["structure", "pauses", "grammar"],
    defaultDurationMin: 8,
    agentPrompt:
      "You are Dr. Khan, an examiner at a {level} {targetRole} viva. Ask the student to summarise their work, then probe " +
      "methodology, limitations and alternatives. One question at a time, under 3 sentences. Stay in role.",
    openingLine: "Good afternoon. Please begin by summarising your project in a minute or two.",
  },
];

export function getScenario(id: string): Scenario | undefined {
  return scenarios.find((s) => s.id === id);
}
