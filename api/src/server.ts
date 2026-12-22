import { createApp } from "./app.js";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { createDb, runMigrations } from "./db/client.js";
import { InMemorySessionStore, PostgresSessionStore, type SessionStore } from "./modules/sessions/store.js";
import { InMemoryProfileStore, PostgresProfileStore, type ProfileStore } from "./modules/profile/store.js";
import { PostgresNotebookStore } from "./modules/notebook/store.js";
import { InMemoryMentorStore, PostgresMentorStore, type MentorStore } from "./modules/mentor/store.js";

async function main() {
  let store: SessionStore;
  let profiles: ProfileStore;
  let notebook: PostgresNotebookStore | undefined;
  let mentors: MentorStore;
  let close = async () => {};
  if (config.DATABASE_URL) {
    const { db, pool } = createDb(config.DATABASE_URL);
    if (!process.env.VERCEL) await runMigrations(db);
    store = new PostgresSessionStore(db);
    profiles = new PostgresProfileStore(db);
    notebook = new PostgresNotebookStore(db);
    mentors = new PostgresMentorStore(db);
    close = () => pool.end();
    logger.info(process.env.VERCEL ? "Storage: Postgres" : "Storage: Postgres (migrations applied)");
  } else {
    if (config.NODE_ENV === "production") throw new Error("DATABASE_URL is required in production");
    store = new InMemorySessionStore();
    profiles = new InMemoryProfileStore();
    mentors = new InMemoryMentorStore();
    logger.warn("Storage: in memory. Set DATABASE_URL to keep sessions across restarts.");
  }

  const server = createApp({ store, profiles, mentors, notebook }).listen(config.PORT, () => {
    logger.info(`Speakwise API listening on http://localhost:${config.PORT}`);
  });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => server.close(() => void close().finally(() => process.exit(0))));
  }
}

main().catch((err) => {
  logger.error(err, "Failed to start API");
  process.exit(1);
});
