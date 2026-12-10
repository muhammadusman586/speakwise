import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { appendTranscriptBody, createSessionBody, tokenBody } from "./schema.js";
import type { SessionStore } from "./store.js";
import { getScenario } from "../scenarios/data.js";
import { buildReport } from "../analysis/metrics.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { config } from "../../config.js";
import { createRoomToken } from "../voice/token.js";
import { requireUser, requireUserOrAgent, type AuthProvider, type Caller } from "../../lib/auth.js";

const callerOf = (res: Response) => res.locals.caller as Caller;
const userIdOf = (res: Response) => (callerOf(res) as Extract<Caller, { kind: "user" }>).userId;

export function sessionsRouter(store: SessionStore, auth: AuthProvider) {
  const router = Router();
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
    res.json({ report });
  });

  router.get("/:id/report", user, async (req, res) => {
    const session = await load(req.params.id as string, res);
    if (!session.report) throw new HttpError(404, "report_not_ready", "The report is generated when the session is completed");
    res.json({ report: session.report });
  });

  return router;
}
