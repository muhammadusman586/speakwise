import { Router, type Response } from "express";
import { requireUser, type AuthProvider, type Caller } from "../../lib/auth.js";
import type { MentorStore } from "../mentor/store.js";
import type { NotebookStore } from "../notebook/store.js";
import type { ProfileStore } from "../profile/store.js";
import type { RecordingFiles } from "../recordings/files.js";
import type { SessionStore } from "../sessions/store.js";
import type { Accounts } from "./accounts.js";

const userIdOf = (res: Response) => (res.locals.caller as Extract<Caller, { kind: "user" }>).userId;

export function accountRouter(
  auth: AuthProvider,
  deps: { store: SessionStore; recordings: RecordingFiles; profiles: ProfileStore; notebook: NotebookStore; mentors: MentorStore; accounts: Accounts },
) {
  const router = Router();

  router.delete("/", requireUser(auth), async (_req, res) => {
    const userId = userIdOf(res);
    await deps.store.deleteAllOwned(userId, deps.recordings);
    await Promise.all([deps.profiles.deleteAll(userId), deps.notebook.deleteAll(userId), deps.mentors.deleteAll(userId)]);
    await deps.accounts.remove(userId);
    res.status(204).end();
  });

  return router;
}
