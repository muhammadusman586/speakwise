import { z } from "zod";

export const sessionIdParam = z.uuid();

const seconds = z.number().nonnegative().max(24 * 3600);

export const createSessionBody = z.object({
  scenarioId: z.enum(["job-interview", "tech-interview", "client-call", "viva", "visa-interview", "placement", "daily-drill"]),
  targetRole: z.string().trim().min(2).max(80).default(""),
  level: z.enum(["intern", "junior", "mid", "senior"]).optional(),
}).transform((body) => ({ ...body, level: body.targetRole ? body.level ?? "" : "" }));

const word = z.object({
  word: z.string().min(1).max(200),
  start: seconds,
  end: seconds,
  confidence: z.number().min(0).max(1).optional(),
});

export const segment = z
  .object({
    speaker: z.enum(["user", "agent"]),
    text: z.string().max(5000),
    start: seconds,
    end: seconds,
    words: z.array(word).max(2000).optional(),
  })
  .refine((s) => s.end >= s.start, { message: "end must be >= start" });

export const appendTranscriptBody = z.object({
  segments: z.array(segment).min(1).max(500),
  expectedCount: z.int().nonnegative().max(2_147_483_647).optional(),
  callStartMs: z.number().nonnegative().optional(),
});

export const hintBody = z.object({
  question: z.string().trim().min(1).max(1000),
  said: z.string().trim().max(10_000).transform((s) => s.slice(-1000)).optional(),
  /** The coach showed it after a long pause, rather than the learner asking. */
  fromCoach: z.boolean().optional(),
});

const testResult = z.object({
  passed: z.boolean(),
  input: z.string().max(2000),
  expected: z.string().max(2000),
  actual: z.string().max(2000),
  error: z.string().max(500).optional(),
});

/** The learner's code and last test run, saved by the call page while they work. */
export const codeBody = z.object({
  code: z.string().max(20_000),
  run: z
    .object({
      passed: z.number().int().nonnegative().max(1000),
      total: z.number().int().nonnegative().max(1000),
      results: z.array(testResult).max(50),
      fatalError: z.string().max(500).optional(),
    })
    .nullable(),
});

export type CodeSnapshotInput = z.infer<typeof codeBody>;

export const tokenBody = z.object({
  name: z.string().trim().max(60).optional(),
  jobTitle: z.string().trim().max(80).optional(),
});

export type CreateSessionInput = z.infer<typeof createSessionBody>;
