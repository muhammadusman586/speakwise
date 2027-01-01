import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import type { CodeSnapshot, RecordingInfo, Report, TranscriptSegment } from "../analysis/types.js";
import type { ScenarioId } from "../scenarios/data.js";
import type { EnglishLevel } from "../profile/levels.js";
import { finishedRecording, savePart, type RecordingFiles } from "../recordings/files.js";
import type { Db } from "../../db/client.js";
import { sessions, transcriptSegments } from "../../db/schema.js";

export type SessionStatus = "created" | "in_progress" | "ending" | "completed";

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

type AppendResult = { transcriptSegments: number; appended: boolean };

type RecordSpeech = (tx?: Pick<Db, "insert">) => Promise<void>;

export interface SessionStore {
  create(input: NewSession): Promise<Session>;
  get(id: string): Promise<Session | undefined>;
  listByUser(userId: string): Promise<Session[]>;
  earlierRecordings(userId: string, scenarioId: ScenarioId, before: string, limit: number): Promise<Session[]>;
  getTranscript(id: string): Promise<TranscriptSegment[]>;
  setTargetRole(id: string, targetRole: string): Promise<void>;
  startCall(id: string): Promise<boolean>;
  endCall(id: string): Promise<void>;
  appendTranscript(id: string, segments: TranscriptSegment[], recordSpeech?: RecordSpeech, expectedCount?: number): Promise<AppendResult | undefined>;
  complete(id: string, report: Report | null, expectedCount?: number): Promise<boolean>;
  saveReport(id: string, report: Report): Promise<void>;
  /** Counts one learner hint (or coach nudge) if under `max`; returns the new count. */
  useHint(id: string, max: number, kind?: HintKind): Promise<number | undefined>;
  releaseHint(id: string, kind: HintKind): Promise<void>;
  /** Saves the learner's latest code. False once the session has ended. */
  saveCode(id: string, code: CodeSnapshot): Promise<boolean>;
  saveRecording(id: string, info: RecordingInfo, files: RecordingFiles, audio: Buffer, part?: number): Promise<false | { recording: RecordingInfo | null }>;
  deleteOwned(id: string, userId: string, files: RecordingFiles): Promise<boolean>;
  deleteAllOwned(userId: string, files: RecordingFiles): Promise<void>;
}

// Keep a restarted batch's gaps and word timings relative to the first shifted turn.
// A later overlap within the same batch advances the offset again.
function continueTimeline(segments: TranscriptSegment[], lastEnd: number) {
  let offset = 0;
  return segments.map((segment) => {
    offset = Math.max(offset, lastEnd - segment.start);
    const start = Math.max(lastEnd, segment.start + offset);
    lastEnd = Math.max(start, segment.end + offset);
    if (!offset) return segment;
    const words = segment.words?.map((w) => ({ ...w, start: w.start + offset, end: w.end + offset }));
    return { ...segment, start, end: lastEnd, ...(words ? { words } : {}) };
  });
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
      recording: finishedRecording(row.recording),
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
        isNotNull(sessions.report),
        gte(sessions.createdAt, emptyCutoff()),
        sql`exists (select 1 from ${transcriptSegments}
          where ${transcriptSegments.sessionId} = ${sessions.id}
          and ${transcriptSegments.speaker} = 'user' and ${transcriptSegments.text} ~ '[^[:space:]]')`,
      ),
    )).orderBy(desc(sessions.createdAt));
    return rows.map((r) => this.toSession(r));
  }

  async earlierRecordings(userId: string, scenarioId: ScenarioId, before: string, limit: number) {
    const rows = await this.db.select().from(sessions).where(and(
      eq(sessions.userId, userId),
      eq(sessions.scenarioId, scenarioId),
      eq(sessions.status, "completed"),
      sql`(${sessions.recording}->>'bytes')::int > 0`,
      lt(sessions.completedAt, new Date(before)),
    )).orderBy(asc(sessions.completedAt), asc(sessions.id)).limit(limit);
    return rows.map((row) => this.toSession(row));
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

  async setTargetRole(id: string, targetRole: string) {
    await this.db.update(sessions).set({ targetRole }).where(and(eq(sessions.id, id), eq(sessions.status, "created")));
  }

  async startCall(id: string) {
    const rows = await this.db.update(sessions).set({ status: "in_progress" })
      .where(and(eq(sessions.id, id), eq(sessions.status, "created"))).returning({ id: sessions.id });
    return rows.length > 0;
  }

  async endCall(id: string) {
    await this.db.update(sessions).set({ status: "ending" })
      .where(and(eq(sessions.id, id), ne(sessions.status, "completed")));
  }

  async appendTranscript(id: string, segments: TranscriptSegment[], recordSpeech?: RecordSpeech, expectedCount?: number) {
    return this.db.transaction(async (tx) => {
      // Lock the row so concurrent appends and completion can't interleave.
      const [row] = await tx
        .update(sessions)
        .set({
          status: sql`case when ${sessions.status} = 'created' then 'in_progress' else ${sessions.status} end`,
          transcriptCount: sql`${sessions.transcriptCount} + ${segments.length}`,
        })
        .where(
          and(eq(sessions.id, id), ne(sessions.status, "completed"), expectedCount === undefined ? undefined : eq(sessions.transcriptCount, expectedCount)),
        )
        .returning({ count: sessions.transcriptCount });
      if (!row) {
        const [current] = await tx
          .select({ count: sessions.transcriptCount })
          .from(sessions)
          .where(and(eq(sessions.id, id), ne(sessions.status, "completed")));
        return current && { transcriptSegments: current.count, appended: false };
      }
      // Read the tail after acquiring the session lock, including any previous writer's commit.
      const [tail] = await tx.select({ end: transcriptSegments.endSec }).from(transcriptSegments)
        .where(eq(transcriptSegments.sessionId, id)).orderBy(desc(transcriptSegments.id)).limit(1);
      segments = continueTimeline(segments, tail?.end ?? 0);
      await tx.insert(transcriptSegments).values(
        segments.map((s) => ({ sessionId: id, speaker: s.speaker, text: s.text, startSec: s.start, endSec: s.end, words: s.words ?? null })),
      );
      await recordSpeech?.(tx);
      return { transcriptSegments: row.count, appended: true };
    });
  }

  async complete(id: string, report: Report | null, expectedCount?: number) {
    const rows = await this.db
      .update(sessions)
      .set({ status: "completed", completedAt: new Date(), report })
      .where(and(
        eq(sessions.id, id),
        ne(sessions.status, "completed"),
        expectedCount === undefined ? undefined : eq(sessions.transcriptCount, expectedCount),
      ))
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
      .where(and(eq(sessions.id, id), ne(sessions.status, "completed"), ne(sessions.status, "ending"), lt(col, max)))
      .returning({ count: col });
    return row?.count;
  }

  async releaseHint(id: string, kind: HintKind) {
    const key = kind === "coach" ? "nudgesUsed" : "hintsUsed";
    await this.db
      .update(sessions)
      .set({ [key]: sql`greatest(0, ${sessions[key]} - 1)` })
      .where(eq(sessions.id, id));
  }

  async saveCode(id: string, code: CodeSnapshot) {
    const rows = await this.db
      .update(sessions)
      .set({ code })
      .where(and(eq(sessions.id, id), ne(sessions.status, "completed")))
      .returning({ id: sessions.id });
    return rows.length > 0;
  }

  async saveRecording(id: string, info: RecordingInfo, files: RecordingFiles, audio: Buffer, part = 0) {
    // Hold the row lock through the write so an upload cannot outlive deletion.
    return savePart(files, id, info, audio, part, (change) =>
      this.db.transaction(async (tx) => {
        const [row] = await tx.select({ recording: sessions.recording }).from(sessions).where(eq(sessions.id, id)).for("update");
        if (!row) return false as const;
        const recording = await change(row.recording);
        if (recording !== row.recording) await tx.update(sessions).set({ recording }).where(eq(sessions.id, id));
        return recording;
      }),
    );
  }

  async deleteOwned(id: string, userId: string, files: RecordingFiles) {
    if (!UUID.test(id)) return false;
    return this.db.transaction(async (tx) => {
      // Reports live on the session and transcript segments cascade on delete.
      const [row] = await tx.delete(sessions)
        .where(and(eq(sessions.id, id), eq(sessions.userId, userId)))
        .returning({ id: sessions.id });
      if (!row) return false;
      await files.remove(row.id);
      return true;
    });
  }

  async deleteAllOwned(userId: string, files: RecordingFiles) {
    for (;;) {
      const rows = await this.db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId)).limit(5);
      if (!rows.length) return;
      await Promise.all(rows.map(({ id }) => this.deleteOwned(id, userId, files)));
    }
  }
}

export class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, Session>();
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
    return s ? { ...s, recording: finishedRecording(s.recording) } : undefined;
  }

  async listByUser(userId: string) {
    const cutoff = emptyCutoff().toISOString();
    return [...this.sessions.values()]
      .filter((s) => s.userId === userId)
      .filter((s) => s.report ||
        s.createdAt >= cutoff || this.transcripts.get(s.id)?.some((t) => t.speaker === "user" && t.text.trim())
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => ({ ...s, recording: finishedRecording(s.recording) }));
  }

  async earlierRecordings(userId: string, scenarioId: ScenarioId, before: string, limit: number) {
    return [...this.sessions.values()]
      .filter((s) => s.userId === userId && s.scenarioId === scenarioId && s.status === "completed" &&
        finishedRecording(s.recording) && s.completedAt && s.completedAt < before)
      .sort((a, b) => a.completedAt!.localeCompare(b.completedAt!) || a.id.localeCompare(b.id))
      .slice(0, limit)
      .map((s) => ({ ...s }));
  }

  async getTranscript(id: string) {
    return [...(this.transcripts.get(id) ?? [])];
  }

  async setTargetRole(id: string, targetRole: string) {
    const s = this.sessions.get(id);
    if (s?.status === "created") s.targetRole = targetRole;
  }

  async startCall(id: string) {
    const s = this.sessions.get(id);
    if (!s || s.status !== "created") return false;
    s.status = "in_progress";
    return true;
  }

  async endCall(id: string) {
    const s = this.sessions.get(id);
    if (s && s.status !== "completed") s.status = "ending";
  }

  async appendTranscript(id: string, segments: TranscriptSegment[], recordSpeech?: RecordSpeech, expectedCount?: number) {
    const s = this.sessions.get(id);
    if (!s || s.status === "completed") return undefined;
    if (expectedCount !== undefined && expectedCount !== s.transcriptSegments) {
      return { transcriptSegments: s.transcriptSegments, appended: false };
    }
    const list = this.transcripts.get(id)!;
    segments = continueTimeline(segments, list.at(-1)?.end ?? 0);
    list.push(...segments);
    if (s.status === "created") s.status = "in_progress";
    s.transcriptSegments = list.length;
    const result = { transcriptSegments: list.length, appended: true };
    await recordSpeech?.();
    return result;
  }

  async complete(id: string, report: Report | null, expectedCount?: number) {
    const s = this.sessions.get(id);
    if (!s || s.status === "completed") return false;
    if (expectedCount !== undefined && s.transcriptSegments !== expectedCount) return false;
    Object.assign(s, { status: "completed", completedAt: new Date().toISOString(), report });
    return true;
  }

  async saveReport(id: string, report: Report) {
    const s = this.sessions.get(id);
    if (s) s.report = report;
  }

  async useHint(id: string, max: number, kind: HintKind = "learner") {
    const s = this.sessions.get(id);
    if (!s || s.status === "completed" || s.status === "ending") return undefined;
    if (kind === "coach") return s.nudgesUsed >= max ? undefined : ++s.nudgesUsed;
    return s.hintsUsed >= max ? undefined : ++s.hintsUsed;
  }

  async releaseHint(id: string, kind: HintKind) {
    const s = this.sessions.get(id);
    if (!s) return;
    const key = kind === "coach" ? "nudgesUsed" : "hintsUsed";
    s[key] = Math.max(0, s[key] - 1);
  }

  async saveCode(id: string, code: CodeSnapshot) {
    const s = this.sessions.get(id);
    if (!s || s.status === "completed") return false;
    s.code = code;
    return true;
  }

  async saveRecording(id: string, info: RecordingInfo, files: RecordingFiles, audio: Buffer, part = 0) {
    return this.withRecordingLock(id, async () => {
      const s = this.sessions.get(id);
      if (!s) return false as const;
      return savePart(files, id, info, audio, part, async (change) => {
        s.recording = await change(s.recording);
        return s.recording;
      });
    });
  }

  private recordingLocks = new Map<string, Promise<void>>();

  private async withRecordingLock<T>(id: string, run: () => Promise<T>) {
    const previous = this.recordingLocks.get(id);
    let release!: () => void;
    const lock = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.recordingLocks.set(id, lock);
    await previous;
    try {
      return await run();
    } finally {
      release();
      if (this.recordingLocks.get(id) === lock) this.recordingLocks.delete(id);
    }
  }

  async deleteOwned(id: string, userId: string, files: RecordingFiles) {
    return this.withRecordingLock(id, async () => {
      if (this.sessions.get(id)?.userId !== userId) return false;
      await files.remove(id);
      this.transcripts.delete(id);
      return this.sessions.delete(id);
    });
  }

  async deleteAllOwned(userId: string, files: RecordingFiles) {
    for (const { id } of [...this.sessions.values()].filter((s) => s.userId === userId)) await this.deleteOwned(id, userId, files);
  }
}
