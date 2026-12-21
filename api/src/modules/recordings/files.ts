import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** Where call recordings are kept. Swap for object storage (S3, R2) in production. */
export interface RecordingFiles {
  save(sessionId: string, data: Buffer): Promise<void>;
  read(sessionId: string): Promise<Buffer | null>;
  remove(sessionId: string): Promise<void>;
}

const SAFE_ID = /^[0-9a-f-]{36}$/i;

export class DiskRecordingFiles implements RecordingFiles {
  constructor(private readonly dir: string) {}

  private file(sessionId: string) {
    if (!SAFE_ID.test(sessionId)) throw new Error("bad session id");
    return path.join(this.dir, `${sessionId}.audio`);
  }

  async save(sessionId: string, data: Buffer) {
    await mkdir(this.dir, { recursive: true });
    const target = this.file(sessionId);
    const tmp = `${target}.${process.pid}.tmp`;
    await writeFile(tmp, data);
    await rename(tmp, target);
  }

  async read(sessionId: string) {
    try {
      return await readFile(this.file(sessionId));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  async remove(sessionId: string) {
    await rm(this.file(sessionId), { force: true });
  }
}

export class MemoryRecordingFiles implements RecordingFiles {
  private files = new Map<string, Buffer>();
  async save(sessionId: string, data: Buffer) {
    this.files.set(sessionId, Buffer.from(data));
  }
  async read(sessionId: string) {
    return this.files.get(sessionId) ?? null;
  }
  async remove(sessionId: string) {
    this.files.delete(sessionId);
  }
}
