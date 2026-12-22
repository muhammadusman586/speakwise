import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { HttpError } from "../../lib/errors.js";
import type { RecordingInfo } from "../analysis/types.js";

/** Where call recordings are kept. Swap for object storage (S3, R2) in production. */
export interface RecordingFiles {
  save(sessionId: string, data: Buffer, part?: number): Promise<void>;
  read(sessionId: string, part?: number): Promise<Buffer | null>;
  sizes(sessionId: string): Promise<Map<number, number>>;
  remove(sessionId: string): Promise<void>;
}

const SAFE_ID = /^[0-9a-f-]{36}$/i;

export function partName(sessionId: string, part = 0) {
  if (!SAFE_ID.test(sessionId)) throw new Error("bad session id");
  return part === 0 ? `${sessionId}.audio` : `${sessionId}.${part}.audio`;
}

export function partOf(sessionId: string, name: string) {
  const match = name.startsWith(`${sessionId}.`) && /^(?:\.(\d+))?\.audio$/.exec(name.slice(sessionId.length));
  return match ? Number(match[1] ?? 0) : null;
}

export async function savePart(files: RecordingFiles, sessionId: string, info: RecordingInfo, audio: Buffer, part: number) {
  await files.save(sessionId, audio, part);
  const parts = info.parts ?? 1;
  if (parts === 1) return info;
  if (part < parts - 1) return null;
  const sizes = await files.sizes(sessionId);
  let bytes = 0;
  for (let i = 0; i < parts; i++) {
    const size = sizes.get(i);
    if (size === undefined) throw new HttpError(409, "recording_incomplete", "Part of the recording is missing. Upload it again.");
    bytes += size;
  }
  return { ...info, bytes };
}

export class DiskRecordingFiles implements RecordingFiles {
  constructor(private readonly dir: string) {}

  private file(sessionId: string, part = 0) {
    return path.join(this.dir, partName(sessionId, part));
  }

  async save(sessionId: string, data: Buffer, part = 0) {
    await mkdir(this.dir, { recursive: true });
    const target = this.file(sessionId, part);
    const tmp = `${target}.${process.pid}.tmp`;
    await writeFile(tmp, data);
    await rename(tmp, target);
  }

  async read(sessionId: string, part = 0) {
    try {
      return await readFile(this.file(sessionId, part));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  async sizes(sessionId: string) {
    const sizes = new Map<number, number>();
    const names = await readdir(this.dir).catch((err: NodeJS.ErrnoException) => {
      if (err.code === "ENOENT") return [];
      throw err;
    });
    for (const name of names) {
      const part = partOf(sessionId, name);
      if (part !== null) sizes.set(part, (await stat(path.join(this.dir, name))).size);
    }
    return sizes;
  }

  async remove(sessionId: string) {
    for (const part of (await this.sizes(sessionId)).keys()) await rm(this.file(sessionId, part), { force: true });
  }
}

export class MemoryRecordingFiles implements RecordingFiles {
  private files = new Map<string, Buffer>();
  async save(sessionId: string, data: Buffer, part = 0) {
    this.files.set(partName(sessionId, part), Buffer.from(data));
  }
  async read(sessionId: string, part = 0) {
    return this.files.get(partName(sessionId, part)) ?? null;
  }
  async sizes(sessionId: string) {
    const sizes = new Map<number, number>();
    for (const [name, data] of this.files) {
      const part = partOf(sessionId, name);
      if (part !== null) sizes.set(part, data.length);
    }
    return sizes;
  }
  async remove(sessionId: string) {
    for (const part of (await this.sizes(sessionId)).keys()) this.files.delete(partName(sessionId, part));
  }
}
