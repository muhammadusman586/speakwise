import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { z } from "zod";
import { problems, getProblem, toPublicProblem } from "../problems/data.js";
import { HttpError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { rateLimit, type RateLimit } from "../../lib/rateLimit.js";
import { config } from "../../config.js";
import { createRoomToken } from "../voice/token.js";
import { requireUser, type AuthProvider, type Caller } from "../../lib/auth.js";
import type { MentorStore } from "./store.js";
import { buildProgress } from "./progress.js";

/**
 * Code mentor: open-ended coding practice with a voice mentor beside the editor.
 * Separate from the practice calls: no session record or report, only one
 * attempt row per problem worked on, which feeds the progress view.
 */
const tokenBody = z.object({
  problemId: z.string().max(60).optional(),
  name: z.string().trim().max(60).optional(),
});

const userIdOf = (res: Response) => (res.locals.caller as Extract<Caller, { kind: "user" }>).userId;

export function mentorRouter(auth: AuthProvider, mentors: MentorStore, tokenLimit: RateLimit) {
  const router = Router();
  const user = requireUser(auth);

  router.get("/problems", user, (_req, res) => {
    res.json({ problems: problems.map(toPublicProblem) });
  });

  router.get("/progress", user, async (_req, res) => {
    const attempts = await mentors.list(userIdOf(res));
    res.json({ progress: buildProgress(problems, attempts) });
  });

  router.post("/token", user, rateLimit(tokenLimit), async (req, res) => {
    if (!config.livekitEnabled) {
      logger.error("Voice calls are not configured. Set the LIVEKIT_* variables.");
      throw new HttpError(503, "voice_not_configured", "Voice calls are unavailable right now");
    }
    const { problemId, name } = tokenBody.parse(req.body ?? {});
    const problem = (problemId && getProblem(problemId)) || problems[0]!;
    const userId = userIdOf(res);
    const roomName = `mentor-${randomUUID()}`;
    const token = await createRoomToken({
      roomName,
      identity: `user-${userId}-${randomUUID().slice(0, 8)}`,
      name,
      agentMetadata: { mode: "mentor", problemId: problem.id, userId },
    });
    res.json({ serverUrl: config.LIVEKIT_URL, roomName, token });
  });

  return router;
}
