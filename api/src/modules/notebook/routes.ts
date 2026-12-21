import { Router } from "express";
import { z } from "zod";
import { requireUser, type AuthProvider } from "../../lib/auth.js";
import { notFound } from "../../lib/errors.js";
import { buildNotebook } from "./items.js";
import type { NotebookStore } from "./store.js";

const itemId = z.string().regex(/^[a-f0-9]{64}$/);
const dismissal = z.object({ sessionId: z.uuid() });

export function notebookRouter(auth: AuthProvider, store: NotebookStore) {
  const router = Router();
  router.use(requireUser(auth));

  router.get("/", async (_req, res) => {
    const { userId } = res.locals.caller;
    const [sources, hidden] = await Promise.all([store.sources(userId), store.hidden(userId)]);
    res.json({ items: buildNotebook(sources, hidden) });
  });

  router.put("/:id/got-it", async (req, res) => {
    const { userId } = res.locals.caller;
    const id = itemId.parse(req.params.id);
    const { sessionId } = dismissal.parse(req.body);
    // Check ownership and membership using just the example call.
    const items = buildNotebook(await store.sources(userId, sessionId));
    if (!items.some((item) => item.id === id)) throw notFound("Notebook item");
    await store.setHidden(userId, id, true);
    res.json({ hidden: true });
  });

  router.delete("/:id/got-it", async (req, res) => {
    await store.setHidden(res.locals.caller.userId, itemId.parse(req.params.id), false);
    res.json({ hidden: false });
  });

  return router;
}
