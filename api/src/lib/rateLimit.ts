import type { RequestHandler } from "express";
import type { Caller } from "./auth.js";
import { HttpError } from "./errors.js";

const MINUTE = 60_000;

export interface RateLimit {
  max: number;
  windowMs: number;
}

export const RATE_LIMITS = {
  createSession: { max: 30, windowMs: 60 * MINUTE },
  sessionToken: { max: 30, windowMs: 10 * MINUTE },
  mentorToken: { max: 20, windowMs: 60 * MINUTE },
  hint: { max: 30, windowMs: 10 * MINUTE },
  complete: { max: 30, windowMs: 10 * MINUTE },
  analyse: { max: 10, windowMs: 10 * MINUTE },
} satisfies Record<string, RateLimit>;

export type RateLimits = Record<keyof typeof RATE_LIMITS, RateLimit>;

export class RateLimiter {
  private hits = new Map<string, number[]>();
  private nextSweep = 0;

  constructor(private readonly rule: RateLimit) {}

  take(key: string, now = Date.now()): number {
    this.sweep(now);
    const recent = this.recent(this.hits.get(key) ?? [], now);
    const allowed = recent.length < this.rule.max;
    if (allowed) recent.push(now);
    this.hits.set(key, recent);
    return allowed ? 0 : Math.max(1, Math.ceil((recent[0]! + this.rule.windowMs - now) / 1000));
  }

  get size() {
    return this.hits.size;
  }

  private recent(times: number[], now: number) {
    return times.filter((t) => t > now - this.rule.windowMs);
  }

  private sweep(now: number) {
    if (now < this.nextSweep) return;
    this.nextSweep = now + this.rule.windowMs;
    for (const [key, times] of this.hits) {
      if (!this.recent(times, now).length) this.hits.delete(key);
    }
  }
}

function waitText(seconds: number) {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

export function rateLimit(rule: RateLimit): RequestHandler {
  const limiter = new RateLimiter(rule);
  return (_req, res, next) => {
    const caller = res.locals.caller as Caller;
    if (caller.kind === "agent") return next();
    const retryAfter = limiter.take(caller.userId);
    if (!retryAfter) return next();
    res.set("Retry-After", String(retryAfter));
    next(new HttpError(429, "rate_limited", `Too many requests. Try again in ${waitText(retryAfter)}.`));
  };
}
