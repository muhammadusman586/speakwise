import { eq, sql } from "drizzle-orm";
import type { Db } from "../../db/client.js";
import { userProfiles } from "../../db/schema.js";
import type { EnglishLevel, ExplainLanguage } from "./levels.js";

export interface Profile {
  userId: string;
  goal: typeof userProfiles.$inferSelect.goal;
  firstSpokenAt: string | null;
  englishLevel: EnglishLevel | null;
  levelSource: "placement" | "call" | "self" | null;
  levelUpdatedAt: string | null;
  explainIn: ExplainLanguage;
}

export type ProfileUpdate = Partial<Pick<Profile, "englishLevel" | "levelSource" | "explainIn" | "goal">>;

export interface ProfileStore {
  recordSpeech(userId: string, at: Date, tx?: Pick<Db, "insert">): Promise<void>;
  get(userId: string): Promise<Profile>;
  update(userId: string, patch: ProfileUpdate): Promise<Profile>;
  deleteAll(userId: string): Promise<void>;
}

const defaults = (userId: string): Profile => ({ userId, goal: null, firstSpokenAt: null, englishLevel: null, levelSource: null, levelUpdatedAt: null, explainIn: "en" });

const withLevelTime = (patch: ProfileUpdate) =>
  patch.englishLevel !== undefined ? { ...patch, levelUpdatedAt: new Date() } : patch;

export class PostgresProfileStore implements ProfileStore {
  constructor(private db: Db) {}

  async recordSpeech(userId: string, at: Date, tx: Pick<Db, "insert"> = this.db) {
    await tx.insert(userProfiles).values({ userId, firstSpokenAt: at }).onConflictDoUpdate({
      target: userProfiles.userId,
      set: { firstSpokenAt: at, updatedAt: new Date() },
      setWhere: sql`${userProfiles.firstSpokenAt} is null or ${userProfiles.firstSpokenAt} > excluded.first_spoken_at`,
    });
  }

  private toProfile(row: typeof userProfiles.$inferSelect): Profile {
    return {
      userId: row.userId,
      goal: row.goal,
      firstSpokenAt: row.firstSpokenAt?.toISOString() ?? null,
      englishLevel: row.englishLevel,
      levelSource: row.levelSource,
      levelUpdatedAt: row.levelUpdatedAt?.toISOString() ?? null,
      explainIn: row.explainIn,
    };
  }

  async get(userId: string) {
    const row = await this.db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userId) });
    return row ? this.toProfile(row) : defaults(userId);
  }

  async update(userId: string, patch: ProfileUpdate) {
    const values = { ...withLevelTime(patch), updatedAt: new Date() };
    const [row] = await this.db
      .insert(userProfiles)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: userProfiles.userId, set: values })
      .returning();
    return this.toProfile(row!);
  }

  async deleteAll(userId: string) {
    await this.db.delete(userProfiles).where(eq(userProfiles.userId, userId));
  }
}

export class InMemoryProfileStore implements ProfileStore {
  private profiles = new Map<string, Profile>();

  async recordSpeech(userId: string, at: Date) {
    const profile = this.profiles.get(userId) ?? defaults(userId);
    if (!profile.firstSpokenAt || at.toISOString() < profile.firstSpokenAt) {
      this.profiles.set(userId, { ...profile, firstSpokenAt: at.toISOString() });
    }
  }

  async get(userId: string) {
    return { ...(this.profiles.get(userId) ?? defaults(userId)) };
  }

  async update(userId: string, patch: ProfileUpdate) {
    const next = { ...(this.profiles.get(userId) ?? defaults(userId)), ...patch };
    if (patch.englishLevel !== undefined) next.levelUpdatedAt = new Date().toISOString();
    this.profiles.set(userId, next);
    return { ...next };
  }

  async deleteAll(userId: string) {
    this.profiles.delete(userId);
  }
}
