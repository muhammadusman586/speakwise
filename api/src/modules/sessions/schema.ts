import { z } from "zod";

export const createSessionBody = z.object({
  scenarioId: z.enum(["job-interview", "client-call", "viva", "placement"]),
  targetRole: z.string().trim().min(2).max(80).default("Software Engineer"),
  level: z.enum(["intern", "junior", "mid", "senior"]).default("junior"),
});

const word = z.object({
  word: z.string().min(1),
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
  confidence: z.number().min(0).max(1).optional(),
});

export const segment = z
  .object({
    speaker: z.enum(["user", "agent"]),
    text: z.string().max(5000),
    start: z.number().nonnegative(),
    end: z.number().nonnegative(),
    words: z.array(word).max(2000).optional(),
  })
  .refine((s) => s.end >= s.start, { message: "end must be >= start" });

export const appendTranscriptBody = z.object({ segments: z.array(segment).min(1).max(500) });

export const hintBody = z.object({
  /** What the coach last asked, as shown in the live transcript. */
  question: z.string().trim().min(1).max(1000),
  /** Anything the learner already started saying, so the hint can continue it. */
  said: z.string().trim().max(1000).optional(),
});

export const tokenBody = z.object({ name: z.string().trim().max(60).optional() });

export type CreateSessionInput = z.infer<typeof createSessionBody>;
