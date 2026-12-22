import { sql } from "drizzle-orm";
import { bigserial, boolean, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { CodeSnapshot, RecordingInfo, Report, Word } from "../modules/analysis/types.js";
import type { EnglishLevel, ExplainLanguage } from "../modules/profile/levels.js";

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull(),
    scenarioId: text("scenario_id").notNull(),
    targetRole: text("target_role").notNull(),
    level: text("level").notNull(),
    englishLevel: text("english_level").$type<EnglishLevel>(),
    hintsUsed: integer("hints_used").notNull().default(0),
    /** Hints the coach showed after a long pause; kept apart so they don't count as help the learner asked for. */
    nudgesUsed: integer("nudges_used").notNull().default(0),
    problemId: text("problem_id"),
    /** What a daily drill works on, taken from the learner's latest report. */
    focus: text("focus"),
    code: jsonb("code").$type<CodeSnapshot>(),
    status: text("status", { enum: ["created", "in_progress", "ending", "completed"] }).notNull().default("created"),
    roomName: text("room_name").notNull(),
    transcriptCount: integer("transcript_count").notNull().default(0),
    report: jsonb("report").$type<Report>(),
    recording: jsonb("recording").$type<RecordingInfo>(),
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
  (t) => [
    index("transcript_segments_session_idx").on(t.sessionId, t.id),
    index("transcript_learner_speech_idx").on(t.sessionId)
      .where(sql`${t.speaker} = 'user' and ${t.text} ~ '[^[:space:]]'`),
  ],
);

export const goals = ["job-interview", "viva", "client-call"] as const;

export const userProfiles = pgTable("user_profiles", {
  userId: text("user_id").primaryKey(),
  englishLevel: text("english_level").$type<EnglishLevel>(),
  goal: text("goal", { enum: goals }),
  firstSpokenAt: timestamp("first_spoken_at", { withTimezone: true, mode: "date" }),
  levelSource: text("level_source", { enum: ["placement", "call", "self"] }),
  levelUpdatedAt: timestamp("level_updated_at", { withTimezone: true, mode: "date" }),
  explainIn: text("explain_in").$type<ExplainLanguage>().notNull().default("en"),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

/** One problem worked on in one code mentor call. */
export const mentorAttempts = pgTable(
  "mentor_attempts",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull(),
    problemId: text("problem_id").notNull(),
    solved: boolean("solved").notNull(),
    linesDictated: integer("lines_dictated").notNull().default(0),
    checkIns: integer("check_ins").notNull().default(0),
    testRuns: integer("test_runs").notNull().default(0),
    bestPassed: integer("best_passed").notNull().default(0),
    totalTests: integer("total_tests").notNull().default(0),
    timeSec: integer("time_sec").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("mentor_attempts_user_idx").on(t.userId, t.createdAt.desc())],
);

export const notebookDismissals = pgTable(
  "notebook_dismissals",
  {
    userId: text("user_id").notNull(),
    itemId: text("item_id").notNull(),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId] })],
);
