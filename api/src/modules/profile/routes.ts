import { Router, type Response } from "express";
import { z } from "zod";
import { requireUser, type AuthProvider, type Caller } from "../../lib/auth.js";
import { ENGLISH_LEVELS, EXPLAIN_LANGUAGES } from "./levels.js";
import type { ProfileStore } from "./store.js";

const userIdOf = (res: Response) => (res.locals.caller as Extract<Caller, { kind: "user" }>).userId;

const updateBody = z
  .object({
    explainIn: z.enum(EXPLAIN_LANGUAGES).optional(),
    /** The learner may set their level by hand instead of taking the placement call. */
    englishLevel: z.enum(ENGLISH_LEVELS).optional(),
  })
  .strict();

/** The signed-in learner's own settings. */
export function profileRouter(profiles: ProfileStore, auth: AuthProvider) {
  const router = Router();
  router.use(requireUser(auth));

  router.get("/", async (_req, res) => {
    res.json({ profile: await profiles.get(userIdOf(res)) });
  });

  router.patch("/", async (req, res) => {
    const body = updateBody.parse(req.body ?? {});
    const patch = body.englishLevel ? { ...body, levelSource: "self" as const } : body;
    res.json({ profile: await profiles.update(userIdOf(res), patch) });
  });

  return router;
}
