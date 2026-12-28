export function failureStatus(error: unknown) {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

export async function withTimeout<T>(ms: number, task: (signal: AbortSignal) => Promise<T>, controller = new AbortController()) {
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await task(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

function pause(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done);
  });
}

export async function retryWrite<T>(write: (attempt: number) => Promise<T>, signal?: AbortSignal, maxAttempts = Infinity) {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await write(attempt);
    } catch (error) {
      const status = failureStatus(error);
      const transient = status === undefined || status === 429 || (status >= 500 && status < 600);
      if (!transient || attempt + 1 >= maxAttempts) throw error;
      signal?.throwIfAborted();
      await pause([200, 500][attempt] ?? 1000, signal);
    }
  }
}
