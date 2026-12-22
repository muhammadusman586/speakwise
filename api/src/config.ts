import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default(process.env.VERCEL ? "production" : "development"),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  LIVEKIT_URL: z.string().optional().default(""),
  LIVEKIT_API_KEY: z.string().optional().default(""),
  LIVEKIT_API_SECRET: z.string().optional().default(""),
  CLERK_PUBLISHABLE_KEY: z.string().optional().default(""),
  CLERK_SECRET_KEY: z.string().optional().default(""),
  AGENT_API_KEY: z.string().optional().default(""),
  DATABASE_URL: z.string().optional().default(""),
  COACH_LLM_MODEL: z.string().default("openai/gpt-4.1"),
  HINT_LLM_MODEL: z.string().default("openai/gpt-4.1-mini"),
  RECORDINGS_DIR: z.string().default("data/recordings"),
  RECORDINGS_BUCKET: z.string().default(""),
  RECORDINGS_S3_ENDPOINT: z.string().default(""),
  RECORDINGS_S3_REGION: z.string().default(""),
  RECORDINGS_S3_ACCESS_KEY_ID: z.string().default(""),
  RECORDINGS_S3_SECRET_ACCESS_KEY: z.string().default(""),
});

const BUCKET_SETTINGS = ["RECORDINGS_BUCKET", "RECORDINGS_S3_ENDPOINT", "RECORDINGS_S3_REGION", "RECORDINGS_S3_ACCESS_KEY_ID", "RECORDINGS_S3_SECRET_ACCESS_KEY"] as const;

const checked = schema.superRefine((env, ctx) => {
  if (!BUCKET_SETTINGS.some((name) => env[name])) return;
  for (const name of BUCKET_SETTINGS) {
    if (!env[name]) ctx.addIssue({ code: "custom", path: [name], message: "Set every RECORDINGS_BUCKET and RECORDINGS_S3_* variable, or none" });
  }
});

const parsed = checked.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", z.treeifyError(parsed.error));
  process.exit(1);
}

export const config = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
  recordingsBucket: parsed.data.RECORDINGS_BUCKET
    ? {
        bucket: parsed.data.RECORDINGS_BUCKET,
        endpoint: parsed.data.RECORDINGS_S3_ENDPOINT,
        region: parsed.data.RECORDINGS_S3_REGION,
        accessKeyId: parsed.data.RECORDINGS_S3_ACCESS_KEY_ID,
        secretAccessKey: parsed.data.RECORDINGS_S3_SECRET_ACCESS_KEY,
      }
    : null,
  livekitEnabled: Boolean(parsed.data.LIVEKIT_URL && parsed.data.LIVEKIT_API_KEY && parsed.data.LIVEKIT_API_SECRET),
};
