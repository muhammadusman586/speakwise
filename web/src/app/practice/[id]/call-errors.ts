import { ApiError } from "@/lib/api";

/** Turns a failed call start into a short message a learner can act on. The raw error is logged by the caller. */
export function callStartError(e: unknown): string {
  const name = e instanceof Error ? e.name : null;
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Microphone access is blocked. Allow it in your browser's address bar, then try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No microphone found. Plug one in, then try again.";
    case "NotReadableError":
    case "AbortError":
      return "Your microphone is in use by another app. Close it, then try again.";
  }
  if (e instanceof ApiError) {
    if (e.status === 409) return "This call has already ended.";
    if (e.status === 401) return "Your sign-in expired. Refresh the page, then try again.";
    if (e.status === 503) return "Voice calls are unavailable right now. Try again in a few minutes.";
    return "Something went wrong on our side. Try again in a moment.";
  }
  if (e instanceof TypeError) return "Could not reach Speakwise. Check your connection, then try again.";
  return "Could not start the call. Try again.";
}
