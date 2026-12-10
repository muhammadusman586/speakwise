import { timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { config } from "../config.js";
import { HttpError } from "./errors.js";

/** How the app finds out who is calling. Swappable so tests don't need real Clerk tokens. */
export interface AuthProvider {
  middleware: RequestHandler;
  userIdFrom(req: Request): string | null;
}

export const clerkAuth = (): AuthProvider => ({
  middleware: clerkMiddleware(),
  userIdFrom: (req) => {
    const a = getAuth(req);
    return a.isAuthenticated ? a.userId : null;
  },
});

export type Caller = { kind: "user"; userId: string } | { kind: "agent" };

function isAgent(req: Request) {
  const key = req.header("x-agent-key");
  if (!key || !config.AGENT_API_KEY) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(config.AGENT_API_KEY);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Requires a signed-in user. Sets res.locals.caller. */
export const requireUser = (auth: AuthProvider): RequestHandler => (req, res, next) => {
  const userId = auth.userIdFrom(req);
  if (!userId) return next(new HttpError(401, "unauthenticated", "Sign in to continue"));
  res.locals.caller = { kind: "user", userId } satisfies Caller;
  next();
};

/** Allows a signed-in user or the voice agent (x-agent-key header). */
export const requireUserOrAgent = (auth: AuthProvider): RequestHandler => (req, res, next) => {
  if (isAgent(req)) {
    res.locals.caller = { kind: "agent" } satisfies Caller;
    return next();
  }
  return requireUser(auth)(req, res, next);
};

/** Allows only the voice agent (x-agent-key header). */
export const requireAgent: RequestHandler = (req, res, next) => {
  if (!isAgent(req)) return next(new HttpError(401, "unauthenticated", "Agent key required"));
  res.locals.caller = { kind: "agent" } satisfies Caller;
  next();
};
