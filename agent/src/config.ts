import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: ".env.local" });

const schema = z.object({
  LIVEKIT_URL: z.string().min(1),
  LIVEKIT_API_KEY: z.string().min(1),
  LIVEKIT_API_SECRET: z.string().min(1),
  API_URL: z.string().url().default("http://localhost:4000"),
  AGENT_API_KEY: z.string().min(16),
});

export const config = schema.parse(process.env);
