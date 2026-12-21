import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { CodeSnapshot, RecordingInfo, Report, TranscriptSegment } from "../analysis/types.js";
import type { ScenarioId } from "../scenarios/data.js";
import type { EnglishLevel } from "../profile/levels.js";
import type { Db } from "../../db/client.js";
import { sessions, transcriptSegments } from "../../db/schema.js";

export type SessionStatus = "created" | "in_progress" | "completed";

const emptyCutoff = () => new Date(Date.now() - 24 * 60 * 60 * 1000);

export type HintKind = "learner" | "coach";

export interface Session {
  id: string;
  userId: string;
  scenarioId: ScenarioId;
  targetRole: string;
  level: string;
  englishLevel: EnglishLevel | null;
  hintsUsed: number;
  /** Hints the coach showed after a long pause. */
  nudgesUsed: number;
  /** The coding problem, for technical interviews. */
  problemId: string | null;
  /** Daily drills only: the tip the drill practises. */
  focus: string | null;
  code: CodeSnapshot | null;
  status: SessionStatus;
  roomName: string;
  createdAt: string;
  completedAt: string | null;
  transcriptSegments: number;
  report: Report | null;
  recording: RecordingInfo | null;
}

export type NewSession = Pick<Session, "userId" | "scenarioId" | "targetRole" | "level" | "englishLevel"> & { problemId?: string | null; focus?: string | null };

export interface SessionStore {
  create(input: NewSession): Promise<Session>;
  get(id: string): Promise<Session | undefined>;
  listByUser(userId: string): Promise<Session[]>;
  dismiss(id: string, userId: string): Promise<boolean>;
  getTranscript(id: string): Promise<TranscriptSegment[]>;
  appendTranscript(id: string, segments: TranscriptSegment[]): Promise<number | undefined>;
  complete(id: string, report: Report): Promise<boolean>;
  saveReport(id: string, report: Report): Promise<void>;
  /** Counts one learner hint (or coach nudge) if under `max`; returns the new count. */
  useHint(id: string, max: number, kind?: HintKind): Promise<number | undefined>;
  /** Saves the learner's latest code. False once the session has ended. */
  saveCode(id: string, code: CodeSnapshot): Promise<boolean>;
  saveRecording(id: string, info: RecordingInfo): Promise<void>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PostgresSessionStore implements SessionStore {
  constructor(private db: Db) {}

  private toSession(row: typeof sessions.$inferSelect): Session {
    return {
      id: row.id,
      userId: row.userId,
      scenarioId: row.scenarioId as ScenarioId,
      targetRole: row.targetRole,
      level: row.level,
      englishLevel: row.englishLevel ?? null,
      hintsUsed: row.hintsUsed,
      nudgesUsed: row.nudgesUsed,
      problemId: row.problemId ?? null,
      focus: row.focus ?? null,
      code: row.code ?? null,
      status: row.status,
      roomName: row.roomName,
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
      transcriptSegments: row.transcriptCount,
      report: row.report ?? null,
      recording: row.recording ?? null,
    };
  }

  async create(input: NewSession) {
    const id = randomUUID();
    const [row] = await this.db.insert(sessions).values({ ...input, id, roomName: `practice-${id}` }).returning();
    return this.toSession(row!);
  }

  async get(id: string) {
    if (!UUID.test(id)) return undefined;
    const row = await this.db.query.sessions.findFirst({ where: eq(sessions.id, id) });
    return row ? this.toSession(row) : undefined;
  }

  async listByUser(userId: string) {
    const rows = await this.db.select().from(sessions).where(and(
      eq(sessions.userId, userId),
      or(
        eq(sessions.status, "completed"),
        and(isNull(sessions.dismissedAt), or(
          gte(sessions.createdAt, emptyCutoff()),
          sql`exists (select 1 from ${transcriptSegments}
            where ${transcriptSegments.sessionId} = ${sessions.id}
            and ${transcriptSegments.speaker} = 'user' and ${transcriptSegments.text} ~ '[^[:space:]]')`,
        )),
      ),
    )).orderBy(desc(sessions.createdAt));
    return rows.map((r) => this.toSession(r));
  }

  async dismiss(id: string, userId: string) {
    const rows = await this.db.update(sessions).set({ dismissedAt: new Date() })
      .where(and(eq(sessions.id, id), eq(sessions.userId, userId), ne(sessions.status, "completed")))
      .returning({ id: sessions.id });
    return rows.length > 0;
  }

  async getTranscript(id: string) {
    if (!UUID.test(id)) return [];
    const rows = await this.db
      .select()
      .from(transcriptSegments)
      .where(eq(transcriptSegments.sessionId, id))
      .orderBy(asc(transcriptSegments.id));
    return rows.map(({ speaker, text, startSec, endSec, words }) => ({
      speaker,
      text,
      start: startSec,
      end: endSec,
      ...(words ? { words } : {}),
    }));
  }

  async appendTranscript(id: string, segments: TranscriptSegment[]) {
    return this.db.transaction(async (tx) => {
      // Lock the row so concurrent appends and completion can't interleave.
      const [row] = await tx
        .update(sessions)
        .set({ status: "in_progress", transcriptCount: sql`${sessions.transcriptCount} + ${segments.length}` })
        .where(and(eq(sessions.id, id), ne(sessions.status, "completed")))
        .returning({ count: sessions.transcriptCount });
      if (!row) return undefined;
      await tx.insert(transcriptSegments).values(
        segments.map((s) => ({ sessionId: id, speaker: s.speaker, text: s.text, startSec: s.start, endSec: s.end, words: s.words ?? null })),
      );
      return row.count;
    });
  }

  async complete(id: string, report: Report) {
    const rows = await this.db
      .update(sessions)
      .set({ status: "completed", completedAt: new Date(), report })
      .where(and(eq(sessions.id, id), ne(sessions.status, "completed")))
      .returning({ id: sessions.id });
    return rows.length > 0;
  }

  async saveReport(id: string, report: Report) {
    await this.db.update(sessions).set({ report }).where(eq(sessions.id, id));
  }

  async useHint(id: string, max: number, kind: HintKind = "learner") {
    if (!UUID.test(id)) return undefined;
    const col = kind === "coach" ? sessions.nudgesUsed : sessions.hintsUsed;
    const [row] = await this.db
      .update(sessions)
      .set(kind === "coach" ? { nudgesUsed: sql`${col} + 1` } : { hintsUsed: sql`${col} + 1` })
      .where(and(eq(sessions.id, id), ne(sessions.status, "completed"), lt(col, max)))
      .returning({ count: col });
    return row?.count;
  }

  async saveCode(id: string, code: CodeSnapshot) {
    const rows = await this.db
      .update(sessions)
      .set({ code })
      .where(and(eq(sessions.id, id), ne(sessions.status, "completed")))
      .returning({ id: sessions.id });
    return rows.length > 0;
  }

  async saveRecording(id: string, info: RecordingInfo) {
    await this.db.update(sessions).set({ recording: info }).where(eq(sessions.id, id));
  }
}

export class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, Session>();
  private dismissed = new Set<string>();
  private transcripts = new Map<string, TranscriptSegment[]>();

  async create(input: NewSession) {
    const id = randomUUID();
    const session: Session = {
      ...input,
      problemId: input.problemId ?? null,
      focus: input.focus ?? null,
      code: null,
      id,
      status: "created",
      roomName: `practice-${id}`,
      createdAt: new Date().toISOString(),
      completedAt: null,
      transcriptSegments: 0,
      hintsUsed: 0,
      nudgesUsed: 0,
      report: null,
      recording: null,
    };
    this.sessions.set(id, session);
    this.transcripts.set(id, []);
    return { ...session };
  }

  async get(id: string) {
    const s = this.sessions.get(id);
    return s ? { ...s } : undefined;
  }

  async listByUser(userId: string) {
    const cutoff = emptyCutoff().toISOString();
    return [...this.sessions.values()]
      .filter((s) => s.userId === userId)
      .filter((s) => s.status === "completed" || (!this.dismissed.has(s.id) && (
        s.createdAt >= cutoff || this.transcripts.get(s.id)?.some((t) => t.speaker === "user" && t.text.trim())
      )))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => ({ ...s }));
  }

  async dismiss(id: string, userId: string) {
    const s = this.sessions.get(id);
    if (!s || s.userId !== userId || s.status === "completed") return false;
    this.dismissed.add(id);
    return true;
  }

  async getTranscript(id: string) {
    return [...(this.transcripts.get(id) ?? [])];
  }

  async appendTranscript(id: string, segments: TranscriptSegment[]) {
    const s = this.sessions.get(id);
    if (!s || s.status === "completed") return undefined;
    const list = this.transcripts.get(id)!;
    list.push(...segments);
    s.status = "in_progress";
    s.transcriptSegments = list.length;
    return list.length;
  }

  async complete(id: string, report: Report) {
    const s = this.sessions.get(id);
    if (!s || s.status === "completed") return false;
    Object.assign(s, { status: "completed", completedAt: new Date().toISOString(), report });
    return true;
  }

  async saveReport(id: string, report: Report) {
    const s = this.sessions.get(id);
    if (s) s.report = report;
  }

  async useHint(id: string, max: number, kind: HintKind = "learner") {
    const s = this.sessions.get(id);
    if (!s || s.status === "completed") return undefined;
    if (kind === "coach") return s.nudgesUsed >= max ? undefined : ++s.nudgesUsed;
    return s.hintsUsed >= max ? undefined : ++s.hintsUsed;
  }

  async saveCode(id: string, code: CodeSnapshot) {
    const s = this.sessions.get(id);
    if (!s || s.status === "completed") return false;
    s.code = code;
    return true;
  }

  async saveRecording(id: string, info: RecordingInfo) {
    const s = this.sessions.get(id);
    if (s) s.recording = info;
  }
}
