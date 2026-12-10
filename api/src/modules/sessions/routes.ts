import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { appendTranscriptBody, createSessionBody, tokenBody } from "./schema.js";
import type { SessionStore } from "./store.js";
import { getScenario } from "../scenarios/data.js";
import { applyLanguage, buildReport } from "../analysis/metrics.js";
import type { Report } from "../analysis/types.js";
import { MIN_WORDS_FOR_ANALYSIS, learnerWordCount, type LanguageCoach } from "../coach/language.js";
import type { BackgroundJobs } from "../../lib/jobs.js";
import { logger } from "../../lib/logger.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { config } from "../../config.js";
import { createRoomToken } from "../voice/token.js";
import { requireUser, requireUserOrAgent, type AuthProvider, type Caller } from "../../lib/auth.js";

const callerOf = (res: Response) => res.locals.caller as Caller;
const userIdOf = (res: Response) => (callerOf(res) as Extract<Caller, { kind: "user" }>).userId;

/** A pending analysis older than this is treated as lost (e.g. the API restarted) and may be retried. */
const STALE_ANALYSIS_MS = 3 * 60_000;

export function sessionsRouter(store: SessionStore, auth: AuthProvider, deps: { coach: LanguageCoach | null; jobs: BackgroundJobs }) {
  const router = Router();
  const { coach, jobs } = deps;

  /** Marks the report as pending and runs the language analysis after the response is sent. */
  const startLanguageAnalysis = async (sessionId: string, report: Report): Promise<Report> => {
    if (!coach) return report;
    const transcript = await store.getTranscript(sessionId);
    if (learnerWordCount(transcript) < MIN_WORDS_FOR_ANALYSIS) {
      const skipped: Report = { ...report, language: { status: "skipped", reason: "Speak a few full sentences to get grammar and vocabulary feedback." } };
      await store.saveReport(sessionId, skipped);
      return skipped;
    }
    const pending: Report = { ...report, language: { status: "pending", startedAt: new Date().toISOString() } };
    await store.saveReport(sessionId, pending);
    jobs.run(`language:${sessionId}`, async () => {
      const session = (await store.get(sessionId))!;
      const scenario = getScenario(session.scenarioId)!;
      let next: Report;
      try {
        const analysis = await coach.analyse(transcript, {
          scenarioTitle: scenario.title,
          aiRole: scenario.aiRole,
          targetRole: session.targetRole,
          level: session.level,
        });
        next = applyLanguage(session.report ?? pending, analysis);
      } catch (err) {
        logger.warn({ err, sessionId }, "language analysis failed");
        next = { ...(session.report ?? pending), language: { status: "failed", error: "The language coach could not finish. Try again.", failedAt: new Date().toISOString() } };
      }
      await store.saveReport(sessionId, next);
    });
    return pending;
  };
  const user = requireUser(auth);
  const userOrAgent = requireUserOrAgent(auth);

  /** Loads a session the caller may access. Other users' sessions look like 404 so IDs can't be probed. */
  const load = async (id: string, res: Response) => {
    const s = await store.get(id);
    const caller = callerOf(res);
    if (!s || (caller.kind === "user" && s.userId !== caller.userId)) throw notFound("Session");
    return s;
  };

  router.post("/", user, async (req, res) => {
    const body = createSessionBody.parse(req.body);
    const session = await store.create({ ...body, userId: userIdOf(res) });
    res.status(201).json({ session });
  });

  router.get("/", user, async (_req, res) => {
    res.json({ sessions: await store.listByUser(userIdOf(res)) });
  });

  router.get("/:id", user, async (req, res) => {
    res.json({ session: await load(req.params.id as string, res) });
  });

  router.get("/:id/transcript", user, async (req, res) => {
    const session = await load(req.params.id as string, res);
    res.json({ transcript: await store.getTranscript(session.id) });
  });

  // Browser asks for a token to join the voice call room for this session.
  router.post("/:id/token", user, async (req, res) => {
    const session = await load(req.params.id as string, res);
    if (session.status === "completed") throw new HttpError(409, "session_completed", "This session has already ended");
    if (!config.livekitEnabled) {
      throw new HttpError(503, "voice_not_configured", "Voice calls are not configured. Set the LIVEKIT_* variables.");
    }
    const { name } = tokenBody.parse(req.body ?? {});
    const scenario = getScenario(session.scenarioId)!;
    const token = await createRoomToken({
      roomName: session.roomName,
      identity: `user-${userIdOf(res)}-${randomUUID().slice(0, 8)}`,
      name,
      metadata: { sessionId: session.id, scenarioId: scenario.id, targetRole: session.targetRole, level: session.level },
      agentMetadata: { sessionId: session.id },
    });
    res.json({ serverUrl: config.LIVEKIT_URL, roomName: session.roomName, token });
  });

  // The voice agent streams finished transcript segments here during the call.
  router.post("/:id/transcript", userOrAgent, async (req, res) => {
    const session = await load(req.params.id as string, res);
    if (session.status === "completed") throw new HttpError(409, "session_completed", "This session has already ended");
    const { segments } = appendTranscriptBody.parse(req.body);
    const count = await store.appendTranscript(session.id, segments);
    if (count === undefined) throw new HttpError(409, "session_completed", "This session has already ended");
    res.status(202).json({ transcriptSegments: count });
  });

  // Ends the call and generates the report.
  router.post("/:id/complete", userOrAgent, async (req, res) => {
    const session = await load(req.params.id as string, res);
    if (session.status === "completed") {
      res.json({ report: session.report });
      return;
    }
    const transcript = await store.getTranscript(session.id);
    if (!transcript.some((s) => s.speaker === "user")) {
      throw new HttpError(422, "empty_transcript", "Nothing was said in this session, so there is nothing to score");
    }
    const report = buildReport(transcript);
    if (!(await store.complete(session.id, report))) {
      // Another request (user or agent) finished it first; return the stored report.
      res.json({ report: (await store.get(session.id))!.report });
      return;
    }
    res.json({ report: await startLanguageAnalysis(session.id, report) });
  });

  // Re-runs the grammar and vocabulary analysis when it failed or got lost.
  router.post("/:id/analyse", user, async (req, res) => {
    const session = await load(req.params.id as string, res);
    if (!session.report) throw new HttpError(409, "report_not_ready", "Finish the call first");
    if (!coach) throw new HttpError(503, "coach_not_configured", "The language coach is not configured");
    const lang = session.report.language;
    const stalePending = lang?.status === "pending" && Date.now() - Date.parse(lang.startedAt) > STALE_ANALYSIS_MS;
    if (lang && lang.status !== "failed" && !stalePending) {
      res.json({ report: session.report });
      return;
    }
    res.status(202).json({ report: await startLanguageAnalysis(session.id, session.report) });
  });

  router.get("/:id/report", user, async (req, res) => {
    const session = await load(req.params.id as string, res);
    if (!session.report) throw new HttpError(404, "report_not_ready", "The report is generated when the session is completed");
    res.json({ report: session.report });
  });

  return router;
}
