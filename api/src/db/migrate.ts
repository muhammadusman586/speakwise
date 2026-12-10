import "dotenv/config";
import { createDb, runMigrations } from "./client.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL first");
const { db, pool } = createDb(url);
await runMigrations(db);
await pool.end();
console.log("Migrations applied");
