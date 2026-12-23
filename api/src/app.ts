import express from "express";
import cors from "cors";
import helmet from "helmet";
import type { Logger } from "pino";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./lib/errors.js";
import { requestLog } from "./lib/requestLog.js";
import { RATE_LIMITS, type RateLimits } from "./lib/rateLimit.js";
import { scenariosRouter } from "./modules/scenarios/routes.js";
import { sessionsRouter } from "./modules/sessions/routes.js";
import { InMemorySessionStore, type SessionStore } from "./modules/sessions/store.js";
import { agentRouter } from "./modules/agent/routes.js";
import { clerkAuth, type AuthProvider } from "./lib/auth.js";
import { BackgroundJobs } from "./lib/jobs.js";
import { LlmLanguageCoach, type LanguageCoach } from "./modules/coach/language.js";
import { LiveKitInferenceLlm } from "./modules/coach/llm.js";
import { LlmHintCoach, type HintCoach } from "./modules/coach/hint.js";
import { InMemoryProfileStore, type ProfileStore } from "./modules/profile/store.js";
import { profileRouter } from "./modules/profile/routes.js";
import { notebookRouter } from "./modules/notebook/routes.js";
import { InMemoryNotebookStore, type NotebookStore } from "./modules/notebook/store.js";
import { mentorRouter } from "./modules/mentor/routes.js";
import { InMemoryMentorStore, type MentorStore } from "./modules/mentor/store.js";
import { accountRouter } from "./modules/account/routes.js";
import { clerkAccounts, type Accounts } from "./modules/account/accounts.js";
import { DiskRecordingFiles, type RecordingFiles } from "./modules/recordings/files.js";
import { BucketRecordingFiles } from "./modules/recordings/bucket.js";

export function defaultCoach(): LanguageCoach | null {
  if (!config.LIVEKIT_API_KEY || !config.LIVEKIT_API_SECRET) return null;
  return new LlmLanguageCoach(
    new LiveKitInferenceLlm({ apiKey: config.LIVEKIT_API_KEY, apiSecret: config.LIVEKIT_API_SECRET, model: config.COACH_LLM_MODEL }),
  );
}

export function defaultHints(): HintCoach | null {
  if (!config.LIVEKIT_API_KEY || !config.LIVEKIT_API_SECRET) return null;
  return new LlmHintCoach(
    new LiveKitInferenceLlm({ apiKey: config.LIVEKIT_API_KEY, apiSecret: config.LIVEKIT_API_SECRET, model: config.HINT_LLM_MODEL }),
  );
}

const defaultRecordings = () =>
  config.recordingsBucket ? new BucketRecordingFiles(config.recordingsBucket) : new DiskRecordingFiles(config.RECORDINGS_DIR);

export function createApp(
  deps: {
    store?: SessionStore;
    profiles?: ProfileStore;
    auth?: AuthProvider;
    coach?: LanguageCoach | null;
    hints?: HintCoach | null;
    jobs?: BackgroundJobs;
    recordings?: RecordingFiles;
    mentors?: MentorStore;
    notebook?: NotebookStore;
    accounts?: Accounts;
    limits?: Partial<RateLimits>;
    requestLogger?: Logger;
  } = {},
) {
  const store = deps.store ?? new InMemorySessionStore();
  const profiles = deps.profiles ?? new InMemoryProfileStore();
  const hints = deps.hints === undefined ? defaultHints() : deps.hints;
  const auth = deps.auth ?? clerkAuth();
  const coach = deps.coach === undefined ? defaultCoach() : deps.coach;
  const jobs = deps.jobs ?? new BackgroundJobs();
  const recordings = deps.recordings ?? defaultRecordings();
  const mentors = deps.mentors ?? new InMemoryMentorStore();
  const notebook = deps.notebook ?? new InMemoryNotebookStore(store);
  const accounts = deps.accounts ?? clerkAccounts();
  const limits = { ...RATE_LIMITS, ...deps.limits };
  const requestLogger = deps.requestLogger ?? logger;
  const app = express();

  app.disable("x-powered-by");
  app.use(requestLog(requestLogger));
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, exposedHeaders: ["Retry-After", "X-Request-Id"] }));
  app.use(["/api/sessions/:id/transcript", "/api/sessions/:id/code"], express.json({ limit: "1mb" }));
  app.use(express.json({ limit: "32kb" }));
  app.use(auth.middleware);

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      auth: config.CLERK_SECRET_KEY ? "configured" : "not_configured",
      voice: config.livekitEnabled ? "configured" : "not_configured",
      storage: store instanceof InMemorySessionStore ? "memory" : "postgres",
      recordings: recordings instanceof BucketRecordingFiles ? "bucket" : "disk",
      languageCoach: coach ? "configured" : "not_configured",
    });
  });

  app.use("/api/scenarios", scenariosRouter);
  app.use("/api/sessions", sessionsRouter(store, auth, { coach, hints, jobs, profiles, recordings, limits }));
  app.use("/api/me", accountRouter(auth, { store, recordings, profiles, notebook, mentors, accounts }));
  app.use("/api/me/profile", profileRouter(profiles, auth));
  app.use("/api/notebook", notebookRouter(auth, notebook));
  app.use("/api/mentor", mentorRouter(auth, mentors, limits.mentorToken));
  app.use("/api/agent", agentRouter(store, mentors));

  app.use(notFoundHandler);
  app.use(errorHandler(requestLogger));
  return app;
}
