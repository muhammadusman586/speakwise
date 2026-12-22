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
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", z.treeifyError(parsed.error));
  process.exit(1);
}

export const config = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
  livekitEnabled: Boolean(parsed.data.LIVEKIT_URL && parsed.data.LIVEKIT_API_KEY && parsed.data.LIVEKIT_API_SECRET),
};
