import { Router } from "express";
import type { SessionStore } from "../sessions/store.js";
import { getScenario } from "../scenarios/data.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { requireAgent } from "../../lib/auth.js";

/** Private routes for the voice agent only (x-agent-key). */
export function agentRouter(store: SessionStore) {
  const router = Router();
  router.use(requireAgent);

  // The agent loads its role-play brief when it joins a call.
  router.get("/sessions/:id", async (req, res) => {
    const session = await store.get(req.params.id as string);
    if (!session) throw notFound("Session");
    if (session.status === "completed") throw new HttpError(409, "session_completed", "This session has already ended");
    const scenario = getScenario(session.scenarioId)!;
    const instructions =
      scenario.agentPrompt.replaceAll("{targetRole}", session.targetRole).replaceAll("{level}", session.level) +
      " You are speaking out loud, so use plain spoken sentences with no lists, markdown, emojis or symbols." +
      " The candidate is practising spoken English; do not correct their grammar during the call.";
    res.json({
      sessionId: session.id,
      scenario: { id: scenario.id, title: scenario.title, aiRole: scenario.aiRole, durationMin: scenario.defaultDurationMin },
      instructions,
      openingLine: scenario.openingLine,
    });
  });

  return router;
}
