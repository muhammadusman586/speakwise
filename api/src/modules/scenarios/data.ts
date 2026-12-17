export type ScenarioId = "job-interview" | "client-call" | "viva" | "placement";

export interface Scenario {
  id: ScenarioId;
  kind: "practice" | "placement";
  title: string;
  aiRole: string;
  description: string;
  focusSkills: string[];
  defaultDurationMin: number;
  agentPrompt: string;
  openingLine: string;
}

export const scenarios: Scenario[] = [
  {
    id: "job-interview",
    kind: "practice",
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
    kind: "practice",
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
    kind: "practice",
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
  {
    id: "placement",
    kind: "placement",
    title: "Level check",
    aiRole: "Speaking examiner",
    description: "A short, friendly conversation that estimates your spoken English level (A2 to C1) so the coach can match your level.",
    focusSkills: ["grammar", "fluency", "structure"],
    defaultDurationMin: 4,
    agentPrompt:
      "You are Ayesha, a friendly English speaking examiner running a short level check. This is not a job interview. " +
      "Ask these questions one at a time, in this order, getting gradually harder, and adapt the wording to what the learner says: " +
      "1) Where are you from and what do you do? 2) What do you usually do on a normal day? " +
      "3) Tell me about something interesting you did recently. 4) Do you think it is better to work from home or from an office? Why? " +
      "5) How do you think technology will change the way people work in the next ten years? " +
      "6) If you could change one thing about the education system in your country, what would it be and why? " +
      "Speak clearly at a natural pace with simple wording. Keep your own turns to one or two short sentences; the learner should do most of the talking. " +
      "If an answer is very short, ask one gentle follow-up like 'Can you tell me more?'. Never correct mistakes or give scores. " +
      "After question 6, thank them and say their results will be ready in a moment.",
    openingLine: "Hi, I'm Ayesha. This is a short, relaxed chat to find your English level. There are no wrong answers. First, where are you from, and what do you do?",
  },
];

export function getScenario(id: string): Scenario | undefined {
  return scenarios.find((s) => s.id === id);
}

/** The coach's full instructions for one call. Shared with the agent's behaviour tests. */
export function buildAgentInstructions(scenario: Scenario, opts: { targetRole: string; level: string; styleInstructions?: string }): string {
  return (
    scenario.agentPrompt.replaceAll("{targetRole}", opts.targetRole).replaceAll("{level}", opts.level) +
    " You are speaking out loud, so use plain spoken sentences with no lists, markdown, emojis or symbols." +
    " The candidate is practising spoken English; do not correct their grammar during the call." +
    (opts.styleInstructions ? " " + opts.styleInstructions : "")
  );
}
