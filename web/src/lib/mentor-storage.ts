const PREFIX = "speakwise.mentor.v1";

/** Code mentor work is kept per Clerk user so a shared browser never shows someone else's code. */
export const mentorStorageKey = (userId: string) => `${PREFIX}:${userId}`;

/** Removes all saved mentor work, including the old key that was shared by every account. */
export function clearMentorStorage() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
}

export const dropLegacyMentorStorage = () => localStorage.removeItem(PREFIX);
