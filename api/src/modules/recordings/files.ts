import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { HttpError } from "../../lib/errors.js";
import type { RecordingInfo } from "../analysis/types.js";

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

function sameUpload(a: RecordingInfo, b: RecordingInfo) {
  return (a.parts ?? 1) === (b.parts ?? 1) && a.mime === b.mime && a.offsetSec === b.offsetSec && a.durationSec === b.durationSec;
}

export function finishedRecording(info: RecordingInfo | null) {
  return info?.bytes ? info : null;
}

const incomplete = () => new HttpError(409, "recording_incomplete", "Part of the recording is missing. Upload it again.");

type UpdateRecording = (change: (current: RecordingInfo | null) => Promise<RecordingInfo | null>) => Promise<RecordingInfo | null | false>;

export async function savePart(files: RecordingFiles, sessionId: string, info: RecordingInfo, audio: Buffer, part: number, update: UpdateRecording) {
  const parts = info.parts ?? 1;
  const last = part === parts - 1;
  const write = () => writePart(files, sessionId, info, audio, part);
  const start = async () => {
    if (parts > 1) await files.remove(sessionId);
    return write();
  };

  let recording = await update(async (current) => {
    if (!current || !sameUpload(current, info)) {
      if (part !== 0) throw incomplete();
      return current ? null : start();
    }
    if (!finishedRecording(current) && last) return write();
    const existing = await files.read(sessionId, part);
    if (existing?.equals(audio)) return current;
    if (parts === 1) return null;
    if (existing || finishedRecording(current)) throw incomplete();
    return write();
  });

  if (recording === null) {
    recording = await update(async (current) => {
      if (current) throw incomplete();
      return start();
    });
  }
  if (!recording) return false as const;
  return { recording: last ? recording : null };
}

async function writePart(files: RecordingFiles, sessionId: string, info: RecordingInfo, audio: Buffer, part: number) {
  const parts = info.parts ?? 1;
  if (part < parts - 1) {
    await files.save(sessionId, audio, part);
    return { ...info, bytes: 0 };
  }
  let bytes = audio.length;
  if (parts > 1) {
    const sizes = await files.sizes(sessionId);
    for (let i = 0; i < part; i++) {
      const size = sizes.get(i);
      if (size === undefined) throw incomplete();
      bytes += size;
    }
  }
  await files.save(sessionId, audio, part);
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
