import express from "express";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./lib/errors.js";
import { scenariosRouter } from "./modules/scenarios/routes.js";
import { sessionsRouter } from "./modules/sessions/routes.js";
import { InMemorySessionStore, type SessionStore } from "./modules/sessions/store.js";
import { agentRouter } from "./modules/agent/routes.js";
import { clerkAuth, type AuthProvider } from "./lib/auth.js";
import { BackgroundJobs } from "./lib/jobs.js";
import { LlmLanguageCoach, type LanguageCoach } from "./modules/coach/language.js";
import { LiveKitInferenceLlm } from "./modules/coach/llm.js";

/** The real language coach, when LiveKit keys are set. */
export function defaultCoach(): LanguageCoach | null {
  if (!config.LIVEKIT_API_KEY || !config.LIVEKIT_API_SECRET) return null;
  return new LlmLanguageCoach(
    new LiveKitInferenceLlm({ apiKey: config.LIVEKIT_API_KEY, apiSecret: config.LIVEKIT_API_SECRET, model: config.COACH_LLM_MODEL }),
  );
}

export function createApp(deps: { store?: SessionStore; auth?: AuthProvider; coach?: LanguageCoach | null; jobs?: BackgroundJobs } = {}) {
  const store = deps.store ?? new InMemorySessionStore();
  const auth = deps.auth ?? clerkAuth();
  const coach = deps.coach === undefined ? defaultCoach() : deps.coach;
  const jobs = deps.jobs ?? new BackgroundJobs();
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "1mb" }));
  app.use(pinoHttp({ logger }));
  app.use(auth.middleware);

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      auth: config.CLERK_SECRET_KEY ? "configured" : "not_configured",
      voice: config.livekitEnabled ? "configured" : "not_configured",
      storage: store instanceof InMemorySessionStore ? "memory" : "postgres",
      languageCoach: coach ? "configured" : "not_configured",
    });
  });

  app.use("/api/scenarios", scenariosRouter);
  app.use("/api/sessions", sessionsRouter(store, auth, { coach, jobs }));
  app.use("/api/agent", agentRouter(store));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
