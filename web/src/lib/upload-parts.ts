const UPLOAD_LIMIT_MS = 10 * 60_000;
const ATTEMPT_BASE_MS = 30_000;
const SLOW_BYTES_PER_MS = 50;
const FIRST_WAIT_MS = 1_000;
const MAX_WAIT_MS = 30_000;

async function within(ms: number, run: (signal: AbortSignal) => Promise<unknown>) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("The upload timed out"));
    }, ms);
  });
  try {
    await Promise.race([run(controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}

export async function uploadParts(parts: Blob[], send: (part: number, body: Blob, signal: AbortSignal) => Promise<unknown>) {
  const endsAt = Date.now() + UPLOAD_LIMIT_MS;
  let part = 0;
  let failures = 0;
  let restarted = false;
  while (part < parts.length) {
    const body = parts[part];
    const limit = Math.min(ATTEMPT_BASE_MS + body.size / SLOW_BYTES_PER_MS, endsAt - Date.now());
    try {
      await within(limit, (signal) => send(part, body, signal));
      part++;
      failures = 0;
    } catch (e) {
      const { status, code } = e as { status?: number; code?: string | null };
      if (status === 409 && code === "recording_incomplete" && part === parts.length - 1 && !restarted) {
        restarted = true;
        part = 0;
        failures = 0;
        continue;
      }
      const wait = Math.min(FIRST_WAIT_MS * 2 ** failures++, MAX_WAIT_MS);
      const temporary = status === undefined || status === 429 || status >= 500;
      if (!temporary || Date.now() + wait >= endsAt) throw e;
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}
