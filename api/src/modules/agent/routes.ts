import { Router } from "express";
import type { SessionStore } from "../sessions/store.js";
import { buildAgentInstructions, getScenario } from "../scenarios/data.js";
import { getProblem, interviewerBrief, problems } from "../problems/data.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { requireAgent } from "../../lib/auth.js";
import { voiceStyle, type VoiceStyle } from "../profile/levels.js";

/** The level check speaks the same way to everyone so levels are comparable. */
const PLACEMENT_STYLE: VoiceStyle = { instructions: "", speechSpeed: 0.95, minEndpointingDelayMs: 900, maxEndpointingDelayMs: 5000 };

export function agentRouter(store: SessionStore) {
  const router = Router();
  router.use(requireAgent);

  router.get("/sessions/:id", async (req, res) => {
    const session = await store.get(req.params.id as string);
    if (!session) throw notFound("Session");
    if (session.status === "completed") throw new HttpError(409, "session_completed", "This session has already ended");
    const scenario = getScenario(session.scenarioId)!;
    const style = scenario.kind === "placement" ? PLACEMENT_STYLE : voiceStyle(session.englishLevel);
    const problem = session.problemId ? getProblem(session.problemId) : undefined;
    const instructions = buildAgentInstructions(scenario, {
      targetRole: session.targetRole,
      level: session.level,
      styleInstructions: style.instructions,
      problemBrief: problem && interviewerBrief(problem),
    });
    res.json({
      sessionId: session.id,
      scenario: { id: scenario.id, title: scenario.title, aiRole: scenario.aiRole, durationMin: scenario.defaultDurationMin },
      instructions,
      openingLine: scenario.openingLine,
      problem: problem ? { id: problem.id, title: problem.title, functionName: problem.functionName, testCount: problem.tests.length } : null,
      englishLevel: session.englishLevel,
      voice: {
        speechSpeed: style.speechSpeed,
        minEndpointingDelayMs: style.minEndpointingDelayMs,
        maxEndpointingDelayMs: style.maxEndpointingDelayMs,
      },
    });
  });

  /** Every problem with its private notes, for the code mentor (it can switch problems mid-call). */
  router.get("/mentor/problems", (_req, res) => {
    res.json({ problems });
  });

  return router;
}
