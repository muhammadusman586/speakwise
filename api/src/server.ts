import { createApp } from "./app.js";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { createDb, runMigrations } from "./db/client.js";
import { InMemorySessionStore, PostgresSessionStore, type SessionStore } from "./modules/sessions/store.js";

async function main() {
  let store: SessionStore;
  let close = async () => {};
  if (config.DATABASE_URL) {
    const { db, pool } = createDb(config.DATABASE_URL);
    await runMigrations(db);
    store = new PostgresSessionStore(db);
    close = () => pool.end();
    logger.info("Storage: Postgres (migrations applied)");
  } else {
    if (config.NODE_ENV === "production") throw new Error("DATABASE_URL is required in production");
    store = new InMemorySessionStore();
    logger.warn("Storage: in memory. Set DATABASE_URL to keep sessions across restarts.");
  }

  const server = createApp({ store }).listen(config.PORT, () => {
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
