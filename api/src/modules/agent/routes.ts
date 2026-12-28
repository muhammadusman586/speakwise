import { Router } from "express";
import { z } from "zod";
import { sessionIdParam } from "../sessions/schema.js";
import type { SessionStore } from "../sessions/store.js";
import { buildAgentInstructions, getScenario } from "../scenarios/data.js";
import { getProblem, interviewerBrief, problems } from "../problems/data.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { requireAgent } from "../../lib/auth.js";
import { voiceStyle, type VoiceStyle } from "../profile/levels.js";
import type { MentorStore } from "../mentor/store.js";
import { buildProgress, historyBrief } from "../mentor/progress.js";

const count = z.number().int().min(0).max(10_000);
const learnerId = z.string().min(1).max(200);
const historyQuery = z.object({ userId: learnerId });
const attemptBody = z.object({
  userId: learnerId,
  problemId: z.string().max(60),
  solved: z.boolean(),
  linesDictated: count,
  checkIns: count,
  testRuns: count,
  bestPassed: count,
  totalTests: count,
  timeSec: z.number().int().min(0).max(4 * 3600),
});

/** The level check speaks the same way to everyone so levels are comparable. */
const PLACEMENT_STYLE: VoiceStyle = { instructions: "", speechSpeed: 0.95, minEndpointingDelayMs: 900, maxEndpointingDelayMs: 5000 };

export function agentRouter(store: SessionStore, mentors: MentorStore) {
  const router = Router();
  router.use(requireAgent);

  router.post("/sessions/:id/start", async (req, res) => {
    const id = sessionIdParam.parse(req.params.id);
    if (!(await store.startCall(id))) throw new HttpError(409, "already_started", "This call has already started or ended");
    res.json({ started: true });
  });

  router.get("/sessions/:id/status", async (req, res) => {
    const session = await store.get(sessionIdParam.parse(req.params.id));
    if (!session) throw notFound("Session");
    res.json({ status: session.status });
  });

  router.get("/sessions/:id", async (req, res) => {
    const session = await store.get(sessionIdParam.parse(req.params.id));
    if (!session) throw notFound("Session");
    if (session.status === "completed" || session.status === "ending") throw new HttpError(409, "session_completed", "This session has already ended");
    const scenario = getScenario(session.scenarioId)!;
    const style = scenario.kind === "placement" ? PLACEMENT_STYLE : voiceStyle(session.englishLevel);
    const problem = session.problemId ? getProblem(session.problemId) : undefined;
    const instructions = buildAgentInstructions(scenario, {
      targetRole: session.targetRole,
      level: session.level,
      styleInstructions: style.instructions,
      problemBrief: problem && interviewerBrief(problem),
      focus: session.focus,
    });
    const transcript = await store.getTranscript(session.id);
    res.json({
      transcriptSegments: transcript.length,
      elapsedSec: transcript.at(-1)?.end ?? 0,
      recentTurns: transcript.slice(-6).map(({ speaker, text }) => ({ speaker, text: text.slice(-500) })),
      sessionId: session.id,
      scenario: { id: scenario.id, title: scenario.title, aiRole: scenario.aiRole, durationMin: scenario.defaultDurationMin },
      timeLimitSec: scenario.timeLimitSec ?? null,
      focus: session.focus,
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

  /** What the learner has done before, one line per problem, so the mentor can pitch its help. */
  router.get("/mentor/history", async (req, res) => {
    const { userId } = historyQuery.parse(req.query);
    const progress = buildProgress(problems, await mentors.list(userId));
    const briefs = Object.fromEntries(problems.map((p) => [p.id, historyBrief(progress, p.id)]));
    res.json({ briefs });
  });

  /** One problem worked on in a mentor call. Calls with no real work are not recorded. */
  router.post("/mentor/attempts", async (req, res) => {
    const body = attemptBody.parse(req.body);
    if (!getProblem(body.problemId)) throw notFound("Problem");
    const attempt = await mentors.add(body);
    res.status(201).json({ attempt });
  });

  return router;
}
