import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "../../db/client.js";
import { notebookDismissals, sessions } from "../../db/schema.js";
import type { SessionStore } from "../sessions/store.js";
import type { NotebookSource } from "./items.js";

export interface NotebookStore {
  sources(userId: string, sessionId?: string): Promise<NotebookSource[]>;
  hidden(userId: string): Promise<Set<string>>;
  setHidden(userId: string, itemId: string, hidden: boolean): Promise<void>;
  deleteAll(userId: string): Promise<void>;
}

export class PostgresNotebookStore implements NotebookStore {
  constructor(private db: Db) {}

  async sources(userId: string, sessionId?: string) {
    // Leave technical solutions, metrics and long answer rewrites in Postgres.
    const rows = await this.db.select({
      id: sessions.id,
      scenarioId: sessions.scenarioId,
      completedAt: sessions.completedAt,
      corrections: sql<NotebookSource["corrections"] | null>`${sessions.report} #> '{language,corrections}'`,
      wordUpgrades: sql<NotebookSource["wordUpgrades"] | null>`${sessions.report} #> '{language,wordUpgrades}'`,
      pronunciation: sql<NotebookSource["pronunciation"] | null>`${sessions.report} -> 'pronunciation'`,
      ready: sql<boolean>`${sessions.report} #>> '{language,status}' = 'ready'`,
    }).from(sessions).where(and(
      eq(sessions.userId, userId), eq(sessions.status, "completed"), isNotNull(sessions.completedAt),
      isNotNull(sessions.report), sessionId ? eq(sessions.id, sessionId) : undefined,
    ));
    return rows.map((r) => ({
      id: r.id, scenarioId: r.scenarioId, completedAt: r.completedAt!.toISOString(),
      corrections: r.ready ? r.corrections ?? [] : [],
      wordUpgrades: r.ready ? r.wordUpgrades ?? [] : [],
      pronunciation: r.pronunciation ?? [],
    }));
  }

  async hidden(userId: string) {
    const rows = await this.db.select({ id: notebookDismissals.itemId }).from(notebookDismissals)
      .where(eq(notebookDismissals.userId, userId));
    return new Set(rows.map((r) => r.id));
  }

  async setHidden(userId: string, itemId: string, hidden: boolean) {
    if (hidden) {
      await this.db.insert(notebookDismissals).values({ userId, itemId }).onConflictDoNothing();
    } else {
      await this.db.delete(notebookDismissals).where(and(eq(notebookDismissals.userId, userId), eq(notebookDismissals.itemId, itemId)));
    }
  }

  async deleteAll(userId: string) {
    await this.db.delete(notebookDismissals).where(eq(notebookDismissals.userId, userId));
  }
}

export class InMemoryNotebookStore implements NotebookStore {
  constructor(private store: SessionStore) {}
  private dismissals = new Map<string, Set<string>>();

  async sources(userId: string, sessionId?: string) {
    const sessions = await this.store.listByUser(userId);
    return sessions.flatMap(({ id, scenarioId, status, completedAt, report }) => {
      if ((sessionId && sessionId !== id) || status !== "completed" || !completedAt || !report) return [];
      const language = report.language?.status === "ready" ? report.language : null;
      return [{
        id, scenarioId, completedAt,
        corrections: language?.corrections ?? [],
        wordUpgrades: language?.wordUpgrades ?? [],
        pronunciation: report.pronunciation ?? [],
      }];
    });
  }

  async hidden(userId: string) {
    return new Set(this.dismissals.get(userId));
  }

  async setHidden(userId: string, itemId: string, hidden: boolean) {
    const ids = this.dismissals.get(userId) ?? new Set<string>();
    if (hidden) ids.add(itemId);
    else ids.delete(itemId);
    this.dismissals.set(userId, ids);
  }

  async deleteAll(userId: string) {
    this.dismissals.delete(userId);
  }
}
