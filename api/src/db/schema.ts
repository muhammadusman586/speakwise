import { sql } from "drizzle-orm";
import { bigserial, index, integer, jsonb, pgTable, real, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { Report, Word } from "../modules/analysis/types.js";

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull(),
    scenarioId: text("scenario_id").notNull(),
    targetRole: text("target_role").notNull(),
    level: text("level").notNull(),
    status: text("status", { enum: ["created", "in_progress", "completed"] }).notNull().default("created"),
    roomName: text("room_name").notNull(),
    transcriptCount: integer("transcript_count").notNull().default(0),
    report: jsonb("report").$type<Report>(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
  },
  (t) => [index("sessions_user_created_idx").on(t.userId, t.createdAt.desc())],
);

export const transcriptSegments = pgTable(
  "transcript_segments",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    speaker: text("speaker", { enum: ["user", "agent"] }).notNull(),
    text: text("text").notNull(),
    startSec: real("start_sec").notNull(),
    endSec: real("end_sec").notNull(),
    words: jsonb("words").$type<Word[]>(),
  },
  (t) => [index("transcript_segments_session_idx").on(t.sessionId, t.id)],
);
