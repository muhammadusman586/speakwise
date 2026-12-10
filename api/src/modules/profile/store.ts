import { eq } from "drizzle-orm";
import type { Db } from "../../db/client.js";
import { userProfiles } from "../../db/schema.js";
import type { EnglishLevel, ExplainLanguage } from "./levels.js";

export interface Profile {
  userId: string;
  /** Null until the learner does a placement call or a practice call is analysed. */
  englishLevel: EnglishLevel | null;
  levelSource: "placement" | "call" | "self" | null;
  levelUpdatedAt: string | null;
  explainIn: ExplainLanguage;
}

export type ProfileUpdate = Partial<Pick<Profile, "englishLevel" | "levelSource" | "explainIn">>;

export interface ProfileStore {
  /** Returns the profile, or defaults when the user has none yet. */
  get(userId: string): Promise<Profile>;
  update(userId: string, patch: ProfileUpdate): Promise<Profile>;
}

const defaults = (userId: string): Profile => ({ userId, englishLevel: null, levelSource: null, levelUpdatedAt: null, explainIn: "en" });

const withLevelTime = (patch: ProfileUpdate) =>
  patch.englishLevel !== undefined ? { ...patch, levelUpdatedAt: new Date() } : patch;

export class PostgresProfileStore implements ProfileStore {
  constructor(private db: Db) {}

  private toProfile(row: typeof userProfiles.$inferSelect): Profile {
    return {
      userId: row.userId,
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
}

export class InMemoryProfileStore implements ProfileStore {
  private profiles = new Map<string, Profile>();

  async get(userId: string) {
    return { ...(this.profiles.get(userId) ?? defaults(userId)) };
  }

  async update(userId: string, patch: ProfileUpdate) {
    const next = { ...(await this.get(userId)), ...patch };
    if (patch.englishLevel !== undefined) next.levelUpdatedAt = new Date().toISOString();
    this.profiles.set(userId, next);
    return { ...next };
  }
}
