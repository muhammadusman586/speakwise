import { desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client.js";
import { mentorAttempts } from "../../db/schema.js";

export interface MentorAttempt {
  id: string;
  userId: string;
  problemId: string;
  solved: boolean;
  linesDictated: number;
  checkIns: number;
  testRuns: number;
  bestPassed: number;
  totalTests: number;
  timeSec: number;
  createdAt: string;
}

export type NewMentorAttempt = Omit<MentorAttempt, "id" | "createdAt">;

export interface MentorStore {
  add(attempt: NewMentorAttempt): Promise<MentorAttempt>;
  /** Newest first. */
  list(userId: string, limit?: number): Promise<MentorAttempt[]>;
  deleteAll(userId: string): Promise<void>;
}

export class PostgresMentorStore implements MentorStore {
  constructor(private db: Db) {}

  private toAttempt(row: typeof mentorAttempts.$inferSelect): MentorAttempt {
    return { ...row, createdAt: row.createdAt.toISOString() };
  }

  async add(attempt: NewMentorAttempt) {
    const [row] = await this.db.insert(mentorAttempts).values(attempt).returning();
    return this.toAttempt(row!);
  }

  async list(userId: string, limit = 200) {
    const rows = await this.db
      .select()
      .from(mentorAttempts)
      .where(eq(mentorAttempts.userId, userId))
      .orderBy(desc(mentorAttempts.createdAt))
      .limit(limit);
    return rows.map((r) => this.toAttempt(r));
  }

  async deleteAll(userId: string) {
    await this.db.delete(mentorAttempts).where(eq(mentorAttempts.userId, userId));
  }
}

export class InMemoryMentorStore implements MentorStore {
  private attempts: MentorAttempt[] = [];
  private seq = 0;

  async add(attempt: NewMentorAttempt) {
    // A strictly increasing clock keeps "newest first" stable inside one test.
    const createdAt = new Date(Date.now() + this.seq++).toISOString();
    const row: MentorAttempt = { ...attempt, id: crypto.randomUUID(), createdAt };
    this.attempts.push(row);
    return { ...row };
  }

  async list(userId: string, limit = 200) {
    return this.attempts
      .filter((a) => a.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((a) => ({ ...a }));
  }

  async deleteAll(userId: string) {
    this.attempts = this.attempts.filter((a) => a.userId !== userId);
  }
}
