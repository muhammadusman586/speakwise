import { comparisonFor } from "./comparison.js";
import express, { Router, type Response } from "express";
import { z } from "zod";
import type { RecordingFiles } from "../recordings/files.js";
import { buildMarkers } from "../analysis/replay.js";
import { appendTranscriptBody, codeBody, createSessionBody, hintBody, sessionIdParam, tokenBody } from "./schema.js";
import { getProblem, pickProblem, toPublicProblem } from "../problems/data.js";
import type { SessionStore } from "./store.js";
import { DEFAULT_DRILL_FOCUS, getScenario } from "../scenarios/data.js";
import { applyLanguage, buildReport } from "../analysis/metrics.js";
import type { Report, TechnicalResult } from "../analysis/types.js";
import type { Session } from "./store.js";
import { MIN_WORDS_FOR_ANALYSIS, learnerWordCount, type LanguageCoach } from "../coach/language.js";
import type { BackgroundJobs } from "../../lib/jobs.js";
import { InferenceError } from "../coach/llm.js";
import type { HintCoach } from "../coach/hint.js";
import type { ProfileStore } from "../profile/store.js";
import { levelHistory } from "../profile/history.js";
import { logger } from "../../lib/logger.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { rateLimit, type RateLimits } from "../../lib/rateLimit.js";
import { config } from "../../config.js";
import { createRoomToken } from "../voice/token.js";
import { requireUser, requireUserOrAgent, type AuthProvider, type Caller } from "../../lib/auth.js";

const callerOf = (res: Response) => res.locals.caller as Caller;
const userIdOf = (res: Response) => (callerOf(res) as Extract<Caller, { kind: "user" }>).userId;

/** "I'm stuck" hints allowed per call, so one call can't run up model costs. */
export const MAX_HINTS_PER_SESSION = 10;
/** Separate cap for hints the coach shows after long pauses. */
export const MAX_NUDGES_PER_SESSION = 10;

const RECORDING_TYPES = ["audio/webm", "audio/mp4", "audio/ogg"];
const MAX_PART_MB = 4;
const MAX_PARTS = 12;
const recordingQuery = z.object({
  offsetSec: z.coerce.number().min(-4 * 3600).max(600).default(0),
  durationSec: z.coerce.number().min(0).max(4 * 3600),
  part: z.coerce.number().int().min(0).default(0),
  parts: z.coerce.number().int().min(1).max(MAX_PARTS).default(1),
}).refine(({ part, parts }) => part < parts, { path: ["part"], message: "part must be below parts" });
const partQuery = z.object({ part: z.coerce.number().int().min(0).default(0) });

/** A pending analysis older than this is treated as lost (e.g. the API restarted) and may be retried. */
const STALE_ANALYSIS_MS = 3 * 60_000;

export function sessionsRouter(
  store: SessionStore,
  auth: AuthProvider,
  deps: { coach: LanguageCoach | null; hints: HintCoach | null; jobs: BackgroundJobs; profiles: ProfileStore; recordings: RecordingFiles; limits: RateLimits },
) {
  const router = Router();
  const { coach, hints, jobs, profiles, recordings, limits } = deps;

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
      const session = await store.get(sessionId);
      if (!session) return;
      const scenario = getScenario(session.scenarioId)!;
      const profile = await profiles.get(session.userId);
      let next: Report;
      try {
        const analysis = await coach.analyse(transcript, {
          scenarioTitle: scenario.title,
          aiRole: scenario.aiRole,
          targetRole: session.targetRole,
          level: session.level,
          explainIn: profile.explainIn,
        });
        if (!(await store.get(sessionId))) return;
        next = applyLanguage(session.report ?? pending, analysis);
        const isPlacement = scenario.kind === "placement";
        const [calls, latest] = await Promise.all([store.listByUser(session.userId), profiles.get(session.userId)]);
        const level = levelHistory(calls.map((c) => (c.id === sessionId ? { ...c, report: next } : c))).at(-1)?.level;
        if (level && (isPlacement || (latest.levelSource !== "self" && latest.englishLevel !== level))) {
          await profiles.update(session.userId, { englishLevel: level, levelSource: isPlacement ? "placement" : "call" });
        }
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
  const load = async (id: unknown, res: Response) => {
    const s = await store.get(sessionIdParam.parse(id));
    const caller = callerOf(res);
    if (!s || (caller.kind === "user" && s.userId !== caller.userId)) throw notFound("Session");
    return s;
  };

  router.post("/", user, rateLimit(limits.createSession), async (req, res) => {
    const body = createSessionBody.parse(req.body);
    const userId = userIdOf(res);
    const { englishLevel } = await profiles.get(userId);
    let problemId: string | null = null;
    let focus: string | null = null;
    if (body.scenarioId === "tech-interview") {
      const seen = (await store.listByUser(userId)).map((s) => s.problemId).filter((id): id is string => !!id);
      problemId = pickProblem(seen).id;
    } else if (body.scenarioId === "daily-drill") {
      focus = drillFocus(await store.listByUser(userId)) ?? DEFAULT_DRILL_FOCUS;
    }
    const session = await store.create({ ...body, userId, englishLevel, problemId, focus });
    res.status(201).json({ session });
  });

  router.get("/", user, async (_req, res) => {
    const sessions = await store.listByUser(userIdOf(res));
    res.json({ sessions, levels: levelHistory(sessions) });
  });

  router.get("/:id", user, async (req, res) => {
    res.json({ session: await load(req.params.id, res) });
  });

  router.delete("/:id", user, async (req, res) => {
    if (!(await store.deleteOwned(sessionIdParam.parse(req.params.id), userIdOf(res), recordings))) throw notFound("Session");
    res.status(204).end();
  });

  router.get("/:id/problem", user, async (req, res) => {
    const session = await load(req.params.id, res);
    const problem = session.problemId ? getProblem(session.problemId) : undefined;
    if (!problem) throw notFound("Problem");
    res.json({ problem: toPublicProblem(problem), code: session.code });
  });

  router.put("/:id/code", user, async (req, res) => {
    const session = await load(req.params.id, res);
    if (!session.problemId) throw new HttpError(409, "no_problem", "This session has no coding problem");
    const body = codeBody.parse(req.body);
    if (!(await store.saveCode(session.id, { ...body, savedAt: new Date().toISOString() }))) {
      throw new HttpError(409, "session_completed", "This session has already ended");
    }
    res.status(204).end();
  });

  router.get("/:id/transcript", user, async (req, res) => {
    const session = await load(req.params.id, res);
    res.json({ transcript: await store.getTranscript(session.id) });
  });

  router.post("/:id/end", userOrAgent, async (req, res) => {
    const session = await load(req.params.id, res);
    await store.endCall(session.id);
    res.json({ ended: true });
  });

  router.post("/:id/token", user, rateLimit(limits.sessionToken), async (req, res) => {
    const session = await load(req.params.id, res);
    if (session.status === "completed" || session.status === "ending") throw new HttpError(409, "session_completed", "This session has already ended");
    if (!config.livekitEnabled) {
      logger.error("Voice calls are not configured. Set the LIVEKIT_* variables.");
      throw new HttpError(503, "voice_not_configured", "Voice calls are unavailable right now");
    }
    const { name, jobTitle } = tokenBody.parse(req.body ?? {});
    const scenario = getScenario(session.scenarioId)!;
    if (jobTitle !== undefined && scenario.id === "job-interview" && session.status === "created") {
      await store.setTargetRole(session.id, jobTitle);
      session.targetRole = jobTitle;
    }
    const token = await createRoomToken({
      roomName: session.roomName,
      identity: `learner-${session.id}`,
      name,
      metadata: {
        sessionId: session.id,
        scenarioId: scenario.id,
        ...(session.targetRole && { targetRole: session.targetRole }),
        ...(session.targetRole && session.level && { level: session.level }),
      },
      departureTimeout: 120,
      agentMetadata: session.status === "created" ? { sessionId: session.id } : undefined,
    });
    const transcript = (await store.getTranscript(session.id)).map(({ speaker, text, start, end }) => ({ speaker, text, start, end }));
    res.set("Cache-Control", "no-store").json({ serverUrl: config.LIVEKIT_URL, roomName: session.roomName, token, transcript });
  });

  const loadHintSession = async (id: unknown, res: Response) => {
    const session = await load(id, res);
    if (session.status === "completed" || session.status === "ending")
      throw new HttpError(409, "session_completed", "This session has already ended");
    return session;
  };

  router.post("/:id/hint", user, rateLimit(limits.hint), async (req, res) => {
    const session = await loadHintSession(req.params.id, res);
    if (!hints) throw new HttpError(503, "coach_not_configured", "Hints are not available right now");
    const { question, said, fromCoach } = hintBody.parse(req.body);
    const kind = fromCoach ? "coach" : "learner";
    const max = fromCoach ? MAX_NUDGES_PER_SESSION : MAX_HINTS_PER_SESSION;
    if ((await store.useHint(session.id, max, kind)) === undefined) {
      await loadHintSession(session.id, res);
      throw new HttpError(429, "hint_limit", `You can use up to ${MAX_HINTS_PER_SESSION} hints in one call`);
    }
    try {
      const scenario = getScenario(session.scenarioId)!;
      const { explainIn } = await profiles.get(session.userId);
      const hint = await hints.hint({
        question,
        said,
        scenarioTitle: scenario.title,
        aiRole: scenario.aiRole,
        targetRole: session.targetRole,
        level: session.level,
        englishLevel: session.englishLevel,
        explainIn,
      });
      const { hintsUsed } = await loadHintSession(session.id, res);
      if (res.destroyed) return;
      res.json({ hint, hintsUsed, hintsLeft: MAX_HINTS_PER_SESSION - hintsUsed });
    } catch (err) {
      if (err instanceof HttpError) throw err;
      logger.warn({ sessionId: session.id, err: err instanceof InferenceError ? err : undefined }, "hint failed");
      throw new HttpError(502, "hint_failed", "Could not get a hint. Try again.");
    } finally {
      if (!res.writableEnded) {
        try {
          await store.releaseHint(session.id, kind);
        } catch {
          logger.warn({ sessionId: session.id, kind }, "hint release failed");
        }
      }
    }
  });

  router.post("/:id/transcript", userOrAgent, async (req, res) => {
    const session = await load(req.params.id, res);
    if (session.status === "completed") throw new HttpError(409, "session_completed", "This session has already ended");
    const { segments, callStartMs, expectedCount } = appendTranscriptBody.parse(req.body);
    const start = callerOf(res).kind === "agent" && callStartMs !== undefined ? callStartMs : Date.parse(session.createdAt);
    const offset = Math.min(...segments.filter((s) => s.speaker === "user" && s.text.trim()).map((s) => s.start));
    const spokenAt = new Date(start + offset * 1000);
    const result = await store.appendTranscript(
      session.id,
      segments,
      Number.isFinite(spokenAt.getTime()) ? (tx) => profiles.recordSpeech(session.userId, spokenAt, tx) : undefined,
      expectedCount,
    );
    if (!result) throw new HttpError(409, "session_completed", "This session has already ended");
    if (expectedCount !== undefined && expectedCount > result.transcriptSegments) {
      throw new HttpError(409, "transcript_gap", "Earlier transcript segments are missing");
    }
    res.status(202).json(expectedCount === undefined ? { transcriptSegments: result.transcriptSegments } : result);
  });

  router.post("/:id/complete", userOrAgent, rateLimit(limits.complete), async (req, res) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const session = await load(req.params.id, res);
      if (session.status === "completed") {
        res.json({ report: session.report });
        return;
      }
      const transcript = await store.getTranscript(session.id);
      const hasSpeech = transcript.some((s) => s.speaker === "user" && s.text.trim());
      if (!hasSpeech && session.status !== "ending") {
        throw new HttpError(422, "empty_transcript", "Nothing was said in this session, so there is nothing to score");
      }
      const technical = technicalResult(session);
      const report = hasSpeech ? { ...buildReport(transcript), ...(technical ? { technical } : {}) } : null;
      if (!await store.complete(session.id, report, transcript.length)) continue;
      res.json({ report: report ? await startLanguageAnalysis(session.id, report) : null });
      return;
    }
    throw new HttpError(409, "transcript_changing", "The transcript is still being saved. Try again.");
  });

  router.post("/:id/analyse", user, rateLimit(limits.analyse), async (req, res) => {
    const session = await load(req.params.id, res);
    if (!session.report) throw new HttpError(409, "report_not_ready", "Finish the call first");
    if (!coach) throw new HttpError(503, "coach_not_configured", "The language coach is not available right now");
    const lang = session.report.language;
    const stalePending = lang?.status === "pending" && Date.now() - Date.parse(lang.startedAt) > STALE_ANALYSIS_MS;
    if (lang && lang.status !== "failed" && !stalePending) {
      res.json({ report: session.report });
      return;
    }
    res.status(202).json({ report: await startLanguageAnalysis(session.id, session.report) });
  });

  router.put(
    "/:id/recording",
    user,
    express.raw({ type: "audio/*", limit: `${MAX_PART_MB}mb` }),
    async (req, res) => {
      const session = await load(req.params.id, res);
      const mime = String(req.header("content-type") ?? "").split(";")[0]!.trim();
      if (!RECORDING_TYPES.includes(mime) || !Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new HttpError(415, "bad_recording", "Send the call audio as audio/webm, audio/mp4 or audio/ogg");
      }
      const { offsetSec, durationSec, part, parts } = recordingQuery.parse(req.query);
      const info = { mime, bytes: req.body.length, offsetSec, durationSec, savedAt: new Date().toISOString(), ...(parts > 1 ? { parts } : {}) };
      const saved = await store.saveRecording(session.id, info, recordings, req.body, part);
      if (!saved) throw notFound("Session");
      res.status(saved.recording ? 201 : 202).json(saved);
    },
  );

  router.get("/:id/recording", user, async (req, res) => {
    const session = await load(req.params.id, res);
    const { part } = partQuery.parse(req.query);
    const data = session.recording && part < (session.recording.parts ?? 1) ? await recordings.read(session.id, part) : null;
    if (!session.recording || !data) throw notFound("Recording");
    res.set("Cache-Control", "private, no-store").type(session.recording.mime).send(data);
  });

  router.get("/:id/comparison", user, async (req, res) => {
    const session = await load(req.params.id, res);
    res.set("Cache-Control", "private, no-store").json({ comparison: await comparisonFor(store, session) });
  });

  router.get("/:id/replay", user, async (req, res) => {
    const session = await load(req.params.id, res);
    const transcript = await store.getTranscript(session.id);
    const end = transcript.reduce((n, s) => Math.max(n, s.end), 0);
    res.json({
      recording: session.recording,
      durationSec: Math.max(end, session.recording ? session.recording.durationSec - session.recording.offsetSec : 0),
      segments: transcript.map(({ speaker, text, start, end }) => ({ speaker, text, start, end })),
      markers: buildMarkers(transcript, session.report),
    });
  });

  router.get("/:id/report", user, async (req, res) => {
    const session = await load(req.params.id, res);
    if (!session.report) throw new HttpError(404, "report_not_ready", "The report is generated when the session is completed");
    res.json({ report: session.report });
  });

  return router;
}

/** The learner's final code and test result, for the report. */
export function technicalResult(session: Session): TechnicalResult | undefined {
  const problem = session.problemId ? getProblem(session.problemId) : undefined;
  if (!problem) return undefined;
  const run = session.code?.run ?? null;
  return {
    problemId: problem.id,
    problemTitle: problem.title,
    code: session.code?.code ?? problem.starterCode,
    passed: run ? run.passed : null,
    total: problem.tests.length,
    ...(run?.fatalError ? { fatalError: run.fatalError } : {}),
  };
}

/** A daily drill practises the first tip from the learner's latest report, or a default when there is none. */
export function drillFocus(sessions: Session[]): string | null {
  const latest = sessions
    .filter((s) => s.status === "completed" && s.report?.practiseNext.length)
    .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt))[0];
  return latest?.report!.practiseNext[0] ?? null;
}
